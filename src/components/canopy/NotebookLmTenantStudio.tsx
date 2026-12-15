import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Download,
  FileText,
  GitBranch,
  Headphones,
  HelpCircle,
  Layers,
  Link2,
  Play,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Terminal,
  Trash2,
  Wrench
} from 'lucide-react';
import { useFirebaseAuth } from '../../runtime/FirebaseAuthContext';
import type {
  NlmMindMapNode,
  NlmSourceKind,
  NlmStudioArtifact,
  NlmStudioArtifactType,
  NotebookLmTenantSnapshot
} from '../../types/tenantHubTypes';
import { audioEngine } from '../../utils/audioEngine';

interface NotebookLmTenantStudioProps {
  onTriggerReward: (label: string, xpDelta: number) => void;
}

const STUDIO_GENERATORS: Array<{
  type: NlmStudioArtifactType;
  label: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    type: 'audio_overview',
    label: 'Audio Overview',
    subtitle: '2-Host WAV Podcast',
    icon: Headphones
  },
  {
    type: 'briefing_doc',
    label: 'Briefing Doc',
    subtitle: 'Executive Report',
    icon: FileText
  },
  {
    type: 'flashcards',
    label: 'Flashcards',
    subtitle: 'Interactive Deck',
    icon: Layers
  },
  {
    type: 'quiz',
    label: 'Quiz',
    subtitle: 'Scored Mastery Check',
    icon: HelpCircle
  },
  {
    type: 'mind_map',
    label: 'Mind Map',
    subtitle: 'Concept Tree',
    icon: GitBranch
  },
  {
    type: 'slide_deck',
    label: 'Slide Deck',
    subtitle: 'Speaker Outline',
    icon: BookOpen
  }
];

const MindMapTree: React.FC<{ node: NlmMindMapNode; depth?: number }> = ({
  node,
  depth = 0
}) => {
  const borderClass =
    depth === 0
      ? 'border-amber-400/60 bg-amber-400/10 text-amber-100 font-heraldic'
      : depth === 1
        ? 'border-cyan-400/45 bg-cyan-400/10 text-cyan-100 font-mono text-xs'
        : 'border-emerald-400/35 bg-[#04141c] text-slate-200 text-xs';

  return (
    <div className="space-y-2">
      <div className={`inline-block px-3 py-1.5 border ${borderClass}`}>{node.label}</div>
      {node.children && node.children.length > 0 && (
        <div className="pl-5 ml-3 border-l border-cyan-500/25 space-y-2.5">
          {node.children.map((child, idx) => (
            <MindMapTree key={`${child.label}-${idx}`} node={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
};

export const NotebookLmTenantStudio: React.FC<NotebookLmTenantStudioProps> = ({
  onTriggerReward
}) => {
  const { user, signIn } = useFirebaseAuth();

  const [snapshot, setSnapshot] = useState<NotebookLmTenantSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [panelTab, setPanelTab] = useState<'studio' | 'cli' | 'mcp'>('studio');

  // New notebook inline form
  const [showCreateNb, setShowCreateNb] = useState(false);
  const [newNbTitle, setNewNbTitle] = useState('');
  const [creatingNb, setCreatingNb] = useState(false);

  // Source ingestion
  const [sourceKind, setSourceKind] = useState<NlmSourceKind>('url');
  const [sourceTitle, setSourceTitle] = useState('');
  const [sourceUri, setSourceUri] = useState('');
  const [sourceContent, setSourceContent] = useState('');
  const [addingSource, setAddingSource] = useState(false);

  // RAG chat
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);

  // Studio artifact generation
  const [focusPrompt, setFocusPrompt] = useState('');
  const [generatingType, setGeneratingType] = useState<NlmStudioArtifactType | null>(null);
  const [selectedArtifactId, setSelectedArtifactId] = useState<string>('');
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});

  // CLI Workbench
  const [cliInput, setCliInput] = useState('nlm list');
  const [runningCli, setRunningCli] = useState(false);

  // MCP JSON-RPC Runner
  const [selectedMcpTool, setSelectedMcpTool] = useState('notebook_list');
  const [mcpArgsText, setMcpArgsText] = useState('{}');
  const [mcpResponse, setMcpResponse] = useState<string | null>(null);
  const [runningMcp, setRunningMcp] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);

  const fetchSnapshot = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/notebooklm/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as NotebookLmTenantSnapshot;
      setSnapshot(data);
      const activeNb =
        data.notebooks.find((n) => n.id === data.activeNotebookId) || data.notebooks[0];
      if (activeNb?.artifacts[0]) {
        setSelectedArtifactId((prev) => prev || activeNb.artifacts[0].id);
      }
    } catch {
      setError('Could not load Google Tenant NotebookLM workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSnapshot();
  }, [fetchSnapshot]);

  const activeNotebook =
    snapshot?.notebooks.find((n) => n.id === snapshot.activeNotebookId) ||
    snapshot?.notebooks[0] ||
    null;

  const activeArtifact: NlmStudioArtifact | null =
    activeNotebook?.artifacts.find((a) => a.id === selectedArtifactId) ||
    activeNotebook?.artifacts[0] ||
    null;

  const handleSelectNotebook = async (notebookId: string) => {
    audioEngine.playClick();
    setError(null);
    const res = await fetch(`/api/notebooklm/notebooks/${notebookId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ activate: true })
    });
    const data = await res.json();
    if (res.ok && data.state) {
      setSnapshot(data.state);
      const nb = (data.state as NotebookLmTenantSnapshot).notebooks.find(
        (n) => n.id === notebookId
      );
      setSelectedArtifactId(nb?.artifacts[0]?.id || '');
    }
  };

  const handleCreateNotebook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNbTitle.trim()) return;
    audioEngine.playClick();
    setCreatingNb(true);
    setError(null);
    try {
      const res = await fetch('/api/notebooklm/notebooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newNbTitle.trim(),
          tenantEmail: user?.email || undefined
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create notebook.');
      setSnapshot(data.state);
      setNewNbTitle('');
      setShowCreateNb(false);
      setSelectedArtifactId('');
      onTriggerReward(`Created Google Tenant notebook "${data.notebook.title}"`, 30);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create notebook.');
    } finally {
      setCreatingNb(false);
    }
  };

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNotebook) return;
    audioEngine.playClick();
    setAddingSource(true);
    setError(null);
    try {
      const res = await fetch('/api/notebooklm/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notebookId: activeNotebook.id,
          kind: sourceKind,
          title: sourceTitle.trim(),
          uri: sourceUri.trim() || undefined,
          content: sourceContent.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not ingest source.');
      setSnapshot(data.state);
      setSourceTitle('');
      setSourceUri('');
      setSourceContent('');
      onTriggerReward(`Ingested NotebookLM source "${data.source.title}"`, 30);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add source.');
    } finally {
      setAddingSource(false);
    }
  };

  const handleRemoveSource = async (sourceId: string) => {
    if (!activeNotebook) return;
    audioEngine.playClick();
    const res = await fetch(`/api/notebooklm/sources/${activeNotebook.id}/${sourceId}`, {
      method: 'DELETE'
    });
    const data = await res.json();
    if (res.ok && data.state) setSnapshot(data.state);
  };

  const handleAskRag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNotebook || !question.trim()) return;
    audioEngine.playClick();
    setAsking(true);
    setError(null);
    try {
      const res = await fetch('/api/notebooklm/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notebookId: activeNotebook.id,
          question: question.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Grounded query failed.');
      setSnapshot(data.state);
      setQuestion('');
      onTriggerReward('Grounded NotebookLM RAG query answered', 25);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'RAG query failed.');
    } finally {
      setAsking(false);
    }
  };

  const handleGenerateArtifact = async (artifactType: NlmStudioArtifactType) => {
    if (!activeNotebook) return;
    audioEngine.playClick();
    setGeneratingType(artifactType);
    setError(null);
    setFlippedCards({});
    setQuizAnswers({});
    try {
      const res = await fetch('/api/notebooklm/studio/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notebookId: activeNotebook.id,
          artifactType,
          focus: focusPrompt.trim(),
          synthesizeAudio: artifactType === 'audio_overview'
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Artifact generation failed.');
      setSnapshot(data.state);
      if (data.artifact?.id) setSelectedArtifactId(data.artifact.id);
      onTriggerReward(`Synthesized NotebookLM ${artifactType.replace('_', ' ')}`, 45);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Studio generation failed.');
    } finally {
      setGeneratingType(null);
    }
  };

  const handleRunCli = async (cmdOverride?: string) => {
    const command = (cmdOverride ?? cliInput).trim();
    if (!command) return;
    audioEngine.playClick();
    setRunningCli(true);
    setError(null);
    try {
      const res = await fetch('/api/notebooklm/cli', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command })
      });
      const data = await res.json();
      if (data.state) setSnapshot(data.state);
      if (!res.ok && data.error) setError(data.error);
      else onTriggerReward(`Executed CLI: ${command.slice(0, 28)}`, 20);
    } catch {
      setError('CLI request failed.');
    } finally {
      setRunningCli(false);
    }
  };

  const handleInvokeMcp = async () => {
    audioEngine.playClick();
    setRunningMcp(true);
    setError(null);
    try {
      let parsedArgs: Record<string, unknown> = {};
      if (mcpArgsText.trim()) {
        parsedArgs = JSON.parse(mcpArgsText);
      }
      const res = await fetch('/api/notebooklm/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: {
            name: selectedMcpTool,
            arguments: parsedArgs
          }
        })
      });
      const data = await res.json();
      if (data?.result?.state) setSnapshot(data.result.state);
      setMcpResponse(
        JSON.stringify(
          data.error ? data.error : data.result?.structuredContent ?? data,
          null,
          2
        )
      );
      if (res.ok && !data.error) {
        onTriggerReward(`MCP tool ${selectedMcpTool} executed`, 25);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON arguments or MCP call failed.');
    } finally {
      setRunningMcp(false);
    }
  };

  const handleCopyMcpConfig = async () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const config = {
      mcpServers: {
        'camelot-notebooklm': {
          transport: 'http-jsonrpc',
          url: `${origin}/api/notebooklm/mcp`,
          tenant: user?.email || 'google-tenant://camelot-os',
          cliFallback: 'uvx notebooklm-mcp-cli'
        }
      }
    };
    await navigator.clipboard.writeText(JSON.stringify(config, null, 2));
    setCopiedConfig(true);
    setTimeout(() => setCopiedConfig(false), 2200);
  };

  const handleDownloadJsonArtifact = (artifact: NlmStudioArtifact) => {
    const blob = new Blob([JSON.stringify(artifact, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${artifact.type}-${artifact.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadWav = (artifact: NlmStudioArtifact) => {
    if (!artifact.audioBase64) return;
    const link = document.createElement('a');
    link.href = `data:${artifact.audioMimeType || 'audio/wav'};base64,${artifact.audioBase64}`;
    link.download = `${artifact.id}-audio-overview.wav`;
    link.click();
  };

  if (loading && !snapshot) {
    return (
      <div className="p-10 border border-cyan-500/20 bg-[#020c11] text-center font-mono text-xs text-cyan-300 flex items-center justify-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin" />
        <span>Hydrating Google Tenant NotebookLM &amp; MCP workspace...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Google Tenant Identity & Notebook Control Strip */}
      <div className="p-4 sm:p-5 border border-cyan-400/30 bg-[#020c12] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span className="text-[#f2bd62] font-semibold tracking-wider">
              GOOGLE TENANT · NOTEBOOKLM-PY + MCP-CLI
            </span>
            <span aria-hidden="true" className="text-cyan-900">·</span>
            <span className="text-emerald-300">
              {user?.email ? `Tenant: ${user.email}` : 'Tenant: camelot-os.google.tenant'}
            </span>
            {!user && (
              <button
                type="button"
                onClick={() => void signIn()}
                className="underline text-cyan-300 hover:text-cyan-200 cursor-pointer"
              >
                Bind Google Account
              </button>
            )}
          </div>
          <p className="text-xs text-slate-400">
            Programmatic multi-notebook engine, SSRF-safe URL ingestion, 6 Studio artifacts with playable Gemini 3.8 dual-host WAV, `nlm`/`notebooklm` CLI, and live JSON-RPC 2.0 MCP server.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select Google Tenant Notebook"
            value={activeNotebook?.id || ''}
            onChange={(e) => void handleSelectNotebook(e.target.value)}
            className="px-3 py-2 min-h-[38px] bg-[#04141d] border border-cyan-500/35 text-xs font-mono text-cyan-100 max-w-[240px]"
          >
            {snapshot?.notebooks.map((nb) => (
              <option key={nb.id} value={nb.id}>
                {nb.title} ({nb.sources.length} src)
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowCreateNb((v) => !v)}
            className="px-3 py-2 min-h-[38px] border border-amber-400/50 bg-[#04141d] hover:bg-amber-400/15 text-xs font-mono text-amber-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Notebook</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyMcpConfig()}
            className="px-3 py-2 min-h-[38px] border border-cyan-500/35 bg-[#04141d] hover:border-cyan-400 text-xs font-mono text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copiedConfig ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedConfig ? 'Copied mcp.json' : 'Copy mcp.json'}</span>
          </button>
        </div>
      </div>

      {showCreateNb && (
        <form
          onSubmit={handleCreateNotebook}
          className="p-4 border border-amber-400/40 bg-[#041118] flex flex-wrap items-center gap-3"
        >
          <input
            type="text"
            value={newNbTitle}
            onChange={(e) => setNewNbTitle(e.target.value)}
            placeholder="New Google Tenant notebook title..."
            className="flex-1 min-w-[220px] px-3 py-2 bg-[#020a0e] border border-cyan-500/30 text-sm text-cyan-50 placeholder:text-slate-500"
            required
          />
          <button
            type="submit"
            disabled={creatingNb}
            className="px-4 py-2 min-h-[38px] bg-amber-400 hover:bg-amber-300 text-[#01070a] text-xs font-mono font-semibold cursor-pointer disabled:opacity-50"
          >
            {creatingNb ? 'Creating...' : 'Create Notebook'}
          </button>
        </form>
      )}

      {error && (
        <div className="p-3.5 border border-rose-500/45 bg-rose-950/35 text-xs font-mono text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Sub-mode switcher: Studio & RAG | CLI Workbench | MCP JSON-RPC */}
      <div className="flex flex-wrap items-center gap-2 border-b border-cyan-500/20 pb-3">
        {[
          { id: 'studio' as const, label: 'Sources, RAG & Studio Artifacts', icon: Sparkles },
          { id: 'cli' as const, label: 'nlm / notebooklm CLI', icon: Terminal },
          { id: 'mcp' as const, label: 'MCP JSON-RPC 2.0 Tools', icon: Wrench }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = panelTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                audioEngine.playClick();
                setPanelTab(tab.id);
              }}
              className={`px-3.5 py-2 min-h-[38px] border text-xs font-mono inline-flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'border-cyan-400 bg-cyan-400/15 text-cyan-100 font-semibold'
                  : 'border-cyan-500/20 bg-[#030d12] text-slate-300 hover:text-cyan-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ================= TAB 1: SOURCES, RAG CHAT & 6 STUDIO ARTIFACTS ================= */}
      {panelTab === 'studio' && activeNotebook && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left Column: Sources + Add URL/Note */}
          <div className="xl:col-span-4 space-y-4">
            <div className="p-4 border border-cyan-500/25 bg-[#020b10] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-heraldic text-sm text-[#f2dfb9]">
                  Sources ({activeNotebook.sources.length})
                </h3>
                <span className="font-mono text-[10px] text-cyan-300">URL · TEXT · DRIVE</span>
              </div>

              <form onSubmit={handleAddSource} className="space-y-2.5 pt-1">
                <div className="grid grid-cols-3 gap-1">
                  {(['url', 'text', 'drive'] as NlmSourceKind[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setSourceKind(k)}
                      className={`py-1.5 text-[11px] font-mono border uppercase cursor-pointer ${
                        sourceKind === k
                          ? 'border-cyan-400 bg-cyan-400/15 text-cyan-100'
                          : 'border-cyan-500/20 bg-[#041219] text-slate-400'
                      }`}
                    >
                      {k}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={sourceTitle}
                  onChange={(e) => setSourceTitle(e.target.value)}
                  placeholder={sourceKind === 'url' ? 'Optional label (auto-detected)' : 'Source title'}
                  className="w-full px-3 py-2 bg-[#041219] border border-cyan-500/25 text-xs text-cyan-50 placeholder:text-slate-500"
                />

                {(sourceKind === 'url' || sourceKind === 'drive') && (
                  <input
                    type="text"
                    value={sourceUri}
                    onChange={(e) => setSourceUri(e.target.value)}
                    placeholder={
                      sourceKind === 'url'
                        ? 'https://example.com/article'
                        : 'drive://workspace/spec-doc-id'
                    }
                    className="w-full px-3 py-2 bg-[#041219] border border-cyan-500/25 text-xs font-mono text-cyan-100 placeholder:text-slate-500"
                    required={sourceKind === 'url'}
                  />
                )}

                {sourceKind !== 'url' && (
                  <textarea
                    rows={3}
                    value={sourceContent}
                    onChange={(e) => setSourceContent(e.target.value)}
                    placeholder="Paste source notes, Markdown, or Drive excerpt..."
                    className="w-full px-3 py-2 bg-[#041219] border border-cyan-500/25 text-xs text-cyan-50 placeholder:text-slate-500 resize-y"
                    required
                  />
                )}

                <button
                  type="submit"
                  disabled={addingSource}
                  className="w-full py-2 min-h-[38px] bg-cyan-400 hover:bg-cyan-300 text-[#01070a] text-xs font-mono font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>{addingSource ? 'Ingesting...' : 'Ingest Source'}</span>
                </button>
              </form>

              <div className="divide-y divide-cyan-500/15 max-h-[260px] overflow-y-auto pt-2">
                {activeNotebook.sources.map((src, idx) => (
                  <div key={src.id} className="py-2.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-cyan-50 truncate">
                        <span className="font-mono text-amber-300 mr-1.5">[{idx + 1}]</span>
                        {src.title}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        {src.kind.toUpperCase()} · {src.wordCount} words
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRemoveSource(src.id)}
                      aria-label={`Remove ${src.title}`}
                      className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Grounded RAG Chat */}
            <div className="p-4 border border-cyan-500/25 bg-[#020b10] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-heraldic text-sm text-[#f2dfb9]">Grounded RAG Chat</h3>
                <span className="font-mono text-[10px] text-emerald-300">CITATIONS ON</span>
              </div>

              <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                {activeNotebook.chat.map((turn) => (
                  <div
                    key={turn.id}
                    className={`p-2.5 border text-xs leading-relaxed ${
                      turn.role === 'user'
                        ? 'border-amber-400/30 bg-amber-400/5 text-amber-50'
                        : 'border-cyan-500/25 bg-[#04141d] text-slate-200'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{turn.text}</p>
                    {turn.citations.length > 0 && (
                      <div className="mt-1.5 pt-1.5 border-t border-cyan-500/15 font-mono text-[10px] text-cyan-300">
                        Cited: {turn.citations.join(' · ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <form onSubmit={handleAskRag} className="flex gap-2">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask across notebook sources..."
                  className="flex-1 px-3 py-2 bg-[#041219] border border-cyan-500/25 text-xs text-cyan-50 placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  disabled={asking || !question.trim()}
                  className="px-3 py-2 bg-emerald-400 hover:bg-emerald-300 text-[#01070a] text-xs font-mono font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{asking ? '...' : 'Ask'}</span>
                </button>
              </form>
            </div>
          </div>

          {/* Right Column: Studio Generators + Live Interactive Artifact Viewer */}
          <div className="xl:col-span-8 space-y-5">
            <div className="p-4 sm:p-5 border border-cyan-500/25 bg-[#020b10] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-heraldic text-base text-[#f2dfb9]">
                    NotebookLM Studio Generators
                  </h3>
                  <p className="text-xs text-slate-400">
                    Generate structured exports &amp; dual-speaker Audio Overview WAVs directly from active tenant sources.
                  </p>
                </div>
                <input
                  type="text"
                  value={focusPrompt}
                  onChange={(e) => setFocusPrompt(e.target.value)}
                  placeholder="Optional focus (e.g. emphasize MCP security)..."
                  className="sm:w-64 px-3 py-1.5 bg-[#041219] border border-cyan-500/25 text-xs text-cyan-50 placeholder:text-slate-500"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {STUDIO_GENERATORS.map((gen) => {
                  const Icon = gen.icon;
                  const busy = generatingType === gen.type;
                  return (
                    <button
                      key={gen.type}
                      type="button"
                      disabled={generatingType !== null}
                      onClick={() => void handleGenerateArtifact(gen.type)}
                      className="p-3 border border-cyan-500/25 bg-[#04131c] hover:border-amber-400/60 hover:bg-amber-400/5 text-left transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <Icon className="w-4 h-4 text-[#50e6ff]" />
                        {busy && <RefreshCw className="w-3.5 h-3.5 text-amber-300 animate-spin" />}
                      </div>
                      <div className="font-heraldic text-xs font-semibold text-[#f2dfb9]">
                        {gen.label}
                      </div>
                      <div className="font-mono text-[10px] text-slate-400">{gen.subtitle}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Artifact Picker + Interactive Renderer */}
            <div className="p-4 sm:p-5 border border-cyan-500/25 bg-[#020b10] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/15 pb-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {activeNotebook.artifacts.map((art) => (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => {
                        setSelectedArtifactId(art.id);
                        setFlippedCards({});
                        setQuizAnswers({});
                      }}
                      className={`px-2.5 py-1.5 text-[11px] font-mono border cursor-pointer ${
                        activeArtifact?.id === art.id
                          ? 'border-amber-400 bg-amber-400/15 text-amber-100'
                          : 'border-cyan-500/20 bg-[#041219] text-slate-400 hover:text-cyan-100'
                      }`}
                    >
                      {art.type.replace('_', ' ')}
                    </button>
                  ))}
                </div>

                {activeArtifact && (
                  <div className="flex items-center gap-2">
                    {activeArtifact.audioBase64 && (
                      <button
                        type="button"
                        onClick={() => handleDownloadWav(activeArtifact)}
                        className="px-2.5 py-1.5 border border-emerald-400/50 bg-emerald-400/10 text-[11px] font-mono text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>WAV</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDownloadJsonArtifact(activeArtifact)}
                      className="px-2.5 py-1.5 border border-cyan-500/30 bg-[#041219] text-[11px] font-mono text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Export JSON</span>
                    </button>
                  </div>
                )}
              </div>

              {!activeArtifact ? (
                <p className="text-xs font-mono text-slate-400 py-8 text-center">
                  Choose any Studio generator above to synthesize an interactive artifact.
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-heraldic text-base text-amber-100">
                      {activeArtifact.title}
                    </h4>
                    <span className="font-mono text-[10px] text-slate-400">
                      {activeArtifact.model}
                      {activeArtifact.audioModel ? ` + ${activeArtifact.audioModel}` : ''}
                    </span>
                  </div>

                  {/* Audio Overview */}
                  {activeArtifact.type === 'audio_overview' && (
                    <div className="space-y-4">
                      {activeArtifact.audioBase64 && (
                        <div className="p-3.5 border border-emerald-400/35 bg-[#04181e] space-y-2">
                          <div className="text-[11px] font-mono text-emerald-300">
                            Dual-Host Synthesized Podcast WAV (Alex · Puck &amp; Sam · Kore)
                          </div>
                          <audio
                            controls
                            className="w-full h-10"
                            src={`data:${activeArtifact.audioMimeType || 'audio/wav'};base64,${activeArtifact.audioBase64}`}
                          />
                        </div>
                      )}
                      <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                        {activeArtifact.dialogue?.map((turn, i) => (
                          <div
                            key={i}
                            className="p-3 border border-cyan-500/20 bg-[#041219] text-xs space-y-1"
                          >
                            <div className="font-mono text-[10px] text-amber-300">
                              {turn.speaker.toUpperCase()}
                            </div>
                            <p className="text-slate-200 leading-relaxed">{turn.text}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Briefing Doc */}
                  {activeArtifact.type === 'briefing_doc' && activeArtifact.markdown && (
                    <pre className="p-4 bg-[#041219] border border-cyan-500/20 text-xs text-slate-200 whitespace-pre-wrap font-sans leading-relaxed max-h-[360px] overflow-y-auto">
                      {activeArtifact.markdown}
                    </pre>
                  )}

                  {/* Flashcards */}
                  {activeArtifact.type === 'flashcards' && activeArtifact.flashcards && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {activeArtifact.flashcards.map((card, idx) => {
                        const flipped = Boolean(flippedCards[idx]);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setFlippedCards((prev) => ({ ...prev, [idx]: !prev[idx] }))
                            }
                            className={`p-4 border text-left transition-colors cursor-pointer space-y-2 ${
                              flipped
                                ? 'border-emerald-400/50 bg-emerald-950/25'
                                : 'border-cyan-500/25 bg-[#041219] hover:border-amber-400/50'
                            }`}
                          >
                            <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
                              <span>CARD 0{idx + 1}</span>
                              <span className="text-amber-300">
                                {flipped ? 'ANSWER (CLICK TO FLIP)' : 'PROMPT (CLICK TO FLIP)'}
                              </span>
                            </div>
                            <p className="text-xs sm:text-sm text-cyan-50 leading-relaxed">
                              {flipped ? card.back : card.front}
                            </p>
                            <div className="font-mono text-[10px] text-cyan-300/80 truncate">
                              Source: {card.citation}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Interactive Quiz */}
                  {activeArtifact.type === 'quiz' && activeArtifact.quiz && (
                    <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1">
                      {activeArtifact.quiz.map((q, qIdx) => {
                        const picked = quizAnswers[qIdx];
                        return (
                          <div
                            key={qIdx}
                            className="p-4 border border-cyan-500/25 bg-[#041219] space-y-2.5"
                          >
                            <div className="text-xs sm:text-sm font-medium text-amber-100">
                              {qIdx + 1}. {q.question}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {q.options.map((opt, oIdx) => {
                                const isPicked = picked === oIdx;
                                const isCorrect = oIdx === q.correctIndex;
                                let cls =
                                  'border-cyan-500/25 bg-[#020b10] text-slate-200 hover:border-cyan-400';
                                if (picked !== undefined) {
                                  if (isCorrect) {
                                    cls = 'border-emerald-400 bg-emerald-500/15 text-emerald-100';
                                  } else if (isPicked) {
                                    cls = 'border-rose-400 bg-rose-500/15 text-rose-100';
                                  }
                                }
                                return (
                                  <button
                                    key={oIdx}
                                    type="button"
                                    onClick={() =>
                                      setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                                    }
                                    className={`px-3 py-2 border text-left text-xs cursor-pointer ${cls}`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                            {picked !== undefined && (
                              <p className="text-[11px] font-mono text-cyan-200 pt-1">
                                {picked === q.correctIndex ? 'Correct · ' : 'Explanation · '}
                                {q.explanation}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Mind Map */}
                  {activeArtifact.type === 'mind_map' && activeArtifact.mindMap && (
                    <div className="p-4 bg-[#041219] border border-cyan-500/20 overflow-x-auto">
                      <MindMapTree node={activeArtifact.mindMap} />
                    </div>
                  )}

                  {/* Slide Deck */}
                  {activeArtifact.type === 'slide_deck' && activeArtifact.slides && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[380px] overflow-y-auto pr-1">
                      {activeArtifact.slides.map((slide, idx) => (
                        <div
                          key={idx}
                          className="p-4 border border-cyan-500/25 bg-[#041219] space-y-2"
                        >
                          <div className="font-mono text-[10px] text-amber-300">
                            SLIDE 0{idx + 1}
                          </div>
                          <h5 className="font-heraldic text-sm text-cyan-50">{slide.title}</h5>
                          <ul className="list-disc pl-4 space-y-1 text-xs text-slate-300">
                            {slide.bullets.map((b, bIdx) => (
                              <li key={bIdx}>{b}</li>
                            ))}
                          </ul>
                          <p className="text-[11px] font-mono text-slate-400 border-t border-cyan-500/15 pt-2">
                            Notes: {slide.speakerNotes}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: NLM / NOTEBOOKLM CLI WORKBENCH ================= */}
      {panelTab === 'cli' && snapshot && (
        <div className="p-5 border border-cyan-500/25 bg-[#01080c] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-heraldic text-base text-[#f2dfb9]">
                Unified CLI Workbench (`nlm` &amp; `notebooklm`)
              </h3>
              <p className="text-xs text-slate-400">
                Execute `notebooklm-py` and `notebooklm-mcp-cli` dialect commands directly against your live Google Tenant store.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                'nlm status',
                'nlm list',
                'nlm mcp tools',
                'nlm ask "How do notebooklm-py and Multivoice-router integrate?"',
                'nlm studio briefing_doc'
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setCliInput(preset);
                    void handleRunCli(preset);
                  }}
                  className="px-2.5 py-1 border border-cyan-500/25 bg-[#041219] hover:border-amber-400/50 text-[10px] font-mono text-cyan-200 cursor-pointer"
                >
                  {preset.length > 34 ? `${preset.slice(0, 34)}...` : preset}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleRunCli();
            }}
            className="flex gap-2"
          >
            <div className="flex-1 flex items-center bg-[#030e14] border border-cyan-500/35 px-3">
              <span className="font-mono text-xs text-emerald-400 mr-2">$</span>
              <input
                type="text"
                value={cliInput}
                onChange={(e) => setCliInput(e.target.value)}
                placeholder='nlm ask "Summarize key findings" or notebooklm list'
                className="w-full py-2.5 bg-transparent font-mono text-xs text-cyan-50 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={runningCli}
              className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-[#01070a] text-xs font-mono font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{runningCli ? 'Running...' : 'Run'}</span>
            </button>
          </form>

          <div className="space-y-3 max-h-[360px] overflow-y-auto">
            {snapshot.cliHistory.map((entry) => (
              <div
                key={entry.id}
                className="p-3.5 bg-[#020a0e] border border-cyan-500/20 font-mono text-xs space-y-2"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-amber-300">$ {entry.command}</span>
                  <span className={entry.ok ? 'text-emerald-400' : 'text-rose-400'}>
                    {entry.ok ? 'OK' : 'ERR'}
                  </span>
                </div>
                <pre className="text-slate-300 whitespace-pre-wrap overflow-x-auto leading-relaxed">
                  {entry.output}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= TAB 3: MCP JSON-RPC 2.0 TOOL INSPECTOR ================= */}
      {panelTab === 'mcp' && snapshot && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 p-4 border border-cyan-500/25 bg-[#020b10] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-heraldic text-sm text-[#f2dfb9]">
                MCP Tool Registry ({snapshot.mcpTools.length})
              </h3>
              <span className="font-mono text-[10px] text-emerald-300">
                {snapshot.tenant.mcpEndpoint}
              </span>
            </div>
            <div className="space-y-2">
              {snapshot.mcpTools.map((tool) => (
                <button
                  key={tool.name}
                  type="button"
                  onClick={() => {
                    setSelectedMcpTool(tool.name);
                    if (tool.name === 'notebook_query') {
                      setMcpArgsText(
                        JSON.stringify({ question: 'How are MCP tools and MultiVoice connected?' }, null, 2)
                      );
                    } else if (tool.name === 'studio_generate') {
                      setMcpArgsText(
                        JSON.stringify({ artifactType: 'flashcards', focus: 'MCP & Voice Routing' }, null, 2)
                      );
                    } else if (tool.name === 'notebook_create') {
                      setMcpArgsText(JSON.stringify({ title: 'Sovereign MCP Research' }, null, 2));
                    } else {
                      setMcpArgsText('{}');
                    }
                  }}
                  className={`w-full p-3 border text-left transition-colors cursor-pointer ${
                    selectedMcpTool === tool.name
                      ? 'border-amber-400 bg-amber-400/10'
                      : 'border-cyan-500/20 bg-[#041219] hover:border-cyan-400/50'
                  }`}
                >
                  <div className="font-mono text-xs font-semibold text-cyan-100">{tool.name}</div>
                  <p className="text-[11px] text-slate-400 mt-0.5">{tool.description}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 p-4 border border-cyan-500/25 bg-[#020b10] space-y-4">
            <div className="flex items-center justify-between">
              <div className="font-mono text-xs text-amber-300">
                POST /api/notebooklm/mcp · tools/call ({selectedMcpTool})
              </div>
              <button
                type="button"
                disabled={runningMcp}
                onClick={() => void handleInvokeMcp()}
                className="px-4 py-2 bg-cyan-400 hover:bg-cyan-300 text-[#01070a] text-xs font-mono font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{runningMcp ? 'Invoking...' : 'Invoke MCP Tool'}</span>
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block font-mono text-[10px] text-slate-400">
                JSON-RPC ARGUMENTS
              </label>
              <textarea
                rows={4}
                value={mcpArgsText}
                onChange={(e) => setMcpArgsText(e.target.value)}
                className="w-full p-3 bg-[#01070a] border border-cyan-500/30 font-mono text-xs text-cyan-100"
              />
            </div>

            <div className="space-y-1.5">
              <div className="font-mono text-[10px] text-slate-400">JSON-RPC 2.0 RESPONSE</div>
              <pre className="p-3.5 bg-[#01070a] border border-cyan-500/20 font-mono text-xs text-emerald-200 whitespace-pre-wrap max-h-[260px] overflow-y-auto">
                {mcpResponse || '// Click "Invoke MCP Tool" to execute a live JSON-RPC 2.0 call.'}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
