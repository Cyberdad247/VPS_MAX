import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  FileCode2,
  GitBranch,
  GitPullRequest,
  Lock,
  MessageSquarePlus,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Terminal
} from 'lucide-react';
import { useCamelotRuntime } from '../../runtime/CamelotRuntimeContext';
import { audioEngine } from '../../utils/audioEngine';

interface GiteaMcpTool {
  name: string;
  riskRing: string;
  description: string;
}

interface GiteaWebhookRecord {
  id: string;
  eventType: string;
  repo: string;
  actor: string;
  summary: string;
  verified: boolean;
  receivedAt: string;
}

interface GiteaStatusResponse {
  ok: boolean;
  configured: boolean;
  host: string;
  defaultOwner: string | null;
  webhookConfigured: boolean;
  reachable: boolean | null;
  version: string | null;
  botUser: string | null;
  latencyMs: number;
  detail: string;
  envKeys: string[];
  policy: {
    readRing: string;
    writeRing: string;
    hitlRing: string;
    protectedBranches: string[];
  };
  mcpEndpoint: string;
  mcpTools: GiteaMcpTool[];
  recentWebhooks: GiteaWebhookRecord[];
  checkedAt: string;
}

interface GiteaRepo {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  description: string;
  private: boolean;
  defaultBranch: string;
  openIssues: number;
  openPrs: number;
  mirror: boolean;
  updatedAt: string;
}

interface GiteaIssue {
  id: number;
  number: number;
  title: string;
  body: string;
  state: string;
  author: string;
  labels: string[];
  updatedAt: string;
}

interface GiteaPull {
  id: number;
  number: number;
  title: string;
  body: string;
  state: string;
  head: string;
  base: string;
  mergeable: boolean;
  author: string;
  updatedAt: string;
}

interface GiteaBranch {
  name: string;
  protected: boolean;
  commitId: string;
}

export interface GitForgePanelProps {
  onSendContextToThrone?: (summary: string) => void;
  onTriggerReward?: (label: string, xpDelta: number) => void;
}

const BARE_METAL_GITEA_SNIPPET = `# 1. Install native bare-metal Gitea Go binary on VPS (162.35.107.134 — zero Docker)
sudo useradd -r -m -d /var/lib/gitea -s /bin/bash gitea || true
sudo mkdir -p /etc/gitea /var/lib/gitea/{custom,data,log}
sudo chown -R gitea:gitea /var/lib/gitea && sudo chmod 750 /var/lib/gitea
sudo chown root:gitea /etc/gitea && sudo chmod 770 /etc/gitea

curl -fsSL -o /tmp/gitea https://dl.gitea.com/gitea/1.23.6/gitea-1.23.6-linux-amd64
sudo install -m 755 /tmp/gitea /usr/local/bin/gitea

# 2. Reuse host PostgreSQL 16 (camelot role)
sudo -u postgres createdb -O camelot camelot_gitea || true

# 3. Bare-metal systemd unit bounded by cgroups v2 (512 MB hard cap)
sudo tee /etc/systemd/system/camelot-gitea.service << 'EOF'
[Unit]
Description=Camelot-OS Native Gitea Git Forge
After=network.target postgresql.service

[Service]
Type=simple
User=gitea
Group=gitea
WorkingDirectory=/var/lib/gitea
ExecStart=/usr/local/bin/gitea web --config /etc/gitea/app.ini
Restart=always
Slice=camelot-control.slice
MemoryMax=512M
Environment=USER=gitea HOME=/var/lib/gitea GITEA_WORK_DIR=/var/lib/gitea

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload && sudo systemctl enable --now camelot-gitea

# 4. Automatic HTTPS via Caddy reverse proxy (/etc/caddy/Caddyfile)
# git.yourdomain.com {
#   reverse_proxy 127.0.0.1:3030
# }
# Then create 'sir-codex-bot' (protected 'main') and add GITEA_* keys in Server Secrets.`;

export const GitForgePanel: React.FC<GitForgePanelProps> = ({
  onSendContextToThrone,
  onTriggerReward
}) => {
  const runtime = useCamelotRuntime();
  const bifrostSealed = Boolean(runtime.controlPlane?.bifrost.sealed);

  const [status, setStatus] = useState<GiteaStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [probing, setProbing] = useState(false);

  const [repos, setRepos] = useState<GiteaRepo[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [selectedRepo, setSelectedRepo] = useState<GiteaRepo | null>(null);

  const [subView, setSubView] = useState<'issues' | 'pulls' | 'actions' | 'hitl' | 'webhooks'>('issues');
  const [issues, setIssues] = useState<GiteaIssue[]>([]);
  const [pulls, setPulls] = useState<GiteaPull[]>([]);
  const [branches, setBranches] = useState<GiteaBranch[]>([]);
  const [loadingRepoDetail, setLoadingRepoDetail] = useState(false);

  const [branchName, setBranchName] = useState('feat/sir-codex-patch');
  const [baseBranch, setBaseBranch] = useState('main');
  const [prTitle, setPrTitle] = useState('');
  const [prBody, setPrBody] = useState('');
  const [issueTitle, setIssueTitle] = useState('');
  const [issueBody, setIssueBody] = useState('');

  const [hitlOwner, setHitlOwner] = useState('camelot');
  const [hitlRepo, setHitlRepo] = useState('world-tree');
  const [hitlAction, setHitlAction] = useState<'github_push_mirror' | 'merge_main'>('github_push_mirror');
  const [hitlRef, setHitlRef] = useState('main');
  const [hitlReason, setHitlReason] = useState('Verified release mirror to GitHub after Z3 & Bifrost audit');

  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [mcpProbeOutput, setMcpProbeOutput] = useState<string | null>(null);
  const [copiedBootstrap, setCopiedBootstrap] = useState(false);

  const loadStatus = useCallback(async (probe = false) => {
    if (probe) setProbing(true);
    else setLoadingStatus(true);
    try {
      const resp = await fetch(`/api/git/status${probe ? '?probe=1' : ''}`, { cache: 'no-store' });
      const data = (await resp.json()) as GiteaStatusResponse;
      if (data.ok) {
        setStatus(data);
        if (data.defaultOwner) setHitlOwner(data.defaultOwner);
      }
    } catch {
      setFeedback({ ok: false, text: 'Unable to reach /api/git/status on the Camelot server.' });
    } finally {
      setLoadingStatus(false);
      setProbing(false);
    }
  }, []);

  const loadRepos = useCallback(async () => {
    setLoadingRepos(true);
    try {
      const resp = await fetch('/api/git/repos', { cache: 'no-store' });
      const data = await resp.json();
      if (resp.ok && data.ok && Array.isArray(data.repos)) {
        setRepos(data.repos);
        if (data.repos.length > 0 && !selectedRepo) {
          setSelectedRepo(data.repos[0]);
          setHitlOwner(data.repos[0].owner);
          setHitlRepo(data.repos[0].name);
          setBaseBranch(data.repos[0].defaultBranch || 'main');
        }
      } else if (resp.status === 403) {
        setFeedback({ ok: false, text: data.error || 'Bifrost 5-Gate policy blocked repository query.' });
      }
    } finally {
      setLoadingRepos(false);
    }
  }, [selectedRepo]);

  const loadRepoDetails = useCallback(async (repo: GiteaRepo) => {
    setLoadingRepoDetail(true);
    setFeedback(null);
    try {
      const encOwner = encodeURIComponent(repo.owner);
      const encRepo = encodeURIComponent(repo.name);
      const [issRes, prRes, brRes] = await Promise.all([
        fetch(`/api/git/repos/${encOwner}/${encRepo}/issues?state=open`, { cache: 'no-store' }),
        fetch(`/api/git/repos/${encOwner}/${encRepo}/pulls?state=open`, { cache: 'no-store' }),
        fetch(`/api/git/repos/${encOwner}/${encRepo}/branches`, { cache: 'no-store' })
      ]);
      const [issJson, prJson, brJson] = await Promise.all([
        issRes.json().catch(() => ({})),
        prRes.json().catch(() => ({})),
        brRes.json().catch(() => ({}))
      ]);
      if (issJson.ok) setIssues(issJson.issues || []);
      if (prJson.ok) setPulls(prJson.pulls || []);
      if (brJson.ok) setBranches(brJson.branches || []);
      if (issRes.status === 403 || prRes.status === 403) {
        setFeedback({ ok: false, text: issJson.error || prJson.error || 'Bifrost gate blocked repo inspection.' });
      }
    } finally {
      setLoadingRepoDetail(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus(false);
  }, [loadStatus]);

  useEffect(() => {
    if (status?.configured && !bifrostSealed) {
      void loadRepos();
    }
  }, [status?.configured, bifrostSealed, loadRepos]);

  useEffect(() => {
    if (selectedRepo && status?.configured) {
      setHitlOwner(selectedRepo.owner);
      setHitlRepo(selectedRepo.name);
      setBaseBranch(selectedRepo.defaultBranch || 'main');
      void loadRepoDetails(selectedRepo);
    }
  }, [selectedRepo, status?.configured, loadRepoDetails]);

  const handleTestMcpList = async () => {
    audioEngine.playClick();
    setActionBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/git/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
      });
      const data = await resp.json();
      const count = data?.result?.tools?.length ?? 0;
      setMcpProbeOutput(`MCP JSON-RPC 2.0 ready · ${count} tools registered at /api/git/mcp`);
      onTriggerReward?.('Verified Gitea MCP tool manifest', 20);
    } catch {
      setFeedback({ ok: false, text: 'Failed to reach /api/git/mcp.' });
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRepo) return;
    setActionBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch(
        `/api/git/repos/${encodeURIComponent(selectedRepo.owner)}/${encodeURIComponent(selectedRepo.name)}/branches`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ branchName: branchName.trim(), baseBranch: baseBranch.trim() || 'main' })
        }
      );
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        setFeedback({ ok: false, text: data.error || 'Branch creation blocked.' });
        return;
      }
      setFeedback({ ok: true, text: `Branch '${branchName}' created (receipt ${data.receiptId}).` });
      onTriggerReward?.(`Created Gitea branch ${branchName}`, 30);
      await loadRepoDetails(selectedRepo);
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRepo || !issueTitle.trim()) return;
    setActionBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch(
        `/api/git/repos/${encodeURIComponent(selectedRepo.owner)}/${encodeURIComponent(selectedRepo.name)}/issues`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: issueTitle.trim(), body: issueBody.trim() })
        }
      );
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        setFeedback({ ok: false, text: data.error || 'Issue creation blocked.' });
        return;
      }
      setIssueTitle('');
      setIssueBody('');
      setFeedback({ ok: true, text: `Issue opened in ${selectedRepo.fullName} (receipt ${data.receiptId}).` });
      onTriggerReward?.('Opened Gitea issue via Bifrost', 25);
      await loadRepoDetails(selectedRepo);
    } finally {
      setActionBusy(false);
    }
  };

  const handleOpenPr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRepo || !prTitle.trim() || !branchName.trim()) return;
    setActionBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch(
        `/api/git/repos/${encodeURIComponent(selectedRepo.owner)}/${encodeURIComponent(selectedRepo.name)}/pulls`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: prTitle.trim(),
            body: prBody.trim(),
            head: branchName.trim(),
            base: baseBranch.trim() || 'main'
          })
        }
      );
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        setFeedback({ ok: false, text: data.error || 'Pull request blocked.' });
        return;
      }
      setPrTitle('');
      setPrBody('');
      setFeedback({ ok: true, text: `Pull request opened (${branchName} -> ${baseBranch}) · receipt ${data.receiptId}.` });
      onTriggerReward?.('Opened Gitea pull request', 40);
      await loadRepoDetails(selectedRepo);
    } finally {
      setActionBusy(false);
    }
  };

  const handleQueueHitl = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch(
        `/api/git/repos/${encodeURIComponent(hitlOwner.trim())}/${encodeURIComponent(hitlRepo.trim())}/hitl-proposal`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: hitlAction,
            targetRef: hitlRef.trim() || 'main',
            reason: hitlReason.trim()
          })
        }
      );
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        setFeedback({ ok: false, text: data.error || 'HITL proposal rejected by Bifrost.' });
        return;
      }
      setFeedback({
        ok: true,
        text: `Shadow Subspace R5 proposal queued (${data.proposal?.effect?.effect_id}) · manifest ${String(
          data.proposal?.effect?.manifest_hash || ''
        ).slice(0, 14)}. Approve or deny inside Shadow Subspace.`
      });
      onTriggerReward?.('Queued R5 Git Forge HITL proposal', 35);
    } finally {
      setActionBusy(false);
    }
  };

  const handleCopySnippet = () => {
    void navigator.clipboard.writeText(BARE_METAL_GITEA_SNIPPET);
    setCopiedBootstrap(true);
    setTimeout(() => setCopiedBootstrap(false), 2000);
  };

  return (
    <div className="space-y-6 font-mono text-xs text-slate-200">
      {/* Top Summary Strip */}
      <div className="border border-cyan-500/25 bg-[#030b11] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
            <span className="text-cyan-300">Self-Hosted Git Forge</span>
            <span aria-hidden="true">·</span>
            <span>Gitea REST &amp; MCP Bridge</span>
            <span aria-hidden="true">·</span>
            <span className={bifrostSealed ? 'text-rose-400' : 'text-emerald-300'}>
              {bifrostSealed ? 'Bifrost Sealed (Fail-Closed)' : 'Heimdall 5-Gate Guarded'}
            </span>
          </div>
          <h3 className="font-heraldic text-2xl text-[#f2dfb9] leading-tight">
            Sovereign Gitea &amp; Agent MCP Bridge
          </h3>
          <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
            {loadingStatus
              ? 'Checking server-side Gitea configuration...'
              : status?.detail || 'Server-side proxy for self-hosted Gitea repositories, issues, branches, and PRs.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={probing}
            onClick={() => {
              audioEngine.playClick();
              void loadStatus(true);
            }}
            className="px-3.5 py-2 min-h-[38px] border border-cyan-500/40 bg-[#04121a] hover:border-cyan-300 text-cyan-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${probing ? 'animate-spin' : ''}`} />
            <span>{probing ? 'Probing...' : 'Probe Gitea'}</span>
          </button>
          <button
            type="button"
            disabled={actionBusy}
            onClick={() => void handleTestMcpList()}
            className="px-3.5 py-2 min-h-[38px] border border-amber-400/50 bg-[#141006] hover:border-amber-300 text-amber-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Verify MCP Tools</span>
          </button>
        </div>
      </div>

      {/* Key Operational Metrics Row (Unboxed, Tabular) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 border-y border-slate-800/90 py-3.5 px-1 tabular-nums">
        <div>
          <div className="text-[11px] text-slate-500">Gitea Host</div>
          <div className="text-sm text-white mt-0.5 truncate">{status?.host || 'unconfigured'}</div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500">Bot Identity</div>
          <div className="text-sm text-cyan-200 mt-0.5 truncate">
            {status?.botUser ? `@${status.botUser}` : status?.configured ? 'Configured (Probe to verify)' : 'Not Linked'}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500">Webhook HMAC-SHA256</div>
          <div className={`text-sm mt-0.5 ${status?.webhookConfigured ? 'text-emerald-300' : 'text-amber-300'}`}>
            {status?.webhookConfigured ? 'Secret Active' : 'Rejecting Unsigned'}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500">Protected Branches</div>
          <div className="text-sm text-slate-200 mt-0.5 truncate">main · master · release/*</div>
        </div>
      </div>

      {mcpProbeOutput && (
        <div className="px-3.5 py-2 border border-emerald-700/60 bg-emerald-950/30 text-emerald-200 text-xs">
          {mcpProbeOutput}
        </div>
      )}

      {feedback && (
        <div
          className={`px-3.5 py-2.5 border text-xs flex items-center gap-2 ${
            feedback.ok
              ? 'border-emerald-700/60 bg-emerald-950/35 text-emerald-200'
              : 'border-rose-700/70 bg-rose-950/45 text-rose-200'
          }`}
        >
          {feedback.ok ? <ShieldCheck className="w-4 h-4 shrink-0" /> : <ShieldAlert className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Repositories + MCP Tool Registry */}
        <div className="lg:col-span-5 space-y-6">
          {/* Repositories or Setup Guide */}
          <div className="border border-slate-800 bg-[#040a11]">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <span className="text-white font-semibold">Self-Hosted Repositories</span>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {status?.configured ? `${repos.length} loaded` : 'Server Secrets required'}
              </span>
            </div>

            {status?.configured ? (
              <div className="divide-y divide-slate-800/80 max-h-[320px] overflow-y-auto">
                {loadingRepos ? (
                  <div className="p-4 text-slate-400">Loading repositories through Bifrost...</div>
                ) : repos.length === 0 ? (
                  <div className="p-4 text-slate-400">
                    No repositories returned yet. Verify bot token scope or click Probe Gitea.
                  </div>
                ) : (
                  repos.map((repo) => {
                    const active = selectedRepo?.fullName === repo.fullName;
                    return (
                      <button
                        key={repo.id}
                        type="button"
                        onClick={() => {
                          audioEngine.playClick();
                          setSelectedRepo(repo);
                        }}
                        className={`w-full px-4 py-3 text-left transition-colors cursor-pointer ${
                          active ? 'bg-cyan-500/12 text-white' : 'hover:bg-slate-900/70 text-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-cyan-200 truncate">{repo.fullName}</span>
                          <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                            {repo.private ? 'Private' : 'Public'} · {repo.defaultBranch}
                          </span>
                        </div>
                        {repo.description && (
                          <p className="text-[11px] text-slate-400 mt-1 line-clamp-1">{repo.description}</p>
                        )}
                        <div className="text-[10px] text-slate-500 mt-1 tabular-nums">
                          {repo.openIssues} issues · {repo.openPrs} PRs{repo.mirror ? ' · Mirror' : ''}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="p-4 space-y-3">
                <p className="text-xs text-slate-300 leading-relaxed">
                  Credentials never enter the browser. Add these keys in{' '}
                  <span className="text-amber-300">Settings → Secrets</span> on the server to connect your VPS Gitea
                  instance:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-cyan-200">
                  {(status?.envKeys || ['GITEA_BASE_URL', 'GITEA_BOT_TOKEN', 'GITEA_DEFAULT_OWNER', 'GITEA_WEBHOOK_SECRET']).map(
                    (key) => (
                      <code key={key} className="px-2 py-1 bg-[#02060b] border border-slate-800 truncate">
                        {key}
                      </code>
                    )
                  )}
                </div>

                <div className="pt-2 border-t border-slate-800/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-amber-300">Bare-Metal Gitea Binary + systemd (512 MB cap) + Caddy HTTPS</span>
                    <button
                      type="button"
                      onClick={handleCopySnippet}
                      className="px-2.5 py-1 border border-slate-700 hover:border-cyan-400 text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedBootstrap ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedBootstrap ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <pre className="p-3 bg-[#02060b] border border-slate-800 text-[10px] text-slate-300 overflow-x-auto max-h-56 leading-relaxed">
                    {BARE_METAL_GITEA_SNIPPET}
                  </pre>
                </div>
              </div>
            )}
          </div>

          {/* Gitea MCP Tool Manifest */}
          <div className="border border-slate-800 bg-[#040a11]">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <span className="text-white font-semibold">Gitea MCP Tools</span>
              <code className="text-[10px] text-cyan-300">/api/git/mcp</code>
            </div>
            <div className="divide-y divide-slate-800/80">
              {(status?.mcpTools || []).map((tool) => (
                <div key={tool.name} className="px-4 py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-cyan-200 font-medium">{tool.name}</div>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{tool.description}</p>
                  </div>
                  <span
                    className={`text-[10px] font-semibold shrink-0 tabular-nums ${
                      tool.riskRing === 'R5'
                        ? 'text-rose-300'
                        : tool.riskRing === 'R4' || tool.riskRing === 'R3'
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                    }`}
                  >
                    {tool.riskRing}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Repo Operations, Branch/PR Composer, R5 HITL Governance, Webhooks */}
        <div className="lg:col-span-7 border border-slate-800 bg-[#040a11]">
          <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1">
              {[
                { id: 'issues' as const, label: 'Issues', icon: FileCode2 },
                { id: 'pulls' as const, label: 'Pull Requests', icon: GitPullRequest },
                { id: 'actions' as const, label: 'Branches & PRs', icon: GitBranch },
                { id: 'hitl' as const, label: 'R5 HITL Mirror', icon: Lock },
                { id: 'webhooks' as const, label: 'Webhooks', icon: Activity }
              ].map((t) => {
                const Icon = t.icon;
                const active = subView === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      setSubView(t.id);
                    }}
                    className={`px-3 py-1.5 min-h-[34px] text-[11px] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? 'bg-cyan-400 text-[#02080d] font-semibold'
                        : 'text-slate-300 hover:text-white bg-[#071019]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {selectedRepo && (
              <span className="text-[11px] text-amber-300 truncate">{selectedRepo.fullName}</span>
            )}
          </div>

          <div className="p-4 space-y-4">
            {/* Issues Tab */}
            {subView === 'issues' && (
              <div className="space-y-4">
                {!selectedRepo ? (
                  <div className="p-4 border border-slate-800 bg-[#02060b] text-slate-400 space-y-2">
                    <div className="text-slate-200 font-medium">No active Gitea repository selected</div>
                    <p className="text-[11px] leading-relaxed">
                      Once <code className="text-cyan-300">GITEA_BASE_URL</code> and{' '}
                      <code className="text-cyan-300">GITEA_BOT_TOKEN</code> are set in server Secrets, open issues appear
                      here and can be dispatched directly to Sir Codex in the Throne Room.
                    </p>
                  </div>
                ) : loadingRepoDetail ? (
                  <div className="text-slate-400">Loading repository issues...</div>
                ) : issues.length === 0 ? (
                  <div className="p-4 border border-slate-800 bg-[#02060b] text-slate-400">
                    No open issues in {selectedRepo.fullName}. Create one below.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800 border border-slate-800">
                    {issues.map((issue) => (
                      <div key={issue.id} className="p-3 bg-[#02060b] flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="text-white font-medium">
                            <span className="text-cyan-300 tabular-nums mr-1.5">#{issue.number}</span>
                            {issue.title}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            @{issue.author} · {issue.state}
                            {issue.labels.length > 0 ? ` · ${issue.labels.join(', ')}` : ''}
                          </div>
                          {issue.body && (
                            <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">{issue.body}</p>
                          )}
                        </div>
                        {onSendContextToThrone && (
                          <button
                            type="button"
                            onClick={() =>
                              onSendContextToThrone(
                                `Triage Gitea issue #${issue.number} in ${selectedRepo.fullName}: "${issue.title}"\n\nDetails:\n${issue.body || 'No description provided.'}\n\nPropose a safe feature branch name and implementation plan.`
                              )
                            }
                            className="px-3 py-1.5 min-h-[32px] border border-amber-400/50 bg-[#141006] hover:border-amber-300 text-amber-200 text-[11px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <MessageSquarePlus className="w-3.5 h-3.5" />
                            <span>Send to Throne</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {selectedRepo && (
                  <form onSubmit={(e) => void handleCreateIssue(e)} className="pt-3 border-t border-slate-800 space-y-2.5">
                    <div className="text-slate-200 font-semibold">Open New Issue (R3 · Payload Screened)</div>
                    <input
                      type="text"
                      value={issueTitle}
                      onChange={(e) => setIssueTitle(e.target.value)}
                      placeholder="Issue title..."
                      className="w-full px-3 py-2 bg-[#02060b] border border-slate-700 text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                    <textarea
                      rows={2}
                      value={issueBody}
                      onChange={(e) => setIssueBody(e.target.value)}
                      placeholder="Issue specification or reproduction steps..."
                      className="w-full px-3 py-2 bg-[#02060b] border border-slate-700 text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      disabled={actionBusy || !issueTitle.trim()}
                      className="px-4 py-2 min-h-[36px] bg-cyan-400 hover:bg-cyan-300 disabled:opacity-45 text-[#02080d] font-semibold cursor-pointer"
                    >
                      Create Gitea Issue
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Pull Requests Tab */}
            {subView === 'pulls' && (
              <div className="space-y-3">
                {!selectedRepo ? (
                  <div className="p-4 border border-slate-800 bg-[#02060b] text-slate-400">
                    Connect Gitea via server Secrets to inspect pull requests and branch diffs.
                  </div>
                ) : pulls.length === 0 ? (
                  <div className="p-4 border border-slate-800 bg-[#02060b] text-slate-400">
                    No open pull requests in {selectedRepo.fullName}.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800 border border-slate-800">
                    {pulls.map((pr) => (
                      <div key={pr.id} className="p-3 bg-[#02060b] flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="text-white font-medium">
                            <span className="text-emerald-300 tabular-nums mr-1.5">PR #{pr.number}</span>
                            {pr.title}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {pr.head} → {pr.base} · @{pr.author} · {pr.mergeable ? 'Mergeable' : 'Check conflicts'}
                          </div>
                        </div>
                        {onSendContextToThrone && (
                          <button
                            type="button"
                            onClick={() =>
                              onSendContextToThrone(
                                `Review Gitea PR #${pr.number} in ${selectedRepo.fullName} (${pr.head} -> ${pr.base}): "${pr.title}". Audit for security invariants and regression risks before R5 merge approval.`
                              )
                            }
                            className="px-3 py-1.5 min-h-[32px] border border-cyan-400/50 bg-[#04121a] hover:border-cyan-300 text-cyan-200 text-[11px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <MessageSquarePlus className="w-3.5 h-3.5" />
                            <span>Review in Throne</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Branches & PR Composer Tab */}
            {subView === 'actions' && (
              <div className="space-y-5">
                {branches.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-slate-400">Active Branches ({branches.length})</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {branches.map((b) => (
                        <div key={b.name} className="px-3 py-2 border border-slate-800 bg-[#02060b] flex items-center justify-between gap-2">
                          <span className="text-cyan-200 truncate">{b.name}</span>
                          <span className={`text-[10px] tabular-nums shrink-0 ${b.protected ? 'text-rose-300' : 'text-slate-400'}`}>
                            {b.protected ? 'Protected' : b.commitId || 'feature'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <form onSubmit={(e) => void handleCreateBranch(e)} className="space-y-2.5">
                  <div className="text-white font-semibold">Create Feature Branch (R3 · Main Protected)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      placeholder="feat/sir-codex-task"
                      className="px-3 py-2 bg-[#02060b] border border-slate-700 text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                    <input
                      type="text"
                      value={baseBranch}
                      onChange={(e) => setBaseBranch(e.target.value)}
                      placeholder="Base branch (main)"
                      className="px-3 py-2 bg-[#02060b] border border-slate-700 text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={actionBusy || !selectedRepo}
                    className="px-4 py-2 min-h-[36px] border border-cyan-400/60 bg-[#04121a] hover:border-cyan-300 disabled:opacity-45 text-cyan-200 font-semibold cursor-pointer"
                  >
                    Create Branch
                  </button>
                </form>

                <form onSubmit={(e) => void handleOpenPr(e)} className="pt-4 border-t border-slate-800 space-y-2.5">
                  <div className="text-white font-semibold">Open Pull Request (R4 · Payload Credential Scan)</div>
                  <input
                    type="text"
                    value={prTitle}
                    onChange={(e) => setPrTitle(e.target.value)}
                    placeholder="Pull request title..."
                    className="w-full px-3 py-2 bg-[#02060b] border border-slate-700 text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                  <textarea
                    rows={2}
                    value={prBody}
                    onChange={(e) => setPrBody(e.target.value)}
                    placeholder="Summary of changes (screened by Bifrost Payload gate)..."
                    className="w-full px-3 py-2 bg-[#02060b] border border-slate-700 text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    disabled={actionBusy || !selectedRepo || !prTitle.trim()}
                    className="px-4 py-2 min-h-[36px] bg-[#f2bd62] hover:bg-[#f7cd81] disabled:opacity-45 text-[#02080d] font-semibold cursor-pointer"
                  >
                    Open Pull Request ({branchName || 'head'} → {baseBranch || 'main'})
                  </button>
                </form>
              </div>
            )}

            {/* R5 HITL Governance Tab */}
            {subView === 'hitl' && (
              <form onSubmit={(e) => void handleQueueHitl(e)} className="space-y-3">
                <div className="space-y-1">
                  <div className="text-white font-semibold">R5+ Shadow Subspace HITL Governance</div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Autonomous agents can never merge directly into protected branches or push-mirror private code to
                    GitHub. Submit a signed R5 proposal below to require explicit operator sign-off in Shadow Subspace.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={hitlOwner}
                    onChange={(e) => setHitlOwner(e.target.value)}
                    placeholder="Owner (e.g. camelot)"
                    aria-label="Repository owner"
                    className="px-3 py-2 bg-[#02060b] border border-slate-700 text-slate-100 focus:outline-none focus:border-amber-400"
                  />
                  <input
                    type="text"
                    value={hitlRepo}
                    onChange={(e) => setHitlRepo(e.target.value)}
                    placeholder="Repository name"
                    aria-label="Repository name"
                    className="px-3 py-2 bg-[#02060b] border border-slate-700 text-slate-100 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={hitlAction}
                    onChange={(e) => setHitlAction(e.target.value as 'github_push_mirror' | 'merge_main')}
                    aria-label="R5 governance action"
                    className="px-3 py-2 bg-[#02060b] border border-slate-700 text-slate-100 focus:outline-none focus:border-amber-400"
                  >
                    <option value="github_push_mirror">GitHub Push-Mirror Sync (R5)</option>
                    <option value="merge_main">Merge Approved PR to main (R5)</option>
                  </select>
                  <input
                    type="text"
                    value={hitlRef}
                    onChange={(e) => setHitlRef(e.target.value)}
                    placeholder="Target branch or PR ref"
                    aria-label="Target ref"
                    className="px-3 py-2 bg-[#02060b] border border-slate-700 text-slate-100 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <input
                  type="text"
                  value={hitlReason}
                  onChange={(e) => setHitlReason(e.target.value)}
                  placeholder="Justification recorded in Ed25519 manifest..."
                  aria-label="Governance justification"
                  className="w-full px-3 py-2 bg-[#02060b] border border-slate-700 text-slate-100 focus:outline-none focus:border-amber-400"
                />

                <button
                  type="submit"
                  disabled={actionBusy || !hitlOwner.trim() || !hitlRepo.trim()}
                  className="px-4 py-2 min-h-[38px] bg-rose-950/80 hover:bg-rose-900 border border-rose-500/60 text-rose-100 font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-45"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Queue R5 Shadow Subspace Approval</span>
                </button>
              </form>
            )}

            {/* Signed Webhooks Ledger Tab */}
            {subView === 'webhooks' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>
                    Endpoint: <code className="text-cyan-300">POST /api/git/webhook</code> (HMAC-SHA256{' '}
                    <code className="text-slate-300">X-Gitea-Signature</code>)
                  </span>
                  <span className={status?.webhookConfigured ? 'text-emerald-300' : 'text-amber-300'}>
                    {status?.webhookConfigured ? 'Signature verification active' : 'Set GITEA_WEBHOOK_SECRET'}
                  </span>
                </div>

                {(status?.recentWebhooks || []).length === 0 ? (
                  <div className="p-4 border border-slate-800 bg-[#02060b] text-slate-400 space-y-1.5">
                    <div className="text-slate-200 flex items-center gap-2">
                      <Server className="w-3.5 h-3.5 text-cyan-300" />
                      <span>No verified Gitea webhooks received yet</span>
                    </div>
                    <p className="text-[11px] leading-relaxed">
                      Point your Gitea repository webhook to <code className="text-cyan-300">/api/git/webhook</code>{' '}
                      with the shared <code className="text-amber-300">GITEA_WEBHOOK_SECRET</code>. Every verified push,
                      issue, and PR event streams directly into the Bifrost Provenance ledger.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800 border border-slate-800">
                    {(status?.recentWebhooks || []).map((ev) => (
                      <div key={ev.id} className="p-3 bg-[#02060b] flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-white font-medium truncate">{ev.summary}</div>
                          <div className="text-[11px] text-slate-400">
                            {ev.eventType} · {ev.repo} · @{ev.actor}
                          </div>
                        </div>
                        <span className="text-[10px] text-emerald-300 shrink-0 tabular-nums">
                          HMAC OK · {new Date(ev.receivedAt).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
