# DESIGN.md — Camelot-OS Bioluminescent Cyber-Botanical Dual Sync Contract

**Status**: Locked Design Specification (FindSkill Cinematic & Gamelike UI/UX Forge)
**Scope**: Sovereign World Tree Dual Sync Overlay Control Center (`100dvh`, side-by-side 2D Isometric Blueprint + 3D Spatial Chamber with Collapsible Edge Drawers)

---

## 1. Aesthetic Direction & Mood

**Bioluminescent Cyber-Botanical** — Deep nocturnal canopy biology fused with precision optical telemetry. Surfaces feel like dark obsidian glass illuminated from within by living emerald xylem conduits and cyan neural luminescence, never flat black voids or generic purple-blue AI gradients.

- **Single Focal Anchor**: The synchronized 2D/3D Sovereign World Tree breathing at the live 8GB Scarcity RAM tempo.
- **Zero-Obstruction Posture**: All control drawers start collapsed so the living Dual Sync World Tree commands the entire viewport on arrival.

---

## 2. Color Tokens (60-30-10 Allocation)

### 60% Dominant Neutral Canvas
| Token | Hex | Role |
| :--- | :--- | :--- |
| `--canvas-abyss` | `#03090B` | Primary viewport backdrop & 2D Blueprint floor |
| `--canvas-canopy` | `#050E11` | 3D Spatial Chamber ground & recessed inputs |

### 30% Structural Surfaces & Borders
| Token | Hex / Value | Role |
| :--- | :--- | :--- |
| `--surface-glass` | `rgba(7, 20, 24, 0.90)` | Top HUD bar, bottom Stratum rail, collapsible drawers |
| `--surface-elevated` | `#09191F` | Active list rows, segmented control tracks, table headers |
| `--border-hairline` | `rgba(16, 185, 129, 0.18)` | Crisp 1px structural dividers (semi-transparent, never harsh) |
| `--text-primary` | `#ECFDF5` | High-contrast emerald-tinted white primary text (≥ 14:1) |
| `--text-secondary` | `#94A3B8` | Quiet secondary metadata and labels (≥ 6.5:1) |

### 10% Bioluminescent & Semantic Accents
| Token | Hex | Role (Always paired with explicit text labels) |
| :--- | :--- | :--- |
| `--bio-emerald` | `#10B981` | Primary brand accent, active conduits, nominal respiration, verified gates |
| `--bio-cyan` | `#22D3EE` | Secondary luminous trace, shader cursor trail, active stratum telemetry |
| `--bio-teal-glow` | `#34D399` | Highlight gleam on hover, XP completion feedback, healthy services |
| `--telemetry-amber` | `#F59E0B` | Elevated RAM load (73–89%), pending queue warnings |
| `--alert-crimson` | `#EF4444` | Critical ≥90% CPU/RAM threshold, Sealed Bifrost, Anya Omega quarantine |

---

## 3. Typography & Hierarchy (2+1 Rule)

- **Display Face**: `Cinzel` — Sovereign wordmark (`Camelot-OS World Tree`) and ceremonial modal headings (`font-semibold`, `tracking-wide`).
- **UI Body Face**: `Plus Jakarta Sans` — Clean controls, drawer tabs, and readable descriptions (`13px–15px`, `1.5` line-height).
- **Telemetry & Code Face**: `JetBrains Mono` with `font-variant-numeric: tabular-nums` — Mandatory on every percentage, RAM figure, breath cycle, coordinate, XP delta, and cryptographic digest.
- **Forbidden Defaults**: No `Inter`, `Roboto`, or `Space Grotesk` fallbacks; no all-caps micro-label shouting; no `//` code-comment headings.

---

## 4. Motion Choreography & Frame Budget

- **Ease-Out Discipline**: Every enter/drawer/ribbon animation uses `cubic-bezier(0.16, 1, 0.3, 1)` settling in `150ms–220ms` (never `ease-in` on entrances).
- **Compositor-Only**: Animate strictly `transform` and `opacity` (plus GPU uniforms inside the single WebGL canvas).
- **RAM-Tempo Synchronization**: `--tree-breathe-duration` maps live VPS RAM utilization (`2.0s` agile light load → `13.0s` deep slow heave near 8GB cap), driving both the CSS tree respiration and the pulsating SVG aura in lockstep.
- **Single 3D/WebGL Centerpiece**: Spores, GLSL cursor trail, and multi-ring shockwaves share one `THREE.WebGLRenderer` with automatic software-WebGL pacing and `prefers-reduced-motion` fallbacks.

---

## 5. Gamelike Loop Contract (Trigger → Rules → Feedback → Loop)

Every operator action (`Pulse SSM`, `Compile Spark`, `Authorize Bifrost Crossing`, `Dispatch Knight`, `Reclaim RAM`, `Switch Stratum`) completes a tactile four-part loop:
1. **Trigger**: Single-line control with `>= 36px` (mobile `>= 44px`) touch target and clear `focus-visible` ring.
2. **Rules**: Authoritative backend validation (fail-closed Heimdall 5-Gate, Ed25519 Spark ceiling check, 8GB Scarcity reclaim).
3. **Feedback**: Synchronized WebGL shockwave pulse + procedural Web Audio harmonic + ease-out XP/quest delta ribbon.
4. **Loop**: Live Sovereign Tier XP progression and quest completion states visible in the non-obstructive ribbon.

---

## 6. Anti-Slop Dos & Don'ts

- **DO** render metadata as quiet unboxed text separated by `·`.
- **DO** pair every semantic color with an explicit text label or icon.
- **DO** keep all top-bar links, tabs, and buttons strictly single-line (`whitespace-nowrap shrink-0`).
- **DO** verify rendered DOM contrast, touch targets, overflow, and tabular alignment via the built-in P0–P3 Anti-Slop Auditor.
- **DON'T** use purple-to-blue neon gradients, nested card sandwiches, thick left accent borders (`border-l-4`), pulsing decorative status dots, or bottom telemetry tickers.
