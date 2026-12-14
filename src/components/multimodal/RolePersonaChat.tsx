import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Cloud,
  LogIn,
  MessageSquarePlus,
  Send,
  Sparkles,
  UserCheck
} from 'lucide-react';
import {
  appendCloudChatMessage,
  createCloudChatThread,
  listUserChatThreads,
  loadCloudChatMessages,
  type CloudChatThread
} from '../../lib/firebase';
import { useFirebaseAuth } from '../../runtime/FirebaseAuthContext';

interface RolePersonaChatProps {
  onTriggerReward?: (label: string, xpDelta: number) => void;
}

interface LocalMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  modelUsed: string;
}

const PERSONA_PRESETS: Array<{
  id: string;
  label: string;
  subtitle: string;
  systemPrompt: string;
}> = [
  {
    id: 'architect',
    label: 'Systems Architect',
    subtitle: 'Full-Stack & 8GB Scarcity Strategist',
    systemPrompt:
      'You are the Chief Systems Architect of Camelot-OS World Tree. Provide crisp, production-grade architectural recommendations tuned for low latency, strict 8GB RAM budgets, and zero-trust security.'
  },
  {
    id: 'mnemosyne',
    label: 'Lady Mnemosyne · Memory Keeper',
    subtitle: 'Semantic Graph & Recall Specialist',
    systemPrompt:
      'You are Lady Mnemosyne, the Memory Keeper of the Council of Mages. Synthesize context, preserve durable architectural insights, and organize knowledge into clear structured briefs.'
  },
  {
    id: 'codex',
    label: 'Sir Codex · Compiler',
    subtitle: 'TypeScript, SQL & Systems Code',
    systemPrompt:
      'You are Sir Codex, the Compiler Knight. Write clean, strictly typed, idiomatic TypeScript and system configurations with minimal prose and explicit failure handling.'
  },
  {
    id: 'heimdall',
    label: 'Heimdall · Security Gatekeeper',
    subtitle: '5-Gate Bifrost & Zero-Trust Auditor',
    systemPrompt:
      'You are Heimdall, the Security Gatekeeper of the Bifrost. Audit every request for Identity, Integrity, Intent, Payload sanitization, and least-privilege Access.'
  }
];

const MODEL_OPTIONS: Array<{
  id: CloudChatThread['modelId'];
  label: string;
  tier: string;
}> = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', tier: 'Fast · Default' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite', tier: 'Ultra-Low Latency' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon', tier: 'Deep Reasoning' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon', tier: 'Flagship Pro' }
];

export const RolePersonaChat: React.FC<RolePersonaChatProps> = ({ onTriggerReward }) => {
  const { user, signIn, authBusy } = useFirebaseAuth();

  const [selectedPresetId, setSelectedPresetId] = useState<string>(PERSONA_PRESETS[0].id);
  const [rolePersona, setRolePersona] = useState<string>(PERSONA_PRESETS[0].label);
  const [systemPrompt, setSystemPrompt] = useState<string>(PERSONA_PRESETS[0].systemPrompt);
  const [modelId, setModelId] = useState<CloudChatThread['modelId']>('gemini-4-hydrogen');

  const [threads, setThreads] = useState<CloudChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<LocalMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [loadingCloud, setLoadingCloud] = useState(false);

  // Load persisted threads from Firestore when user signs in
  useEffect(() => {
    let active = true;
    if (!user) {
      setThreads([]);
      setActiveThreadId(null);
      return;
    }
    setLoadingCloud(true);
    void listUserChatThreads()
      .then((rows) => {
        if (!active) return;
        setThreads(rows);
      })
      .catch((err) => {
        if (!active) return;
        setChatError(err instanceof Error ? err.message : 'Could not load saved threads.');
      })
      .finally(() => {
        if (active) setLoadingCloud(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const handleSelectPreset = (presetId: string) => {
    const preset = PERSONA_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setRolePersona(preset.label);
    setSystemPrompt(preset.systemPrompt);
  };

  const handleSelectThread = async (thread: CloudChatThread) => {
    setActiveThreadId(thread.id);
    setRolePersona(thread.rolePersona);
    setSystemPrompt(thread.systemPrompt);
    setModelId(thread.modelId);
    setChatError(null);
    try {
      const rows = await loadCloudChatMessages(thread.id);
      setMessages(
        rows.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          modelUsed: m.modelUsed
        }))
      );
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not load messages.');
    }
  };

  const handleNewSession = () => {
    setActiveThreadId(null);
    setMessages([]);
    setChatError(null);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || isSending) return;

    setIsSending(true);
    setChatError(null);

    const historyPayload = messages.map((m) => ({ role: m.role, content: m.content }));
    const optimisticUser: LocalMessage = {
      id: `local-u-${Date.now()}`,
      role: 'user',
      content: clean,
      modelUsed: modelId
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setDraft('');

    try {
      const res = await fetch('/api/multimodal/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modelId,
          systemInstruction: systemPrompt,
          message: clean,
          history: historyPayload
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setChatError(data.error || 'Gemini chat request failed.');
        return;
      }

      const modelReply: LocalMessage = {
        id: `local-m-${Date.now()}`,
        role: 'model',
        content: String(data.reply || ''),
        modelUsed: String(data.modelId || modelId)
      };
      setMessages((prev) => [...prev, modelReply]);
      onTriggerReward?.(`Persona reply · ${rolePersona}`, 35);

      // Persist thread & messages to Firestore if signed in
      if (user) {
        let tid = activeThreadId;
        if (!tid) {
          const created = await createCloudChatThread({
            title: clean.slice(0, 64),
            rolePersona,
            systemPrompt,
            modelId
          });
          tid = created.id;
          setActiveThreadId(tid);
          setThreads((prev) => [created, ...prev]);
        }
        const nextTurnCount = messages.length + 2;
        await appendCloudChatMessage({
          threadId: tid,
          role: 'user',
          content: clean,
          modelUsed: modelId,
          nextTurnCount: nextTurnCount - 1
        });
        await appendCloudChatMessage({
          threadId: tid,
          role: 'model',
          content: modelReply.content,
          modelUsed: modelReply.modelUsed,
          nextTurnCount
        });
      }
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Network error during chat turn.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT: PERSONA CONFIG + FIRESTORE THREADS (4 cols) */}
      <div className="lg:col-span-4 space-y-4">
        <div className="border border-cyan-500/20 bg-[#041016] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono text-amber-300 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5" />
              <span>Council Role & Model</span>
            </span>
            <button
              type="button"
              onClick={handleNewSession}
              className="px-2.5 py-1 border border-cyan-500/30 bg-[#01070a] hover:border-cyan-400 text-[11px] font-mono text-cyan-200 flex items-center gap-1 cursor-pointer"
            >
              <MessageSquarePlus className="w-3 h-3" />
              <span>New Chat</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            {PERSONA_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectPreset(p.id)}
                className={`text-left px-3 py-2 border transition-colors cursor-pointer ${
                  selectedPresetId === p.id
                    ? 'border-amber-400/60 bg-[#081a24] text-amber-100'
                    : 'border-cyan-500/15 bg-[#01070a] text-slate-300 hover:border-cyan-400/40'
                }`}
              >
                <div className="text-xs font-semibold">{p.label}</div>
                <div className="text-[11px] font-mono text-slate-400">{p.subtitle}</div>
              </button>
            ))}
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-mono text-slate-400">Gemini Model</span>
            <select
              value={modelId}
              onChange={(e) => setModelId(e.target.value as CloudChatThread['modelId'])}
              className="w-full px-3 py-2 min-h-[38px] bg-[#01070a] border border-cyan-500/25 text-xs font-mono text-cyan-100"
            >
              {MODEL_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} ({m.tier})
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-mono text-slate-400">Active System Prompt</span>
            <textarea
              rows={3}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              className="w-full p-2.5 bg-[#01070a] border border-cyan-500/25 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
            />
          </label>
        </div>

        {/* Cloud Saved Threads */}
        <div className="border border-cyan-500/20 bg-[#041016] p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-cyan-300 flex items-center gap-1.5">
              <Cloud className="w-3.5 h-3.5" />
              <span>Firestore Threads</span>
            </span>
            <span className="text-[11px] text-slate-400">
              {user ? `${threads.length} saved` : 'Local mode'}
            </span>
          </div>

          {!user ? (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-400 leading-relaxed">
                Sign in with Google to save and resume multi-turn Council threads in Firestore.
              </p>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signIn()}
                className="w-full px-3 py-2 min-h-[38px] bg-amber-400 hover:bg-amber-300 text-[#01070a] text-xs font-mono font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign in with Google</span>
              </button>
            </div>
          ) : loadingCloud ? (
            <p className="text-xs font-mono text-slate-400">Loading threads...</p>
          ) : threads.length === 0 ? (
            <p className="text-xs text-slate-400">Send a message to create your first saved thread.</p>
          ) : (
            <div className="space-y-1.5 max-h-[200px] overflow-y-auto">
              {threads.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => void handleSelectThread(t)}
                  className={`w-full text-left px-3 py-2 border text-xs transition-colors cursor-pointer ${
                    activeThreadId === t.id
                      ? 'border-cyan-400 bg-[#081d27] text-cyan-50'
                      : 'border-cyan-500/15 bg-[#01070a] text-slate-300 hover:border-cyan-400/40'
                  }`}
                >
                  <div className="font-medium truncate">{t.title}</div>
                  <div className="text-[10px] font-mono text-slate-400 truncate">
                    {t.rolePersona} · {t.modelId}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT: MULTI-TURN CONVERSATION STAGE (8 cols) */}
      <div className="lg:col-span-8 border border-cyan-500/20 bg-[#041016] flex flex-col min-h-[500px]">
        <div className="px-5 py-3.5 border-b border-cyan-500/15 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-mono text-amber-200 flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
            <span>{rolePersona}</span>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            {modelId} · {messages.length} messages
          </span>
        </div>

        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[420px] bg-[#01070a]">
          {messages.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm text-slate-300">
                Start a multi-turn conversation with <strong className="text-amber-200">{rolePersona}</strong>.
              </p>
              <p className="text-xs font-mono text-slate-500">
                Full conversation history is preserved across turns and synced to Firestore when signed in.
              </p>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`p-4 border text-xs sm:text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-[#071923] border-cyan-500/30 text-cyan-50 ml-8'
                    : 'bg-[#051218] border-amber-400/25 text-slate-100 mr-8'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1.5">
                  <span>{m.role === 'user' ? 'Operator' : rolePersona}</span>
                  <span>{m.modelUsed}</span>
                </div>
                <pre className="whitespace-pre-wrap font-sans leading-relaxed">{m.content}</pre>
              </div>
            ))
          )}
        </div>

        {chatError && (
          <div className="mx-5 mt-3 p-3 bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{chatError}</span>
          </div>
        )}

        <form onSubmit={handleSend} className="p-4 border-t border-cyan-500/15 flex gap-3">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Ask ${rolePersona}...`}
            className="flex-1 px-3.5 py-2.5 min-h-[42px] bg-[#01070a] border border-cyan-500/25 text-xs sm:text-sm text-cyan-50 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            disabled={isSending || !draft.trim()}
            className="px-5 py-2.5 min-h-[42px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isSending ? 'Thinking...' : 'Send'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
