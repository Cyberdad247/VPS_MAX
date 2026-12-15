import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  ForgeStateSnapshot,
  HermesSessionRecord,
  HyperFrameEase,
  HyperFrameScene,
  NotebookArtifact,
  NotebookSource,
  NotebookSynthesisMode,
  SkillRecord
} from '../src/types/forgeTypes';

interface ForgeRouterDeps {
  appendProvenance: (
    actor: string,
    action: string,
    level?: 'sovereign' | 'success' | 'z3' | 'info' | 'warn' | 'command',
    z3Status?: 'PROVED' | 'ATTESTED' | 'PENDING'
  ) => unknown;
  broadcast: () => void;
}

const GEMINI_MODEL = 'gemini-4-hydrogen';
const ALLOWED_SKILL_CATEGORIES = new Set(['orchestration', 'knowledge', 'memory', 'motion', 'security']);
const ALLOWED_SOURCE_TYPES = new Set(['markdown', 'note', 'vfs']);
const ALLOWED_SYNTH_MODES = new Set<NotebookSynthesisMode>(['brief', 'faq', 'podcast']);
const ALLOWED_EASES = new Set<HyperFrameEase>([
  'power3.out',
  'expo.out',
  'back.out(1.4)',
  'sine.inOut',
  'none'
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add or select an API key in Settings > Secrets to enable live synthesis.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|not configured/i.test(raw)) {
    return {
      status: 503,
      message:
        'Gemini API access could not be verified. Please check or select your API key in Settings > Secrets.'
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message:
        'Gemini API quota limit reached. Please wait a moment or check your billing tier in Settings > Secrets.'
    };
  }
  return {
    status: 502,
    message: `Gemini synthesis failed: ${raw.slice(0, 240)}`
  };
}

function createInitialForgeState(): ForgeStateSnapshot {
  const now = new Date().toISOString();
  return {
    skills: [
      {
        id: 'skill-bifrost-gate-audit',
        name: 'bifrost-5gate-audit',
        description:
          'Verify fail-closed 5-Gate Bifrost crossings, Ed25519 leases, and 8GB Scarcity memory boundaries before authorizing node handoffs.',
        license: 'Apache-2.0',
        category: 'security',
        instructionsMarkdown: `# Bifrost 5-Gate Audit\n\n## Workflow\n1. Inspect active RAM allocation against the 8,192 MB Scarcity cap.\n2. Verify Heimdall gate sequence: Seal Check -> Ed25519 Lease -> Nonce Freshness -> Scope Match -> Audit Receipt.\n3. Produce a concise pass/block verdict with exact remediation steps if any gate fails.`,
        constraints: [
          'Fail closed whenever any cryptographic lease or gate status is unknown.',
          'Return concrete remediation commands rather than generic commentary.'
        ],
        scripts: [
          {
            name: 'scripts/verify-gates.mjs',
            language: 'javascript',
            summary: 'Deterministic 5-Gate invariant checker for Bifrost crossings.',
            snippet: `export function verifyFiveGates(ctx) {\n  const gates = ['seal', 'ed25519', 'nonce', 'scope', 'receipt'];\n  return gates.map((g) => ({ gate: g, pass: Boolean(ctx[g]) }));\n}`
          }
        ],
        references: [
          {
            path: 'references/heimdall-invariants.md',
            summary: 'Constitutional Axioms 1-44 and zero-trust boundary proofs.'
          }
        ],
        createdBy: 'system',
        runCount: 4,
        updatedAt: now
      },
      {
        id: 'skill-notebook-distiller',
        name: 'open-notebook-distiller',
        description:
          'Synthesize heterogeneous markdown notes, VFS refractions, and architecture specs into structured briefings or two-host podcast scripts.',
        license: 'MIT',
        category: 'knowledge',
        instructionsMarkdown: `# Open-Notebook Distiller\n\n## Workflow\n1. Read every attached source carefully and extract verifiable claims.\n2. Cross-link overlapping terms into a concise outline with concrete numbers.\n3. Format the final artifact cleanly in Markdown with clear section headings.`,
        constraints: [
          'Cite only facts present in the provided sources or user prompt.',
          'Avoid hype adjectives; keep prose crisp and verifiable.'
        ],
        scripts: [
          {
            name: 'scripts/chunk-sources.py',
            language: 'python',
            summary: 'Splits long notebook documents into 600-token overlapping windows.',
            snippet: `def chunk_markdown(text: str, size: int = 2400):\n    return [text[i:i+size] for i in range(0, len(text), size - 240)]`
          }
        ],
        references: [
          {
            path: 'references/podcast-dialogue-format.md',
            summary: 'Dual-host pacing, turn length, and technical clarity rubric.'
          }
        ],
        createdBy: 'system',
        runCount: 7,
        updatedAt: now
      },
      {
        id: 'skill-hermes-compactor',
        name: 'hermes-memory-compactor',
        description:
          'Compress cross-session agent logs into budget-bound MEMORY.md lessons while filtering transient environment errors.',
        license: 'MIT',
        category: 'memory',
        instructionsMarkdown: `# Hermes Memory Compactor\n\n## Workflow\n1. Evaluate session trace for reusable class-level procedures.\n2. Drop one-off network blips, transient port locks, or unverified tool errors.\n3. Condense surviving lessons to <= 180 characters per rule.`,
        constraints: [
          'Never store raw timestamps or transient stack traces in MEMORY.md.',
          'Preserve user preferences in USER.md separately from system lessons.'
        ],
        scripts: [
          {
            name: 'scripts/fts5-index.sql',
            language: 'sql',
            summary: 'SQLite FTS5 virtual table schema for fast session lookup.',
            snippet: `CREATE VIRTUAL TABLE IF NOT EXISTS hermes_sessions_fts\nUSING fts5(session_id, prompt, tools_used, outcome);`
          }
        ],
        references: [
          {
            path: 'references/never-capture-policy.md',
            summary: 'Safeguards against polluting procedural skill catalogs.'
          }
        ],
        createdBy: 'system',
        runCount: 5,
        updatedAt: now
      },
      {
        id: 'skill-hyperframes-choreographer',
        name: 'hyperframes-scene-choreographer',
        description:
          'Author deterministic, seekable HTML/CSS + paused GSAP timeline scenes and export reproducible frame.md specifications at 30fps.',
        license: 'Apache-2.0',
        category: 'motion',
        instructionsMarkdown: `# HyperFrames Scene Choreographer\n\n## Workflow\n1. Define exact frame count (30fps) and paused master GSAP timeline tracks.\n2. Restrict animated properties to compositor-only transforms and opacity.\n3. Emit a valid frame.md specification ready for deterministic frame capture.`,
        constraints: [
          'Never rely on wall-clock setInterval drift; seek explicitly via progress(frame / totalFrames).',
          'Use ease-out curves for entrances (power3.out or expo.out).'
        ],
        scripts: [
          {
            name: 'scripts/seek-frame.ts',
            language: 'typescript',
            summary: 'Seeks a paused GSAP timeline to an exact deterministic frame index.',
            snippet: `export function seekFrame(tl: gsap.core.Timeline, frame: number, total: number) {\n  tl.pause();\n  tl.progress(Math.max(0, Math.min(1, frame / total)));\n}`
          }
        ],
        references: [
          {
            path: 'references/frame-md-spec.md',
            summary: 'Standard HyperFrames frontmatter and track keyframe schema.'
          }
        ],
        createdBy: 'system',
        runCount: 3,
        updatedAt: now
      },
      {
        id: 'skill-ffmpeg-pipeline',
        name: 'ffmpeg-skill-pipeline',
        description:
          'Probe -> Plan (--dry-run) -> Execute -> Verify local media pipelines using /usr/bin/ffmpeg and ffprobe with 3x2 contact-sheet visual verification.',
        license: 'MIT',
        category: 'motion',
        instructionsMarkdown: `# FFmpeg Skill Pipeline (Probe -> Edit -> Check -> Verify)\n\n## Workflow\n1. Measure source streams cleanly with \`ffprobe -print_format json -show_format -show_streams\`.\n2. Preview exact \`ffmpeg\` arguments in dry-run mode before writing artifacts.\n3. Verify output MP4 specs with \`ffprobe\` and emit a 3x2 contact sheet for visual QA.`,
        constraints: [
          'Never use shell string concatenation; pass strictly validated argument arrays via execFile.',
          'Always probe before and verify after transcode, trim, speed, or loudness normalization.'
        ],
        scripts: [
          {
            name: 'scripts/probe_verify.py',
            language: 'python',
            summary: 'Runs ffprobe JSON inspection and extracts a 3x2 visual contact sheet.',
            snippet: `ffprobe -v quiet -print_format json -show_format -show_streams input.mp4\nffmpeg -y -i input.mp4 -vf "fps=1,scale=320:-2,tile=3x2" -frames:v 1 contact_sheet.png`
          }
        ],
        references: [
          {
            path: 'references/loudnorm-lufs14.md',
            summary: 'Broadcast EBU R128 -14 LUFS loudness normalization & H.264 yuv420p flags.'
          }
        ],
        createdBy: 'system',
        runCount: 4,
        updatedAt: now
      },
      {
        id: 'skill-magnitude-vision',
        name: 'magnitude-vision-agent',
        description:
          'Vision-first browser agent performing live agent.act navigation macros, Zod-structured DOM/UI Extract, and multimodal Verify assertions.',
        license: 'Apache-2.0',
        category: 'orchestration',
        instructionsMarkdown: `# Magnitude Vision Agent (Act · Extract · Verify)\n\n## Workflow\n1. Execute real \`agent.act\` interactions across World Tree strata and Throne Room controls.\n2. Run \`agent.extract\` to capture structured layout, touch-target, and media readiness state.\n3. Verify layout invariants via Gemini multimodal inspection and emit pass/fail proof.`,
        constraints: [
          'Verify real rendered bounding boxes, touch targets >= 40px, and zero horizontal overflow.',
          'Never report fabricated metrics; ground every assertion in live DOM or visual capture.'
        ],
        scripts: [
          {
            name: 'scripts/magnitude.mag.ts',
            language: 'typescript',
            summary: 'Interactive Act -> Extract -> Verify visual browser test contract.',
            snippet: `await agent.act('Descend to Throne Room and summon Sir Codex');\nconst state = await agent.extract('Active Council & Stack', schema);\nawait agent.verify('Zero horizontal overflow and legible HUD contrast');`
          }
        ],
        references: [
          {
            path: 'references/visual-qa-contract.md',
            summary: 'Dual-agent visual verification and WCAG AA layout assertions.'
          }
        ],
        createdBy: 'system',
        runCount: 2,
        updatedAt: now
      }
    ],
    notebooks: [
      {
        id: 'nb-world-tree-architecture',
        title: 'Sovereign World Tree Synthesis',
        description:
          'Multi-source research notebook uniting 8GB Scarcity bare-metal telemetry, Open-Notebook boilerplate deployment, and Hermes memory compaction.',
        updatedAt: now,
        sources: [
          {
            id: 'src-scarcity-protocol',
            title: '8GB Scarcity Protocol & Cgroups v2',
            type: 'vfs',
            content:
              'Camelot-OS enforces a hard 8,192 MB ceiling on KVM bare-metal VPS nodes. Workloads partition across camelot-critical.slice (1,536 MB), camelot-control.slice (2,048 MB), camelot-data.slice (2,560 MB), and camelot-workers.slice (1,536 MB). When RAM climbs past 72%, Ouroboros 1.58-bit ternary compaction clamps KV-cache weights to {-1, 0, 1} while slowing the World Tree respiration tempo to visually telegraph memory pressure.',
            wordCount: 62,
            addedAt: now
          },
          {
            id: 'src-open-notebook-stack',
            title: 'Open-Notebook Self-Hosted Boilerplate Spec',
            type: 'markdown',
            content:
              'Open-Notebook runs as a private, self-hosted alternative to NotebookLM using Docker Compose. The core stack combines an API & UI container (port 8502), SurrealDB (port 8000) for graph + vector + full-text storage, and pluggable LLM providers (Gemini API or local Ollama). Under 8GB Scarcity, SurrealDB memory is capped at 1.2 GB and background podcast synthesis queues run sequentially to prevent OOM spikes.',
            wordCount: 68,
            addedAt: now
          },
          {
            id: 'src-hermes-skills-bridge',
            title: 'Hermes-Agent to OpenAI Skills Loop',
            type: 'note',
            content:
              'Instead of accumulating unbounded chat logs, Hermes-Agent splits persistent context into MEMORY.md (global system lessons), USER.md (operator preferences), and FTS5-indexed session transcripts. After multi-tool tasks, a background review pass filters out transient failures and crystallizes reusable class-level procedures into progressive-disclosure SKILL.md folders that load only name + description at discovery time.',
            wordCount: 57,
            addedAt: now
          }
        ],
        artifacts: [
          {
            id: 'art-initial-brief',
            mode: 'brief',
            title: 'Executive Architecture Brief · World Tree 4-Strata Loop',
            outputMarkdown:
              '### Core Synthesis\n- **Memory Discipline**: Hard 8,192 MB cgroup partitioning pairs with 1.58-bit ternary compaction so local notebooks and agent loops never trigger OOM kills.\n- **Self-Hosted Knowledge**: Open-Notebook + SurrealDB operates cleanly on port 8502 with sequential synthesis workers.\n- **Compounding Autonomy**: Hermes-Agent distills verified session traces into lightweight `SKILL.md` manifests, preventing context window bloat across future sessions.',
            sourceCount: 3,
            model: 'seeded-baseline',
            createdAt: now
          }
        ]
      }
    ],
    hermes: {
      memoryMd: `# MEMORY.md (Hermes Persistent Lessons)\n- Keep single WebGL canvas inside Hero; auto-pause via IntersectionObserver when scrolled out of view.\n- Under 8GB Scarcity, cap SurrealDB container at 1.2GB and serialize Open-Notebook synthesis jobs.\n- Progressive disclosure: load only YAML name + description for Skills discovery; defer full SKILL.md until activation.`,
      userMd: `# USER.md (Operator Preferences)\n- Aesthetic Contract: Bioluminescent Cyber-Botanical (#03090B abyss, #10B981 emerald, #22D3EE cyan).\n- Architecture: Full-page vertical scrolling cinematic showcase with each World Tree stratum mapped to its dedicated repository.\n- Verification: Always require deterministic builds, real server-side APIs, and zero mock placeholders.`,
      memoryCharLimit: 1200,
      userCharLimit: 800,
      neverCaptureRules: [
        'Skip transient HTTP 429 / 503 network retries or temporary port-in-use errors.',
        'Skip one-off typo corrections, hardcoded timestamps, or single-ticket IDs.',
        'Require a reusable class-level trigger, verification check, and clear rationale.'
      ],
      lastReviewAt: now,
      sessions: [
        {
          id: 'ses-101',
          timestamp: now,
          prompt: 'Audit WebGL frame pacing on software GPU while scrolling between World Tree strata',
          contextLayers: ['MEMORY.md', 'USER.md', 'hyperframes-scene-choreographer'],
          toolsUsed: ['webgl-probe', 'fenceSync-pacer', 'intersection-observer'],
          outcome:
            'Capped DPR to 1 on software renderers and paused animation loop outside viewport intersection, eliminating scroll stutter.',
          reviewVerdict: 'crystallized',
          distilledSkillId: 'skill-hyperframes-choreographer',
          distilledSkillName: 'hyperframes-scene-choreographer'
        },
        {
          id: 'ses-102',
          timestamp: now,
          prompt: 'Deploy Open-Notebook boilerplate on 8GB KVM node alongside Redis Memcastle',
          contextLayers: ['MEMORY.md', 'open-notebook-distiller'],
          toolsUsed: ['docker-compose-check', 'cgroup-limit-verifier'],
          outcome:
            'Set deploy.resources.limits.memory to 1200M for SurrealDB and 1024M for worker container; 8GB Scarcity headroom preserved at 2.4 GB.',
          reviewVerdict: 'pending'
        },
        {
          id: 'ses-103',
          timestamp: now,
          prompt: 'Transient upstream timeout during external webhook probe',
          contextLayers: ['MEMORY.md'],
          toolsUsed: ['http-probe'],
          outcome: 'Remote endpoint returned 504 Gateway Timeout once and recovered 3s later.',
          reviewVerdict: 'filtered_transient'
        }
      ]
    },
    hyperframes: [
      {
        id: 'hf-world-tree-ascent',
        title: 'World Tree Altitude Descent (+4500m -> +0000m)',
        stratumId: 'rivers',
        fps: 30,
        durationFrames: 300,
        ease: 'power3.out',
        headline: 'Bioluminescent Axis Convergence',
        subtitle: 'Deterministic 30fps GSAP timeline across Apex, Canopy, Ouroboros & Roots',
        accentColor: '#10b981',
        layers: [
          { id: 'l-cam', label: 'Camera Altitude Dolly', startFrame: 0, endFrame: 300, color: '#22d3ee', trackType: 'camera' },
          { id: 'l-title', label: 'Kinetic Headline Reveal', startFrame: 18, endFrame: 120, color: '#10b981', trackType: 'typography' },
          { id: 'l-xylem', label: 'SVG Xylem Conduit Pulse', startFrame: 45, endFrame: 240, color: '#34d399', trackType: 'svg' },
          { id: 'l-aura', label: 'RAM Respiration Ring Sweep', startFrame: 90, endFrame: 285, color: '#f59e0b', trackType: 'shader' }
        ]
      },
      {
        id: 'hf-apex-skills-reveal',
        title: 'Apex Progressive Disclosure Sequence',
        stratumId: 'apex',
        fps: 30,
        durationFrames: 240,
        ease: 'expo.out',
        headline: 'Discovery -> Activation -> Execution',
        subtitle: 'Zero-bloat SKILL.md progressive context hydration at +4500m',
        accentColor: '#22d3ee',
        layers: [
          { id: 'l-front', label: 'YAML Frontmatter Sweep', startFrame: 0, endFrame: 90, color: '#22d3ee', trackType: 'typography' },
          { id: 'l-body', label: 'SKILL.md Manifest Unfold', startFrame: 65, endFrame: 175, color: '#10b981', trackType: 'svg' },
          { id: 'l-run', label: 'Gemini Synthesis Beam', startFrame: 145, endFrame: 235, color: '#34d399', trackType: 'shader' }
        ]
      },
      {
        id: 'hf-hermes-ouroboros',
        title: 'Ouroboros Hermes Memory Crystallization',
        stratumId: 'ouroboros',
        fps: 30,
        durationFrames: 270,
        ease: 'sine.inOut',
        headline: 'Self-Improving Ternary Loop',
        subtitle: 'MEMORY.md compaction & never-capture safeguard pass at +1200m',
        accentColor: '#34d399',
        layers: [
          { id: 'l-ring', label: 'Ouroboros Ring Rotation', startFrame: 0, endFrame: 270, color: '#10b981', trackType: 'camera' },
          { id: 'l-fts', label: 'FTS5 Session Scan Beam', startFrame: 30, endFrame: 150, color: '#22d3ee', trackType: 'svg' },
          { id: 'l-crys', label: 'Skill Crystal Mint', startFrame: 140, endFrame: 260, color: '#f59e0b', trackType: 'typography' }
        ]
      }
    ],
    geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
    updatedAt: now
  };
}

export function createForgeRouter(deps: ForgeRouterDeps) {
  const router = express.Router();

  // Strictly confined workspace data path (prevents path traversal)
  const dataDir = path.resolve(process.cwd(), 'data');
  const storePath = path.resolve(dataDir, 'world-tree-forge.json');
  if (!storePath.startsWith(dataDir + path.sep)) {
    throw new Error('Invalid forge persistence path');
  }

  let state: ForgeStateSnapshot = createInitialForgeState();

  function loadStore() {
    try {
      if (fs.existsSync(storePath)) {
        const raw = fs.readFileSync(storePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<ForgeStateSnapshot>;
        if (parsed && Array.isArray(parsed.skills) && Array.isArray(parsed.notebooks) && parsed.hermes) {
          state = {
            ...createInitialForgeState(),
            ...parsed,
            geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim())
          };
        }
      }
    } catch {
      state = createInitialForgeState();
    }
  }

  function persistStore() {
    state.updatedAt = new Date().toISOString();
    state.geminiConfigured = Boolean((process.env.GEMINI_API_KEY || '').trim());
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(storePath, JSON.stringify(state, null, 2), 'utf8');
    } catch {
      // Keep in-memory state authoritative even if filesystem is read-only
    }
  }

  loadStore();

  const getPublicState = (): ForgeStateSnapshot => ({
    ...state,
    geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim())
  });

  // GET unified Forge state
  router.get('/api/forge/state', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getPublicState());
  });

  /* ==================== 01. APEX: OPENAI SKILLS ==================== */

  router.post('/api/forge/skills', (req: Request, res: Response) => {
    const body = req.body || {};
    const name = String(body.name || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-')
      .slice(0, 64);
    const description = String(body.description || '').trim().slice(0, 320);
    const instructionsMarkdown = String(body.instructionsMarkdown || '').trim().slice(0, 4000);
    const category = ALLOWED_SKILL_CATEGORIES.has(String(body.category))
      ? (String(body.category) as SkillRecord['category'])
      : 'orchestration';
    const license = String(body.license || 'MIT').trim().slice(0, 32) || 'MIT';

    if (!name || name.length < 2 || !description || !instructionsMarkdown) {
      res.status(400).json({
        error: 'Skill name, description, and SKILL.md workflow instructions are required.'
      });
      return;
    }

    const constraints: string[] = Array.isArray(body.constraints)
      ? body.constraints.map((c: unknown) => String(c).trim().slice(0, 200)).filter(Boolean).slice(0, 6)
      : ['Validate inputs before execution and output structured results.'];

    const newSkill: SkillRecord = {
      id: `skill-${Date.now().toString(36)}`,
      name,
      description,
      license,
      category,
      instructionsMarkdown,
      constraints,
      scripts: [],
      references: [],
      createdBy: 'user',
      runCount: 0,
      updatedAt: new Date().toISOString()
    };

    state.skills.unshift(newSkill);
    if (state.skills.length > 24) state.skills.pop();
    persistStore();
    deps.appendProvenance('APEX_SKILLS', `Registered progressive SKILL.md: ${newSkill.name}`, 'success', 'PROVED');
    deps.broadcast();

    res.status(201).json({ skill: newSkill, state: getPublicState() });
  });

  router.post('/api/forge/skills/run', async (req: Request, res: Response) => {
    const body = req.body || {};
    const skillId = String(body.skillId || '').trim();
    const prompt = String(body.prompt || '').trim().slice(0, 2000);

    const skill = state.skills.find((s) => s.id === skillId);
    if (!skill) {
      res.status(404).json({ error: 'Selected skill was not found in the Apex Registry.' });
      return;
    }
    if (!prompt) {
      res.status(400).json({ error: 'Enter a task prompt to execute this skill.' });
      return;
    }

    const started = Date.now();
    try {
      const ai = getGeminiClient();
      const systemInstruction = [
        `You are executing an Agent Skill following the openai/skills progressive disclosure contract.`,
        `Skill Name: ${skill.name}`,
        `Description: ${skill.description}`,
        `SKILL.md Instructions:\n${skill.instructionsMarkdown}`,
        `Constraints:\n${skill.constraints.map((c) => `- ${c}`).join('\n')}`,
        `Respond in concise, actionable Markdown (max 240 words) with clear numbered steps and a concrete verification check.`
      ].join('\n\n');

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction
        }
      });

      const outputMarkdown = (response.text || '').trim();
      if (!outputMarkdown) {
        res.status(502).json({ error: 'Gemini returned an empty skill output. Please try again.' });
        return;
      }

      skill.runCount += 1;
      skill.updatedAt = new Date().toISOString();
      persistStore();
      deps.appendProvenance('APEX_SKILLS', `Executed skill ${skill.name} via ${GEMINI_MODEL}`, 'sovereign', 'PROVED');
      deps.broadcast();

      res.json({
        result: {
          skillId: skill.id,
          skillName: skill.name,
          prompt,
          outputMarkdown,
          model: GEMINI_MODEL,
          elapsedMs: Date.now() - started,
          executedAt: new Date().toISOString()
        },
        state: getPublicState()
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  /* ==================== 02. CANOPY: OPEN-NOTEBOOK ==================== */

  router.post('/api/forge/notebook/sources', (req: Request, res: Response) => {
    const body = req.body || {};
    const notebookId = String(body.notebookId || state.notebooks[0]?.id || '').trim();
    const title = String(body.title || '').trim().slice(0, 120);
    const content = String(body.content || '').trim().slice(0, 8000);
    const type = ALLOWED_SOURCE_TYPES.has(String(body.type))
      ? (String(body.type) as NotebookSource['type'])
      : 'markdown';

    const notebook = state.notebooks.find((n) => n.id === notebookId);
    if (!notebook) {
      res.status(404).json({ error: 'Target notebook not found.' });
      return;
    }
    if (!title || !content) {
      res.status(400).json({ error: 'Source title and content are required.' });
      return;
    }

    const source: NotebookSource = {
      id: `src-${Date.now().toString(36)}`,
      title,
      type,
      content,
      wordCount: content.split(/\s+/).filter(Boolean).length,
      addedAt: new Date().toISOString()
    };

    notebook.sources.unshift(source);
    if (notebook.sources.length > 20) notebook.sources.pop();
    notebook.updatedAt = new Date().toISOString();
    persistStore();
    deps.appendProvenance('OPEN_NOTEBOOK', `Ingested source "${source.title}" (${source.wordCount} words)`, 'info', 'ATTESTED');
    deps.broadcast();

    res.status(201).json({ source, state: getPublicState() });
  });

  router.delete('/api/forge/notebook/sources/:notebookId/:sourceId', (req: Request, res: Response) => {
    const { notebookId, sourceId } = req.params;
    const notebook = state.notebooks.find((n) => n.id === notebookId);
    if (!notebook) {
      res.status(404).json({ error: 'Notebook not found.' });
      return;
    }
    const prevLen = notebook.sources.length;
    notebook.sources = notebook.sources.filter((s) => s.id !== sourceId);
    if (notebook.sources.length === prevLen) {
      res.status(404).json({ error: 'Source not found.' });
      return;
    }
    notebook.updatedAt = new Date().toISOString();
    persistStore();
    res.json({ state: getPublicState() });
  });

  router.post('/api/forge/notebook/synthesize', async (req: Request, res: Response) => {
    const body = req.body || {};
    const notebookId = String(body.notebookId || state.notebooks[0]?.id || '').trim();
    const mode = ALLOWED_SYNTH_MODES.has(body.mode) ? (body.mode as NotebookSynthesisMode) : 'brief';
    const focusPrompt = String(body.focusPrompt || '').trim().slice(0, 600);
    const sourceIds = Array.isArray(body.sourceIds)
      ? body.sourceIds.map((id: unknown) => String(id))
      : null;

    const notebook = state.notebooks.find((n) => n.id === notebookId);
    if (!notebook) {
      res.status(404).json({ error: 'Target notebook not found.' });
      return;
    }

    const selectedSources = sourceIds?.length
      ? notebook.sources.filter((s) => sourceIds.includes(s.id))
      : notebook.sources;

    if (selectedSources.length === 0) {
      res.status(400).json({ error: 'Add or select at least one source before synthesizing.' });
      return;
    }

    const modeDirectives: Record<NotebookSynthesisMode, { label: string; instruction: string }> = {
      brief: {
        label: 'Executive Brief',
        instruction:
          'Write a crisp Executive Technical Brief in Markdown with Key Takeaways, Architectural Constraints, and Recommended Next Actions (max 260 words).'
      },
      faq: {
        label: 'Technical FAQ',
        instruction:
          'Generate 4 sharp Q&A pairs grounded strictly in the provided notebook sources. Keep each answer concrete and concise (max 280 words total).'
      },
      podcast: {
        label: 'Two-Host Podcast Script',
        instruction:
          'Write a lively, accurate 6-turn dialogue script between two technical hosts — **Host A (Mira)** and **Host B (Devon)** — discussing the key insights from these sources (max 320 words).'
      }
    };

    const corpus = selectedSources
      .map((s, i) => `### Source ${i + 1}: ${s.title} (${s.type})\n${s.content}`)
      .join('\n\n');

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `${corpus}\n\n${focusPrompt ? `User Focus: ${focusPrompt}` : 'Synthesize all selected sources.'}`,
        config: {
          systemInstruction: `You are the Open-Notebook synthesis engine inside Camelot-OS Canopy. Ground every statement in the provided sources. ${modeDirectives[mode].instruction}`
        }
      });

      const outputMarkdown = (response.text || '').trim();
      if (!outputMarkdown) {
        res.status(502).json({ error: 'Gemini returned an empty notebook synthesis.' });
        return;
      }

      const artifact: NotebookArtifact = {
        id: `art-${Date.now().toString(36)}`,
        mode,
        title: `${modeDirectives[mode].label} · ${selectedSources.length} Source${selectedSources.length > 1 ? 's' : ''}`,
        outputMarkdown,
        sourceCount: selectedSources.length,
        model: GEMINI_MODEL,
        createdAt: new Date().toISOString()
      };

      notebook.artifacts.unshift(artifact);
      if (notebook.artifacts.length > 12) notebook.artifacts.pop();
      notebook.updatedAt = new Date().toISOString();
      persistStore();
      deps.appendProvenance('OPEN_NOTEBOOK', `Synthesized ${artifact.title} via ${GEMINI_MODEL}`, 'sovereign', 'PROVED');
      deps.broadcast();

      res.json({ artifact, state: getPublicState() });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  /* ==================== 03. OUROBOROS: HERMES-AGENT ==================== */

  router.put('/api/forge/hermes/memory', (req: Request, res: Response) => {
    const body = req.body || {};
    const memoryMd =
      typeof body.memoryMd === 'string'
        ? body.memoryMd.slice(0, state.hermes.memoryCharLimit)
        : state.hermes.memoryMd;
    const userMd =
      typeof body.userMd === 'string'
        ? body.userMd.slice(0, state.hermes.userCharLimit)
        : state.hermes.userMd;

    state.hermes.memoryMd = memoryMd;
    state.hermes.userMd = userMd;
    persistStore();
    deps.appendProvenance('HERMES_AGENT', 'Updated MEMORY.md & USER.md within token budgets', 'z3', 'PROVED');
    deps.broadcast();

    res.json({ state: getPublicState() });
  });

  router.post('/api/forge/hermes/review', async (req: Request, res: Response) => {
    const body = req.body || {};
    const taskPrompt = String(body.taskPrompt || '').trim().slice(0, 1200);
    const executionOutcome = String(body.executionOutcome || '').trim().slice(0, 2000);
    const toolsUsed: string[] = Array.isArray(body.toolsUsed)
      ? body.toolsUsed.map((t: unknown) => String(t).trim().slice(0, 40)).filter(Boolean).slice(0, 8)
      : ['context-engine', 'vfs-reader', 'verifier'];

    if (!taskPrompt || !executionOutcome) {
      res.status(400).json({ error: 'Provide both a task trace prompt and an execution outcome to run a Hermes review pass.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [
          `CURRENT MEMORY.md:\n${state.hermes.memoryMd}`,
          `NEVER-CAPTURE SAFEGUARDS:\n${state.hermes.neverCaptureRules.map((r) => `- ${r}`).join('\n')}`,
          `TASK PROMPT:\n${taskPrompt}`,
          `TOOLS USED: ${toolsUsed.join(', ')}`,
          `EXECUTION OUTCOME:\n${executionOutcome}`
        ].join('\n\n'),
        config: {
          systemInstruction:
            'You are the NousResearch Hermes-Agent background self-review pass. Decide whether this session outcome yields a durable, reusable procedural lesson or should be filtered as a transient error under the never-capture rules. If captured is true, distill a concise kebab-case skill name, a 1-sentence description, a compact SKILL.md workflow, 2 constraints, and a single concise bullet line for MEMORY.md.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              captured: { type: Type.BOOLEAN, description: 'True if this is a durable procedural lesson, false if transient/one-off.' },
              reason: { type: Type.STRING, description: 'Concise rationale referencing never-capture safeguards.' },
              memoryDelta: { type: Type.STRING, description: 'One concise lesson bullet (<= 140 chars) or empty if not captured.' },
              skillName: { type: Type.STRING, description: 'Short kebab-case skill slug if captured.' },
              skillDescription: { type: Type.STRING, description: '1-sentence discovery description for YAML frontmatter.' },
              skillWorkflow: { type: Type.STRING, description: 'Concise Markdown workflow steps for SKILL.md.' },
              constraints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '1-3 concise operational constraints.'
              }
            },
            required: ['captured', 'reason', 'memoryDelta', 'skillName', 'skillDescription', 'skillWorkflow', 'constraints']
          }
        }
      });

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        captured: boolean;
        reason: string;
        memoryDelta: string;
        skillName: string;
        skillDescription: string;
        skillWorkflow: string;
        constraints: string[];
      };

      let crystallizedSkill: SkillRecord | null = null;
      const now = new Date().toISOString();

      if (parsed.captured && parsed.skillName && parsed.skillDescription) {
        const slug = parsed.skillName
          .toLowerCase()
          .replace(/[^a-z0-9-]/g, '-')
          .replace(/-+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 48) || `hermes-lesson-${Date.now().toString(36)}`;

        crystallizedSkill = {
          id: `skill-hermes-${Date.now().toString(36)}`,
          name: slug,
          description: parsed.skillDescription.slice(0, 280),
          license: 'MIT',
          category: 'memory',
          instructionsMarkdown: parsed.skillWorkflow.slice(0, 2500),
          constraints: (parsed.constraints || []).slice(0, 4),
          scripts: [],
          references: [
            {
              path: 'references/hermes-origin.md',
              summary: `Autonomously distilled by Hermes-Agent self-review pass on ${now.slice(0, 10)}.`
            }
          ],
          createdBy: 'hermes',
          runCount: 0,
          updatedAt: now
        };

        state.skills.unshift(crystallizedSkill);
        if (state.skills.length > 24) state.skills.pop();

        // Append concise delta to MEMORY.md while enforcing strict character ceiling
        const cleanBullet = parsed.memoryDelta.trim().replace(/^-+\s*/, '');
        if (cleanBullet) {
          const candidate = `${state.hermes.memoryMd.trimEnd()}\n- ${cleanBullet}`;
          state.hermes.memoryMd = candidate.slice(0, state.hermes.memoryCharLimit);
        }
      }

      const session: HermesSessionRecord = {
        id: `ses-${Date.now().toString(36)}`,
        timestamp: now,
        prompt: taskPrompt,
        contextLayers: ['MEMORY.md', 'USER.md', ...state.skills.slice(0, 2).map((s) => s.name)],
        toolsUsed,
        outcome: executionOutcome,
        reviewVerdict: crystallizedSkill ? 'crystallized' : 'filtered_transient',
        distilledSkillId: crystallizedSkill?.id,
        distilledSkillName: crystallizedSkill?.name
      };

      state.hermes.sessions.unshift(session);
      if (state.hermes.sessions.length > 25) state.hermes.sessions.pop();
      state.hermes.lastReviewAt = now;
      persistStore();

      deps.appendProvenance(
        'HERMES_AGENT',
        crystallizedSkill
          ? `Self-review crystallized SKILL.md -> ${crystallizedSkill.name} (published to Apex)`
          : `Self-review filtered transient trace: ${parsed.reason.slice(0, 80)}`,
        crystallizedSkill ? 'sovereign' : 'info',
        'PROVED'
      );
      deps.broadcast();

      res.json({
        captured: Boolean(crystallizedSkill),
        reason: parsed.reason,
        memoryDelta: parsed.memoryDelta,
        skill: crystallizedSkill,
        session,
        state: getPublicState()
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  /* ==================== 04. ROOTS: HYPERFRAMES ==================== */

  router.post('/api/forge/hyperframes/scenes', (req: Request, res: Response) => {
    const body = req.body || {};
    const id = String(body.id || `hf-${Date.now().toString(36)}`).slice(0, 64);
    const title = String(body.title || '').trim().slice(0, 120);
    const headline = String(body.headline || '').trim().slice(0, 120);
    const subtitle = String(body.subtitle || '').trim().slice(0, 200);
    const ease = ALLOWED_EASES.has(body.ease) ? (body.ease as HyperFrameEase) : 'power3.out';
    const durationFrames = Math.max(90, Math.min(600, Math.round(Number(body.durationFrames) || 300)));

    if (!title || !headline) {
      res.status(400).json({ error: 'Scene title and headline are required.' });
      return;
    }

    const existing = state.hyperframes.find((s) => s.id === id);
    let saved: HyperFrameScene;
    if (existing) {
      existing.title = title;
      existing.headline = headline;
      existing.subtitle = subtitle;
      existing.ease = ease;
      existing.durationFrames = durationFrames;
      saved = existing;
    } else {
      saved = {
        id,
        title,
        stratumId: 'rivers',
        fps: 30,
        durationFrames,
        ease,
        headline,
        subtitle,
        accentColor: '#10b981',
        layers: [
          { id: 'l-cam', label: 'Camera Altitude Dolly', startFrame: 0, endFrame: durationFrames, color: '#22d3ee', trackType: 'camera' },
          { id: 'l-title', label: 'Kinetic Headline Reveal', startFrame: 15, endFrame: Math.round(durationFrames * 0.45), color: '#10b981', trackType: 'typography' },
          { id: 'l-svg', label: 'SVG Xylem Pulse', startFrame: 40, endFrame: Math.round(durationFrames * 0.85), color: '#34d399', trackType: 'svg' }
        ]
      };
      state.hyperframes.push(saved);
    }

    persistStore();
    deps.appendProvenance('HYPERFRAMES', `Saved deterministic scene spec "${saved.title}" (${saved.durationFrames}f @ 30fps)`, 'success', 'PROVED');
    deps.broadcast();

    res.json({ scene: saved, state: getPublicState() });
  });

  return router;
}
