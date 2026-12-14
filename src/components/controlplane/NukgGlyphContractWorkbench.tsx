import React, { useEffect, useState } from 'react';
import { Code2, FileCheck2, Play, ShieldCheck } from 'lucide-react';
import type { ContractRegistrySnapshot, GlyphAst, TelemetryEnvelope } from '../../types/controlPlane';

interface NukgGlyphContractWorkbenchProps {
  contracts: ContractRegistrySnapshot | null;
  telemetry: TelemetryEnvelope[];
  onParseGlyph: (seed: string) => Promise<{ ok: boolean; ast?: GlyphAst; error?: string }>;
}

const PRESET_GLYPHS = [
  '[anya_omega ⊞ merlin_omega] → spark@v3#sha256 ✓',
  'knight:sir_synthetos ⊳ ceiling:L3 ⟹ lease@ep104 ✓',
  '[mesh:handoff:anya-omega ⋮ retry:2000] → retention:pel_guard ⚠',
  'bifrost:hermes → [identity ⊞ integrity ⊞ intent ⊞ payload ⊞ access] ⟹ cross ✓'
];

export const NukgGlyphContractWorkbench: React.FC<NukgGlyphContractWorkbenchProps> = ({
  contracts,
  telemetry,
  onParseGlyph
}) => {
  const [seed, setSeed] = useState<string>(PRESET_GLYPHS[0]);
  const [ast, setAst] = useState<GlyphAst | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [busy, setBusy] = useState<boolean>(false);

  const runParse = async (input: string) => {
    setBusy(true);
    setParseError(null);
    try {
      const res = await onParseGlyph(input);
      if (res.ok && res.ast) {
        setAst(res.ast);
      } else {
        setAst(null);
        setParseError(res.error || 'Unable to parse NUKG glyph.');
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void runParse(PRESET_GLYPHS[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-col gap-3 font-mono text-xs text-slate-200">
      {/* NUKG Glyph Parser */}
      <div className="p-3 border border-slate-800 bg-[#060911] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-white font-semibold">
            <Code2 className="w-4 h-4 text-[#d4af37]" />
            <span>NUKG Glyph Codec</span>
          </div>
          <span className="text-[11px] text-slate-400">camelot-nukg-glyph/1 · glyph-not-authority</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PRESET_GLYPHS.map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setSeed(preset);
                void runParse(preset);
              }}
              className="px-2 py-1 text-[10px] border border-slate-800 bg-[#0a0f1c] hover:border-[#d4af37]/60 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              Preset {idx + 1}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={seed}
            onChange={(e) => setSeed(e.target.value)}
            placeholder="Enter camelot-nukg-glyph/1 expression..."
            className="flex-1 min-w-0 bg-[#03050a] border border-slate-700 px-2.5 py-1.5 text-xs text-cyan-200 focus:outline-none focus:border-[#d4af37] min-h-[36px]"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void runParse(seed)}
            className="px-3.5 py-1.5 min-h-[36px] bg-[#d4af37] hover:bg-amber-400 text-black font-semibold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-black" />
            <span>{busy ? 'Parsing...' : 'Parse Glyph'}</span>
          </button>
        </div>

        {parseError && (
          <div className="p-2 border border-rose-700/70 bg-rose-950/50 text-rose-300 text-[11px]">{parseError}</div>
        )}

        {ast && (
          <div className="space-y-2 pt-1 border-t border-slate-800/80 tabular-nums">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>Tokens: <strong className="text-white">{ast.tokenCount}</strong> · Max depth: <strong className="text-white">{ast.groupDepthMax}</strong></span>
              <span className="text-emerald-400 truncate max-w-full">{ast.normalized_sha256}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ast.tokens.map((tok, i) => (
                <span
                  key={i}
                  className={`px-1.5 py-0.5 text-[10px] border ${
                    tok.kind === 'OPERATOR'
                      ? 'border-[#d4af37]/50 bg-[#1a1507] text-[#f5df8c]'
                      : 'border-slate-700 bg-[#0b101d] text-cyan-200'
                  }`}
                >
                  {tok.kind === 'OPERATOR' ? `${tok.symbol} ${tok.value}` : tok.value}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Contract Registry v1 Lock & Telemetry Envelopes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="p-3 border border-slate-800 bg-[#060911] space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white flex items-center gap-1.5">
              <FileCheck2 className="w-4 h-4 text-emerald-400" />
              Contract Registry
            </span>
            <span className="text-[10px] text-emerald-400">
              {contracts ? contracts.registryVersion : 'Loading...'}
            </span>
          </div>
          {contracts && (
            <>
              <div className="text-[11px] text-slate-400 tabular-nums">
                Baseline: <span className="text-slate-200">{contracts.baseline}</span>
              </div>
              <div className="text-[10px] text-slate-400 break-all tabular-nums">
                Release Digest: <span className="text-cyan-300">{contracts.releaseDigest}</span>
              </div>
              <div className="divide-y divide-slate-800/80 border-t border-slate-800 pt-1">
                {contracts.sets.map((s) => (
                  <div key={s.id} className="py-1.5 flex items-center justify-between gap-2 text-[11px] tabular-nums">
                    <div className="min-w-0">
                      <div className="text-white font-medium truncate">{s.id}</div>
                      <div className="text-[10px] text-slate-500">{s.glob}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-slate-200">{s.schemaCount} schemas</div>
                      <div className="text-[10px] text-amber-300">{s.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="p-3 border border-slate-800 bg-[#060911] space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              Telemetry Envelopes
            </span>
            <span className="text-[10px] text-slate-400">camelot-telemetry-envelope/1</span>
          </div>
          {telemetry.length === 0 ? (
            <div className="text-[11px] text-slate-500 py-4">No telemetry envelopes recorded yet.</div>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 tabular-nums">
              {telemetry.slice(0, 6).map((env) => (
                <div key={env.spanId} className="p-2 border border-slate-800/80 bg-[#04070e] text-[10px] space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-cyan-300 font-semibold">{env.service}</span>
                    <span className="text-slate-400">
                      ep#{env.authorityEpoch} · ke#{env.knowledgeEpoch}
                    </span>
                  </div>
                  <div className="text-slate-400 truncate">
                    trace {env.traceId.slice(0, 14)} · span {env.spanId} · {env.receiptId}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
