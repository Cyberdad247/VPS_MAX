import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Cloud,
  Code2,
  ExternalLink,
  FileText,
  Globe,
  Layers,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Terminal,
  Unlock
} from 'lucide-react';
import sceneApexImg from '../../assets/images/scene_apex_memcastle_1797282288433.jpg';
import {
  listUserResearchRuns,
  saveResearchRunToCloud,
  type CloudResearchRun
} from '../../lib/firebase';
import { useCamelotRuntime } from '../../runtime/CamelotRuntimeContext';
import { useFirebaseAuth } from '../../runtime/FirebaseAuthContext';
import type { ForgeStateSnapshot, SkillRecord, SkillRunResult } from '../../types/forgeTypes';
import { audioEngine } from '../../utils/audioEngine';
import { ParallaxStratumBanner } from './ParallaxStratumBanner';

interface ApexSkillsChapterProps {
  skills: SkillRecord[];
  compactHeader?: boolean;
  onStateUpdated: (next: ForgeStateSnapshot) => void;
  onTriggerReward: (label: string, xpDelta: number) => void;
}

const CATEGORIES: Array<{ id: 'all' | SkillRecord['category']; label: string }> = [
  { id: 'all', label: 'All Skills' },
  { id: 'security', label: 'Security' },
  { id: 'knowledge', label: 'Knowledge' },
  { id: 'memory', label: 'Memory' },
  { id: 'motion', label: 'Motion' },
  { id: 'orchestration', label: 'Orchestration' }
];

const MEMCASTLE_STACK: Array<{
  layer: string;
  name: string;
  subtitle: string;
  detail: string;
  accent: string;
}> = [
  {
    layer: 'L7',
    name: 'Application Layer',
    subtitle: 'Agent Interfaces · IDE · Chat · Canvas',
    detail: 'Scrolling World Tree showcase, Live Voice duplex interface, and Multi-Turn Council Persona studio.',
    accent: 'text-cyan-300'
  },
  {
    layer: 'L6',
    name: 'Agent Orchestration',
    subtitle: 'Multi-Agent Runtime · Tool Use · Planning',
    detail: 'Progressive SKILL.md registry, Hermes autonomous self-review loop, and Deep Research workflows.',
    accent: 'text-amber-300'
  },
  {
    layer: 'L5',
    name: 'Memory & Knowledge',
    subtitle: 'Firestore · Vector Embeddings · Memcastle',
    detail: 'Cloud-persisted chat threads, research runs, MEMORY.md/USER.md compaction, and semantic cosine ranking.',
    accent: 'text-purple-300'
  },
  {
    layer: 'L4',
    name: 'Reasoning Layer',
    subtitle: 'Gemini 4 Inference · Grounded Search · RAG',
    detail: 'Dynamic Twin Brains routing across fast Hydrogen, Flash Lite, Neon, and Carbon inference paths.',
    accent: 'text-rose-300'
  },
  {
    layer: 'L3',
    name: 'Tool Execution',
    subtitle: 'Sandbox · MCP · System Tools',
    detail: 'WebMCP bridge, server-side multimodal proxies, and deterministic 30fps HyperFrames timeline synthesis.',
    accent: 'text-amber-200'
  },
  {
    layer: 'L2',
    name: 'Security & Isolation',
    subtitle: 'AgentArmor · Policy · Heimdall 5-Gate Bifrost',
    detail: 'Fail-closed Bifrost verification enforcing Identity, Integrity, Intent, Payload sanitization, and Access.',
    accent: 'text-emerald-300'
  },
  {
    layer: 'L1',
    name: 'System Kernel',
    subtitle: 'OS · Containers · Hypervisor',
    detail: 'Cgroup-bounded container runtimes and Open-Notebook Docker Compose orchestration.',
    accent: 'text-cyan-200'
  },
  {
    layer: 'L0',
    name: 'Physical Hardware',
    subtitle: 'CPU · GPU · Storage · Network',
    detail: '8GB Scarcity KVM bare-metal host with Open Viking VFS root channels and zero-copy DMA rings.',
    accent: 'text-slate-300'
  }
];

export const ApexSkillsChapter: React.FC<ApexSkillsChapterProps> = ({
  skills,
  compactHeader = false,
  onStateUpdated,
  onTriggerReward
}) => {
  const runtime = useCamelotRuntime();
  const { user, signIn } = useFirebaseAuth();

  const [apexMode, setApexMode] = useState<'skills' | 'research' | 'architecture'>('skills');

  // Existing Progressive Skills state
  const [categoryFilter, setCategoryFilter] = useState<'all' | SkillRecord['category']>('all');
  const [selectedSkillId, setSelectedSkillId] = useState<string>(skills[0]?.id || '');
  const [activeTab, setActiveTab] = useState<'instructions' | 'scripts' | 'references'>('instructions');
  const [taskPrompt, setTaskPrompt] = useState<string>(
    'Audit our active 8GB Scarcity memory cap and 5-Gate Bifrost crossing before dispatching a new worker.'
  );
  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [lastRun, setLastRun] = useState<SkillRunResult | null>(null);

  // Author new SKILL.md inline panel
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<SkillRecord['category']>('orchestration');
  const [newDesc, setNewDesc] = useState('');
  const [newInstructions, setNewInstructions] = useState(
    '# Workflow\n1. Inspect active context constraints.\n2. Execute deterministic verification step.\n3. Emit concise summary.'
  );
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Google Search Grounding state
  const [searchQuery, setSearchQuery] = useState(
    'Latest best practices for cgroup v2 memory limits on 8GB Linux KVM servers running Docker and Node.js'
  );
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<{
    query: string;
    answerMarkdown: string;
    citations: Array<{ title: string; uri: string }>;
    elapsedMs: number;
  } | null>(null);

  // Deep Research Agent state
  const [researchTopic, setResearchTopic] = useState(
    'Compare hybrid local-cloud AI agent architectures for memory-constrained edge nodes vs cloud orchestration'
  );
  const [researchStatus, setResearchStatus] = useState<'idle' | 'running' | 'completed' | 'failed'>('idle');
  const [researchSteps, setResearchSteps] = useState<Array<{ type: string; detail: string }>>([]);
  const [researchReport, setResearchReport] = useState('');
  const [researchCitations, setResearchCitations] = useState<Array<{ title: string; uri: string }>>([]);
  const [researchError, setResearchError] = useState<string | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  // Firestore saved research runs
  const [savedRuns, setSavedRuns] = useState<CloudResearchRun[]>([]);
  const [savingRun, setSavingRun] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // Architecture L0-L7 active selection
  const [selectedLayer, setSelectedLayer] = useState<string>('L6');

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setSavedRuns([]);
      return;
    }
    void listUserResearchRuns()
      .then((rows) => setSavedRuns(rows))
      .catch(() => {
        // Logged via handleFirestoreError
      });
  }, [user]);

  const filteredSkills = useMemo(
    () =>
      categoryFilter === 'all'
        ? skills
        : skills.filter((s) => s.category === categoryFilter),
    [skills, categoryFilter]
  );

  const activeSkill =
    filteredSkills.find((s) => s.id === selectedSkillId) ||
    skills.find((s) => s.id === selectedSkillId) ||
    filteredSkills[0] ||
    skills[0] ||
    null;

  const handleRunSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSkill || !taskPrompt.trim()) return;
    audioEngine.playClick();
    setIsRunning(true);
    setRunError(null);

    try {
      const res = await fetch('/api/forge/skills/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skillId: activeSkill.id,
          prompt: taskPrompt.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setRunError(data.error || 'Skill execution failed.');
        return;
      }
      setLastRun(data.result as SkillRunResult);
      if (data.state) onStateUpdated(data.state);
      onTriggerReward(`Executed skill ${activeSkill.name}`, 45);
    } catch {
      setRunError('Network error while contacting /api/forge/skills/run.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleCreateSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!newName.trim() || !newDesc.trim() || !newInstructions.trim()) {
      setCreateError('Provide a skill slug, discovery description, and workflow instructions.');
      return;
    }
    setIsCreating(true);
    try {
      const res = await fetch('/api/forge/skills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          category: newCategory,
          description: newDesc.trim(),
          instructionsMarkdown: newInstructions.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error || 'Could not register skill.');
        return;
      }
      if (data.state) onStateUpdated(data.state);
      if (data.skill?.id) setSelectedSkillId(data.skill.id);
      setNewName('');
      setNewDesc('');
      setShowCreate(false);
      onTriggerReward(`Registered SKILL.md · ${data.skill?.name}`, 50);
    } catch {
      setCreateError('Network error while saving skill.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleGoogleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || isSearching) return;
    audioEngine.playClick();
    setIsSearching(true);
    setSearchError(null);
    setSaveNotice(null);
    try {
      const res = await fetch('/api/multimodal/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery.trim() })
      });
      const data = await res.json();
      if (!res.ok) {
        setSearchError(data.error || 'Google Search Grounding request failed.');
        return;
      }
      setSearchResult({
        query: data.query,
        answerMarkdown: data.answerMarkdown,
        citations: Array.isArray(data.citations) ? data.citations : [],
        elapsedMs: Number(data.elapsedMs || 0)
      });
      onTriggerReward('Completed Google Search Grounding', 45);
    } catch {
      setSearchError('Network error while contacting /api/multimodal/search.');
    } finally {
      setIsSearching(false);
    }
  };

  const pollDeepResearch = async (interactionId: string) => {
    try {
      const res = await fetch(`/api/multimodal/research/${encodeURIComponent(interactionId)}`);
      const data = await res.json();
      if (!res.ok) {
        setResearchError(data.error || 'Deep Research polling failed.');
        setResearchStatus('failed');
        return;
      }
      if (Array.isArray(data.steps)) setResearchSteps(data.steps);
      if (Array.isArray(data.citations)) setResearchCitations(data.citations);
      if (data.reportMarkdown) setResearchReport(data.reportMarkdown);

      if (data.status === 'completed') {
        setResearchStatus('completed');
        onTriggerReward('Deep Research Agent completed report', 80);
      } else if (data.status === 'failed' || data.status === 'cancelled') {
        setResearchStatus('failed');
        setResearchError(`Deep Research terminated with status: ${data.status}`);
      } else {
        pollTimerRef.current = window.setTimeout(() => {
          void pollDeepResearch(interactionId);
        }, 3500);
      }
    } catch {
      setResearchError('Network error while polling Deep Research.');
      setResearchStatus('failed');
    }
  };

  const handleLaunchDeepResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!researchTopic.trim() || researchStatus === 'running') return;
    if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);

    audioEngine.playClick();
    setResearchStatus('running');
    setResearchError(null);
    setResearchSteps([]);
    setResearchReport('');
    setResearchCitations([]);
    setSaveNotice(null);

    try {
      const res = await fetch('/api/multimodal/research/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: researchTopic.trim() })
      });
      const data = await res.json();
      if (!res.ok) {
        setResearchError(data.error || 'Could not start Deep Research Agent.');
        setResearchStatus('failed');
        return;
      }
      if (data.interactionId) {
        void pollDeepResearch(String(data.interactionId));
      }
    } catch {
      setResearchError('Network error starting Deep Research.');
      setResearchStatus('failed');
    }
  };

  const handleSaveToFirestore = async (
    mode: 'search' | 'deep_research',
    queryText: string,
    markdown: string,
    citationCount: number
  ) => {
    if (!user) {
      await signIn();
      return;
    }
    setSavingRun(true);
    setSaveNotice(null);
    try {
      await saveResearchRunToCloud({
        query: queryText,
        mode,
        reportMarkdown: markdown,
        citationCount
      });
      const refreshed = await listUserResearchRuns();
      setSavedRuns(refreshed);
      setSaveNotice('Saved to Firestore Archive');
      onTriggerReward('Archived research report to Firestore', 35);
    } catch (err) {
      setSaveNotice(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingRun(false);
    }
  };

  const activeLayerObj =
    MEMCASTLE_STACK.find((l) => l.layer === selectedLayer) || MEMCASTLE_STACK[1];
  const bifrost = runtime.controlPlane?.bifrost;

  const modeBar = (
    <div className="flex flex-wrap items-center gap-1 bg-[#030d12]/90 border border-cyan-500/25 p-1">
      {[
        { id: 'skills' as const, label: 'Skills Registry', icon: Terminal },
        { id: 'research' as const, label: 'Search & Research', icon: Globe },
        { id: 'architecture' as const, label: 'L0–L7 & Bifrost', icon: Layers }
      ].map((t) => {
        const Icon = t.icon;
        const active = apexMode === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              audioEngine.playClick();
              setApexMode(t.id);
            }}
            className={`px-3.5 py-2 min-h-[38px] text-xs font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              active
                ? 'bg-amber-400 text-[#01070a] font-semibold'
                : 'text-slate-300 hover:text-amber-200'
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
      id="chapter-apex"
      data-chapter="apex"
      aria-labelledby="heading-apex"
      className={
        compactHeader
          ? 'relative w-full'
          : 'relative w-full bg-[#01070a] border-b border-cyan-500/20 py-16 lg:py-20'
      }
    >
      <div className={compactHeader ? 'space-y-6' : 'max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8'}>
        {compactHeader ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-mono text-amber-300">
              Apex Memcastle · Progressive SKILL.md Registry, Deep Research &amp; L0–L7 Stack
            </div>
            {modeBar}
          </div>
        ) : (
          <ParallaxStratumBanner
            headingId="heading-apex"
            imageSrc={sceneApexImg}
            imageAlt="Memcastle Council of Mages and Bifrost prismatic gateway"
            elevation="Elevation +4500m"
            stratumName="Apex Memcastle · Council of Mages"
            repoTag="openai/skills · Search Grounding · Deep Research"
            title="01. Memcastle Skills Registry & Grounded Research"
            description={
              <>
                Execute progressive-disclosure <code className="font-mono text-amber-300 text-xs">SKILL.md</code>{' '}
                packages, verify real-time facts with Google Search Grounding and Deep Research, and govern the 5-Gate
                Heimdall Bifrost.
              </>
            }
            accentClass="text-amber-300"
            actions={modeBar}
          />
        )}

        {/* ==================== MODE 1: PROGRESSIVE SKILLS REGISTRY ==================== */}
        {apexMode === 'skills' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {CATEGORIES.map((cat) => {
                  const active = categoryFilter === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        setCategoryFilter(cat.id);
                      }}
                      className={`px-3.5 py-2 min-h-[38px] text-xs font-mono whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-100 font-semibold'
                          : 'bg-[#041016] border-cyan-500/15 text-slate-400 hover:text-emerald-100'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playClick();
                  setShowCreate((v) => !v);
                }}
                className="px-4 py-2 min-h-[38px] border border-amber-400/40 bg-[#041016] hover:bg-amber-400/15 text-amber-200 text-xs font-mono font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showCreate ? 'Close Author Form' : 'New Skill Manifest'}</span>
              </button>
            </div>

            {showCreate && (
              <form
                onSubmit={handleCreateSkill}
                className="bg-[#041016] border border-amber-400/30 p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-4">
                  <h3 className="text-sm font-semibold text-amber-100">Author Progressive SKILL.md Package</h3>
                  <span className="text-xs font-mono text-slate-400">Saved immediately to Apex Registry</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <label className="space-y-1.5 block">
                    <span className="text-xs font-mono text-slate-300">Skill Slug (name)</span>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g. z3-invariant-check"
                      className="w-full px-3 py-2 min-h-[40px] bg-[#01070a] border border-cyan-500/25 text-sm font-mono text-cyan-50 focus:outline-none focus:border-cyan-400"
                    />
                  </label>
                  <label className="space-y-1.5 block">
                    <span className="text-xs font-mono text-slate-300">Category</span>
                    <select
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value as SkillRecord['category'])}
                      className="w-full px-3 py-2 min-h-[40px] bg-[#01070a] border border-cyan-500/25 text-sm font-mono text-cyan-50 focus:outline-none focus:border-cyan-400"
                    >
                      <option value="orchestration">Orchestration</option>
                      <option value="security">Security</option>
                      <option value="knowledge">Knowledge</option>
                      <option value="memory">Memory</option>
                      <option value="motion">Motion</option>
                    </select>
                  </label>
                  <label className="space-y-1.5 block">
                    <span className="text-xs font-mono text-slate-300">Discovery Description (frontmatter)</span>
                    <input
                      type="text"
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      placeholder="One-line trigger description for agent discovery"
                      className="w-full px-3 py-2 min-h-[40px] bg-[#01070a] border border-cyan-500/25 text-sm text-cyan-50 focus:outline-none focus:border-cyan-400"
                    />
                  </label>
                </div>

                <label className="space-y-1.5 block">
                  <span className="text-xs font-mono text-slate-300">SKILL.md Procedural Instructions</span>
                  <textarea
                    rows={4}
                    value={newInstructions}
                    onChange={(e) => setNewInstructions(e.target.value)}
                    className="w-full px-3 py-2 bg-[#01070a] border border-cyan-500/25 text-xs font-mono text-emerald-100 focus:outline-none focus:border-cyan-400"
                  />
                </label>

                {createError && (
                  <div className="flex items-center gap-2 text-xs text-rose-300 font-mono">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{createError}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    className="px-4 py-2 min-h-[40px] text-xs font-mono text-slate-300 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isCreating}
                    className="px-5 py-2 min-h-[40px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold cursor-pointer"
                  >
                    {isCreating ? 'Registering...' : 'Save Skill'}
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center justify-between text-xs font-mono text-slate-400 tabular-nums">
                  <span>Stage 1 · Frontmatter Discovery</span>
                  <span>{filteredSkills.length} Skills Indexed</span>
                </div>

                <div className="divide-y divide-cyan-500/15 border border-cyan-500/20 bg-[#041016]">
                  {filteredSkills.length === 0 ? (
                    <div className="p-6 text-sm text-slate-400">
                      No skills match this category yet. Switch to All Skills or register a new manifest.
                    </div>
                  ) : (
                    filteredSkills.map((skill) => {
                      const isSelected = activeSkill?.id === skill.id;
                      return (
                        <button
                          key={skill.id}
                          type="button"
                          onClick={() => {
                            audioEngine.playClick();
                            setSelectedSkillId(skill.id);
                            setActiveTab('instructions');
                          }}
                          className={`w-full text-left p-4 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#081d27] text-amber-50'
                              : 'hover:bg-[#06161f] text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-mono text-sm font-semibold text-amber-300 truncate">
                              {skill.name}
                            </span>
                            <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                              {skill.runCount} runs
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs text-slate-300 leading-relaxed line-clamp-2">
                            {skill.description}
                          </p>
                          <div className="mt-2.5 flex items-center gap-2 text-[11px] font-mono text-slate-400">
                            <span>{skill.category}</span>
                            <span aria-hidden="true">·</span>
                            <span>{skill.license}</span>
                            <span aria-hidden="true">·</span>
                            <span className={skill.createdBy === 'hermes' ? 'text-cyan-300' : 'text-slate-400'}>
                              {skill.createdBy === 'hermes'
                                ? 'Crystallized by Hermes'
                                : skill.createdBy === 'user'
                                  ? 'Custom Author'
                                  : 'Core Registry'}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 space-y-6">
                {activeSkill ? (
                  <>
                    <div className="border border-cyan-500/20 bg-[#041016]">
                      <div className="px-5 py-4 border-b border-cyan-500/15 flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <div className="text-[11px] font-mono text-cyan-300">
                            Stage 2 · Activated Manifest · {activeSkill.name}/SKILL.md
                          </div>
                          <h3 className="text-base font-semibold text-amber-50 mt-0.5">
                            {activeSkill.name}
                          </h3>
                        </div>

                        <div className="flex items-center gap-1 bg-[#01070a] border border-cyan-500/20 p-1">
                          {[
                            { id: 'instructions' as const, label: 'SKILL.md', icon: FileText },
                            { id: 'scripts' as const, label: `scripts (${activeSkill.scripts.length})`, icon: Code2 },
                            { id: 'references' as const, label: `references (${activeSkill.references.length})`, icon: BookOpen }
                          ].map((tab) => {
                            const Icon = tab.icon;
                            const active = activeTab === tab.id;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`px-3 py-1.5 min-h-[34px] text-xs font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                                  active
                                    ? 'bg-emerald-500/20 text-emerald-200 font-semibold'
                                    : 'text-slate-400 hover:text-emerald-100'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                                <span>{tab.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="p-5 space-y-4">
                        {activeTab === 'instructions' && (
                          <>
                            <pre className="p-4 bg-[#01070a] border border-cyan-500/15 text-xs font-mono text-cyan-100 whitespace-pre-wrap leading-relaxed overflow-x-auto">
                              {`---\nname: ${activeSkill.name}\ndescription: ${activeSkill.description}\nlicense: ${activeSkill.license}\n---\n\n${activeSkill.instructionsMarkdown}`}
                            </pre>
                            {activeSkill.constraints.length > 0 && (
                              <div className="space-y-1.5">
                                <div className="text-xs font-mono text-slate-400">Operational Constraints</div>
                                <ul className="space-y-1 text-xs text-slate-300">
                                  {activeSkill.constraints.map((c, idx) => (
                                    <li key={idx} className="flex items-start gap-2">
                                      <Check className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                                      <span>{c}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </>
                        )}

                        {activeTab === 'scripts' && (
                          <div className="space-y-3">
                            {activeSkill.scripts.length === 0 ? (
                              <p className="text-xs text-slate-400">
                                No bundled scripts attached to this skill manifest yet.
                              </p>
                            ) : (
                              activeSkill.scripts.map((sc) => (
                                <div key={sc.name} className="space-y-2">
                                  <div className="flex items-center justify-between text-xs font-mono">
                                    <span className="text-cyan-300">{sc.name}</span>
                                    <span className="text-slate-400">{sc.language}</span>
                                  </div>
                                  <p className="text-xs text-slate-300">{sc.summary}</p>
                                  <pre className="p-3.5 bg-[#01070a] border border-cyan-500/15 text-xs font-mono text-emerald-200 overflow-x-auto">
                                    {sc.snippet}
                                  </pre>
                                </div>
                              ))
                            )}
                          </div>
                        )}

                        {activeTab === 'references' && (
                          <div className="space-y-3">
                            {activeSkill.references.length === 0 ? (
                              <p className="text-xs text-slate-400">
                                No external references linked in this manifest.
                              </p>
                            ) : (
                              activeSkill.references.map((ref) => (
                                <div
                                  key={ref.path}
                                  className="p-3.5 bg-[#01070a] border border-cyan-500/15 space-y-1"
                                >
                                  <div className="text-xs font-mono text-emerald-300">{ref.path}</div>
                                  <p className="text-xs text-slate-300">{ref.summary}</p>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <form
                      onSubmit={handleRunSkill}
                      className="border border-cyan-500/20 bg-[#041016] p-5 space-y-4"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs font-mono text-amber-300">
                          <Terminal className="w-4 h-4 text-cyan-400" />
                          <span>Stage 3 · Live Skill Execution (Server-Side Gemini)</span>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400">gemini-4-hydrogen</span>
                      </div>

                      <textarea
                        rows={3}
                        value={taskPrompt}
                        onChange={(e) => setTaskPrompt(e.target.value)}
                        placeholder={`Enter a task prompt to run ${activeSkill.name}...`}
                        className="w-full px-3.5 py-2.5 bg-[#01070a] border border-cyan-500/25 text-sm text-cyan-50 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-slate-400">
                          Guided by <strong className="text-amber-200 font-mono">{activeSkill.name}</strong> instructions &amp; constraints
                        </span>
                        <button
                          type="submit"
                          disabled={isRunning || !taskPrompt.trim()}
                          className="px-4 py-2.5 min-h-[40px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>{isRunning ? 'Executing Skill...' : 'Run Skill'}</span>
                        </button>
                      </div>

                      {runError && (
                        <div className="p-3.5 bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                          <span>{runError}</span>
                        </div>
                      )}

                      {lastRun && (
                        <div className="p-4 bg-[#01070a] border border-cyan-400/30 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400 tabular-nums">
                            <span className="text-cyan-300 flex items-center gap-1.5">
                              <Sparkles className="w-3.5 h-3.5" />
                              Output · {lastRun.skillName}
                            </span>
                            <span>
                              {lastRun.model} · {lastRun.elapsedMs}ms
                            </span>
                          </div>
                          <pre className="text-xs text-cyan-50 whitespace-pre-wrap font-sans leading-relaxed">
                            {lastRun.outputMarkdown}
                          </pre>
                        </div>
                      )}
                    </form>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        )}

        {/* ==================== MODE 2: GOOGLE SEARCH GROUNDING & DEEP RESEARCH ==================== */}
        {apexMode === 'research' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT: LIVE GOOGLE SEARCH GROUNDING (6 cols) */}
            <div className="lg:col-span-6 space-y-5">
              <form
                onSubmit={handleGoogleSearch}
                className="border border-cyan-500/25 bg-[#041016] p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-mono text-cyan-300">
                    <Search className="w-4 h-4 text-emerald-400" />
                    <span>Google Search Grounding · Live Citations</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">gemini-4-hydrogen</span>
                </div>

                <textarea
                  rows={2}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Ask any live web question..."
                  className="w-full px-3.5 py-2.5 bg-[#01070a] border border-cyan-500/25 text-xs sm:text-sm text-cyan-50 focus:outline-none focus:border-cyan-400"
                />

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-400">Verifies claims with real-time Google Search links.</span>
                  <button
                    type="submit"
                    disabled={isSearching || !searchQuery.trim()}
                    className="px-4 py-2 min-h-[40px] bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold flex items-center gap-2 shrink-0 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>{isSearching ? 'Searching Web...' : 'Run Grounded Search'}</span>
                  </button>
                </div>

                {searchError && (
                  <div className="p-3 bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{searchError}</span>
                  </div>
                )}

                {searchResult && (
                  <div className="p-4 bg-[#01070a] border border-cyan-500/25 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                      <span className="text-emerald-300">
                        Grounded Answer · {searchResult.citations.length} Sources · {searchResult.elapsedMs}ms
                      </span>
                      <button
                        type="button"
                        disabled={savingRun}
                        onClick={() =>
                          void handleSaveToFirestore(
                            'search',
                            searchResult.query,
                            searchResult.answerMarkdown,
                            searchResult.citations.length
                          )
                        }
                        className="px-2.5 py-1 border border-amber-400/40 text-amber-200 hover:bg-amber-400/15 flex items-center gap-1 cursor-pointer"
                      >
                        <Cloud className="w-3 h-3" />
                        <span>{user ? 'Save to Cloud' : 'Sign in to Save'}</span>
                      </button>
                    </div>
                    <pre className="text-xs text-slate-100 whitespace-pre-wrap font-sans leading-relaxed">
                      {searchResult.answerMarkdown}
                    </pre>
                    {searchResult.citations.length > 0 && (
                      <div className="pt-3 border-t border-cyan-500/15 space-y-1.5">
                        <div className="text-[11px] font-mono text-cyan-300">Verified Citations</div>
                        <div className="flex flex-wrap gap-2">
                          {searchResult.citations.map((c) => (
                            <a
                              key={c.uri}
                              href={c.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#05141c] border border-cyan-500/25 hover:border-cyan-300 text-[11px] font-mono text-cyan-200 max-w-full truncate"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[220px]">{c.title}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </form>

              {/* Firestore Saved Research Runs */}
              {savedRuns.length > 0 && (
                <div className="border border-cyan-500/20 bg-[#041016] p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono text-amber-300">
                    <span className="flex items-center gap-1.5">
                      <Cloud className="w-3.5 h-3.5" />
                      <span>Firestore Research Archive ({savedRuns.length})</span>
                    </span>
                    {saveNotice && <span className="text-emerald-300">{saveNotice}</span>}
                  </div>
                  <div className="divide-y divide-cyan-500/15 max-h-[220px] overflow-y-auto">
                    {savedRuns.map((run) => (
                      <div key={run.id} className="py-2.5 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-cyan-50 truncate">{run.query}</span>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            {run.mode} · {run.citationCount} cites
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 line-clamp-2">{run.reportMarkdown}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT: DEEP RESEARCH AGENT (6 cols) */}
            <div className="lg:col-span-6 space-y-5">
              <form
                onSubmit={handleLaunchDeepResearch}
                className="border border-amber-400/25 bg-[#041016] p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-mono text-amber-300">
                    <Sparkles className="w-4 h-4" />
                    <span>Autonomous Deep Research Agent</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">deep-research-preview-04-2026</span>
                </div>

                <textarea
                  rows={2}
                  value={researchTopic}
                  onChange={(e) => setResearchTopic(e.target.value)}
                  placeholder="Enter a complex multi-source research brief..."
                  className="w-full px-3.5 py-2.5 bg-[#01070a] border border-cyan-500/25 text-xs sm:text-sm text-cyan-50 focus:outline-none focus:border-amber-400"
                />

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-400">
                    Runs autonomous multi-step planning, web synthesis, and long-form citation reporting.
                  </span>
                  <button
                    type="submit"
                    disabled={researchStatus === 'running' || !researchTopic.trim()}
                    className="px-4 py-2 min-h-[40px] bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold flex items-center gap-2 shrink-0 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${researchStatus === 'running' ? 'animate-spin' : ''}`} />
                    <span>{researchStatus === 'running' ? 'Researching...' : 'Launch Deep Research'}</span>
                  </button>
                </div>

                {researchError && (
                  <div className="p-3 bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{researchError}</span>
                  </div>
                )}

                {researchSteps.length > 0 && (
                  <div className="p-3.5 bg-[#01070a] border border-cyan-500/20 space-y-2 max-h-[170px] overflow-y-auto">
                    <div className="text-[11px] font-mono text-cyan-300">
                      Live Agent Trace ({researchSteps.length} steps)
                    </div>
                    {researchSteps.map((st, idx) => (
                      <div key={idx} className="text-xs font-mono text-slate-300 flex items-start gap-2">
                        <span className="text-amber-300 shrink-0">[{st.type}]</span>
                        <span>{st.detail}</span>
                      </div>
                    ))}
                  </div>
                )}

                {researchReport && (
                  <div className="p-4 bg-[#01070a] border border-amber-400/30 space-y-3">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-amber-200">
                        Synthesized Report ({researchCitations.length} sources)
                      </span>
                      <button
                        type="button"
                        disabled={savingRun}
                        onClick={() =>
                          void handleSaveToFirestore(
                            'deep_research',
                            researchTopic,
                            researchReport,
                            researchCitations.length
                          )
                        }
                        className="px-2.5 py-1 border border-amber-400/40 text-amber-200 hover:bg-amber-400/15 flex items-center gap-1 cursor-pointer"
                      >
                        <Cloud className="w-3 h-3" />
                        <span>{user ? 'Archive to Firestore' : 'Sign in to Save'}</span>
                      </button>
                    </div>
                    <pre className="text-xs text-slate-100 whitespace-pre-wrap font-sans leading-relaxed max-h-[320px] overflow-y-auto">
                      {researchReport}
                    </pre>
                  </div>
                )}
              </form>
            </div>
          </div>
        )}

        {/* ==================== MODE 3: MEMCASTLE L0-L7 STACK & 5-GATE HEIMDALL BIFROST ==================== */}
        {apexMode === 'architecture' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT: INTERACTIVE L0-L7 ARCHITECTURE STACK (7 cols) */}
            <div className="lg:col-span-7 border border-cyan-500/20 bg-[#041016] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-amber-100">
                  Camelot-OS System Architecture (L7 → L0)
                </h3>
                <span className="text-xs font-mono text-cyan-300">From Intention to Execution</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {MEMCASTLE_STACK.map((item) => {
                  const active = selectedLayer === item.layer;
                  return (
                    <button
                      key={item.layer}
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        setSelectedLayer(item.layer);
                      }}
                      className={`text-left p-3.5 border transition-colors cursor-pointer ${
                        active
                          ? 'border-amber-400/60 bg-[#081d27]'
                          : 'border-cyan-500/15 bg-[#01070a] hover:border-cyan-400/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-mono font-bold ${item.accent}`}>{item.layer}</span>
                        <span className="text-xs font-semibold text-slate-100 truncate">{item.name}</span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-1 truncate">
                        {item.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="p-4 bg-[#01070a] border border-amber-400/25 space-y-1.5">
                <div className="text-xs font-mono text-amber-300">
                  {activeLayerObj.layer} · {activeLayerObj.name}
                </div>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {activeLayerObj.detail}
                </p>
              </div>
            </div>

            {/* RIGHT: HEIMDALL 5-GATE BIFROST ENCLAVE (5 cols) */}
            <div className="lg:col-span-5 border border-emerald-500/25 bg-[#041016] p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-mono text-emerald-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Heimdall · 5-Gate Bifrost Enclave</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    All requests pass · Trust verifies intent
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void runtime.setBifrostSeal(!bifrost?.sealed)}
                  className={`px-3 py-1.5 min-h-[36px] text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer ${
                    bifrost?.sealed
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : 'border border-emerald-400/50 bg-[#01070a] text-emerald-200 hover:bg-emerald-500/15'
                  }`}
                >
                  {bifrost?.sealed ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  <span>{bifrost?.sealed ? 'Unseal Gate' : 'Seal Fail-Closed'}</span>
                </button>
              </div>

              <div className="divide-y divide-cyan-500/15 border border-cyan-500/20 bg-[#01070a]">
                {(bifrost?.gates || [
                  { id: 'identity', label: 'Identity', verified: true },
                  { id: 'integrity', label: 'Integrity', verified: true },
                  { id: 'intent', label: 'Intent', verified: true },
                  { id: 'payload', label: 'Payload', verified: true },
                  { id: 'access', label: 'Access', verified: true }
                ]).map((gate) => (
                  <label
                    key={gate.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-xs font-mono cursor-pointer hover:bg-[#05141c]"
                  >
                    <span className="text-cyan-100 uppercase tracking-wider">{gate.label}</span>
                    <span className="flex items-center gap-2">
                      <span className={gate.verified ? 'text-emerald-400' : 'text-amber-300'}>
                        {gate.verified ? 'VERIFIED' : 'PENDING'}
                      </span>
                      <input
                        type="checkbox"
                        checked={gate.verified}
                        onChange={(e) =>
                          void runtime.setBifrostGate(
                            gate.id as Parameters<typeof runtime.setBifrostGate>[0],
                            e.target.checked
                          )
                        }
                        className="accent-emerald-400"
                      />
                    </span>
                  </label>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  void runtime.verifyAllBifrostGates();
                  onTriggerReward('Verified all 5 Heimdall Bifrost gates', 40);
                }}
                className="w-full px-4 py-2.5 min-h-[40px] bg-emerald-500 hover:bg-emerald-400 text-[#01070a] text-xs font-mono font-semibold cursor-pointer"
              >
                Verify All 5 Heimdall Gates
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
