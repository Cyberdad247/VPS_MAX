// Embedded WGSL + WebGL2 GLSL ES 3.00 3D SDF Game & Procedural 3x5 Bitmask HUD Shaders
// Both shaders consume the exact same 64-float (16 x vec4) uniform buffer for deterministic parity.

export const WGSL_SDF_SCENE_SOURCE = /* wgsl */ `
struct Uniforms {
  meta: vec4<f32>,
  cam: vec4<f32>,
  accent: vec4<f32>,
  hud: vec4<f32>,
  aim: vec4<f32>,
  game: vec4<f32>,
  entities: array<vec4<f32>, 6>,
  shots: array<vec4<f32>, 4>,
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

fn sd_sphere(p: vec3<f32>, r: f32) -> f32 { return length(p) - r; }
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
  let c = cos(a); let s = sin(a);
  return vec3<f32>(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
}
fn rot_x(p: vec3<f32>, a: f32) -> vec3<f32> {
  let c = cos(a); let s = sin(a);
  return vec3<f32>(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
}

fn map_scene(p: vec3<f32>) -> vec2<f32> {
  let t = u.meta.x;
  let pulse = u.cam.w;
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
  let d_floor = p.y + 1.85;
  if (d_floor < res.x) { res = vec2<f32>(d_floor, 5.0); }

  for (var i = 0; i < 6; i++) {
    let ent = u.entities[i];
    if (abs(ent.w) > 0.01) {
      let ep = p - ent.xyz;
      if (ent.w > 0.0) {
        let spin_p = rot_y(rot_x(ep, t * 2.4 + f32(i)), t * 3.1);
        let d_threat = sd_octahedron(spin_p, ent.w * 1.38);
        if (d_threat < res.x) { res = vec2<f32>(d_threat, 2.0); }
      } else {
        let d_shard = sd_sphere(ep, abs(ent.w));
        if (d_shard < res.x) { res = vec2<f32>(d_shard, 3.0); }
      }
    }
  }

  for (var j = 0; j < 4; j++) {
    let sh = u.shots[j];
    if (sh.w > 0.01) {
      let sp = p - sh.xyz;
      let stretched = vec3<f32>(sp.x, sp.y, sp.z * 0.35);
      let d_shot = sd_sphere(stretched, sh.w);
      if (d_shot < res.x) { res = vec2<f32>(d_shot, 4.0); }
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

fn glyph_mask(code: u32) -> u32 {
  switch code {
    case 0u:  { return 31599u; }
    case 1u:  { return 11415u; }
    case 2u:  { return 29671u; }
    case 3u:  { return 29647u; }
    case 4u:  { return 23497u; }
    case 5u:  { return 31183u; }
    case 6u:  { return 31199u; }
    case 7u:  { return 29266u; }
    case 8u:  { return 31727u; }
    case 9u:  { return 31695u; }
    case 10u: { return 2080u;  }
    case 11u: { return 2u;     }
    case 12u: { return 27566u; }
    case 13u: { return 31143u; }
    case 14u: { return 11245u; }
    case 15u: { return 29842u; }
    case 16u: { return 24557u; }
    case 17u: { return 31015u; }
    case 18u: { return 31652u; }
    case 19u: { return 23407u; }
    case 20u: { return 27565u; }
    case 21u: { return 31023u; }
    case 22u: { return 23549u; }
    case 23u: { return 31183u; }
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

  let m = 26.0; let len = 34.0; let th = 2.0;
  let in_tl = (px.x >= m && px.x <= m + len && px.y >= m && px.y <= m + th) ||
              (px.y >= m && px.y <= m + len && px.x >= m && px.x <= m + th);
  let in_br = (px.x >= res.x - m - len && px.x <= res.x - m && px.y >= res.y - m - th && px.y <= res.y - m) ||
              (px.y >= res.y - m - len && px.y <= res.y - m && px.x >= res.x - m - th && px.x <= res.x - m);
  if (in_tl || in_br) { alpha = max(alpha, 0.78); hud_col = accent; }

  let s = clamp(res.x / 340.0, 2.5, 4.0);
  let step_x = 4.0 * s;
  let origin_tl = vec2<f32>(44.0, 42.0);
  let label = array<u32, 8>(22u, 21u, 18u, 19u, 99u, 16u, 17u, 18u);
  for (var i = 0u; i < 8u; i++) {
    alpha = max(alpha, sample_char(px, origin_tl + vec2<f32>(f32(i) * step_x, 0.0), s, label[i]));
  }

  let origin_tr = vec2<f32>(res.x - 11.5 * step_x - 42.0, 42.0);
  if (u.hud.y > 0.5) {
    let w_id = u32(clamp(u.game.x, 1.0, 9.0));
    let sc = u32(clamp(u.hud.z, 0.0, 99999.0));
    let g_readout = array<u32, 11>(22u, 14u, 10u, w_id, 99u, 23u, (sc / 10000u) % 10u, (sc / 1000u) % 10u, (sc / 100u) % 10u, (sc / 10u) % 10u, sc % 10u);
    for (var i = 0u; i < 11u; i++) {
      alpha = max(alpha, sample_char(px, origin_tr + vec2<f32>(f32(i) * step_x, 0.0), s, g_readout[i]));
    }
  } else {
    let b_id = u32(clamp(u.meta.y, 0.0, 9.0));
    let t_tenths = u32(max(u.meta.x, 0.0) * 10.0);
    let readout = array<u32, 11>(12u, 13u, 14u, 15u, 10u, b_id, 99u, (t_tenths / 100u) % 10u, (t_tenths / 10u) % 10u, 11u, t_tenths % 10u);
    for (var i = 0u; i < 11u; i++) {
      alpha = max(alpha, sample_char(px, origin_tr + vec2<f32>(f32(i) * step_x, 0.0), s, readout[i]));
    }
  }

  let bar_x0 = 44.0; let bar_x1 = res.x - 44.0;
  let bar_y0 = res.y - 34.0; let bar_y1 = res.y - 29.0;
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

  if (u.hud.y > 0.5) {
    let aim_px = vec2<f32>((u.aim.x * 0.5 + 0.5) * res.x, (0.5 - u.aim.y * 0.5) * res.y);
    let d_aim = length(px - aim_px);
    if (abs(d_aim - 18.0) < 1.6) {
      hud_col = mix(accent, vec3<f32>(1.0, 0.92, 0.65), u.aim.z);
      alpha = max(alpha, 0.85);
    }
    let ch = abs(px.y - aim_px.y) < 1.2 && abs(px.x - aim_px.x) > 8.0 && abs(px.x - aim_px.x) < 26.0;
    let cv = abs(px.x - aim_px.x) < 1.2 && abs(px.y - aim_px.y) > 8.0 && abs(px.y - aim_px.y) < 26.0;
    if (ch || cv) {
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
    if (d_mat.x < 0.0025) { hit = true; mat = d_mat.y; break; }
    t += d_mat.x;
    if (t > 24.0) { break; }
  }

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
      let base = mix(accent, vec3<f32>(0.94, 0.80, 0.48), 0.25 * u.cam.w);
      col = base * (0.18 + 0.82 * diff) + vec3<f32>(0.12, 0.22, 0.28) * hemi * 0.35 + vec3<f32>(0.92, 0.98, 1.0) * (fresnel * 0.65 + spec * 0.45);
    } else if (mat < 2.5) {
      let threat_col = vec3<f32>(0.96, 0.22, 0.30);
      col = threat_col * (0.28 + 0.85 * diff) + vec3<f32>(1.0, 0.65, 0.25) * (fresnel * 0.9 + spec * 0.6);
    } else if (mat < 3.5) {
      let shard_col = vec3<f32>(0.20, 0.95, 0.68);
      col = shard_col * (0.35 + 0.75 * diff) + vec3<f32>(1.0, 0.88, 0.45) * (fresnel * 0.85 + spec * 0.7);
    } else if (mat < 4.5) {
      col = vec3<f32>(0.45, 0.98, 1.0) + vec3<f32>(1.0, 0.96, 0.82) * fresnel;
    } else {
      let gz = p.z + u.meta.x * (2.6 + u.hud.y * 3.8);
      let gx = abs(fract(p.x * 0.75) - 0.5);
      let gzv = abs(fract(gz * 0.75) - 0.5);
      let line = max(smoothstep(0.04, 0.0, gx), smoothstep(0.04, 0.0, gzv));
      let floor_fade = exp(-t * 0.14);
      col = mix(vec3<f32>(0.015, 0.032, 0.045), accent * 0.85, line * 0.55) * floor_fade + col * (1.0 - floor_fade);
    }

    let fog = exp(-t * 0.065);
    col = mix(vec3<f32>(0.014, 0.028, 0.042) + accent * 0.05, col, fog);
  }

  col += accent * exp(-min_glow * 7.5) * (0.14 + 0.16 * u.cam.w);
  if (u.aim.w > 0.01) {
    let r_wave = abs(length(uv) - u.aim.w * 1.6);
    col += vec3<f32>(0.35, 0.95, 1.0) * exp(-r_wave * 10.0) * 0.85;
  }
  if (u.game.z > 0.01) {
    let edge = smoothstep(0.45, 1.35, length(uv));
    col = mix(col, vec3<f32>(0.95, 0.18, 0.24), edge * u.game.z * 0.75);
  }

  col = pow(max(col, vec3<f32>(0.0)), vec3<f32>(1.0 / 2.2));
  if (u.accent.w > 0.5) {
    let px = in.uv * res;
    let hud = draw_hud(px, res);
    col = mix(col, hud.rgb, hud.a);
  }
  return vec4<f32>(col, 1.0);
}
`;

export const GLSL_SDF_VERTEX_SOURCE = `#version 300 es
precision highp float;
out vec2 v_uv;
void main() {
  vec2 pts[3] = vec2[3](
    vec2(-1.0, -1.0),
    vec2( 3.0, -1.0),
    vec2(-1.0,  3.0)
  );
  vec2 p = pts[gl_VertexID];
  gl_Position = vec4(p, 0.0, 1.0);
  v_uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
}
`;

export const GLSL_SDF_FRAGMENT_SOURCE = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec4 u_data[16];

float sd_sphere(vec3 p, float r) { return length(p) - r; }
float sd_torus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}
float sd_octahedron(vec3 p, float s) {
  vec3 q = abs(p);
  return (q.x + q.y + q.z - s) * 0.57735027;
}
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
vec3 rot_y(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
}
vec3 rot_x(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
}

vec2 map_scene(vec3 p) {
  float t = u_data[0].x;
  float pulse = u_data[1].w;
  vec3 lp = p - vec3(0.0, 0.05, 1.4);
  vec3 rp = rot_y(rot_x(lp, sin(t * 0.45) * 0.28), t * 0.75);
  float torus = sd_torus(rp, vec2(1.18 + 0.13 * pulse, 0.24));
  float inner_ring = sd_torus(rot_x(rp, 1.5707), vec2(0.78 + 0.08 * pulse, 0.09));
  vec3 orb_offset = vec3(sin(t * 1.45) * 0.88, cos(t * 1.1) * 0.38, sin(t * 0.8) * 0.35);
  float orb = sd_sphere(lp - orb_offset, 0.42 + 0.08 * pulse);
  float d_core = smin(torus, orb, 0.42);
  d_core = smin(d_core, inner_ring, 0.22);

  vec2 res = vec2(d_core, 1.0);
  float d_floor = p.y + 1.85;
  if (d_floor < res.x) { res = vec2(d_floor, 5.0); }

  for (int i = 0; i < 6; i++) {
    vec4 ent = u_data[6 + i];
    if (abs(ent.w) > 0.01) {
      vec3 ep = p - ent.xyz;
      if (ent.w > 0.0) {
        vec3 spin_p = rot_y(rot_x(ep, t * 2.4 + float(i)), t * 3.1);
        float d_threat = sd_octahedron(spin_p, ent.w * 1.38);
        if (d_threat < res.x) { res = vec2(d_threat, 2.0); }
      } else {
        float d_shard = sd_sphere(ep, abs(ent.w));
        if (d_shard < res.x) { res = vec2(d_shard, 3.0); }
      }
    }
  }

  for (int j = 0; j < 4; j++) {
    vec4 sh = u_data[12 + j];
    if (sh.w > 0.01) {
      vec3 sp = p - sh.xyz;
      vec3 stretched = vec3(sp.x, sp.y, sp.z * 0.35);
      float d_shot = sd_sphere(stretched, sh.w);
      if (d_shot < res.x) { res = vec2(d_shot, 4.0); }
    }
  }
  return res;
}

vec3 calc_normal(vec3 p) {
  vec2 e = vec2(0.0025, 0.0);
  return normalize(vec3(
    map_scene(p + e.xyy).x - map_scene(p - e.xyy).x,
    map_scene(p + e.yxy).x - map_scene(p - e.yxy).x,
    map_scene(p + e.yyx).x - map_scene(p - e.yyx).x
  ));
}

int glyph_mask(int code) {
  if (code == 0) return 31599;
  if (code == 1) return 11415;
  if (code == 2) return 29671;
  if (code == 3) return 29647;
  if (code == 4) return 23497;
  if (code == 5) return 31183;
  if (code == 6) return 31199;
  if (code == 7) return 29266;
  if (code == 8) return 31727;
  if (code == 9) return 31695;
  if (code == 10) return 2080;
  if (code == 11) return 2;
  if (code == 12) return 27566;
  if (code == 13) return 31143;
  if (code == 14) return 11245;
  if (code == 15) return 29842;
  if (code == 16) return 24557;
  if (code == 17) return 31015;
  if (code == 18) return 31652;
  if (code == 19) return 23407;
  if (code == 20) return 27565;
  if (code == 21) return 31023;
  if (code == 22) return 23549;
  if (code == 23) return 31183;
  return 0;
}

float sample_char(vec2 px, vec2 origin, float scale, int code) {
  vec2 local = (px - origin) / scale;
  if (local.x < 0.0 || local.x >= 3.0 || local.y < 0.0 || local.y >= 5.0) return 0.0;
  int col = int(floor(local.x));
  int row = int(floor(local.y));
  int bit = (4 - row) * 3 + (2 - col);
  return float((glyph_mask(code) >> bit) & 1);
}

vec4 draw_hud(vec2 px, vec2 res) {
  float alpha = 0.0;
  vec3 hud_col = vec3(0.90, 0.97, 0.98);
  vec3 accent = u_data[2].rgb;

  float m = 26.0, len = 34.0, th = 2.0;
  bool in_tl = (px.x >= m && px.x <= m + len && px.y >= m && px.y <= m + th) ||
               (px.y >= m && px.y <= m + len && px.x >= m && px.x <= m + th);
  bool in_br = (px.x >= res.x - m - len && px.x <= res.x - m && px.y >= res.y - m - th && px.y <= res.y - m) ||
               (px.y >= res.y - m - len && px.y <= res.y - m && px.x >= res.x - m - th && px.x <= res.x - m);
  if (in_tl || in_br) { alpha = max(alpha, 0.78); hud_col = accent; }

  float s = clamp(res.x / 340.0, 2.5, 4.0);
  float step_x = 4.0 * s;
  vec2 origin_tl = vec2(44.0, 42.0);
  int label[8] = int[8](21, 17, 23, 19, 99, 16, 17, 18); // "GCSU MCP" -> GLSL/SDF MCP
  for (int i = 0; i < 8; i++) {
    alpha = max(alpha, sample_char(px, origin_tl + vec2(float(i) * step_x, 0.0), s, label[i]));
  }

  vec2 origin_tr = vec2(res.x - 11.5 * step_x - 42.0, 42.0);
  if (u_data[3].y > 0.5) {
    int w_id = int(clamp(u_data[5].x, 1.0, 9.0));
    int sc = int(clamp(u_data[3].z, 0.0, 99999.0));
    int g_readout[11] = int[11](22, 14, 10, w_id, 99, 23, (sc / 10000) % 10, (sc / 1000) % 10, (sc / 100) % 10, (sc / 10) % 10, sc % 10);
    for (int i = 0; i < 11; i++) {
      alpha = max(alpha, sample_char(px, origin_tr + vec2(float(i) * step_x, 0.0), s, g_readout[i]));
    }
  } else {
    int b_id = int(clamp(u_data[0].y, 0.0, 9.0));
    int t_tenths = int(max(u_data[0].x, 0.0) * 10.0);
    int readout[11] = int[11](12, 13, 14, 15, 10, b_id, 99, (t_tenths / 100) % 10, (t_tenths / 10) % 10, 11, t_tenths % 10);
    for (int i = 0; i < 11; i++) {
      alpha = max(alpha, sample_char(px, origin_tr + vec2(float(i) * step_x, 0.0), s, readout[i]));
    }
  }

  float bar_x0 = 44.0, bar_x1 = res.x - 44.0;
  float bar_y0 = res.y - 34.0, bar_y1 = res.y - 29.0;
  if (px.x >= bar_x0 && px.x <= bar_x1 && px.y >= bar_y0 && px.y <= bar_y1) {
    float ratio = u_data[3].y > 0.5 ? u_data[3].w : u_data[3].x;
    float fill_x = mix(bar_x0, bar_x1, clamp(ratio, 0.0, 1.0));
    if (px.x <= fill_x) {
      hud_col = (u_data[3].y > 0.5 && ratio < 0.3) ? vec3(0.96, 0.30, 0.35) : accent;
      alpha = max(alpha, 0.9);
    } else {
      hud_col = vec3(0.12, 0.20, 0.25);
      alpha = max(alpha, 0.48);
    }
  }

  if (u_data[3].y > 0.5) {
    vec2 aim_px = vec2((u_data[4].x * 0.5 + 0.5) * res.x, (0.5 - u_data[4].y * 0.5) * res.y);
    float d_aim = length(px - aim_px);
    if (abs(d_aim - 18.0) < 1.6) {
      hud_col = mix(accent, vec3(1.0, 0.92, 0.65), u_data[4].z);
      alpha = max(alpha, 0.85);
    }
    bool ch = abs(px.y - aim_px.y) < 1.2 && abs(px.x - aim_px.x) > 8.0 && abs(px.x - aim_px.x) < 26.0;
    bool cv = abs(px.x - aim_px.x) < 1.2 && abs(px.y - aim_px.y) > 8.0 && abs(px.y - aim_px.y) < 26.0;
    if (ch || cv) {
      hud_col = vec3(0.92, 0.99, 1.0);
      alpha = max(alpha, 0.72);
    }
  }
  return vec4(hud_col, alpha);
}

void main() {
  vec2 res = u_data[0].zw;
  float aspect = res.x / max(res.y, 1.0);
  vec2 uv = vec2((v_uv.x - 0.5) * aspect, 0.5 - v_uv.y) * 2.0;

  vec3 ro = u_data[1].xyz;
  vec3 rd = normalize(vec3(uv, 1.55));

  float t = 0.0;
  float mat = 0.0;
  float min_glow = 100.0;
  bool hit = false;

  for (int i = 0; i < 56; i++) {
    vec3 p = ro + rd * t;
    vec2 d_mat = map_scene(p);
    min_glow = min(min_glow, d_mat.x);
    if (d_mat.x < 0.003) { hit = true; mat = d_mat.y; break; }
    t += d_mat.x;
    if (t > 24.0) break;
  }

  vec3 accent = u_data[2].rgb;
  float horiz = exp(-abs(uv.y) * 2.8);
  vec3 col = vec3(0.014, 0.028, 0.042) + accent * horiz * 0.12;
  float stars = pow(fract(sin(dot(floor(v_uv * 220.0), vec2(12.9898, 78.233))) * 43758.5453), 24.0);
  col += vec3(0.75, 0.92, 1.0) * stars * 0.35;

  if (hit) {
    vec3 p = ro + rd * t;
    vec3 n = calc_normal(p);
    vec3 key_dir = normalize(vec3(0.65, 0.85, -0.55));
    float diff = max(dot(n, key_dir), 0.0);
    float hemi = 0.5 + 0.5 * n.y;
    vec3 half_vec = normalize(key_dir - rd);
    float spec = pow(max(dot(n, half_vec), 0.0), 32.0);
    float fresnel = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);

    if (mat < 1.5) {
      vec3 base = mix(accent, vec3(0.94, 0.80, 0.48), 0.25 * u_data[1].w);
      col = base * (0.18 + 0.82 * diff) + vec3(0.12, 0.22, 0.28) * hemi * 0.35 + vec3(0.92, 0.98, 1.0) * (fresnel * 0.65 + spec * 0.45);
    } else if (mat < 2.5) {
      vec3 threat_col = vec3(0.96, 0.22, 0.30);
      col = threat_col * (0.28 + 0.85 * diff) + vec3(1.0, 0.65, 0.25) * (fresnel * 0.9 + spec * 0.6);
    } else if (mat < 3.5) {
      vec3 shard_col = vec3(0.20, 0.95, 0.68);
      col = shard_col * (0.35 + 0.75 * diff) + vec3(1.0, 0.88, 0.45) * (fresnel * 0.85 + spec * 0.7);
    } else if (mat < 4.5) {
      col = vec3(0.45, 0.98, 1.0) + vec3(1.0, 0.96, 0.82) * fresnel;
    } else {
      float gz = p.z + u_data[0].x * (2.6 + u_data[3].y * 3.8);
      float gx = abs(fract(p.x * 0.75) - 0.5);
      float gzv = abs(fract(gz * 0.75) - 0.5);
      float line = max(smoothstep(0.04, 0.0, gx), smoothstep(0.04, 0.0, gzv));
      float floor_fade = exp(-t * 0.14);
      col = mix(vec3(0.015, 0.032, 0.045), accent * 0.85, line * 0.55) * floor_fade + col * (1.0 - floor_fade);
    }

    float fog = exp(-t * 0.065);
    col = mix(vec3(0.014, 0.028, 0.042) + accent * 0.05, col, fog);
  }

  col += accent * exp(-min_glow * 7.5) * (0.14 + 0.16 * u_data[1].w);
  if (u_data[4].w > 0.01) {
    float r_wave = abs(length(uv) - u_data[4].w * 1.6);
    col += vec3(0.35, 0.95, 1.0) * exp(-r_wave * 10.0) * 0.85;
  }
  if (u_data[5].z > 0.01) {
    float edge = smoothstep(0.45, 1.35, length(uv));
    col = mix(col, vec3(0.95, 0.18, 0.24), edge * u_data[5].z * 0.75);
  }

  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
  if (u_data[2].w > 0.5) {
    vec2 px = v_uv * res;
    vec4 hud = draw_hud(px, res);
    col = mix(col, hud.rgb, hud.a);
  }
  fragColor = vec4(col, 1.0);
}
`;
