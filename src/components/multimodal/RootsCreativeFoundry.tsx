import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { GoogleGenAI } from '@google/genai';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Cloud,
  Download,
  Eye,
  EyeOff,
  Gamepad2,
  ImagePlus,
  Layers,
  Palette,
  Play,
  Sparkles,
  Square,
  Type,
  Video
} from 'lucide-react';
import sceneApexImg from '../../assets/images/scene_apex_memcastle_1797282288433.jpg';
import sceneCanopyImg from '../../assets/images/scene_canopy_brains_1797282289189.jpg';
import sceneTrunkImg from '../../assets/images/scene_ouroboros_trunk_1797282291890.jpg';
import sceneRootsImg from '../../assets/images/scene_roots_viking_1797282292494.jpg';
import {
  listUserCreativeAssets,
  saveCreativeAssetToCloud,
  type CloudCreativeAsset
} from '../../lib/firebase';
import { useFirebaseAuth } from '../../runtime/FirebaseAuthContext';

interface StudioProps {
  onTriggerReward: (label: string, xpDelta: number) => void;
}

/* ==================== 1. EDITABLE SVG LAYERS STUDIO ==================== */
const DEFAULT_VECTOR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450">
  <g id="layer-bg" data-layer-name="Obsidian Grid">
    <rect width="800" height="450" fill="#01070a"/>
    <path d="M0 90 H800 M0 180 H800 M0 270 H800 M0 360 H800 M160 0 V450 M320 0 V450 M480 0 V450 M640 0 V450" stroke="#0d2a36" stroke-width="1"/>
  </g>
  <g id="layer-rivers" data-layer-name="VFS Data Rivers">
    <path d="M60 390 C220 350, 290 290, 400 260 C510 290, 580 350, 740 390" fill="none" stroke="#22d3ee" stroke-width="5"/>
    <path d="M120 420 C260 370, 320 310, 400 265 C480 310, 540 370, 680 420" fill="none" stroke="#10b981" stroke-width="4"/>
  </g>
  <g id="layer-trunk" data-layer-name="Golden World Trunk">
    <path d="M368 290 L385 120 L415 120 L432 290 Z" fill="#d4af37" opacity="0.88"/>
    <circle cx="400" cy="110" r="46" fill="none" stroke="#f5c542" stroke-width="3"/>
    <polygon points="400,56 426,110 374,110" fill="#38bdf8" opacity="0.85"/>
  </g>
  <g id="layer-labels" data-layer-name="Heraldic Typography">
    <text x="400" y="340" text-anchor="middle" fill="#f5c542" font-family="sans-serif" font-size="22" font-weight="700">OPEN VIKING VFS ROOTS</text>
    <text x="400" y="368" text-anchor="middle" fill="#b8e9f3" font-family="monospace" font-size="13">/vfs/mempalace/ · /vfs/refractions/</text>
  </g>
</svg>`;

interface ParsedLayer {
  index: number;
  id: string;
  label: string;
  visible: boolean;
}

interface ParsedTextNode {
  index: number;
  text: string;
}

function inspectSvgDom(svgMarkup: string): { layers: ParsedLayer[]; texts: ParsedTextNode[] } {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
    const svg = doc.querySelector('svg');
    if (!svg) return { layers: [], texts: [] };

    const groups = Array.from(svg.children).filter((el) => el.tagName.toLowerCase() === 'g');
    const layers: ParsedLayer[] = groups.map((g, idx) => ({
      index: idx,
      id: g.getAttribute('id') || `layer-${idx + 1}`,
      label: g.getAttribute('data-layer-name') || g.getAttribute('id') || `Layer ${idx + 1}`,
      visible: g.getAttribute('display') !== 'none'
    }));

    const textEls = Array.from(svg.querySelectorAll('text'));
    const texts: ParsedTextNode[] = textEls.map((el, idx) => ({
      index: idx,
      text: el.textContent || ''
    }));
    return { layers, texts };
  } catch {
    return { layers: [], texts: [] };
  }
}

function mutateSvgDom(svgMarkup: string, mutator: (svg: SVGSVGElement) => void): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
    const svg = doc.querySelector('svg');
    if (!svg) return svgMarkup;
    mutator(svg);
    return new XMLSerializer().serializeToString(svg);
  } catch {
    return svgMarkup;
  }
}

export const EditableSvgStudio: React.FC<StudioProps> = ({ onTriggerReward }) => {
  const { user, signIn } = useFirebaseAuth();
  const [prompt, setPrompt] = useState(
    'Golden cyber-botanical World Tree roots feeding holographic Viking longships along glowing cyan VFS rivers'
  );
  const [engine, setEngine] = useState<'hydrogen-vector' | 'nano-banana-3'>('hydrogen-vector');
  const [rawSvg, setRawSvg] = useState<string>(DEFAULT_VECTOR_SVG);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [accentColor, setAccentColor] = useState('#22d3ee');
  const [savedAssets, setSavedAssets] = useState<CloudCreativeAsset[]>([]);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setSavedAssets([]);
      return;
    }
    void listUserCreativeAssets()
      .then((rows) => setSavedAssets(rows.filter((r) => r.assetType === 'svg')))
      .catch(() => {});
  }, [user]);

  const sanitizedSvg = useMemo(
    () => DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true, svgFilters: true } }),
    [rawSvg]
  );

  const { layers, texts } = useMemo(() => inspectSvgDom(sanitizedSvg), [sanitizedSvg]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isGenerating) return;
    setIsGenerating(true);
    setErrorMsg(null);
    setSaveNotice(null);
    try {
      const res = await fetch('/api/multimodal/svg/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim(), engine })
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'SVG generation failed.');
        return;
      }
      if (typeof data.svg === 'string') {
        setRawSvg(data.svg);
        onTriggerReward(`Generated editable SVG layers (${data.engine})`, 55);
      }
    } catch {
      setErrorMsg('Network error contacting /api/multimodal/svg/generate.');
    } finally {
      setIsGenerating(false);
    }
  };

  const toggleLayer = (idx: number) => {
    setRawSvg((prev) =>
      mutateSvgDom(prev, (svg) => {
        const groups = Array.from(svg.children).filter((el) => el.tagName.toLowerCase() === 'g');
        const g = groups[idx];
        if (!g) return;
        if (g.getAttribute('display') === 'none') g.removeAttribute('display');
        else g.setAttribute('display', 'none');
      })
    );
  };

  const moveLayer = (idx: number, dir: -1 | 1) => {
    setRawSvg((prev) =>
      mutateSvgDom(prev, (svg) => {
        const groups = Array.from(svg.children).filter((el) => el.tagName.toLowerCase() === 'g');
        const targetIdx = idx + dir;
        if (targetIdx < 0 || targetIdx >= groups.length) return;
        const moving = groups[idx];
        const anchor = groups[targetIdx];
        if (dir < 0) svg.insertBefore(moving, anchor);
        else svg.insertBefore(moving, anchor.nextSibling);
      })
    );
  };

  const updateTextNode = (idx: number, nextValue: string) => {
    setRawSvg((prev) =>
      mutateSvgDom(prev, (svg) => {
        const textEls = Array.from(svg.querySelectorAll('text'));
        if (textEls[idx]) textEls[idx].textContent = nextValue;
      })
    );
  };

  const applyAccentRestyle = (nextHex: string) => {
    setAccentColor(nextHex);
    setRawSvg((prev) =>
      mutateSvgDom(prev, (svg) => {
        const strokes = svg.querySelectorAll('[stroke]');
        strokes.forEach((el, i) => {
          if (i % 2 === 0 && el.getAttribute('stroke') !== '#0d2a36') {
            el.setAttribute('stroke', nextHex);
          }
        });
      })
    );
  };

  const handleDownloadSvg = () => {
    const blob = new Blob([sanitizedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'camelot-world-tree-vector.svg';
    a.click();
    URL.revokeObjectURL(url);
    onTriggerReward('Exported layered .svg vector artwork', 35);
  };

  const handleSaveCloud = async () => {
    if (!user) {
      await signIn();
      return;
    }
    try {
      await saveCreativeAssetToCloud({
        assetType: 'svg',
        title: prompt.slice(0, 64) || 'World Tree Vector',
        prompt,
        payloadText: sanitizedSvg,
        aspectRatio: '16:9'
      });
      const rows = await listUserCreativeAssets();
      setSavedAssets(rows.filter((r) => r.assetType === 'svg'));
      setSaveNotice('Saved to Firestore');
      onTriggerReward('Saved SVG layers to Firestore', 40);
    } catch (err) {
      setSaveNotice(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* LEFT: LIVE SANITIZED SVG STAGE + PROMPT (7 cols) */}
      <div className="lg:col-span-7 space-y-5">
        <form onSubmit={handleGenerate} className="border border-cyan-500/25 bg-[#041016] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono text-cyan-300 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-amber-300" />
              <span>Editable SVG Layer Generator</span>
            </span>
            <select
              value={engine}
              onChange={(e) => setEngine(e.target.value as 'hydrogen-vector' | 'nano-banana-3')}
              className="px-2.5 py-1.5 bg-[#01070a] border border-cyan-500/25 text-xs font-mono text-cyan-100"
            >
              <option value="hydrogen-vector">Gemini 4 Hydrogen Vector (Default)</option>
              <option value="nano-banana-3">Nano Banana 3 (ImageTask.SVG_LAYERING)</option>
            </select>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe the layered vector artwork to synthesize..."
              className="flex-1 px-3.5 py-2.5 min-h-[40px] bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={isGenerating || !prompt.trim()}
              className="px-4 py-2.5 min-h-[40px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isGenerating ? 'Synthesizing...' : 'Generate SVG'}</span>
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </form>

        {/* Sanitized Live Preview */}
        <div className="border border-cyan-500/30 bg-[#01070a] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-cyan-500/15 flex flex-wrap items-center justify-between gap-2 bg-[#041016]">
            <span className="text-[11px] font-mono text-slate-300">
              DOMPurify-Sanitized Live Vector Canvas · {layers.length} Layers
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleSaveCloud()}
                className="px-2.5 py-1 border border-amber-400/40 text-amber-200 hover:bg-amber-400/15 text-[11px] font-mono flex items-center gap-1 cursor-pointer"
              >
                <Cloud className="w-3 h-3" />
                <span>{saveNotice || (user ? 'Save Cloud' : 'Sign in to Save')}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadSvg}
                className="px-3 py-1 bg-cyan-400 hover:bg-cyan-300 text-[#01070a] text-[11px] font-mono font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>Export .svg</span>
              </button>
            </div>
          </div>

          <div
            className="w-full aspect-video flex items-center justify-center p-2 [&>svg]:w-full [&>svg]:h-full [&>svg]:max-h-[420px]"
            dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
          />
        </div>
      </div>

      {/* RIGHT: LAYER TREE, TEXT EDITOR & PALETTE RESTYLING (5 cols) */}
      <div className="lg:col-span-5 space-y-5">
        <div className="border border-cyan-500/20 bg-[#041016] p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-mono text-amber-300">
            <span className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>&lt;g&gt; Layer Inspector ({layers.length})</span>
            </span>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
              <Palette className="w-3.5 h-3.5 text-cyan-300" />
              <span>Accent</span>
              <input
                type="color"
                value={accentColor}
                onChange={(e) => applyAccentRestyle(e.target.value)}
                className="w-5 h-5 bg-transparent border-0 cursor-pointer"
              />
            </label>
          </div>

          <div className="divide-y divide-cyan-500/15 border border-cyan-500/20 bg-[#01070a]">
            {layers.length === 0 ? (
              <p className="p-3 text-xs text-slate-400">No top-level &lt;g&gt; groups detected in current SVG.</p>
            ) : (
              layers.map((layer) => (
                <div key={`${layer.id}-${layer.index}`} className="px-3 py-2 flex items-center justify-between gap-2 text-xs font-mono">
                  <span className={layer.visible ? 'text-cyan-100 truncate' : 'text-slate-500 line-through truncate'}>
                    {layer.label}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Move ${layer.label} up`}
                      onClick={() => moveLayer(layer.index, -1)}
                      className="p-1 text-slate-400 hover:text-cyan-300 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${layer.label} down`}
                      onClick={() => moveLayer(layer.index, 1)}
                      className="p-1 text-slate-400 hover:text-cyan-300 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Toggle ${layer.label}`}
                      onClick={() => toggleLayer(layer.index)}
                      className="p-1 text-slate-300 hover:text-amber-300 cursor-pointer"
                    >
                      {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="border border-cyan-500/20 bg-[#041016] p-4 space-y-3">
          <div className="text-xs font-mono text-cyan-300 flex items-center gap-1.5">
            <Type className="w-3.5 h-3.5" />
            <span>Live &lt;text&gt; Copy Editor ({texts.length})</span>
          </div>
          {texts.length === 0 ? (
            <p className="text-xs text-slate-400">No editable &lt;text&gt; elements in this vector.</p>
          ) : (
            <div className="space-y-2">
              {texts.map((t) => (
                <input
                  key={t.index}
                  type="text"
                  value={t.text}
                  onChange={(e) => updateTextNode(t.index, e.target.value)}
                  className="w-full px-3 py-2 min-h-[36px] bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 focus:outline-none focus:border-cyan-400"
                />
              ))}
            </div>
          )}
        </div>

        {savedAssets.length > 0 && (
          <div className="border border-cyan-500/20 bg-[#041016] p-4 space-y-2">
            <div className="text-xs font-mono text-amber-300">Saved Cloud Vectors ({savedAssets.length})</div>
            <div className="space-y-1.5 max-h-[150px] overflow-y-auto">
              {savedAssets.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setRawSvg(a.payloadText)}
                  className="w-full text-left px-3 py-2 bg-[#01070a] border border-cyan-500/15 hover:border-cyan-400 text-xs text-cyan-100 truncate cursor-pointer"
                >
                  {a.title}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ==================== 2. OMNI 1.2 IMAGE-TO-VIDEO ANIMATOR ==================== */
const SCENE_FRAME_PRESETS = [
  { id: 'apex', label: '01. Memcastle & Bifrost', url: sceneApexImg },
  { id: 'canopy', label: '02. Twin Brains Canopy', url: sceneCanopyImg },
  { id: 'trunk', label: '03. Ouroboros Trunk', url: sceneTrunkImg },
  { id: 'roots', label: '04. Viking VFS Roots', url: sceneRootsImg }
];

export const OmniVideoAnimator: React.FC<StudioProps> = ({ onTriggerReward }) => {
  const [selectedPresetUrl, setSelectedPresetUrl] = useState<string>(sceneRootsImg);
  const [customImage, setCustomImage] = useState<{ dataUrl: string; base64: string; mimeType: string } | null>(null);
  const [motionPrompt, setMotionPrompt] = useState(
    'Slow cinematic push-in glide over glowing bioluminescent cyan data rivers as holographic Viking longships drift forward toward golden tree roots.'
  );
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      setCustomImage({
        dataUrl,
        base64,
        mimeType: file.type || 'image/jpeg'
      });
    };
    reader.readAsDataURL(file);
  };

  const fetchPresetAsBase64 = async (url: string): Promise<{ base64: string; mimeType: string }> => {
    const res = await fetch(url);
    const blob = await res.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        resolve({
          base64: dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl,
          mimeType: blob.type || 'image/jpeg'
        });
      };
      reader.onerror = () => reject(new Error('Could not encode scene preset image.'));
      reader.readAsDataURL(blob);
    });
  };

  const handleAnimate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!motionPrompt.trim() || isGenerating) return;
    setIsGenerating(true);
    setErrorMsg(null);
    try {
      const source = customImage
        ? { base64: customImage.base64, mimeType: customImage.mimeType }
        : await fetchPresetAsBase64(selectedPresetUrl);

      const res = await fetch('/api/multimodal/video/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: source.base64,
          mimeType: source.mimeType,
          motionPrompt: motionPrompt.trim(),
          aspectRatio
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Omni Flash video animation failed.');
        return;
      }
      if (data.videoBase64) {
        setVideoUrl(`data:${data.mimeType || 'video/mp4'};base64,${data.videoBase64}`);
      } else if (data.videoUri) {
        setVideoUrl(String(data.videoUri));
      }
      onTriggerReward('Rendered Omni 1.2 cinematic video', 75);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error generating video.');
    } finally {
      setIsGenerating(false);
    }
  };

  const previewSrc = customImage ? customImage.dataUrl : selectedPresetUrl;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <form onSubmit={handleAnimate} className="lg:col-span-5 border border-cyan-500/25 bg-[#041016] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono text-cyan-300 flex items-center gap-1.5">
            <Video className="w-4 h-4 text-amber-300" />
            <span>Omni 1.2 Image-to-Video</span>
          </span>
          <span className="text-[11px] font-mono text-slate-400">gemini-omni-1.2-flash</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {SCENE_FRAME_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setCustomImage(null);
                setSelectedPresetUrl(p.url);
              }}
              className={`text-left px-2.5 py-2 border text-[11px] font-mono truncate cursor-pointer ${
                !customImage && selectedPresetUrl === p.url
                  ? 'border-amber-400 bg-[#081d27] text-amber-200'
                  : 'border-cyan-500/15 bg-[#01070a] text-slate-300 hover:border-cyan-400/40'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <label className="flex items-center justify-center gap-2 px-3 py-2.5 border border-dashed border-cyan-500/40 bg-[#01070a] text-xs font-mono text-cyan-200 cursor-pointer hover:border-cyan-300">
          <ImagePlus className="w-4 h-4" />
          <span>{customImage ? 'Custom Frame Loaded (Click to Replace)' : 'Or Upload Custom Reference Frame'}</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleImageUpload} className="sr-only" />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-mono text-slate-400">Camera &amp; Scene Motion Prompt</span>
          <textarea
            rows={3}
            value={motionPrompt}
            onChange={(e) => setMotionPrompt(e.target.value)}
            className="w-full p-2.5 bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 focus:outline-none focus:border-cyan-400"
          />
        </label>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-[#01070a] border border-cyan-500/20 p-1">
            {(['16:9', '9:16'] as const).map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => setAspectRatio(ratio)}
                className={`px-3 py-1 text-xs font-mono cursor-pointer ${
                  aspectRatio === ratio ? 'bg-cyan-400 text-[#01070a] font-semibold' : 'text-slate-400'
                }`}
              >
                {ratio}
              </button>
            ))}
          </div>
          <button
            type="submit"
            disabled={isGenerating}
            className="px-4 py-2 min-h-[40px] bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{isGenerating ? 'Animating Video...' : 'Animate Scene'}</span>
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </form>

      <div className="lg:col-span-7 border border-cyan-500/25 bg-[#01070a] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-cyan-500/15 bg-[#041016] flex items-center justify-between text-xs font-mono text-slate-300">
          <span>{videoUrl ? 'Rendered Motion Output (MP4)' : 'Selected Keyframe Preview'}</span>
          {videoUrl && (
            <a
              href={videoUrl}
              download="world-tree-omni-video.mp4"
              className="px-2.5 py-1 bg-emerald-500 text-[#01070a] font-semibold flex items-center gap-1"
            >
              <Download className="w-3 h-3" />
              <span>Download MP4</span>
            </a>
          )}
        </div>
        <div className="aspect-video w-full bg-[#01070a] flex items-center justify-center">
          {videoUrl ? (
            <video src={videoUrl} controls autoPlay loop playsInline className="w-full h-full object-contain" />
          ) : (
            <img src={previewSrc} alt="Selected animation reference frame" className="w-full h-full object-cover opacity-85" />
          )}
        </div>
      </div>
    </div>
  );
};

/* ==================== 3. GENIE 4 PLAYABLE WORLDS PORTAL ==================== */
interface GenieSessionLike {
  transport: { setVideoElement: (el: HTMLVideoElement) => void };
  send: (payload: Record<string, unknown>) => Promise<void> | void;
  receive: () => AsyncIterable<unknown>;
  complete: () => Promise<void>;
}

const TRACKED_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);

export const GenieWorldPortal: React.FC<StudioProps> = ({ onTriggerReward }) => {
  const [worldPrompt, setWorldPrompt] = useState(
    'First-person exploration through an obsidian cyber-botanical cavern beneath a giant golden World Tree with glowing cyan rivers and floating Viking longships.'
  );
  const [steerPrompt, setSteerPrompt] = useState('');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(120);
  const [steerCooldown, setSteerCooldown] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<GenieSessionLike | null>(null);
  const heldKeysRef = useRef<Set<string>>(new Set());
  const timerRef = useRef<number | null>(null);

  const stopWorld = useCallback(async () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    heldKeysRef.current.clear();

    const sess = sessionRef.current;
    sessionRef.current = null;
    if (sess) {
      try {
        await sess.complete();
      } catch {
        // Ignore teardown race
      }
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setSecondsLeft(120);
    setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
  }, []);

  // Mandatory session.complete() on unmount
  useEffect(() => {
    return () => {
      void stopWorld();
    };
  }, [stopWorld]);

  // Bind WASD & Arrow Keys while world is live
  useEffect(() => {
    if (status !== 'live') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      const k = e.key.toLowerCase();
      if (!TRACKED_KEYS.has(k) || e.repeat) return;
      e.preventDefault();
      heldKeysRef.current.add(k);
      void sessionRef.current?.send({ event_type: 'key_down', key: k });
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (!TRACKED_KEYS.has(k)) return;
      heldKeysRef.current.delete(k);
      void sessionRef.current?.send({ event_type: 'key_up', key: k });
    };

    const handleBlur = () => {
      heldKeysRef.current.forEach((k) => {
        void sessionRef.current?.send({ event_type: 'key_up', key: k });
      });
      heldKeysRef.current.clear();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [status]);

  const handleLaunchWorld = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!worldPrompt.trim() || status === 'connecting') return;
    await stopWorld();

    setErrorMsg(null);
    setStatus('connecting');

    try {
      // 1. Fetch server-minted ephemeral Genie 4 authToken
      const res = await fetch('/api/multimodal/genie/session', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not initialize Genie 4 session.');
        setStatus('error');
        return;
      }

      const interactionId = String(data.interactionId || '');
      const authToken = String(data.authToken || '');
      if (!interactionId || !authToken) {
        setErrorMsg('Server did not return a valid Genie 4 ephemeral token.');
        setStatus('error');
        return;
      }

      // 2. Connect WebRTC live world using ONLY ephemeral authToken
      const clientAi = new GoogleGenAI({ apiKey: authToken, apiVersion: 'v1beta' });
      const session = (await (
        clientAi.interactions as unknown as {
          connect: (id: string, opts: { transport: string }) => Promise<GenieSessionLike>;
        }
      ).connect(interactionId, { transport: 'webrtc' })) as GenieSessionLike;
      sessionRef.current = session;

      if (videoRef.current) {
        session.transport.setVideoElement(videoRef.current);
      }

      await session.send({
        event_type: 'world_setup',
        world_prompt: { text: worldPrompt.trim() }
      });

      // Drain incoming session events in background
      void (async () => {
        try {
          for await (const _evt of session.receive()) {
            // Keep stream active until completed
          }
        } catch {
          // Stream closed
        }
      })();

      setStatus('live');
      setSecondsLeft(120);
      onTriggerReward('Opened Genie 4 Playable World Portal', 85);

      timerRef.current = window.setInterval(() => {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            void stopWorld();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Genie 4 WebRTC connection failed.');
      setStatus('error');
      await stopWorld();
    }
  };

  const handleSteerWorld = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = steerPrompt.trim();
    if (!clean || status !== 'live' || steerCooldown || !sessionRef.current) return;
    setSteerCooldown(true);
    setSteerPrompt('');
    for (let i = 0; i < 10; i++) {
      if (!sessionRef.current) break;
      await sessionRef.current.send({ event_type: 'prompt', text: clean });
      await new Promise((r) => setTimeout(r, 150));
    }
    window.setTimeout(() => setSteerCooldown(false), 2000);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-5 space-y-4">
        <form onSubmit={handleLaunchWorld} className="border border-cyan-500/25 bg-[#041016] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-amber-300 flex items-center gap-1.5">
              <Gamepad2 className="w-4 h-4 text-cyan-300" />
              <span>Genie 4 Real-Time Playable World</span>
            </span>
            <span className="text-[11px] font-mono text-slate-400">models/genie-4 · WebRTC</span>
          </div>

          <textarea
            rows={4}
            value={worldPrompt}
            onChange={(e) => setWorldPrompt(e.target.value)}
            disabled={status === 'live'}
            className="w-full p-2.5 bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 disabled:opacity-60 focus:outline-none focus:border-cyan-400"
          />

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {status === 'live' ? `Session ${secondsLeft}s left · WASD / Arrows` : '120s interactive WebRTC portal'}
            </span>
            {status === 'live' ? (
              <button
                type="button"
                onClick={() => void stopWorld()}
                className="px-4 py-2 min-h-[40px] bg-rose-600 hover:bg-rose-500 text-white text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop World</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={status === 'connecting' || !worldPrompt.trim()}
                className="px-4 py-2 min-h-[40px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{status === 'connecting' ? 'Minting Token...' : 'Launch World'}</span>
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </form>

        {status === 'live' && (
          <form onSubmit={handleSteerWorld} className="border border-cyan-500/25 bg-[#041016] p-4 space-y-2">
            <div className="text-xs font-mono text-cyan-300">Mid-Session World Steering</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={steerPrompt}
                onChange={(e) => setSteerPrompt(e.target.value)}
                placeholder="e.g., Summon aurora light over the river..."
                className="flex-1 px-3 py-2 bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50"
              />
              <button
                type="submit"
                disabled={steerCooldown || !steerPrompt.trim()}
                className="px-3.5 py-2 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-[#01070a] text-xs font-mono font-semibold cursor-pointer"
              >
                {steerCooldown ? 'Steering...' : 'Steer'}
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="lg:col-span-7 border border-cyan-500/25 bg-[#01070a] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-cyan-500/15 bg-[#041016] flex items-center justify-between text-xs font-mono text-slate-300 tabular-nums">
          <span>Genie 4 Live WebRTC Viewport</span>
          <span>{status === 'live' ? `LIVE · ${secondsLeft}s` : 'STANDBY'}</span>
        </div>
        <div className="relative aspect-video w-full bg-[#01070a] flex items-center justify-center">
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
          {status !== 'live' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#01070a]/85 space-y-2">
              <Gamepad2 className="w-8 h-8 text-cyan-300" />
              <p className="text-xs sm:text-sm text-slate-200 max-w-md">
                Launch an interactive real-time playable world streamed via WebRTC. Use <strong className="text-amber-200">WASD</strong> or{' '}
                <strong className="text-amber-200">Arrow Keys</strong> to navigate.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
