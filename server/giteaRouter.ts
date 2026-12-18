import crypto from 'crypto';
import express, { type Request, type Response } from 'express';

export interface BifrostCrossingEvaluator {
  (input: {
    realm?: unknown;
    providerId?: string;
    transport?: string;
    intentSummary: string;
    payloadPreview?: string;
    actor?: string;
  }): {
    allowed: boolean;
    statusCode: 200 | 403;
    reason: string;
    failedGates: string[];
    receipt: { id: string; digest: string; verdict: string; reason: string };
  };
}

export interface ShadowEffectProposer {
  (input: {
    mission: string;
    knightId?: string;
    intent: string;
    effect: string;
    target: string;
    risk?: 'R3' | 'R4' | 'R5';
  }): {
    sessionId: string;
    effect: {
      effect_id: string;
      status: string;
      risk: string;
      target: string;
      manifest_hash: string;
    };
    receipt: { receipt_id: string; receipt_hash: string };
  };
}

interface GiteaRouterDeps {
  appendProvenance: (
    actor: string,
    action: string,
    level?: 'sovereign' | 'success' | 'z3' | 'info' | 'warn' | 'command',
    z3Status?: 'PROVED' | 'ATTESTED' | 'PENDING'
  ) => unknown;
  broadcast: () => void;
  emitGodotEvent?: (
    type: 'world:pulse',
    source: string,
    payload?: Record<string, unknown>
  ) => unknown;
  evaluateBifrostCrossing: BifrostCrossingEvaluator;
  proposeShadowEffect: ShadowEffectProposer;
}

export interface GiteaWebhookEventRecord {
  id: string;
  eventType: string;
  repo: string;
  actor: string;
  summary: string;
  verified: boolean;
  receivedAt: string;
}

const PROTECTED_BRANCH_PATTERNS = [/^main$/i, /^master$/i, /^production$/i, /^prod$/i, /^release\//i];
const SAFE_SEGMENT_RE = /^[A-Za-z0-9._-]{1,100}$/;
const SAFE_BRANCH_RE = /^[A-Za-z0-9._/-]{1,120}$/;

const GITEA_MCP_TOOLS = [
  {
    name: 'list_repos',
    riskRing: 'R1',
    description: 'List accessible repositories on the self-hosted Gitea VPS instance.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 50 }
      }
    }
  },
  {
    name: 'list_issues',
    riskRing: 'R1',
    description: 'List open or closed issues for a Gitea repository.',
    inputSchema: {
      type: 'object',
      properties: {
        owner: { type: 'string' },
        repo: { type: 'string' },
        state: { type: 'string', enum: ['open', 'closed', 'all'] }
      },
      required: ['owner', 'repo']
    }
  },
  {
    name: 'list_pulls',
    riskRing: 'R1',
    description: 'List pull requests for a Gitea repository.',
    inputSchema: {
      type: 'object',
      properties: {
        owner: { type: 'string' },
        repo: { type: 'string' },
        state: { type: 'string', enum: ['open', 'closed', 'all'] }
      },
      required: ['owner', 'repo']
    }
  },
  {
    name: 'read_file',
    riskRing: 'R2',
    description: 'Read a UTF-8 source file from a Gitea repository at a specific branch or ref.',
    inputSchema: {
      type: 'object',
      properties: {
        owner: { type: 'string' },
        repo: { type: 'string' },
        path: { type: 'string' },
        ref: { type: 'string' }
      },
      required: ['owner', 'repo', 'path']
    }
  },
  {
    name: 'create_branch',
    riskRing: 'R3',
    description: 'Create a non-protected feature branch for agentic work (blocks direct writes to main/master).',
    inputSchema: {
      type: 'object',
      properties: {
        owner: { type: 'string' },
        repo: { type: 'string' },
        branchName: { type: 'string' },
        baseBranch: { type: 'string' }
      },
      required: ['owner', 'repo', 'branchName']
    }
  },
  {
    name: 'open_pull_request',
    riskRing: 'R4',
    description: 'Open a pull request from a feature branch (screened by Bifrost Payload credential guard).',
    inputSchema: {
      type: 'object',
      properties: {
        owner: { type: 'string' },
        repo: { type: 'string' },
        title: { type: 'string' },
        body: { type: 'string' },
        head: { type: 'string' },
        base: { type: 'string' }
      },
      required: ['owner', 'repo', 'title', 'head']
    }
  },
  {
    name: 'request_mirror_or_merge',
    riskRing: 'R5',
    description: 'Queue a Shadow Subspace HITL approval proposal for merging to main or triggering GitHub push-mirror.',
    inputSchema: {
      type: 'object',
      properties: {
        owner: { type: 'string' },
        repo: { type: 'string' },
        action: { type: 'string', enum: ['merge_main', 'github_push_mirror'] },
        targetRef: { type: 'string' },
        reason: { type: 'string' }
      },
      required: ['owner', 'repo', 'action']
    }
  }
];

function isProtectedBranch(branch: string): boolean {
  const clean = branch.trim();
  return PROTECTED_BRANCH_PATTERNS.some((re) => re.test(clean));
}

function isValidRepoSegment(val: string): boolean {
  return SAFE_SEGMENT_RE.test(val) && val !== '.' && val !== '..';
}

function isValidBranchName(val: string): boolean {
  return SAFE_BRANCH_RE.test(val) && !val.includes('..') && !val.startsWith('/') && !val.endsWith('/');
}

function sanitizeFilePath(raw: string): string | null {
  const clean = raw.trim().replace(/^\/+/, '');
  if (!clean || clean.length > 320) return null;
  if (clean.includes('..') || clean.includes('\\') || clean.includes('\0')) return null;
  return clean;
}

function getGiteaConfig() {
  const baseUrl = (process.env.GITEA_BASE_URL || '').trim().replace(/\/+$/, '');
  const botToken = (process.env.GITEA_BOT_TOKEN || '').trim();
  const defaultOwner = (process.env.GITEA_DEFAULT_OWNER || '').trim();
  const webhookSecret = (process.env.GITEA_WEBHOOK_SECRET || '').trim();
  let hostLabel = 'unconfigured';
  let safeUrl = false;

  if (baseUrl) {
    try {
      const parsed = new URL(baseUrl);
      const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
      const blockedMeta = host === '169.254.169.254' || host.startsWith('169.254.') || host === 'metadata.google.internal';
      safeUrl = (parsed.protocol === 'http:' || parsed.protocol === 'https:') && !blockedMeta;
      hostLabel = parsed.host;
    } catch {
      safeUrl = false;
      hostLabel = 'invalid-url';
    }
  }

  return {
    baseUrl,
    botToken,
    defaultOwner,
    webhookSecret,
    webhookConfigured: Boolean(webhookSecret),
    configured: Boolean(baseUrl && botToken && safeUrl),
    safeUrl,
    hostLabel
  };
}

interface GiteaApiResult<T = unknown> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

async function callGiteaApi<T = unknown>(
  apiPath: string,
  options: { method?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<GiteaApiResult<T>> {
  const cfg = getGiteaConfig();
  if (!cfg.baseUrl || !cfg.botToken) {
    return {
      ok: false,
      status: 503,
      error: 'Self-hosted Gitea is not configured yet. Set GITEA_BASE_URL and GITEA_BOT_TOKEN in server Secrets.'
    };
  }
  if (!cfg.safeUrl) {
    return {
      ok: false,
      status: 400,
      error: 'GITEA_BASE_URL is invalid or blocked by security policy.'
    };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), options.timeoutMs ?? 8000);
  try {
    const resp = await fetch(`${cfg.baseUrl}/api/v1${apiPath}`, {
      method: options.method || 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `token ${cfg.botToken}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {})
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: ctrl.signal
    });

    const text = await resp.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text;
    }

    if (!resp.ok) {
      const msg =
        (parsed && typeof parsed === 'object' && 'message' in parsed && typeof (parsed as { message: unknown }).message === 'string'
          ? (parsed as { message: string }).message
          : `Gitea API returned HTTP ${resp.status}`) || `Gitea API returned HTTP ${resp.status}`;
      return { ok: false, status: resp.status, error: msg.slice(0, 240) };
    }

    return { ok: true, status: resp.status, data: parsed as T };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: err instanceof Error ? err.message : 'Unable to reach Gitea server.'
    };
  } finally {
    clearTimeout(timer);
  }
}

export function createGiteaRouter(deps: GiteaRouterDeps) {
  const router = express.Router();
  const webhookEvents: GiteaWebhookEventRecord[] = [];

  const enforceBifrost = (
    res: Response,
    intentSummary: string,
    payloadPreview = '',
    actor = 'GITEA_MCP_BRIDGE'
  ): { ok: true; receiptId: string; receiptDigest: string } | { ok: false } => {
    const evalRes = deps.evaluateBifrostCrossing({
      realm: 'git-forge',
      providerId: 'gitea-mcp',
      transport: 'mcp',
      intentSummary,
      payloadPreview,
      actor
    });

    if (!evalRes.allowed) {
      res.status(403).json({
        ok: false,
        error: evalRes.reason,
        failedGates: evalRes.failedGates,
        receipt: evalRes.receipt
      });
      return { ok: false };
    }

    return { ok: true, receiptId: evalRes.receipt.id, receiptDigest: evalRes.receipt.digest };
  };

  // Status & discovery (never leaks secrets)
  router.get('/api/git/status', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const cfg = getGiteaConfig();
    const shouldProbe = req.query.probe === '1' || req.query.probe === 'true';

    let reachable: boolean | null = null;
    let version: string | null = null;
    let botUser: string | null = null;
    let latencyMs = 0;
    let probeDetail = cfg.configured
      ? 'Gitea configured via server Secrets. Click Probe to verify live connectivity.'
      : 'Set GITEA_BASE_URL and GITEA_BOT_TOKEN in server Secrets to link your self-hosted Gitea VPS.';

    if (cfg.configured && shouldProbe) {
      const started = Date.now();
      const [verRes, userRes] = await Promise.all([
        callGiteaApi<{ version?: string }>('/version', { timeoutMs: 4500 }),
        callGiteaApi<{ login?: string; username?: string }>('/user', { timeoutMs: 4500 })
      ]);
      latencyMs = Date.now() - started;
      if (verRes.ok) {
        reachable = true;
        version = verRes.data?.version || null;
        botUser = userRes.ok ? userRes.data?.login || userRes.data?.username || null : null;
        probeDetail = `Gitea ${version ? `v${version}` : 'instance'} online (${latencyMs}ms)${botUser ? ` as @${botUser}` : ''}.`;
      } else {
        reachable = false;
        probeDetail = verRes.error;
      }
    }

    res.json({
      ok: true,
      configured: cfg.configured,
      host: cfg.hostLabel,
      defaultOwner: cfg.defaultOwner || null,
      webhookConfigured: cfg.webhookConfigured,
      reachable,
      version,
      botUser,
      latencyMs,
      detail: probeDetail,
      envKeys: ['GITEA_BASE_URL', 'GITEA_BOT_TOKEN', 'GITEA_DEFAULT_OWNER', 'GITEA_WEBHOOK_SECRET'],
      policy: {
        readRing: 'R1-R2 (Bifrost 5-Gate Auto)',
        writeRing: 'R3-R4 (Feature branches + PRs only; Payload secret scan enforced)',
        hitlRing: 'R5+ (Merging to main & GitHub push-mirror locked behind Shadow Subspace HITL)',
        protectedBranches: ['main', 'master', 'production', 'release/*']
      },
      mcpEndpoint: '/api/git/mcp',
      mcpTools: GITEA_MCP_TOOLS,
      recentWebhooks: webhookEvents.slice(0, 12),
      checkedAt: new Date().toISOString()
    });
  });

  // List repositories (R1)
  router.get('/api/git/repos', async (req: Request, res: Response) => {
    const gate = enforceBifrost(res, 'List Gitea repositories (R1)');
    if (!gate.ok) return;

    const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 20));
    const result = await callGiteaApi<Array<Record<string, unknown>>>(`/user/repos?limit=${limit}`);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error, receiptId: gate.receiptId });
      return;
    }

    const repos = (Array.isArray(result.data) ? result.data : []).map((r) => ({
      id: r.id,
      name: String(r.name || ''),
      fullName: String(r.full_name || ''),
      owner: String((r.owner as { login?: string; username?: string } | undefined)?.login || (r.owner as { username?: string } | undefined)?.username || ''),
      description: String(r.description || ''),
      private: Boolean(r.private),
      defaultBranch: String(r.default_branch || 'main'),
      openIssues: Number(r.open_issues_count || 0),
      openPrs: Number(r.open_pr_counter || 0),
      mirror: Boolean(r.mirror),
      updatedAt: String(r.updated_at || '')
    }));

    res.json({ ok: true, repos, receiptId: gate.receiptId });
  });

  // List issues (R1)
  router.get('/api/git/repos/:owner/:repo/issues', async (req: Request, res: Response) => {
    const owner = String(req.params.owner || '').trim();
    const repo = String(req.params.repo || '').trim();
    const state = ['open', 'closed', 'all'].includes(String(req.query.state || 'open'))
      ? String(req.query.state || 'open')
      : 'open';

    if (!isValidRepoSegment(owner) || !isValidRepoSegment(repo)) {
      res.status(400).json({ ok: false, error: 'Invalid owner or repository name.' });
      return;
    }

    const gate = enforceBifrost(res, `Read Gitea issues for ${owner}/${repo} (R1)`);
    if (!gate.ok) return;

    const result = await callGiteaApi<Array<Record<string, unknown>>>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues?state=${state}&type=issues&limit=25`
    );
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error, receiptId: gate.receiptId });
      return;
    }

    const issues = (Array.isArray(result.data) ? result.data : []).map((item) => ({
      id: item.id,
      number: Number(item.number || 0),
      title: String(item.title || ''),
      body: String(item.body || '').slice(0, 1600),
      state: String(item.state || 'open'),
      author: String((item.user as { login?: string } | undefined)?.login || 'unknown'),
      labels: Array.isArray(item.labels)
        ? item.labels.map((l) => String((l as { name?: string })?.name || '')).filter(Boolean)
        : [],
      updatedAt: String(item.updated_at || '')
    }));

    res.json({ ok: true, issues, receiptId: gate.receiptId });
  });

  // List pull requests (R1)
  router.get('/api/git/repos/:owner/:repo/pulls', async (req: Request, res: Response) => {
    const owner = String(req.params.owner || '').trim();
    const repo = String(req.params.repo || '').trim();
    const state = ['open', 'closed', 'all'].includes(String(req.query.state || 'open'))
      ? String(req.query.state || 'open')
      : 'open';

    if (!isValidRepoSegment(owner) || !isValidRepoSegment(repo)) {
      res.status(400).json({ ok: false, error: 'Invalid owner or repository name.' });
      return;
    }

    const gate = enforceBifrost(res, `Read Gitea pull requests for ${owner}/${repo} (R1)`);
    if (!gate.ok) return;

    const result = await callGiteaApi<Array<Record<string, unknown>>>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls?state=${state}&limit=25`
    );
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error, receiptId: gate.receiptId });
      return;
    }

    const pulls = (Array.isArray(result.data) ? result.data : []).map((pr) => ({
      id: pr.id,
      number: Number(pr.number || 0),
      title: String(pr.title || ''),
      body: String(pr.body || '').slice(0, 1600),
      state: String(pr.state || 'open'),
      head: String((pr.head as { ref?: string } | undefined)?.ref || ''),
      base: String((pr.base as { ref?: string } | undefined)?.ref || ''),
      mergeable: Boolean(pr.mergeable),
      author: String((pr.user as { login?: string } | undefined)?.login || 'unknown'),
      updatedAt: String(pr.updated_at || '')
    }));

    res.json({ ok: true, pulls, receiptId: gate.receiptId });
  });

  // List branches (R1)
  router.get('/api/git/repos/:owner/:repo/branches', async (req: Request, res: Response) => {
    const owner = String(req.params.owner || '').trim();
    const repo = String(req.params.repo || '').trim();
    if (!isValidRepoSegment(owner) || !isValidRepoSegment(repo)) {
      res.status(400).json({ ok: false, error: 'Invalid owner or repository name.' });
      return;
    }

    const gate = enforceBifrost(res, `List Gitea branches for ${owner}/${repo} (R1)`);
    if (!gate.ok) return;

    const result = await callGiteaApi<Array<Record<string, unknown>>>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches`
    );
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error, receiptId: gate.receiptId });
      return;
    }

    const branches = (Array.isArray(result.data) ? result.data : []).map((b) => ({
      name: String(b.name || ''),
      protected: Boolean(b.protected) || isProtectedBranch(String(b.name || '')),
      commitId: String((b.commit as { id?: string } | undefined)?.id || '').slice(0, 12)
    }));

    res.json({ ok: true, branches, receiptId: gate.receiptId });
  });

  // Read file content (R2)
  router.get('/api/git/repos/:owner/:repo/file', async (req: Request, res: Response) => {
    const owner = String(req.params.owner || '').trim();
    const repo = String(req.params.repo || '').trim();
    const safePath = sanitizeFilePath(String(req.query.path || ''));
    const ref = String(req.query.ref || '').trim();

    if (!isValidRepoSegment(owner) || !isValidRepoSegment(repo) || !safePath) {
      res.status(400).json({ ok: false, error: 'Invalid owner, repository, or file path.' });
      return;
    }
    if (ref && !isValidBranchName(ref)) {
      res.status(400).json({ ok: false, error: 'Invalid Git ref.' });
      return;
    }

    const gate = enforceBifrost(res, `Read Gitea file ${owner}/${repo}/${safePath} (R2)`);
    if (!gate.ok) return;

    const encodedPath = safePath
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const queryRef = ref ? `?ref=${encodeURIComponent(ref)}` : '';
    const result = await callGiteaApi<Record<string, unknown>>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}${queryRef}`
    );
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error, receiptId: gate.receiptId });
      return;
    }

    const rawContent = typeof result.data?.content === 'string' ? result.data.content : '';
    const decoded =
      result.data?.encoding === 'base64' && rawContent
        ? Buffer.from(rawContent.replace(/\s+/g, ''), 'base64').toString('utf8').slice(0, 24000)
        : rawContent.slice(0, 24000);

    res.json({
      ok: true,
      file: {
        name: String(result.data?.name || ''),
        path: String(result.data?.path || safePath),
        sha: String(result.data?.sha || ''),
        size: Number(result.data?.size || decoded.length),
        content: decoded
      },
      receiptId: gate.receiptId
    });
  });

  // Create feature branch (R3 — protected branches strictly rejected)
  router.post('/api/git/repos/:owner/:repo/branches', async (req: Request, res: Response) => {
    const owner = String(req.params.owner || '').trim();
    const repo = String(req.params.repo || '').trim();
    const branchName = String(req.body?.branchName || '').trim();
    const baseBranch = String(req.body?.baseBranch || 'main').trim();

    if (!isValidRepoSegment(owner) || !isValidRepoSegment(repo)) {
      res.status(400).json({ ok: false, error: 'Invalid owner or repository name.' });
      return;
    }
    if (!isValidBranchName(branchName) || !isValidBranchName(baseBranch)) {
      res.status(400).json({ ok: false, error: 'Invalid branch name or base branch.' });
      return;
    }
    if (isProtectedBranch(branchName)) {
      res.status(403).json({
        ok: false,
        error: `Branch protection blocked creating/targeting protected branch '${branchName}'. Agents may only write to feature branches.`
      });
      return;
    }

    const gate = enforceBifrost(
      res,
      `Create Gitea branch ${owner}/${repo}:${branchName} from ${baseBranch} (R3)`,
      branchName
    );
    if (!gate.ok) return;

    const result = await callGiteaApi<Record<string, unknown>>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches`,
      {
        method: 'POST',
        body: { new_branch_name: branchName, old_branch_name: baseBranch }
      }
    );
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error, receiptId: gate.receiptId });
      return;
    }

    deps.appendProvenance('SIR_CODEX', `Created Gitea feature branch ${owner}/${repo}:${branchName}`, 'success', 'ATTESTED');
    deps.broadcast();
    res.json({ ok: true, branch: result.data, receiptId: gate.receiptId });
  });

  // Create issue (R3 — screened by Payload credential scan)
  router.post('/api/git/repos/:owner/:repo/issues', async (req: Request, res: Response) => {
    const owner = String(req.params.owner || '').trim();
    const repo = String(req.params.repo || '').trim();
    const title = String(req.body?.title || '').trim().slice(0, 200);
    const body = String(req.body?.body || '').trim().slice(0, 6000);

    if (!isValidRepoSegment(owner) || !isValidRepoSegment(repo) || !title) {
      res.status(400).json({ ok: false, error: 'Valid owner, repo, and issue title are required.' });
      return;
    }

    const gate = enforceBifrost(
      res,
      `Create Gitea issue in ${owner}/${repo}: ${title} (R3)`,
      `${title}\n${body}`
    );
    if (!gate.ok) return;

    const result = await callGiteaApi<Record<string, unknown>>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues`,
      {
        method: 'POST',
        body: { title, body }
      }
    );
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error, receiptId: gate.receiptId });
      return;
    }

    deps.appendProvenance('SIR_CODEX', `Opened Gitea issue #${result.data?.number || '?'} in ${owner}/${repo}`, 'success', 'ATTESTED');
    deps.broadcast();
    res.json({ ok: true, issue: result.data, receiptId: gate.receiptId });
  });

  // Open Pull Request (R4 — blocks protected head branch & runs Payload secret scan)
  router.post('/api/git/repos/:owner/:repo/pulls', async (req: Request, res: Response) => {
    const owner = String(req.params.owner || '').trim();
    const repo = String(req.params.repo || '').trim();
    const title = String(req.body?.title || '').trim().slice(0, 200);
    const body = String(req.body?.body || '').trim().slice(0, 6000);
    const head = String(req.body?.head || '').trim();
    const base = String(req.body?.base || 'main').trim();

    if (!isValidRepoSegment(owner) || !isValidRepoSegment(repo) || !title || !isValidBranchName(head) || !isValidBranchName(base)) {
      res.status(400).json({ ok: false, error: 'Valid owner, repo, title, head branch, and base branch are required.' });
      return;
    }
    if (isProtectedBranch(head)) {
      res.status(403).json({
        ok: false,
        error: `Protected branch '${head}' cannot be used as an automated PR source branch.`
      });
      return;
    }

    const gate = enforceBifrost(
      res,
      `Open Gitea PR in ${owner}/${repo} (${head} -> ${base}): ${title} (R4)`,
      `${title}\n${body}`
    );
    if (!gate.ok) return;

    const result = await callGiteaApi<Record<string, unknown>>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`,
      {
        method: 'POST',
        body: { title, body, head, base }
      }
    );
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error, receiptId: gate.receiptId });
      return;
    }

    deps.appendProvenance('SIR_CODEX', `Opened Gitea PR #${result.data?.number || '?'} (${head} -> ${base})`, 'sovereign', 'ATTESTED');
    deps.broadcast();
    res.json({ ok: true, pull: result.data, receiptId: gate.receiptId });
  });

  // R5+ HITL Proposal: Merge to protected branch or trigger GitHub push-mirror (never executes autonomously)
  router.post('/api/git/repos/:owner/:repo/hitl-proposal', (req: Request, res: Response) => {
    const owner = String(req.params.owner || '').trim();
    const repo = String(req.params.repo || '').trim();
    const action = String(req.body?.action || 'github_push_mirror').trim();
    const targetRef = String(req.body?.targetRef || 'main').trim().slice(0, 120);
    const reason = String(req.body?.reason || 'Operator-reviewed Git Forge promotion').trim().slice(0, 200);

    if (!isValidRepoSegment(owner) || !isValidRepoSegment(repo)) {
      res.status(400).json({ ok: false, error: 'Invalid owner or repository name.' });
      return;
    }
    if (!['merge_main', 'github_push_mirror'].includes(action)) {
      res.status(400).json({ ok: false, error: "Action must be 'merge_main' or 'github_push_mirror'." });
      return;
    }

    const gate = enforceBifrost(
      res,
      `Queue R5 Shadow Subspace HITL proposal (${action}) on ${owner}/${repo}`,
      `${action}:${targetRef}:${reason}`
    );
    if (!gate.ok) return;

    const proposal = deps.proposeShadowEffect({
      mission: `Git Forge R5 Governance (${owner}/${repo})`,
      knightId: 'sir_codex',
      intent: `${action === 'merge_main' ? 'Merge PR into protected branch' : 'Trigger GitHub Push-Mirror'} (${targetRef}) — ${reason}`,
      effect: action === 'merge_main' ? 'git.protected.merge' : 'git.mirror.github_push',
      target: `gitea://${owner}/${repo}#${targetRef}`,
      risk: 'R5'
    });

    res.status(202).json({
      ok: true,
      status: 'pending_hitl_approval',
      message: 'R5 Git Forge action queued in Shadow Subspace for explicit operator approval.',
      proposal,
      receiptId: gate.receiptId
    });
  });

  // Gitea MCP JSON-RPC 2.0 Endpoint (/api/git/mcp)
  router.post('/api/git/mcp', async (req: Request, res: Response) => {
    const rpcId = req.body?.id ?? 1;
    const method = String(req.body?.method || '').trim();
    const params = (req.body?.params || {}) as Record<string, unknown>;

    if (method === 'initialize') {
      res.json({
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          protocolVersion: '2024-11-05',
          serverInfo: { name: 'camelot-gitea-mcp-bridge', version: '1.0.0' },
          capabilities: { tools: {} }
        }
      });
      return;
    }

    if (method === 'tools/list') {
      res.json({
        jsonrpc: '2.0',
        id: rpcId,
        result: { tools: GITEA_MCP_TOOLS }
      });
      return;
    }

    if (method !== 'tools/call') {
      res.status(400).json({
        jsonrpc: '2.0',
        id: rpcId,
        error: { code: -32601, message: `Unsupported MCP method '${method}'.` }
      });
      return;
    }

    const toolName = String(params.name || '').trim();
    const args = (params.arguments || {}) as Record<string, unknown>;

    const gate = enforceBifrost(
      res,
      `Gitea MCP tools/call -> ${toolName}`,
      JSON.stringify(args).slice(0, 4000),
      'GITEA_MCP_SERVER'
    );
    if (!gate.ok) return;

    const respondTool = (payload: unknown, isError = false) => {
      res.json({
        jsonrpc: '2.0',
        id: rpcId,
        result: {
          isError,
          receiptId: gate.receiptId,
          content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }]
        }
      });
    };

    if (toolName === 'list_repos') {
      const limit = Math.max(1, Math.min(50, Number(args.limit) || 20));
      const r = await callGiteaApi(`/user/repos?limit=${limit}`);
      respondTool(r.ok ? r.data : { error: r.error }, !r.ok);
      return;
    }

    const owner = String(args.owner || '').trim();
    const repo = String(args.repo || '').trim();
    if (!isValidRepoSegment(owner) || !isValidRepoSegment(repo)) {
      respondTool({ error: 'Valid owner and repo arguments are required.' }, true);
      return;
    }

    if (toolName === 'list_issues') {
      const state = ['open', 'closed', 'all'].includes(String(args.state || 'open')) ? String(args.state || 'open') : 'open';
      const r = await callGiteaApi(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues?state=${state}&type=issues&limit=25`);
      respondTool(r.ok ? r.data : { error: r.error }, !r.ok);
      return;
    }

    if (toolName === 'list_pulls') {
      const state = ['open', 'closed', 'all'].includes(String(args.state || 'open')) ? String(args.state || 'open') : 'open';
      const r = await callGiteaApi(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls?state=${state}&limit=25`);
      respondTool(r.ok ? r.data : { error: r.error }, !r.ok);
      return;
    }

    if (toolName === 'read_file') {
      const safePath = sanitizeFilePath(String(args.path || ''));
      const ref = String(args.ref || '').trim();
      if (!safePath || (ref && !isValidBranchName(ref))) {
        respondTool({ error: 'Valid file path and optional Git ref are required.' }, true);
        return;
      }
      const encodedPath = safePath.split('/').map(encodeURIComponent).join('/');
      const r = await callGiteaApi<Record<string, unknown>>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`
      );
      if (!r.ok) {
        respondTool({ error: r.error }, true);
        return;
      }
      const rawContent = typeof r.data?.content === 'string' ? r.data.content : '';
      const decoded =
        r.data?.encoding === 'base64' && rawContent
          ? Buffer.from(rawContent.replace(/\s+/g, ''), 'base64').toString('utf8').slice(0, 16000)
          : rawContent.slice(0, 16000);
      respondTool({ path: safePath, sha: r.data?.sha, content: decoded });
      return;
    }

    if (toolName === 'create_branch') {
      const branchName = String(args.branchName || '').trim();
      const baseBranch = String(args.baseBranch || 'main').trim();
      if (!isValidBranchName(branchName) || !isValidBranchName(baseBranch)) {
        respondTool({ error: 'Invalid branchName or baseBranch.' }, true);
        return;
      }
      if (isProtectedBranch(branchName)) {
        respondTool({ error: `Branch protection blocked targeting '${branchName}'.` }, true);
        return;
      }
      const r = await callGiteaApi(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches`, {
        method: 'POST',
        body: { new_branch_name: branchName, old_branch_name: baseBranch }
      });
      respondTool(r.ok ? r.data : { error: r.error }, !r.ok);
      return;
    }

    if (toolName === 'open_pull_request') {
      const title = String(args.title || '').trim().slice(0, 200);
      const body = String(args.body || '').trim().slice(0, 6000);
      const head = String(args.head || '').trim();
      const base = String(args.base || 'main').trim();
      if (!title || !isValidBranchName(head) || !isValidBranchName(base) || isProtectedBranch(head)) {
        respondTool({ error: 'Valid title, non-protected head branch, and base branch are required.' }, true);
        return;
      }
      const r = await callGiteaApi(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`, {
        method: 'POST',
        body: { title, body, head, base }
      });
      respondTool(r.ok ? r.data : { error: r.error }, !r.ok);
      return;
    }

    if (toolName === 'request_mirror_or_merge') {
      const action = String(args.action || 'github_push_mirror');
      const targetRef = String(args.targetRef || 'main').slice(0, 120);
      const reason = String(args.reason || 'MCP agent HITL request').slice(0, 200);
      if (!['merge_main', 'github_push_mirror'].includes(action)) {
        respondTool({ error: "action must be 'merge_main' or 'github_push_mirror'." }, true);
        return;
      }
      const proposal = deps.proposeShadowEffect({
        mission: `Gitea MCP R5 Governance (${owner}/${repo})`,
        knightId: 'sir_codex',
        intent: `${action} on ${targetRef}: ${reason}`,
        effect: action === 'merge_main' ? 'git.protected.merge' : 'git.mirror.github_push',
        target: `gitea://${owner}/${repo}#${targetRef}`,
        risk: 'R5'
      });
      respondTool({ status: 'pending_hitl_approval', proposal });
      return;
    }

    respondTool({ error: `Unknown Gitea MCP tool '${toolName}'.` }, true);
  });

  // Signed Gitea Webhook Receiver (HMAC-SHA256 verified against GITEA_WEBHOOK_SECRET)
  router.post('/api/git/webhook', (req: Request, res: Response) => {
    const cfg = getGiteaConfig();
    if (!cfg.webhookSecret) {
      res.status(503).json({
        ok: false,
        error: 'GITEA_WEBHOOK_SECRET is not configured on the server; unsigned webhooks are rejected fail-closed.'
      });
      return;
    }

    const signatureHeader = String(req.headers['x-gitea-signature'] || '').trim();
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    const payloadBuf = rawBody && rawBody.length > 0 ? rawBody : Buffer.from(JSON.stringify(req.body || {}), 'utf8');
    const expectedHex = crypto.createHmac('sha256', cfg.webhookSecret).update(payloadBuf).digest('hex');

    const sigBuf = Buffer.from(signatureHeader, 'utf8');
    const expBuf = Buffer.from(expectedHex, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(401).json({ ok: false, error: 'Invalid X-Gitea-Signature HMAC digest.' });
      return;
    }

    const eventType = String(req.headers['x-gitea-event'] || 'push').trim().slice(0, 48);
    const repoName = String(req.body?.repository?.full_name || 'unknown/repo').slice(0, 120);
    const actor = String(req.body?.sender?.login || req.body?.pusher?.login || 'gitea-bot').slice(0, 64);

    let summary = `${eventType} on ${repoName}`;
    if (eventType === 'push') {
      const ref = String(req.body?.ref || '').replace('refs/heads/', '');
      const count = Array.isArray(req.body?.commits) ? req.body.commits.length : 0;
      summary = `Push to ${repoName}:${ref} (${count} commit${count === 1 ? '' : 's'})`;
    } else if (eventType === 'issues') {
      summary = `Issue #${req.body?.issue?.number || '?'} ${req.body?.action || 'updated'}: ${String(req.body?.issue?.title || '').slice(0, 90)}`;
    } else if (eventType === 'pull_request') {
      summary = `PR #${req.body?.pull_request?.number || '?'} ${req.body?.action || 'updated'}: ${String(req.body?.pull_request?.title || '').slice(0, 90)}`;
    }

    const record: GiteaWebhookEventRecord = {
      id: `gw_${crypto.randomBytes(4).toString('hex')}`,
      eventType,
      repo: repoName,
      actor,
      summary,
      verified: true,
      receivedAt: new Date().toISOString()
    };
    webhookEvents.unshift(record);
    if (webhookEvents.length > 24) webhookEvents.pop();

    deps.appendProvenance('GITEA_WEBHOOK', `[HMAC OK] ${summary} by @${actor}`, 'sovereign', 'PROVED');
    deps.emitGodotEvent?.('world:pulse', 'gitea-webhook', { eventType, repo: repoName, actor, summary });
    deps.broadcast();

    res.json({ ok: true, event: record });
  });

  return router;
}
