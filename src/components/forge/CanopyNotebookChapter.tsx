import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  Check,
  Copy,
  Cpu,
  Download,
  FilePlus2,
  FileUp,
  Mic,
  Search,
  Server,
  Sparkles,
  Terminal,
  Trash2
} from 'lucide-react';
import sceneCanopyImg from '../../assets/images/scene_canopy_brains_1797282289189.jpg';
import { useCamelotRuntime } from '../../runtime/CamelotRuntimeContext';
import type {
  ForgeStateSnapshot,
  NotebookRecord,
  NotebookSourceType,
  NotebookSynthesisMode,
  SkillRecord
} from '../../types/forgeTypes';
import { audioEngine } from '../../utils/audioEngine';
import { NotebookLmTenantStudio } from '../canopy/NotebookLmTenantStudio';
import { ParallaxStratumBanner } from './ParallaxStratumBanner';

interface CanopyNotebookChapterProps {
  notebooks: NotebookRecord[];
  skills?: SkillRecord[];
  requestedTab?: 'notebooklm' | 'studio' | 'documents' | 'semantic' | 'boilerplate';
  compactHeader?: boolean;
  onFocusMode?: () => void;
  onStateUpdated: (next: ForgeStateSnapshot) => void;
  onTriggerReward: (label: string, xpDelta: number) => void;
}

interface SemanticMatchRow {
  id: string;
  title: string;
  kind: string;
  snippet: string;
  similarity: number;
  matchPercent: number;
}

export const CanopyNotebookChapter: React.FC<CanopyNotebookChapterProps> = ({
  notebooks,
  skills = [],
  requestedTab,
  compactHeader = false,
  onFocusMode,
  onStateUpdated,
  onTriggerReward
}) => {
  const runtime = useCamelotRuntime();
  const activeNotebook = notebooks[0] || null;

  const [studioTab, setStudioTab] = useState<
    'notebooklm' | 'studio' | 'documents' | 'semantic' | 'boilerplate'
  >(requestedTab || 'notebooklm');

  useEffect(() => {
    if (requestedTab) setStudioTab(requestedTab);
  }, [requestedTab]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>(
    () => activeNotebook?.sources.map((s) => s.id) || []
  );

  // Interactive Dynamic Twin Brains Split (100% Sovereign Private <-> 100% Cloud Scale)
  const initialLocalShare = runtime.cloudBrain?.topology.localSharePercent ?? 62;
  const [localShare, setLocalShare] = useState<number>(initialLocalShare);

  // Source ingestion state
  const [showAddSource, setShowAddSource] = useState(false);
  const [srcTitle, setSrcTitle] = useState('');
  const [srcType, setSrcType] = useState<NotebookSourceType>('markdown');
  const [srcContent, setSrcContent] = useState('');
  const [srcError, setSrcError] = useState<string | null>(null);
  const [isAddingSource, setIsAddingSource] = useState(false);

  // Synthesis state
  const [synthMode, setSynthMode] = useState<NotebookSynthesisMode>('podcast');
  const [focusPrompt, setFocusPrompt] = useState('');
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [synthError, setSynthError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Live Universal LLM / Hermes VPS grounded notebook bridge state
  const [universalProvider, setUniversalProvider] = useState<string>('auto');
  const [hermesPrompt, setHermesPrompt] = useState(
    'Synthesize key operational decisions from these notebook sources for our Ubuntu 26.04 VPS.'
  );
  const [isAskingHermes, setIsAskingHermes] = useState(false);
  const [hermesBridgeError, setHermesBridgeError] = useState<string | null>(null);
  const [hermesBridgeNotice, setHermesBridgeNotice] = useState<string | null>(null);
  const [hermesBridgeResult, setHermesBridgeResult] = useState<{
    reply: string;
    model: string;
    latencyMs: number;
  } | null>(null);

  // Multimodal Document & File Analyzer state
  const [docFile, setDocFile] = useState<{ name: string; mimeType: string; base64: string; sizeKB: number } | null>(
    null
  );
  const [docMode, setDocMode] = useState<'summary' | 'extract' | 'qa'>('summary');
  const [docQuestion, setDocQuestion] = useState('');
  const [isAnalyzingDoc, setIsAnalyzingDoc] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [docResult, setDocResult] = useState<{
    fileName: string;
    analysisMarkdown: string;
    elapsedMs: number;
  } | null>(null);

  // Smart Semantic Search & Match (gemini-embedding-2)
  const [semanticQuery, setSemanticQuery] = useState(
    'How should we enforce strict 8GB RAM cgroup limits while running self-hosted knowledge synthesis?'
  );
  const [isMatching, setIsMatching] = useState(false);
  const [semanticError, setSemanticError] = useState<string | null>(null);
  const [semanticResult, setSemanticResult] = useState<{
    dimensions: number;
    elapsedMs: number;
    matches: SemanticMatchRow[];
  } | null>(null);

  // Open-Notebook Boilerplate Docker Compose Configurator
  const [includeOllama, setIncludeOllama] = useState(false);
  const [includePodcastWorker, setIncludePodcastWorker] = useState(true);
  const [enforceScarcityCap, setEnforceScarcityCap] = useState(true);
  const [apiPort, setApiPort] = useState('8502');
  const [surrealPort, setSurrealPort] = useState('8000');

  const filteredSources = useMemo(() => {
    if (!activeNotebook) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeNotebook.sources;
    return activeNotebook.sources.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.content.toLowerCase().includes(q) ||
        s.type.toLowerCase().includes(q)
    );
  }, [activeNotebook, searchQuery]);

  const toggleSourceSelection = (id: string) => {
    setSelectedSourceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleTwinBrainsCommit = (nextLocal: number) => {
    setLocalShare(nextLocal);
    void runtime.rebalanceTwinBrains(nextLocal);
    onTriggerReward(`Balanced Twin Brains (${nextLocal}% Sovereign / ${100 - nextLocal}% Cloud)`, 20);
  };

  const ingestSourceDirectly = async (title: string, type: NotebookSourceType, content: string) => {
    if (!activeNotebook) return false;
    const res = await fetch('/api/forge/notebook/sources', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        notebookId: activeNotebook.id,
        title: title.trim(),
        type,
        content: content.trim()
      })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Could not add source.');
    }
    if (data.state) onStateUpdated(data.state);
    if (data.source?.id) {
      setSelectedSourceIds((prev) => [data.source.id, ...prev]);
    }
    onTriggerReward(`Ingested source "${data.source?.title || title}"`, 30);
    return true;
  };

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNotebook) return;
    setSrcError(null);
    if (!srcTitle.trim() || !srcContent.trim()) {
      setSrcError('Enter both a source title and content.');
      return;
    }
    setIsAddingSource(true);
    try {
      await ingestSourceDirectly(srcTitle, srcType, srcContent);
      setSrcTitle('');
      setSrcContent('');
      setShowAddSource(false);
    } catch (err) {
      setSrcError(err instanceof Error ? err.message : 'Network error while ingesting source.');
    } finally {
      setIsAddingSource(false);
    }
  };

  const handleDeleteSource = async (sourceId: string) => {
    if (!activeNotebook) return;
    audioEngine.playClick();
    try {
      const res = await fetch(
        `/api/forge/notebook/sources/${encodeURIComponent(activeNotebook.id)}/${encodeURIComponent(sourceId)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (res.ok && data.state) {
        onStateUpdated(data.state);
        setSelectedSourceIds((prev) => prev.filter((id) => id !== sourceId));
      }
    } catch {
      // ignore transient network glitch
    }
  };

  const handleSynthesize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNotebook) return;
    audioEngine.playClick();
    setIsSynthesizing(true);
    setSynthError(null);

    const activeIds = selectedSourceIds.filter((id) =>
      activeNotebook.sources.some((s) => s.id === id)
    );

    try {
      const res = await fetch('/api/forge/notebook/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notebookId: activeNotebook.id,
          mode: synthMode,
          focusPrompt: focusPrompt.trim(),
          sourceIds: activeIds.length > 0 ? activeIds : undefined
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setSynthError(data.error || 'Synthesis failed.');
        return;
      }
      if (data.state) onStateUpdated(data.state);
      onTriggerReward(`Synthesized ${data.artifact?.title || 'Notebook Artifact'}`, 55);
    } catch {
      setSynthError('Network error while contacting /api/forge/notebook/synthesize.');
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handleAskHermesVps = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNotebook || !hermesPrompt.trim() || isAskingHermes) return;
    audioEngine.playClick();
    setIsAskingHermes(true);
    setHermesBridgeError(null);
    setHermesBridgeNotice(null);

    const chosenSources = activeNotebook.sources.filter((s) =>
      selectedSourceIds.length > 0 ? selectedSourceIds.includes(s.id) : true
    );
    const notebookContext = chosenSources
      .map((s) => `### ${s.title} (${s.type})\n${s.content}`)
      .join('\n\n')
      .slice(0, 6000);

    try {
      const started = Date.now();
      const res = await fetch('/api/llm/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerId: universalProvider,
          mageName: 'Lady Mnemosyne · Canopy Grounded Synthesis',
          layerFocus: 'L5 Memory & Knowledge',
          message: hermesPrompt.trim(),
          notebookContext
        })
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        setHermesBridgeError(
          errData.error ||
            'Universal LLM route returned an error. Check server Secrets or Bifrost 5-Gate status.'
        );
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let evName = 'message';
      let fullReply = '';
      let usedModel = universalProvider;
      let elapsedMs = 0;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        for (const rawLine of lines) {
          const line = rawLine.trimEnd();
          if (!line) {
            evName = 'message';
            continue;
          }
          if (line.startsWith('event:')) {
            evName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            const payloadStr = line.slice(5).trim();
            if (!payloadStr) continue;
            try {
              const p = JSON.parse(payloadStr) as {
                text?: string;
                error?: string;
                providerId?: string;
                modelId?: string;
                elapsedMs?: number;
              };
              if (evName === 'delta' && p.text) {
                fullReply += p.text;
                if (p.providerId) usedModel = `${p.providerId}:${p.modelId || ''}`;
                setHermesBridgeResult({
                  reply: fullReply,
                  model: usedModel,
                  latencyMs: Date.now() - started
                });
              } else if (evName === 'done') {
                elapsedMs = p.elapsedMs || Date.now() - started;
                usedModel = `${p.providerId || universalProvider}:${p.modelId || ''}`;
              } else if (evName === 'error') {
                setHermesBridgeError(p.error || 'Universal LLM stream failed.');
                return;
              }
            } catch {
              // ignore non-json comments
            }
          }
        }
      }

      if (!fullReply.trim()) {
        setHermesBridgeError('Universal LLM returned an empty response.');
        return;
      }
      setHermesBridgeResult({
        reply: fullReply,
        model: usedModel,
        latencyMs: elapsedMs || Date.now() - started
      });
      onTriggerReward(`${usedModel} reasoned over ${chosenSources.length} Canopy sources`, 50);
    } catch {
      setHermesBridgeError('Network error while contacting /api/llm/chat.');
    } finally {
      setIsAskingHermes(false);
    }
  };

  const handlePushHermesToNotebookLm = async () => {
    if (!hermesBridgeResult) return;
    audioEngine.playClick();
    setHermesBridgeError(null);
    try {
      const res = await fetch('/api/notebooklm/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `Canopy × Hermes VPS (${hermesBridgeResult.model})`,
          kind: 'markdown',
          content: hermesBridgeResult.reply
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setHermesBridgeError(data.error || 'Could not push synthesis into Gemini NotebookLM.');
        return;
      }
      setHermesBridgeNotice('Synced to Gemini NotebookLM');
      onTriggerReward('Pushed Hermes VPS synthesis into Gemini NotebookLM', 40);
      setTimeout(() => setHermesBridgeNotice(null), 2600);
    } catch {
      setHermesBridgeError('Network error syncing into /api/notebooklm/sources.');
    }
  };

  // Document File Picker -> Base64
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocError(null);
    if (file.size > 12 * 1024 * 1024) {
      setDocError('File exceeds 12 MB limit.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      const fallbackMime = file.name.endsWith('.md')
        ? 'text/markdown'
        : file.name.endsWith('.csv')
          ? 'text/csv'
          : file.name.endsWith('.txt')
            ? 'text/plain'
            : file.name.endsWith('.pdf')
              ? 'application/pdf'
              : file.type || 'text/plain';
      setDocFile({
        name: file.name,
        mimeType: file.type || fallbackMime,
        base64,
        sizeKB: Math.max(1, Math.round(file.size / 1024))
      });
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyzeDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile || isAnalyzingDoc) return;
    audioEngine.playClick();
    setIsAnalyzingDoc(true);
    setDocError(null);

    try {
      const res = await fetch('/api/multimodal/documents/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: docFile.name,
          mimeType: docFile.mimeType,
          base64Data: docFile.base64,
          taskMode: docMode,
          question: docQuestion.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setDocError(data.error || 'Document analysis failed.');
        return;
      }
      setDocResult({
        fileName: data.fileName,
        analysisMarkdown: data.analysisMarkdown,
        elapsedMs: Number(data.elapsedMs || 0)
      });
      onTriggerReward(`Analyzed document ${docFile.name}`, 50);
    } catch {
      setDocError('Network error contacting /api/multimodal/documents/analyze.');
    } finally {
      setIsAnalyzingDoc(false);
    }
  };

  const handleRunSemanticMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!semanticQuery.trim() || isMatching) return;
    audioEngine.playClick();
    setIsMatching(true);
    setSemanticError(null);

    const candidateItems = [
      ...(activeNotebook?.sources || []).map((s) => ({
        id: s.id,
        title: s.title,
        kind: `Notebook · ${s.type}`,
        text: s.content
      })),
      ...skills.map((sk) => ({
        id: sk.id,
        title: sk.name,
        kind: `Apex Skill · ${sk.category}`,
        text: `${sk.description}\n${sk.instructionsMarkdown}`
      }))
    ];

    try {
      const res = await fetch('/api/multimodal/semantic/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: semanticQuery.trim(),
          items: candidateItems
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setSemanticError(data.error || 'Semantic ranking failed.');
        return;
      }
      setSemanticResult({
        dimensions: Number(data.dimensions || 0),
        elapsedMs: Number(data.elapsedMs || 0),
        matches: Array.isArray(data.matches) ? (data.matches as SemanticMatchRow[]) : []
      });
      onTriggerReward('Ranked knowledge via gemini-embedding-2', 45);
    } catch {
      setSemanticError('Network error contacting /api/multimodal/semantic/match.');
    } finally {
      setIsMatching(false);
    }
  };

  // Live Open-Notebook Boilerplate Docker Compose Builder
  const estimatedRamMB =
    1024 +
    (enforceScarcityCap ? 1200 : 2048) +
    (includePodcastWorker ? 768 : 0) +
    (includeOllama ? 2800 : 0);

  const dockerComposeYaml = useMemo(() => {
    const lines: string[] = [
      'services:',
      '  surrealdb:',
      '    image: surrealdb/surrealdb:v2',
      '    command: start --user root --pass ${SURREAL_PASS} rocksdb:/mydata/mydatabase.db',
      '    ports:',
      `      - "${surrealPort}:8000"`,
      '    volumes:',
      '      - ./surreal_data:/mydata',
      ...(enforceScarcityCap
        ? ['    deploy:', '      resources:', '        limits:', '          memory: 1200M']
        : []),
      '',
      '  open_notebook:',
      '    image: lfnovo/open_notebook:latest',
      '    depends_on:',
      '      - surrealdb',
      '    ports:',
      `      - "${apiPort}:8502"`,
      '    environment:',
      '      - SURREAL_URL=ws://surrealdb:8000/rpc',
      '      - GEMINI_API_KEY=${GEMINI_API_KEY}',
      ...(includeOllama ? ['      - OLLAMA_API_BASE=http://ollama:11434'] : []),
      ...(enforceScarcityCap
        ? ['    deploy:', '      resources:', '        limits:', '          memory: 1024M']
        : [])
    ];

    if (includePodcastWorker) {
      lines.push(
        '',
        '  podcast_worker:',
        '    image: lfnovo/open_notebook:latest',
        '    command: ["uv", "run", "surreal-commands-worker"]',
        '    depends_on:',
        '      - surrealdb',
        '    environment:',
        '      - SURREAL_URL=ws://surrealdb:8000/rpc',
        '      - GEMINI_API_KEY=${GEMINI_API_KEY}',
        ...(enforceScarcityCap
          ? ['    deploy:', '      resources:', '        limits:', '          memory: 768M']
          : [])
      );
    }

    if (includeOllama) {
      lines.push(
        '',
        '  ollama:',
        '    image: ollama/ollama:latest',
        '    ports:',
        '      - "11434:11434"',
        '    volumes:',
        '      - ./ollama_models:/root/.ollama',
        ...(enforceScarcityCap
          ? ['    deploy:', '      resources:', '        limits:', '          memory: 2800M']
          : [])
      );
    }

    return lines.join('\n');
  }, [apiPort, surrealPort, includeOllama, includePodcastWorker, enforceScarcityCap]);

  const handleCopy = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
  };

  const handleDownloadCompose = () => {
    const blob = new Blob([dockerComposeYaml], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'docker-compose.open-notebook.yml';
    a.click();
    URL.revokeObjectURL(url);
    onTriggerReward('Exported open-notebook-boilerplate Compose stack', 35);
  };

  const tabBar = (
    <div className="flex flex-wrap items-center gap-1 bg-[#030d12]/90 border border-cyan-500/25 p-1">
      {[
        { id: 'notebooklm' as const, label: 'NotebookLM · MCP', icon: Terminal },
        { id: 'studio' as const, label: 'Open-Notebook', icon: BookMarked },
        { id: 'documents' as const, label: 'Document Analyzer', icon: FileUp },
        { id: 'semantic' as const, label: 'Semantic Search', icon: Cpu },
        { id: 'boilerplate' as const, label: 'Boilerplate Stack', icon: Server }
      ].map((t) => {
        const Icon = t.icon;
        const active = studioTab === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              audioEngine.playClick();
              setStudioTab(t.id);
            }}
            className={`px-3 py-2 min-h-[38px] text-xs font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              active
                ? 'bg-cyan-400 text-[#01070a] font-semibold'
                : 'text-slate-300 hover:text-cyan-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{t.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <section
      id={compactHeader ? undefined : 'stratum-notebooks'}
      data-stratum={compactHeader ? undefined : 'notebooks'}
      aria-labelledby="heading-brains"
      className={
        compactHeader
          ? 'relative w-full bg-[#020a0e] py-6 sm:py-8'
          : 'relative w-full bg-[#020a0e]/92 border-b border-cyan-500/20 py-14 lg:py-18'
      }
    >
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {compactHeader ? (
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-cyan-500/20">
            <div className="space-y-1">
              <div className="text-xs font-mono text-cyan-300">
                Cognitive Canopy · Open-Notebook &amp; Gemini NotebookLM
              </div>
              <h1 id="heading-brains" className="font-heraldic text-2xl sm:text-3xl text-[#f3dfb5] leading-tight">
                Notebooks Studio
              </h1>
            </div>
            {tabBar}
          </div>
        ) : (
          <ParallaxStratumBanner
            headingId="heading-brains"
            imageSrc={sceneCanopyImg}
            imageAlt="Dynamic Twin Brains holographic hemispheres connected by golden conduits"
            elevation="Elevation +2800m"
            stratumName="Cognitive Canopy · Dynamic Twin Brains"
            repoTag="notebooklm-py · notebooklm-mcp-cli · open-notebook · gemini-embedding-2"
            title="01. Notebooks Studio & Twin Brains Canopy"
            description="Operate multi-notebook Google Tenant workspaces via notebooklm-py and MCP tools, query your live HermesAgent VPS grounded in Open-Notebook sources, analyze documents, and balance Sovereign vs Cloud inference."
            accentClass="text-purple-300"
            actions={tabBar}
            onFocusMode={onFocusMode}
          />
        )}

        {/* Interactive Dynamic Twin Brains Routing Bar */}
        <div className="border border-purple-400/25 bg-[#041016] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono text-purple-300">Dynamic Twin Brains Inference Split</div>
            <div className="text-xs text-slate-300 tabular-nums">
              <strong className="text-purple-200">{localShare}% Sovereign Private</strong> (Local Memory &amp; VFS)
              <span className="mx-2 text-slate-500">⇄</span>
              <strong className="text-cyan-200">{100 - localShare}% Cloud Scale</strong> (Gemini 4 Synthesis &amp; Embeddings)
            </div>
          </div>

          <div className="flex items-center gap-3 w-full md:w-80">
            <span className="text-[11px] font-mono text-purple-300 shrink-0">Local</span>
            <input
              type="range"
              aria-label="Twin Brains local vs cloud split"
              min={10}
              max={90}
              step={5}
              value={localShare}
              onChange={(e) => setLocalShare(Number(e.target.value))}
              onMouseUp={() => handleTwinBrainsCommit(localShare)}
              onTouchEnd={() => handleTwinBrainsCommit(localShare)}
              className="w-full accent-purple-400 cursor-pointer"
            />
            <span className="text-[11px] font-mono text-cyan-300 shrink-0">Cloud</span>
          </div>
        </div>

        {/* ==================== TAB 0: GOOGLE TENANT NOTEBOOKLM-PY & MCP-CLI ==================== */}
        {studioTab === 'notebooklm' && (
          <NotebookLmTenantStudio onTriggerReward={onTriggerReward} />
        )}

        {/* ==================== TAB 1: OPEN-NOTEBOOK RESEARCH & SYNTHESIS STUDIO ==================== */}
        {studioTab === 'studio' && activeNotebook && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs font-mono text-slate-300 tabular-nums">
                  {activeNotebook.title} · {activeNotebook.sources.length} Sources
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddSource((v) => !v)}
                  className="px-3 py-1.5 min-h-[36px] border border-emerald-500/40 bg-[#041016] hover:bg-emerald-500/15 text-emerald-200 text-xs font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>{showAddSource ? 'Close' : 'Add Source'}</span>
                </button>
              </div>

              {showAddSource && (
                <form
                  onSubmit={handleAddSource}
                  className="p-4 bg-[#041016] border border-emerald-500/30 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={srcTitle}
                      onChange={(e) => setSrcTitle(e.target.value)}
                      placeholder="Source title"
                      className="sm:col-span-2 px-3 py-2 min-h-[38px] bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 focus:outline-none focus:border-cyan-400"
                    />
                    <select
                      value={srcType}
                      onChange={(e) => setSrcType(e.target.value as NotebookSourceType)}
                      className="px-3 py-2 min-h-[38px] bg-[#01070a] border border-cyan-500/25 text-xs font-mono text-cyan-50 focus:outline-none focus:border-cyan-400"
                    >
                      <option value="markdown">Markdown</option>
                      <option value="note">Note</option>
                      <option value="vfs">VFS Artifact</option>
                    </select>
                  </div>
                  <textarea
                    rows={4}
                    value={srcContent}
                    onChange={(e) => setSrcContent(e.target.value)}
                    placeholder="Paste research notes, architecture specs, or VFS telemetry..."
                    className="w-full px-3 py-2 bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 focus:outline-none focus:border-cyan-400"
                  />
                  {srcError && <p className="text-xs text-rose-300 font-mono">{srcError}</p>}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isAddingSource}
                      className="px-4 py-2 min-h-[38px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold cursor-pointer"
                    >
                      {isAddingSource ? 'Ingesting...' : 'Ingest Source'}
                    </button>
                  </div>
                </form>
              )}

              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Full-text filter across notebook sources..."
                  className="w-full pl-9 pr-3 py-2.5 min-h-[40px] bg-[#041016] border border-cyan-500/20 text-xs text-cyan-50 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="divide-y divide-cyan-500/15 border border-cyan-500/20 bg-[#041016]">
                {filteredSources.length === 0 ? (
                  <div className="p-5 text-xs text-slate-400">
                    No notebook sources match your filter.
                  </div>
                ) : (
                  filteredSources.map((src) => {
                    const checked = selectedSourceIds.includes(src.id);
                    return (
                      <div key={src.id} className="p-4 space-y-2 hover:bg-[#06161f] transition-colors">
                        <div className="flex items-start justify-between gap-3">
                          <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSourceSelection(src.id)}
                              className="mt-0.5 accent-emerald-400"
                            />
                            <span className="text-sm font-medium text-cyan-50 leading-snug">
                              {src.title}
                            </span>
                          </label>
                          <button
                            type="button"
                            aria-label={`Remove ${src.title}`}
                            onClick={() => handleDeleteSource(src.id)}
                            className="p-1.5 text-slate-500 hover:text-rose-400 shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed line-clamp-3 pl-6">
                          {src.content}
                        </p>
                        <div className="pl-6 flex items-center gap-2 text-[11px] font-mono text-slate-400 tabular-nums">
                          <span>{src.type}</span>
                          <span aria-hidden="true">·</span>
                          <span>{src.wordCount} words</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <form
                onSubmit={handleSynthesize}
                className="border border-cyan-500/20 bg-[#041016] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs font-mono text-cyan-300">
                    Multi-Source Synthesis Studio · {selectedSourceIds.length || activeNotebook.sources.length} Active Sources
                  </div>
                  <div className="flex items-center gap-1 bg-[#01070a] border border-cyan-500/20 p-1">
                    {[
                      { id: 'brief' as const, label: 'Executive Brief' },
                      { id: 'faq' as const, label: 'Technical FAQ' },
                      { id: 'podcast' as const, label: 'Podcast Script' }
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSynthMode(m.id)}
                        className={`px-3 py-1.5 min-h-[34px] text-xs font-mono whitespace-nowrap cursor-pointer ${
                          synthMode === m.id
                            ? 'bg-emerald-500/20 text-emerald-100 font-semibold'
                            : 'text-slate-400 hover:text-emerald-100'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={focusPrompt}
                    onChange={(e) => setFocusPrompt(e.target.value)}
                    placeholder="Optional angle (e.g., focus on 8GB RAM tradeoffs between SurrealDB and Hermes)..."
                    className="flex-1 px-3.5 py-2.5 min-h-[40px] bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    disabled={isSynthesizing || activeNotebook.sources.length === 0}
                    className="px-4 py-2.5 min-h-[40px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    {synthMode === 'podcast' ? (
                      <Mic className="w-3.5 h-3.5" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{isSynthesizing ? 'Synthesizing...' : 'Generate Artifact'}</span>
                  </button>
                </div>

                {synthError && (
                  <div className="p-3.5 bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{synthError}</span>
                  </div>
                )}
              </form>

              {/* Grounded Hermes VPS Bridge (Open-Notebook <-> HermesAgent <-> Gemini NotebookLM) */}
              <form
                onSubmit={handleAskHermesVps}
                className="border border-amber-400/25 bg-[#041016] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-mono text-amber-300">
                    <Server className="w-4 h-4 shrink-0" />
                    <span>Universal LLM &amp; Hermes Bridge · Grounded in Sources</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    Bifrost 5-Gate · {selectedSourceIds.length || activeNotebook.sources.length} Sources Attached
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <select
                    aria-label="Select Universal LLM provider for grounded synthesis"
                    value={universalProvider}
                    onChange={(e) => setUniversalProvider(e.target.value)}
                    className="px-3 py-2.5 min-h-[40px] bg-[#01070a] border border-cyan-500/25 text-xs font-mono text-cyan-100 focus:outline-none focus:border-amber-400 cursor-pointer"
                  >
                    <option value="auto">Omni-Router (Auto)</option>
                    <option value="hermes">HermesAgent VPS</option>
                    <option value="gemini">Google Gemini</option>
                    <option value="openai">OpenAI</option>
                    <option value="anthropic">Anthropic Claude</option>
                    <option value="openrouter">OpenRouter</option>
                    <option value="groq">Groq LPU</option>
                    <option value="deepseek">DeepSeek</option>
                    <option value="ollama">Ollama Local</option>
                  </select>
                  <input
                    type="text"
                    value={hermesPrompt}
                    onChange={(e) => setHermesPrompt(e.target.value)}
                    placeholder="Reason over the checked Open-Notebook sources via Bifrost..."
                    className="flex-1 px-3.5 py-2.5 min-h-[40px] bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    disabled={isAskingHermes || !hermesPrompt.trim()}
                    className="px-4 py-2.5 min-h-[40px] bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Server className="w-3.5 h-3.5" />
                    <span>{isAskingHermes ? 'Routing...' : 'Run Grounded'}</span>
                  </button>
                </div>

                {hermesBridgeError && (
                  <div className="p-3 bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{hermesBridgeError}</span>
                  </div>
                )}

                {hermesBridgeResult && (
                  <div className="p-4 bg-[#01070a] border border-emerald-500/35 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="text-emerald-300 font-semibold">
                        Hermes VPS Reply · {hermesBridgeResult.model}
                      </span>
                      <span className="text-slate-400 tabular-nums">{hermesBridgeResult.latencyMs} ms</span>
                    </div>
                    <pre className="text-xs sm:text-sm text-slate-100 whitespace-pre-wrap font-sans leading-relaxed max-h-[260px] overflow-y-auto">
                      {hermesBridgeResult.reply}
                    </pre>
                    <div className="pt-2 border-t border-cyan-500/15 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void ingestSourceDirectly(
                            `Hermes VPS Note · ${hermesBridgeResult.model}`,
                            'markdown',
                            hermesBridgeResult.reply
                          ).then(() => {
                            setHermesBridgeNotice('Saved into Open-Notebook');
                            setTimeout(() => setHermesBridgeNotice(null), 2600);
                          });
                        }}
                        className="px-3 py-1.5 min-h-[34px] border border-emerald-500/40 bg-[#041016] hover:bg-emerald-500/15 text-emerald-200 text-[11px] font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <FilePlus2 className="w-3.5 h-3.5" />
                        <span>Save to Open-Notebook</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePushHermesToNotebookLm()}
                        className="px-3 py-1.5 min-h-[34px] border border-cyan-500/40 bg-[#041016] hover:bg-cyan-500/15 text-cyan-200 text-[11px] font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Push to NotebookLM</span>
                      </button>
                      {hermesBridgeNotice && (
                        <span className="text-[11px] font-mono text-emerald-300 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>{hermesBridgeNotice}</span>
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </form>

              <div className="space-y-4">
                {activeNotebook.artifacts.map((art) => (
                  <article
                    key={art.id}
                    className="border border-cyan-500/20 bg-[#041016] p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-3">
                      <div>
                        <h3 className="text-sm font-semibold text-amber-50">{art.title}</h3>
                        <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                          {art.mode} · {art.model} · {art.sourceCount} sources
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(art.id, art.outputMarkdown)}
                        className="px-3 py-1.5 min-h-[34px] border border-cyan-500/25 bg-[#01070a] hover:border-cyan-400 text-xs font-mono text-slate-300 flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedId === art.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="text-xs sm:text-sm text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
                      {art.outputMarkdown}
                    </pre>
                  </article>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: MULTIMODAL DOCUMENT & FILE ANALYZER ==================== */}
        {studioTab === 'documents' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleAnalyzeDocument}
              className="lg:col-span-5 border border-cyan-500/25 bg-[#041016] p-5 space-y-4"
            >
              <div>
                <h3 className="text-sm font-semibold text-amber-100">Multimodal Document &amp; File Upload</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Supports <code className="font-mono text-cyan-300">.pdf</code>,{' '}
                  <code className="font-mono text-cyan-300">.docx</code>,{' '}
                  <code className="font-mono text-cyan-300">.xlsx</code>,{' '}
                  <code className="font-mono text-cyan-300">.pptx</code>,{' '}
                  <code className="font-mono text-cyan-300">.txt</code>,{' '}
                  <code className="font-mono text-cyan-300">.md</code>,{' '}
                  <code className="font-mono text-cyan-300">.csv</code>, and images up to 12 MB.
                </p>
              </div>

              <label className="block border border-dashed border-cyan-400/40 bg-[#01070a] p-5 text-center cursor-pointer hover:border-cyan-300 transition-colors">
                <FileUp className="w-6 h-6 text-cyan-300 mx-auto mb-2" />
                <div className="text-xs font-mono text-cyan-100">
                  {docFile ? `${docFile.name} (${docFile.sizeKB} KB)` : 'Choose document or image to analyze'}
                </div>
                <input
                  type="file"
                  accept=".pdf,.docx,.xlsx,.pptx,.txt,.md,.csv,.json,image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>

              <div className="grid grid-cols-3 gap-1.5 bg-[#01070a] border border-cyan-500/20 p-1">
                {[
                  { id: 'summary' as const, label: 'Summarize' },
                  { id: 'extract' as const, label: 'Extract Data' },
                  { id: 'qa' as const, label: 'Grounded Q&A' }
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDocMode(m.id)}
                    className={`py-2 text-xs font-mono cursor-pointer ${
                      docMode === m.id
                        ? 'bg-emerald-500/20 text-emerald-200 font-semibold'
                        : 'text-slate-400 hover:text-cyan-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {docMode === 'qa' && (
                <input
                  type="text"
                  value={docQuestion}
                  onChange={(e) => setDocQuestion(e.target.value)}
                  placeholder="Ask a specific question about the uploaded file..."
                  className="w-full px-3 py-2 min-h-[40px] bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 focus:outline-none focus:border-cyan-400"
                />
              )}

              {docError && (
                <div className="p-3 bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{docError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={!docFile || isAnalyzingDoc}
                className="w-full px-4 py-2.5 min-h-[42px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold cursor-pointer"
              >
                {isAnalyzingDoc ? 'Analyzing with Gemini 4 Hydrogen...' : 'Analyze Document'}
              </button>
            </form>

            <div className="lg:col-span-7 border border-cyan-500/20 bg-[#041016] p-5 min-h-[340px] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-3">
                <span className="text-xs font-mono text-cyan-300">
                  {docResult
                    ? `Analysis · ${docResult.fileName} (${docResult.elapsedMs}ms)`
                    : 'Document Extraction Output'}
                </span>
                {docResult && activeNotebook && (
                  <button
                    type="button"
                    onClick={() => {
                      void ingestSourceDirectly(
                        `Doc Analysis: ${docResult.fileName}`,
                        'markdown',
                        docResult.analysisMarkdown
                      );
                    }}
                    className="px-3 py-1.5 border border-amber-400/50 bg-[#01070a] hover:bg-amber-400/15 text-amber-200 text-xs font-mono flex items-center gap-1.5 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Add to Notebook Sources</span>
                  </button>
                )}
              </div>

              {docResult ? (
                <pre className="text-xs sm:text-sm text-slate-100 whitespace-pre-wrap font-sans leading-relaxed max-h-[440px] overflow-y-auto">
                  {docResult.analysisMarkdown}
                </pre>
              ) : (
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  Upload any PDF, Word doc, spreadsheet, presentation, markdown spec, or diagram to extract structured
                  insights with <code className="font-mono text-cyan-300">gemini-4-hydrogen</code> and ingest them
                  straight into your Open-Notebook workspace.
                </p>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: SMART SEMANTIC SEARCH & MATCH (gemini-embedding-2) ==================== */}
        {studioTab === 'semantic' && (
          <div className="border border-cyan-500/25 bg-[#041016] p-5 sm:p-6 space-y-5">
            <form onSubmit={handleRunSemanticMatch} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-mono text-cyan-300 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-purple-300" />
                  <span>Cross-Stratum Vector Search (Notebook Sources + Apex Skills)</span>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  gemini-embedding-2 · Cosine Similarity
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={semanticQuery}
                  onChange={(e) => setSemanticQuery(e.target.value)}
                  placeholder="Describe the concept or engineering problem to match semantically..."
                  className="flex-1 px-3.5 py-2.5 min-h-[42px] bg-[#01070a] border border-cyan-500/25 text-xs sm:text-sm text-cyan-50 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={isMatching || !semanticQuery.trim()}
                  className="px-5 py-2.5 min-h-[42px] bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold shrink-0 cursor-pointer"
                >
                  {isMatching ? 'Embedding...' : 'Rank Matches'}
                </button>
              </div>
            </form>

            {semanticError && (
              <div className="p-3 bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{semanticError}</span>
              </div>
            )}

            {semanticResult && (
              <div className="space-y-3">
                <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                  Ranked {semanticResult.matches.length} records · {semanticResult.dimensions}-dim vectors ·{' '}
                  {semanticResult.elapsedMs}ms
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {semanticResult.matches.slice(0, 8).map((row) => (
                    <div
                      key={row.id}
                      className="p-4 bg-[#01070a] border border-cyan-500/20 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs sm:text-sm font-semibold text-amber-100 truncate">
                          {row.title}
                        </span>
                        <span className="text-xs font-mono font-semibold text-emerald-300 tabular-nums shrink-0">
                          {row.matchPercent}%
                        </span>
                      </div>
                      <div className="h-1.5 bg-[#071822] overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-purple-400 via-cyan-400 to-emerald-400"
                          style={{ width: `${row.matchPercent}%` }}
                        />
                      </div>
                      <div className="text-[11px] font-mono text-cyan-300/80">{row.kind}</div>
                      <p className="text-xs text-slate-400 line-clamp-2">{row.snippet}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 4: OPEN-NOTEBOOK-BOILERPLATE DOCKER COMPOSE GENERATOR ==================== */}
        {studioTab === 'boilerplate' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 border border-cyan-500/20 bg-[#041016] p-6 space-y-5">
              <div>
                <h3 className="text-base font-semibold text-amber-50">
                  Self-Hosted Stack Configurator
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Tailor your <code className="font-mono text-cyan-300">open-notebook-boilerplate</code> containers
                  and verify memory footprint against the 8,192 MB Scarcity cap.
                </p>
              </div>

              <div className="space-y-3 text-xs font-mono">
                <label className="flex items-center justify-between gap-3 p-3 bg-[#01070a] border border-cyan-500/15 cursor-pointer">
                  <span className="text-cyan-100">Podcast Worker Queue</span>
                  <input
                    type="checkbox"
                    checked={includePodcastWorker}
                    onChange={(e) => setIncludePodcastWorker(e.target.checked)}
                    className="accent-emerald-400"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 p-3 bg-[#01070a] border border-cyan-500/15 cursor-pointer">
                  <span className="text-cyan-100">Local Ollama Container</span>
                  <input
                    type="checkbox"
                    checked={includeOllama}
                    onChange={(e) => setIncludeOllama(e.target.checked)}
                    className="accent-emerald-400"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 p-3 bg-[#01070a] border border-cyan-500/15 cursor-pointer">
                  <span className="text-cyan-100">Enforce 8GB Scarcity Cgroup Caps</span>
                  <input
                    type="checkbox"
                    checked={enforceScarcityCap}
                    onChange={(e) => setEnforceScarcityCap(e.target.checked)}
                    className="accent-emerald-400"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                <label className="space-y-1">
                  <span className="text-slate-400">UI / API Port</span>
                  <input
                    type="text"
                    value={apiPort}
                    onChange={(e) => setApiPort(e.target.value.replace(/[^0-9]/g, '').slice(0, 5) || '8502')}
                    className="w-full px-3 py-2 min-h-[38px] bg-[#01070a] border border-cyan-500/25 text-cyan-100 tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">SurrealDB Port</span>
                  <input
                    type="text"
                    value={surrealPort}
                    onChange={(e) => setSurrealPort(e.target.value.replace(/[^0-9]/g, '').slice(0, 5) || '8000')}
                    className="w-full px-3 py-2 min-h-[38px] bg-[#01070a] border border-cyan-500/25 text-cyan-100 tabular-nums"
                  />
                </label>
              </div>

              <div className="space-y-2 pt-2 border-t border-cyan-500/15">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-slate-400">Estimated Stack RAM</span>
                  <span className={estimatedRamMB > 6200 ? 'text-amber-300 font-semibold' : 'text-emerald-300'}>
                    {estimatedRamMB.toLocaleString()} / 8,192 MB
                  </span>
                </div>
                <div className="h-2 bg-[#01070a] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      estimatedRamMB > 6200 ? 'bg-amber-400' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, Math.round((estimatedRamMB / 8192) * 100))}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 border border-cyan-500/20 bg-[#041016]">
              <div className="px-5 py-3.5 border-b border-cyan-500/15 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-mono text-cyan-300">docker-compose.open-notebook.yml</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy('compose', dockerComposeYaml)}
                    className="px-3 py-1.5 min-h-[36px] border border-cyan-500/25 bg-[#01070a] hover:border-cyan-400 text-xs font-mono text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === 'compose' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === 'compose' ? 'Copied' : 'Copy YAML'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCompose}
                    className="px-3.5 py-1.5 min-h-[36px] bg-emerald-500 hover:bg-emerald-400 text-[#01070a] text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              </div>
              <pre className="p-5 bg-[#01070a] text-xs font-mono text-emerald-100 leading-relaxed overflow-x-auto">
                {dockerComposeYaml}
              </pre>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
