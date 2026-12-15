import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BrainCircuit,
  Check,
  Cloud,
  MessageSquare,
  RefreshCw,
  Save,
  Search,
  Server,
  ShieldAlert,
  Sparkles
} from 'lucide-react';
import sceneTrunkImg from '../../assets/images/scene_ouroboros_trunk_1797282291890.jpg';
import {
  loadHermesMemoryFromCloud,
  saveHermesMemoryToCloud
} from '../../lib/firebase';
import { useFirebaseAuth } from '../../runtime/FirebaseAuthContext';
import type {
  ForgeStateSnapshot,
  HermesReviewResponse,
  HermesState,
  SkillRecord
} from '../../types/forgeTypes';
import { audioEngine } from '../../utils/audioEngine';
import { RolePersonaChat } from '../multimodal/RolePersonaChat';
import { ApexSkillsChapter } from './ApexSkillsChapter';
import { HermesVpsGatewayPanel } from './HermesVpsGatewayPanel';
import { ParallaxStratumBanner } from './ParallaxStratumBanner';

interface OuroborosHermesChapterProps {
  hermes: HermesState;
  skills?: SkillRecord[];
  activeNotebookId?: string;
  requestedTab?: 'vps' | 'hermes' | 'skills' | 'chat';
  compactHeader?: boolean;
  onFocusMode?: () => void;
  onStateUpdated: (next: ForgeStateSnapshot) => void;
  onTriggerReward: (label: string, xpDelta: number) => void;
  onJumpToApex: () => void;
}

export const OuroborosHermesChapter: React.FC<OuroborosHermesChapterProps> = ({
  hermes,
  skills = [],
  activeNotebookId,
  requestedTab,
  compactHeader = false,
  onFocusMode,
  onStateUpdated,
  onTriggerReward,
  onJumpToApex
}) => {
  const { user, signIn } = useFirebaseAuth();

  const [chapterTab, setChapterTab] = useState<'vps' | 'hermes' | 'skills' | 'chat'>(
    requestedTab || 'vps'
  );

  useEffect(() => {
    if (requestedTab) setChapterTab(requestedTab);
  }, [requestedTab]);
  const [docTab, setDocTab] = useState<'memory' | 'user'>('memory');
  const [memoryDraft, setMemoryDraft] = useState(hermes.memoryMd);
  const [userDraft, setUserDraft] = useState(hermes.userMd);
  const [isSavingMemory, setIsSavingMemory] = useState(false);
  const [memorySavedNotice, setMemorySavedNotice] = useState<string | null>(null);

  // Self-review loop form
  const [taskPrompt, setTaskPrompt] = useState(
    'Prevent Open-Notebook SurrealDB container OOM crashes on an 8GB KVM VPS node during concurrent podcast synthesis.'
  );
  const [executionOutcome, setExecutionOutcome] = useState(
    'Applied cgroups memory limit of 1200M to SurrealDB and configured surreal-commands-worker to serialize synthesis jobs, keeping peak host RAM under 6.1 GB across 12 consecutive runs.'
  );
  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [lastReview, setLastReview] = useState<HermesReviewResponse | null>(null);

  // FTS5-style session search
  const [sessionQuery, setSessionQuery] = useState('');

  useEffect(() => {
    setMemoryDraft(hermes.memoryMd);
    setUserDraft(hermes.userMd);
  }, [hermes.memoryMd, hermes.userMd]);

  // Hydrate persisted Firestore memory when signed in
  useEffect(() => {
    if (!user) return;
    let active = true;
    void loadHermesMemoryFromCloud()
      .then((cloudDoc) => {
        if (!active || !cloudDoc) return;
        if (cloudDoc.memoryMd) setMemoryDraft(cloudDoc.memoryMd);
        if (cloudDoc.userMd) setUserDraft(cloudDoc.userMd);
      })
      .catch(() => {
        // Logged by handleFirestoreError
      });
    return () => {
      active = false;
    };
  }, [user]);

  const filteredSessions = useMemo(() => {
    const q = sessionQuery.trim().toLowerCase();
    if (!q) return hermes.sessions;
    return hermes.sessions.filter(
      (s) =>
        s.prompt.toLowerCase().includes(q) ||
        s.outcome.toLowerCase().includes(q) ||
        s.toolsUsed.some((t) => t.toLowerCase().includes(q)) ||
        (s.distilledSkillName || '').toLowerCase().includes(q)
    );
  }, [hermes.sessions, sessionQuery]);

  const activeText = docTab === 'memory' ? memoryDraft : userDraft;
  const activeLimit = docTab === 'memory' ? hermes.memoryCharLimit : hermes.userCharLimit;
  const budgetRatio = Math.min(1, activeText.length / Math.max(1, activeLimit));

  const handleSaveMemory = async () => {
    audioEngine.playClick();
    setIsSavingMemory(true);
    setMemorySavedNotice(null);
    const boundedMem = memoryDraft.slice(0, hermes.memoryCharLimit);
    const boundedUser = userDraft.slice(0, hermes.userCharLimit);
    try {
      const res = await fetch('/api/forge/hermes/memory', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memoryMd: boundedMem,
          userMd: boundedUser
        })
      });
      const data = await res.json();
      if (res.ok && data.state) {
        onStateUpdated(data.state);
      }
      if (user) {
        await saveHermesMemoryToCloud(boundedMem, boundedUser);
        setMemorySavedNotice('Synced Local + Firestore');
      } else {
        setMemorySavedNotice('Saved Local State');
      }
      onTriggerReward('Compacted Hermes MEMORY.md & USER.md', 30);
      setTimeout(() => setMemorySavedNotice(null), 2600);
    } finally {
      setIsSavingMemory(false);
    }
  };

  const handleRunReviewPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskPrompt.trim() || !executionOutcome.trim()) return;
    audioEngine.playClick();
    setIsReviewing(true);
    setReviewError(null);

    try {
      const res = await fetch('/api/forge/hermes/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskPrompt: taskPrompt.trim(),
          executionOutcome: executionOutcome.trim(),
          toolsUsed: ['context-engine', 'cgroup-audit', 'never-capture-filter']
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setReviewError(data.error || 'Hermes self-review pass failed.');
        return;
      }
      const typed = data as HermesReviewResponse;
      setLastReview(typed);
      if (typed.state) onStateUpdated(typed.state);
      onTriggerReward(
        typed.captured && typed.skill
          ? `Hermes crystallized SKILL.md · ${typed.skill.name}`
          : 'Hermes filtered transient session trace',
        typed.captured ? 65 : 25
      );
    } catch {
      setReviewError('Network error while contacting /api/forge/hermes/review.');
    } finally {
      setIsReviewing(false);
    }
  };

  const loadTransientPreset = () => {
    setTaskPrompt('Check remote webhook health during upstream maintenance window.');
    setExecutionOutcome(
      'External staging server returned a one-off HTTP 504 Gateway Timeout at 11:04 UTC and automatically recovered 4 seconds later.'
    );
  };

  const loadProceduralPreset = () => {
    setTaskPrompt(
      'Prevent Open-Notebook SurrealDB container OOM crashes on an 8GB KVM VPS node during concurrent podcast synthesis.'
    );
    setExecutionOutcome(
      'Applied cgroups memory limit of 1200M to SurrealDB and configured surreal-commands-worker to serialize synthesis jobs, keeping peak host RAM under 6.1 GB across 12 consecutive runs.'
    );
  };

  const tabBar = (
    <div className="flex flex-wrap items-center gap-1 bg-[#030d12]/90 border border-cyan-500/25 p-1">
      <button
        type="button"
        onClick={() => {
          audioEngine.playClick();
          setChapterTab('vps');
        }}
        className={`px-3.5 py-2 min-h-[38px] text-xs font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
          chapterTab === 'vps'
            ? 'bg-emerald-400 text-[#01070a] font-semibold'
            : 'text-slate-300 hover:text-emerald-200'
        }`}
      >
        <Server className="w-3.5 h-3.5" />
        <span>Live VPS Gateway</span>
      </button>
      <button
        type="button"
        onClick={() => {
          audioEngine.playClick();
          setChapterTab('hermes');
        }}
        className={`px-3.5 py-2 min-h-[38px] text-xs font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
          chapterTab === 'hermes'
            ? 'bg-amber-400 text-[#01070a] font-semibold'
            : 'text-slate-300 hover:text-amber-200'
        }`}
      >
        <BrainCircuit className="w-3.5 h-3.5" />
        <span>Memory &amp; Review</span>
      </button>
      <button
        type="button"
        onClick={() => {
          audioEngine.playClick();
          setChapterTab('skills');
        }}
        className={`px-3.5 py-2 min-h-[38px] text-xs font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
          chapterTab === 'skills'
            ? 'bg-amber-300 text-[#01070a] font-semibold'
            : 'text-slate-300 hover:text-amber-200'
        }`}
      >
        <Sparkles className="w-3.5 h-3.5" />
        <span>Apex Skills</span>
      </button>
      <button
        type="button"
        onClick={() => {
          audioEngine.playClick();
          setChapterTab('chat');
        }}
        className={`px-3.5 py-2 min-h-[38px] text-xs font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
          chapterTab === 'chat'
            ? 'bg-cyan-400 text-[#01070a] font-semibold'
            : 'text-slate-300 hover:text-cyan-200'
        }`}
      >
        <MessageSquare className="w-3.5 h-3.5" />
        <span>Persona Chat</span>
      </button>
    </div>
  );

  return (
    <section
      id={compactHeader ? undefined : 'stratum-hermes'}
      data-stratum={compactHeader ? undefined : 'hermes'}
      aria-labelledby="heading-ouroboros"
      className={
        compactHeader
          ? 'relative w-full bg-[#01070a] py-6 sm:py-8'
          : 'relative w-full bg-[#01070a]/92 border-b border-cyan-500/20 py-14 lg:py-18'
      }
    >
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {compactHeader ? (
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-cyan-500/20">
            <div className="space-y-1">
              <div className="text-xs font-mono text-emerald-300">
                Ubuntu 26.04 HermesAgent · Bounded Memory &amp; Apex Skills
              </div>
              <h1 id="heading-ouroboros" className="font-heraldic text-2xl sm:text-3xl text-[#f3dfb5] leading-tight">
                Hermes VPS &amp; Agent Studio
              </h1>
            </div>
            {tabBar}
          </div>
        ) : (
          <ParallaxStratumBanner
            headingId="heading-ouroboros"
            imageSrc={sceneTrunkImg}
            imageAlt="Golden Ouroboros World Tree trunk with spiraling illuminated conduits"
            elevation="Elevation +1200m"
            stratumName="Ouroboros Trunk · HermesAgent VPS"
            repoTag="Ubuntu 26.04 · NousResearch/hermes-agent · Firestore · Apex Skills"
            title="02. HermesAgent VPS, Memory Loop & Apex Skills"
            description={
              <>
                Chat live with your Ubuntu 26.04 HermesAgent gateway, manage budget-bounded{' '}
                <code className="font-mono text-amber-300 text-xs">MEMORY.md</code> /{' '}
                <code className="font-mono text-cyan-300 text-xs">USER.md</code> synced to Firestore, run Apex{' '}
                <code className="font-mono text-amber-300 text-xs">SKILL.md</code> packages, and hand off replies straight into Notebooks or Godot.
              </>
            }
            accentClass="text-amber-300"
            actions={tabBar}
            onFocusMode={onFocusMode}
          />
        )}

        {chapterTab === 'vps' ? (
          <HermesVpsGatewayPanel
            memoryMd={memoryDraft}
            userMd={userDraft}
            activeNotebookId={activeNotebookId}
            onStateUpdated={onStateUpdated}
            onTriggerReward={onTriggerReward}
          />
        ) : chapterTab === 'skills' ? (
          <ApexSkillsChapter
            compactHeader
            skills={skills}
            onStateUpdated={onStateUpdated}
            onTriggerReward={onTriggerReward}
          />
        ) : chapterTab === 'chat' ? (
          <RolePersonaChat onTriggerReward={onTriggerReward} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT: MEMORY.MD / USER.MD & NEVER-CAPTURE POLICY */}
            <div className="lg:col-span-5 space-y-6">
              <div className="border border-cyan-500/20 bg-[#041016]">
                <div className="px-4 py-3 border-b border-cyan-500/15 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1 bg-[#01070a] border border-cyan-500/20 p-1">
                    <button
                      type="button"
                      onClick={() => setDocTab('memory')}
                      className={`px-3 py-1.5 min-h-[34px] text-xs font-mono cursor-pointer ${
                        docTab === 'memory'
                          ? 'bg-amber-400/20 text-amber-200 font-semibold'
                          : 'text-slate-400 hover:text-amber-100'
                      }`}
                    >
                      MEMORY.md
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocTab('user')}
                      className={`px-3 py-1.5 min-h-[34px] text-xs font-mono cursor-pointer ${
                        docTab === 'user'
                          ? 'bg-cyan-500/20 text-cyan-100 font-semibold'
                          : 'text-slate-400 hover:text-cyan-100'
                      }`}
                    >
                      USER.md
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {!user && (
                      <button
                        type="button"
                        onClick={() => void signIn()}
                        className="px-2.5 py-1.5 min-h-[36px] border border-amber-400/40 text-amber-200 text-[11px] font-mono flex items-center gap-1 cursor-pointer"
                      >
                        <Cloud className="w-3 h-3" />
                        <span>Enable Cloud</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isSavingMemory}
                      onClick={handleSaveMemory}
                      className="px-3.5 py-1.5 min-h-[36px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      {memorySavedNotice ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>{memorySavedNotice}</span>
                        </>
                      ) : (
                        <>
                          <Save className="w-3.5 h-3.5" />
                          <span>{isSavingMemory ? 'Syncing...' : user ? 'Save & Sync' : 'Save State'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="p-4 space-y-3">
                  <textarea
                    rows={9}
                    value={activeText}
                    maxLength={activeLimit}
                    onChange={(e) =>
                      docTab === 'memory'
                        ? setMemoryDraft(e.target.value)
                        : setUserDraft(e.target.value)
                    }
                    className="w-full p-3 bg-[#01070a] border border-cyan-500/20 text-xs font-mono text-cyan-100 leading-relaxed focus:outline-none focus:border-cyan-400"
                  />

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-slate-400">
                        Strict Context Budget · {user ? 'Firestore Sync Active' : 'Local Session'}
                      </span>
                      <span className={budgetRatio > 0.85 ? 'text-amber-300 font-semibold' : 'text-emerald-300'}>
                        {activeText.length} / {activeLimit} chars ({Math.round(budgetRatio * 100)}%)
                      </span>
                    </div>
                    <div className="h-1.5 bg-[#01070a] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-200 ${
                          budgetRatio > 0.85 ? 'bg-amber-400' : 'bg-gradient-to-r from-amber-400 to-cyan-400'
                        }`}
                        style={{ width: `${Math.round(budgetRatio * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="border border-cyan-500/20 bg-[#041016] p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-mono text-amber-300">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Never-Capture Safeguard Policy</span>
                </div>
                <ul className="space-y-2 text-xs text-slate-300 leading-relaxed">
                  {hermes.neverCaptureRules.map((rule, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-amber-400 font-mono">0{idx + 1}.</span>
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* RIGHT: SELF-REVIEW PASS + FTS5 SESSION ARCHIVE */}
            <div className="lg:col-span-7 space-y-6">
              <form
                onSubmit={handleRunReviewPass}
                className="border border-cyan-500/20 bg-[#041016] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-mono text-cyan-300">
                    <BrainCircuit className="w-4 h-4 text-amber-400" />
                    <span>Background Self-Review &amp; Skill Crystallizer</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={loadProceduralPreset}
                      className="px-2.5 py-1 text-[11px] font-mono text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/15 cursor-pointer"
                    >
                      Load Procedural Fix
                    </button>
                    <button
                      type="button"
                      onClick={loadTransientPreset}
                      className="px-2.5 py-1 text-[11px] font-mono text-amber-300 border border-amber-500/30 hover:bg-amber-500/15 cursor-pointer"
                    >
                      Load Transient 504
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-mono text-slate-400">Session Task Prompt</span>
                    <input
                      type="text"
                      value={taskPrompt}
                      onChange={(e) => setTaskPrompt(e.target.value)}
                      className="w-full px-3 py-2 min-h-[40px] bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 focus:outline-none focus:border-cyan-400"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-mono text-slate-400">Observed Tool &amp; Execution Outcome</span>
                    <textarea
                      rows={3}
                      value={executionOutcome}
                      onChange={(e) => setExecutionOutcome(e.target.value)}
                      className="w-full px-3 py-2 bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 focus:outline-none focus:border-cyan-400"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-slate-400">
                    Evaluated against never-capture rules; durable lessons auto-publish to Apex.
                  </span>
                  <button
                    type="submit"
                    disabled={isReviewing}
                    className="px-4 py-2.5 min-h-[40px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isReviewing ? 'animate-spin' : ''}`} />
                    <span>{isReviewing ? 'Reviewing Trace...' : 'Run Self-Review Pass'}</span>
                  </button>
                </div>

                {reviewError && (
                  <div className="p-3.5 bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{reviewError}</span>
                  </div>
                )}

                {lastReview && (
                  <div
                    className={`p-4 border space-y-2.5 ${
                      lastReview.captured
                        ? 'bg-[#01070a] border-emerald-400/50'
                        : 'bg-[#01070a] border-amber-400/40'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                      <span className={lastReview.captured ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
                        {lastReview.captured
                          ? `Crystallized into SKILL.md · ${lastReview.skill?.name}`
                          : 'Filtered by Never-Capture Policy'}
                      </span>
                      {lastReview.captured && (
                        <button
                          type="button"
                          onClick={onJumpToApex}
                          className="text-cyan-300 hover:text-cyan-200 flex items-center gap-1 cursor-pointer"
                        >
                          <span>Inspect in Apex</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{lastReview.reason}</p>
                    {lastReview.memoryDelta && (
                      <div className="text-[11px] font-mono text-emerald-200 flex items-center gap-1.5">
                        <Sparkles className="w-3 h-3 text-cyan-300 shrink-0" />
                        <span>Appended to MEMORY.md: {lastReview.memoryDelta}</span>
                      </div>
                    )}
                  </div>
                )}
              </form>

              <div className="border border-cyan-500/20 bg-[#041016] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-mono text-slate-300 tabular-nums">
                    Session Search Index (FTS5) · {filteredSessions.length} Records
                  </span>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={sessionQuery}
                      onChange={(e) => setSessionQuery(e.target.value)}
                      placeholder="Search sessions or tools..."
                      className="w-full pl-8 pr-3 py-1.5 min-h-[36px] bg-[#01070a] border border-cyan-500/20 text-xs text-cyan-50 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>

                <div className="divide-y divide-cyan-500/15">
                  {filteredSessions.map((ses) => (
                    <div key={ses.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-amber-50">{ses.prompt}</span>
                        <span
                          className={`font-mono text-[11px] ${
                            ses.reviewVerdict === 'crystallized'
                              ? 'text-emerald-300'
                              : ses.reviewVerdict === 'filtered_transient'
                                ? 'text-amber-300'
                                : 'text-slate-400'
                          }`}
                        >
                          {ses.reviewVerdict === 'crystallized'
                            ? `Crystallized · ${ses.distilledSkillName}`
                            : ses.reviewVerdict === 'filtered_transient'
                              ? 'Filtered Transient'
                              : 'Pending Review'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{ses.outcome}</p>
                      <div className="text-[11px] font-mono text-slate-500">
                        Tools: {ses.toolsUsed.join(' · ')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
