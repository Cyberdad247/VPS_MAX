// Camelot-VPS Pure-Code WebGPU 3D SDF Game + Procedural 3x5 Bitmask HUD Shader
// 16 x vec4<f32> = 256 bytes (strictly 16-byte aligned)

struct Uniforms {
  meta: vec4<f32>,      // x: time, y: beat_id, z: res_x, w: res_y
  cam: vec4<f32>,       // xyz: cam_pos, w: pulse
  accent: vec4<f32>,    // rgb: accent_color, w: hud_enabled
  hud: vec4<f32>,       // x: hud_progress, y: game_active, z: score, w: shield_ratio
  aim: vec4<f32>,       // x: aim_x, y: aim_y, z: laser_flash, w: nova_radius
  game: vec4<f32>,      // x: wave, y: combo, z: damage_flash, w: stratum_idx
  entities: array<vec4<f32>, 6>, // xyz: pos, w: >0 threat radius, <0 shard radius, 0 inactive
  shots: array<vec4<f32>, 4>,    // xyz: pos, w: radius (0 inactive)
};

@group(0) @binding(0) var<uniform> u: Uniforms;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VSOut {
  var pts = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 3.0, -1.0),
    vec2<f32>(-1.0,  3.0)
  );
  var out: VSOut;
  let p = pts[vid];
  out.pos = vec4<f32>(p, 0.0, 1.0);
  out.uv = vec2<f32>(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

// --- SDF Primitives ---
fn sd_sphere(p: vec3<f32>, r: f32) -> f32 {
  return length(p) - r;
}

fn sd_torus(p: vec3<f32>, t: vec2<f32>) -> f32 {
  let q = vec2<f32>(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

fn sd_octahedron(p: vec3<f32>, s: f32) -> f32 {
  let q = abs(p);
  return (q.x + q.y + q.z - s) * 0.57735027;
}

fn smin(a: f32, b: f32, k: f32) -> f32 {
  let h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

fn rot_y(p: vec3<f32>, a: f32) -> vec3<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec3<f32>(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
}

fn rot_x(p: vec3<f32>, a: f32) -> vec3<f32> {
  let c = cos(a);
  let s = sin(a);
  return vec3<f32>(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
}

// Returns vec2(distance, material_id)
// mat 1.0 = World Tree Sovereign Core/Torus
// mat 2.0 = Threat Anomaly (Crimson/Amber)
// mat 3.0 = Sovereign Shard (Gold/Emerald)
// mat 4.0 = Player Energy Bolt (Cyan)
// mat 5.0 = Floor Grid Plane
fn map_scene(p: vec3<f32>) -> vec2<f32> {
  let t = u.meta.x;
  let pulse = u.cam.w;

  // World Tree Axis Torus + Orbiting Sovereign Orb
  let core_center = vec3<f32>(0.0, 0.05, 1.4);
  let lp = p - core_center;
  let rp = rot_y(rot_x(lp, sin(t * 0.45) * 0.28), t * 0.75);
  let torus = sd_torus(rp, vec2<f32>(1.18 + 0.13 * pulse, 0.24));
  let inner_ring = sd_torus(rot_x(rp, 1.5707), vec2<f32>(0.78 + 0.08 * pulse, 0.09));
  let orb_offset = vec3<f32>(sin(t * 1.45) * 0.88, cos(t * 1.1) * 0.38, sin(t * 0.8) * 0.35);
  let orb = sd_sphere(lp - orb_offset, 0.42 + 0.08 * pulse);
  var d_core = smin(torus, orb, 0.42);
  d_core = smin(d_core, inner_ring, 0.22);

  var res = vec2<f32>(d_core, 1.0);

  // Subtle floor plane with procedural depth
  let d_floor = p.y + 1.85;
  if (d_floor < res.x) {
    res = vec2<f32>(d_floor, 5.0);
  }

  // Interactive 3D Game Entities (up to 6)
  for (var i = 0; i < 6; i++) {
    let ent = u.entities[i];
    if (abs(ent.w) > 0.01) {
      let ep = p - ent.xyz;
      if (ent.w > 0.0) {
        let spin_p = rot_y(rot_x(ep, t * 2.4 + f32(i)), t * 3.1);
        let d_threat = sd_octahedron(spin_p, ent.w * 1.38);
        if (d_threat < res.x) {
          res = vec2<f32>(d_threat, 2.0);
        }
      } else {
        let r_shard = abs(ent.w);
        let d_shard = sd_sphere(ep, r_shard);
        if (d_shard < res.x) {
          res = vec2<f32>(d_shard, 3.0);
        }
      }
    }
  }

  // Player Energy Pulse Bolts (up to 4)
  for (var j = 0; j < 4; j++) {
    let sh = u.shots[j];
    if (sh.w > 0.01) {
      let sp = p - sh.xyz;
      let stretched = vec3<f32>(sp.x, sp.y, sp.z * 0.35);
      let d_shot = sd_sphere(stretched, sh.w);
      if (d_shot < res.x) {
        res = vec2<f32>(d_shot, 4.0);
      }
    }
  }

  return res;
}

fn calc_normal(p: vec3<f32>) -> vec3<f32> {
  let e = vec2<f32>(0.0025, 0.0);
  return normalize(vec3<f32>(
    map_scene(p + e.xyy).x - map_scene(p - e.xyy).x,
    map_scene(p + e.yxy).x - map_scene(p - e.yxy).x,
    map_scene(p + e.yyx).x - map_scene(p - e.yyx).x
  ));
}

// --- Procedural 3x5 Bitmask Typography (Zero Font Files) ---
fn glyph_mask(code: u32) -> u32 {
  switch code {
    case 0u:  { return 31599u; } // 0
    case 1u:  { return 11415u; } // 1
    case 2u:  { return 29671u; } // 2
    case 3u:  { return 29647u; } // 3
    case 4u:  { return 23497u; } // 4
    case 5u:  { return 31183u; } // 5
    case 6u:  { return 31199u; } // 6
    case 7u:  { return 29266u; } // 7
    case 8u:  { return 31727u; } // 8
    case 9u:  { return 31695u; } // 9
    case 10u: { return 2080u;  } // :
    case 11u: { return 2u;     } // .
    case 12u: { return 27566u; } // B
    case 13u: { return 31143u; } // E
    case 14u: { return 11245u; } // A
    case 15u: { return 29842u; } // T
    case 16u: { return 24557u; } // M
    case 17u: { return 31015u; } // C
    case 18u: { return 31652u; } // P
    case 19u: { return 23407u; } // U
    case 20u: { return 27565u; } // R
    case 21u: { return 31023u; } // G
    case 22u: { return 23549u; } // W
    case 23u: { return 31183u; } // S
    default:  { return 0u;     }
  }
}

fn sample_char(px: vec2<f32>, origin: vec2<f32>, scale: f32, code: u32) -> f32 {
  let local = (px - origin) / scale;
  if (local.x < 0.0 || local.x >= 3.0 || local.y < 0.0 || local.y >= 5.0) { return 0.0; }
  let col = u32(floor(local.x));
  let row = u32(floor(local.y));
  let bit = (4u - row) * 3u + (2u - col);
  return f32((glyph_mask(code) >> bit) & 1u);
}

fn draw_hud(px: vec2<f32>, res: vec2<f32>) -> vec4<f32> {
  var alpha = 0.0;
  var hud_col = vec3<f32>(0.90, 0.97, 0.98);
  let accent = u.accent.rgb;

  // Corner reticles
  let m = 26.0;
  let len = 34.0;
  let th = 2.0;
  let in_tl = (px.x >= m && px.x <= m + len && px.y >= m && px.y <= m + th) ||
              (px.y >= m && px.y <= m + len && px.x >= m && px.x <= m + th);
  let in_br = (px.x >= res.x - m - len && px.x <= res.x - m && px.y >= res.y - m - th && px.y <= res.y - m) ||
              (px.y >= res.y - m - len && px.y <= res.y - m && px.x >= res.x - m - th && px.x <= res.x - m);
  if (in_tl || in_br) {
    alpha = max(alpha, 0.78);
    hud_col = accent;
  }

  let s = clamp(res.x / 340.0, 2.5, 4.0);
  let step_x = 4.0 * s;

  // Top-left label: "WGPU MCP"
  let origin_tl = vec2<f32>(44.0, 42.0);
  let label = array<u32, 8>(22u, 21u, 18u, 19u, 99u, 16u, 17u, 18u);
  for (var i = 0u; i < 8u; i++) {
    alpha = max(alpha, sample_char(px, origin_tl + vec2<f32>(f32(i) * step_x, 0.0), s, label[i]));
  }

  // Top-right readout: BEAT X 00.0 (Director) or W1 0000 (Game)
  let origin_tr = vec2<f32>(res.x - 11.5 * step_x - 42.0, 42.0);
  if (u.hud.y > 0.5) {
    let w_id = u32(clamp(u.game.x, 1.0, 9.0));
    let sc = u32(clamp(u.hud.z, 0.0, 99999.0));
    let d4 = (sc / 10000u) % 10u;
    let d3 = (sc / 1000u) % 10u;
    let d2 = (sc / 100u) % 10u;
    let d1 = (sc / 10u) % 10u;
    let d0 = sc % 10u;
    let g_readout = array<u32, 11>(22u, 14u, 10u, w_id, 99u, 23u, d4, d3, d2, d1, d0);
    for (var i = 0u; i < 11u; i++) {
      alpha = max(alpha, sample_char(px, origin_tr + vec2<f32>(f32(i) * step_x, 0.0), s, g_readout[i]));
    }
  } else {
    let b_id = u32(clamp(u.meta.y, 0.0, 9.0));
    let t_tenths = u32(max(u.meta.x, 0.0) * 10.0);
    let d_tens = (t_tenths / 100u) % 10u;
    let d_ones = (t_tenths / 10u) % 10u;
    let d_dec  = t_tenths % 10u;
    let readout = array<u32, 11>(12u, 13u, 14u, 15u, 10u, b_id, 99u, d_tens, d_ones, 11u, d_dec);
    for (var i = 0u; i < 11u; i++) {
      alpha = max(alpha, sample_char(px, origin_tr + vec2<f32>(f32(i) * step_x, 0.0), s, readout[i]));
    }
  }

  // Bottom progress / shield bar
  let bar_x0 = 44.0;
  let bar_x1 = res.x - 44.0;
  let bar_y0 = res.y - 34.0;
  let bar_y1 = res.y - 29.0;
  if (px.x >= bar_x0 && px.x <= bar_x1 && px.y >= bar_y0 && px.y <= bar_y1) {
    let ratio = select(u.hud.x, u.hud.w, u.hud.y > 0.5);
    let fill_x = mix(bar_x0, bar_x1, clamp(ratio, 0.0, 1.0));
    if (px.x <= fill_x) {
      hud_col = select(accent, vec3<f32>(0.96, 0.30, 0.35), u.hud.y > 0.5 && ratio < 0.3);
      alpha = max(alpha, 0.9);
    } else {
      hud_col = vec3<f32>(0.12, 0.20, 0.25);
      alpha = max(alpha, 0.48);
    }
  }

  // Interactive Game Targeting Reticle
  if (u.hud.y > 0.5) {
    let aim_px = vec2<f32>((u.aim.x * 0.5 + 0.5) * res.x, (0.5 - u.aim.y * 0.5) * res.y);
    let d_aim = length(px - aim_px);
    let ring = abs(d_aim - 18.0);
    if (ring < 1.6) {
      hud_col = mix(accent, vec3<f32>(1.0, 0.92, 0.65), u.aim.z);
      alpha = max(alpha, 0.85);
    }
    let cross_h = abs(px.y - aim_px.y) < 1.2 && abs(px.x - aim_px.x) > 8.0 && abs(px.x - aim_px.x) < 26.0;
    let cross_v = abs(px.x - aim_px.x) < 1.2 && abs(px.y - aim_px.y) > 8.0 && abs(px.y - aim_px.y) < 26.0;
    if (cross_h || cross_v) {
      hud_col = vec3<f32>(0.92, 0.99, 1.0);
      alpha = max(alpha, 0.72);
    }
  }

  return vec4<f32>(hud_col, alpha);
}

@fragment
fn fs_main(in: VSOut) -> @location(0) vec4<f32> {
  let res = vec2<f32>(u.meta.z, u.meta.w);
  let aspect = res.x / max(res.y, 1.0);
  let uv = vec2<f32>((in.uv.x - 0.5) * aspect, 0.5 - in.uv.y) * 2.0;

  let ro = u.cam.xyz;
  let rd = normalize(vec3<f32>(uv, 1.55));

  var t = 0.0;
  var mat = 0.0;
  var min_glow = 100.0;
  var hit = false;

  for (var i = 0; i < 64; i++) {
    let p = ro + rd * t;
    let d_mat = map_scene(p);
    min_glow = min(min_glow, d_mat.x);
    if (d_mat.x < 0.0025) {
      hit = true;
      mat = d_mat.y;
      break;
    }
    t += d_mat.x;
    if (t > 24.0) { break; }
  }

  // Deep sovereign obsidian backdrop with subtle horizon nebula
  let accent = u.accent.rgb;
  let horiz = exp(-abs(uv.y) * 2.8);
  var col = vec3<f32>(0.014, 0.028, 0.042) + accent * horiz * 0.12;
  let stars = pow(fract(sin(dot(floor(in.uv * 220.0), vec2<f32>(12.9898, 78.233))) * 43758.5453), 24.0);
  col += vec3<f32>(0.75, 0.92, 1.0) * stars * 0.35;

  if (hit) {
    let p = ro + rd * t;
    let n = calc_normal(p);
    let key_dir = normalize(vec3<f32>(0.65, 0.85, -0.55));
    let diff = max(dot(n, key_dir), 0.0);
    let hemi = 0.5 + 0.5 * n.y;
    let half_vec = normalize(key_dir - rd);
    let spec = pow(max(dot(n, half_vec), 0.0), 32.0);
    let fresnel = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);

    if (mat < 1.5) {
      // Sovereign World Tree Torus & Core
      let base = mix(accent, vec3<f32>(0.94, 0.80, 0.48), 0.25 * u.cam.w);
      col = base * (0.18 + 0.82 * diff) + vec3<f32>(0.12, 0.22, 0.28) * hemi * 0.35 + vec3<f32>(0.92, 0.98, 1.0) * (fresnel * 0.65 + spec * 0.45);
    } else if (mat < 2.5) {
      // Crimson-Amber Entropy Threat Anomaly
      let threat_col = vec3<f32>(0.96, 0.22, 0.30);
      col = threat_col * (0.28 + 0.85 * diff) + vec3<f32>(1.0, 0.65, 0.25) * (fresnel * 0.9 + spec * 0.6);
    } else if (mat < 3.5) {
      // Golden-Emerald Sovereign Shard
      let shard_col = vec3<f32>(0.20, 0.95, 0.68);
      col = shard_col * (0.35 + 0.75 * diff) + vec3<f32>(1.0, 0.88, 0.45) * (fresnel * 0.85 + spec * 0.7);
    } else if (mat < 4.5) {
      // Player Energy Pulse Bolt
      col = vec3<f32>(0.45, 0.98, 1.0) + vec3<f32>(1.0, 0.96, 0.82) * fresnel;
    } else {
      // Moving Perspective World Tree Grid Floor
      let gz = p.z + u.meta.x * (2.6 + u.hud.y * 3.8);
      let gx = abs(fract(p.x * 0.75) - 0.5);
      let gzv = abs(fract(gz * 0.75) - 0.5);
      let line = max(smoothstep(0.04, 0.0, gx), smoothstep(0.04, 0.0, gzv));
      let floor_fade = exp(-t * 0.14);
      col = mix(vec3<f32>(0.015, 0.032, 0.045), accent * 0.85, line * 0.55) * floor_fade + col * (1.0 - floor_fade);
    }

    // Exponential atmospheric depth fog
    let fog = exp(-t * 0.065);
    col = mix(vec3<f32>(0.014, 0.028, 0.042) + accent * 0.05, col, fog);
  }

  // Soft volumetric glow around SDF silhouettes
  col += accent * exp(-min_glow * 7.5) * (0.14 + 0.16 * u.cam.w);

  // Nova shockwave flash & shield hit vignette
  if (u.aim.w > 0.01) {
    let r_wave = abs(length(uv) - u.aim.w * 1.6);
    col += vec3<f32>(0.35, 0.95, 1.0) * exp(-r_wave * 10.0) * 0.85;
  }
  if (u.game.z > 0.01) {
    let edge = smoothstep(0.45, 1.35, length(uv));
    col = mix(col, vec3<f32>(0.95, 0.18, 0.24), edge * u.game.z * 0.75);
  }

  // Gamma tone output
  col = pow(max(col, vec3<f32>(0.0)), vec3<f32>(1.0 / 2.2));

  // Procedural 3x5 Bitmask WGSL HUD
  if (u.accent.w > 0.5) {
    let px = in.uv * res;
    let hud = draw_hud(px, res);
    col = mix(col, hud.rgb, hud.a);
  }

  return vec4<f32>(col, 1.0);
}
