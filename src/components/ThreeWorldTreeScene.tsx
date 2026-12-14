import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { isWebGLAvailable } from '../utils/webglHelper';

interface ThreeWorldTreeSceneProps {
  onHotspotClick?: (zone: string) => void;
  energyPulseTrigger?: number;
  depthLayer?: number;
  shaderTrailEnabled?: boolean;
  trailDecay?: number;
  vfxIntensity?: number;
  tiltSensitivity?: number;
}

interface ActiveShockwave {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  age: number;
  duration: number;
}

const TRAIL_POINTS = 48;

const TRAIL_VERTEX_SHADER = `
  attribute float aLife;
  attribute float aSize;
  varying float vLife;
  uniform float uIntensity;
  uniform float uPixelRatio;

  void main() {
    vLife = aLife;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (0.4 + aLife * 1.45) * uIntensity * uPixelRatio * (180.0 / max(-mvPosition.z, 1.0));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const TRAIL_FRAGMENT_SHADER = `
  varying float vLife;
  uniform vec3 uColorStart;
  uniform vec3 uColorEnd;

  void main() {
    if (vLife <= 0.01) discard;
    vec2 center = gl_PointCoord - vec2(0.5);
    float dist = length(center);
    if (dist > 0.5) discard;

    float core = smoothstep(0.5, 0.04, dist);
    float halo = pow(core, 1.75);
    vec3 col = mix(uColorEnd, uColorStart, vLife);
    gl_FragColor = vec4(col * (1.0 + halo * 0.5), halo * vLife * 0.9);
  }
`;

const SHOCKWAVE_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHOCKWAVE_FRAGMENT_SHADER = `
  varying vec2 vUv;
  uniform float uProgress;
  uniform float uIntensity;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float radius = mix(0.08, 0.98, uProgress);
    float bandWidth = mix(0.11, 0.035, uProgress);
    float primaryRing = exp(-pow((r - radius) / bandWidth, 2.0));
    float echoRing = exp(-pow((r - max(0.0, radius - 0.14)) / (bandWidth * 1.2), 2.0)) * 0.55;
    float shimmer = 0.85 + 0.15 * sin(atan(p.y, p.x) * 12.0 + uProgress * 14.0);

    float fade = (1.0 - uProgress) * (1.0 - smoothstep(0.88, 1.0, r));
    vec3 col = mix(uPrimaryColor, uSecondaryColor, uProgress) * shimmer;
    float alpha = clamp((primaryRing + echoRing) * fade * uIntensity, 0.0, 1.0);

    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createGoldenBarkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 512);
    grad.addColorStop(0, '#785315');
    grad.addColorStop(0.5, '#d4af37');
    grad.addColorStop(1, '#5a3d0c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);

    // Sculpted vertical fiber grooves + bioluminescent veins
    for (let i = 0; i < 42; i++) {
      const x = (i / 42) * 256;
      ctx.strokeStyle = i % 5 === 0 ? 'rgba(34, 211, 238, 0.35)' : 'rgba(255, 224, 130, 0.22)';
      ctx.lineWidth = i % 5 === 0 ? 2 : 3;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      for (let y = 0; y <= 512; y += 32) {
        ctx.lineTo(x + Math.sin(y * 0.025 + i) * 7, y);
      }
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
    grad.addColorStop(0, 'rgba(34, 211, 238, 0.45)');
    grad.addColorStop(0.35, 'rgba(16, 185, 129, 0.24)');
    grad.addColorStop(0.7, 'rgba(1, 7, 10, 0.65)');
    grad.addColorStop(1, 'rgba(1, 7, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const ThreeWorldTreeScene: React.FC<ThreeWorldTreeSceneProps> = ({
  energyPulseTrigger = 0,
  shaderTrailEnabled = true,
  trailDecay = 0.91,
  vfxIntensity = 1.0,
  tiltSensitivity = 1.0
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const mouseRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });
  const scrollRatioRef = useRef(0);
  const shockwavesRef = useRef<ActiveShockwave[]>([]);

  const tweaksRef = useRef({
    shaderTrailEnabled,
    trailDecay,
    vfxIntensity,
    tiltSensitivity
  });

  useEffect(() => {
    tweaksRef.current = {
      shaderTrailEnabled,
      trailDecay,
      vfxIntensity,
      tiltSensitivity
    };
  }, [shaderTrailEnabled, trailDecay, vfxIntensity, tiltSensitivity]);

  const pointerWorldRef = useRef({ active: false, x: 0, y: 0, moved: false });

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !isWebGLAvailable()) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x01070a, 0.0042);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 1000);
    camera.position.set(0, 2, 92);

    let renderer: THREE.WebGLRenderer;
    const originalError = console.error;
    const originalWarn = console.warn;
    try {
      console.error = () => {};
      console.warn = () => {};
      const canvas = document.createElement('canvas');
      canvas.addEventListener('webglcontextcreationerror', (e) => e.preventDefault(), false);
      canvas.addEventListener('webglcontextlost', (e) => e.preventDefault(), false);
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) throw new Error('WebGL unavailable');

      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        canvas
      });
    } catch {
      console.error = originalError;
      console.warn = originalWarn;
      return;
    } finally {
      console.error = originalError;
      console.warn = originalWarn;
    }

    const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setSize(width, height);
    renderer.setPixelRatio(dpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.appendChild(renderer.domElement);

    // PBR Environment IBL via RoomEnvironment + PMREMGenerator
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Disposables tracker for clean unmount
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      textures.push(t);
      return t;
    };

    // 1. Directional Warm Key + Cool Hemisphere Fill + Rim Lighting
    const hemiLight = new THREE.HemisphereLight(0x22d3ee, 0x052e24, 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe0a3, 2.2);
    keyLight.position.set(24, 34, 42);
    scene.add(keyLight);

    const rimCyan = new THREE.PointLight(0x22d3ee, 2.8, 125);
    rimCyan.position.set(-28, 14, 24);
    scene.add(rimCyan);

    const violetCanopyLight = new THREE.PointLight(0xa855f7, 2.2, 110);
    violetCanopyLight.position.set(26, 10, 18);
    scene.add(violetCanopyLight);

    // 2. Sculpted Multi-Part PBR World Tree Group
    const worldTreeGroup = new THREE.Group();
    scene.add(worldTreeGroup);

    const barkTex = trackTex(createGoldenBarkTexture());
    const goldBarkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf5c542,
        map: barkTex,
        emissive: 0x7c4a08,
        emissiveIntensity: 0.45,
        metalness: 0.78,
        roughness: 0.28
      })
    );

    // 2a. Sculpted LatheGeometry Golden World Tree Trunk
    const trunkProfile = [
      new THREE.Vector2(9.2, -24),
      new THREE.Vector2(5.8, -19),
      new THREE.Vector2(3.9, -10),
      new THREE.Vector2(3.3, 0),
      new THREE.Vector2(3.8, 9),
      new THREE.Vector2(5.4, 15),
      new THREE.Vector2(2.1, 18.5)
    ];
    const trunkGeo = trackGeo(new THREE.LatheGeometry(trunkProfile, 24));
    const trunkMesh = new THREE.Mesh(trunkGeo, goldBarkMat);
    worldTreeGroup.add(trunkMesh);

    // 2b. Grounded Contact Shadow & Bioluminescent Root Pedestal
    const shadowTex = trackTex(createContactShadowTexture());
    const groundShadowGeo = trackGeo(new THREE.PlaneGeometry(54, 54));
    const groundShadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.9
      })
    );
    const groundShadow = new THREE.Mesh(groundShadowGeo, groundShadowMat);
    groundShadow.rotation.x = -Math.PI / 2;
    groundShadow.position.y = -24.2;
    worldTreeGroup.add(groundShadow);

    // 2c. Open Viking VFS Bioluminescent Root Conduits (TubeGeometry)
    const rootCyanMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.9,
        metalness: 0.4,
        roughness: 0.2
      })
    );
    const rootEmeraldMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.85,
        metalness: 0.45,
        roughness: 0.22
      })
    );

    for (let r = 0; r < 6; r++) {
      const ang = (r / 6) * Math.PI * 2 + 0.25;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cos * 4.2, -17, sin * 4.2),
        new THREE.Vector3(cos * 10.5, -22.5, sin * 10.5),
        new THREE.Vector3(cos * 19.5, -23.6, sin * 16.5),
        new THREE.Vector3(cos * 26.5, -24.0, sin * 21.0)
      ]);
      const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 20, 0.42, 8, false));
      const rootMesh = new THREE.Mesh(tubeGeo, r % 2 === 0 ? rootCyanMat : rootEmeraldMat);
      worldTreeGroup.add(rootMesh);
    }

    // 2d. Spiraling Golden Ouroboros Ribbon + Dual Containment Torus
    const ouroborosGroup = new THREE.Group();
    const spiralPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const theta = t * Math.PI * 4.2;
      const rad = 7.4 + Math.sin(t * Math.PI) * 2.2;
      spiralPts.push(new THREE.Vector3(Math.cos(theta) * rad, -14 + t * 24, Math.sin(theta) * rad));
    }
    const spiralCurve = new THREE.CatmullRomCurve3(spiralPts);
    const spiralGeo = trackGeo(new THREE.TubeGeometry(spiralCurve, 72, 0.48, 8, false));
    const spiralMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xd97706,
        emissiveIntensity: 0.55,
        metalness: 0.88,
        roughness: 0.18
      })
    );
    ouroborosGroup.add(new THREE.Mesh(spiralGeo, spiralMat));

    const torusGeo = trackGeo(new THREE.TorusGeometry(11.6, 0.55, 14, 60));
    const torusMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.5,
        metalness: 0.85,
        roughness: 0.22
      })
    );
    const ouroborosTorus = new THREE.Mesh(torusGeo, torusMat);
    ouroborosTorus.rotation.x = Math.PI * 0.46;
    ouroborosGroup.add(ouroborosTorus);

    const cageGeo = trackGeo(new THREE.TorusGeometry(12.2, 0.68, 8, 28));
    const cageMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        wireframe: true,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending
      })
    );
    const ouroborosCage = new THREE.Mesh(cageGeo, cageMat);
    ouroborosCage.rotation.x = Math.PI * 0.46;
    ouroborosGroup.add(ouroborosCage);
    worldTreeGroup.add(ouroborosGroup);

    // 2e. Apex Memcastle Crystalline Crown Spire (+4500m)
    const apexGroup = new THREE.Group();
    apexGroup.position.set(0, 19.5, 0);
    const crystalMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x6366f1,
        emissiveIntensity: 0.65,
        metalness: 0.15,
        roughness: 0.1,
        transmission: 0.35,
        transparent: true,
        opacity: 0.92
      })
    );
    const mainSpireGeo = trackGeo(new THREE.ConeGeometry(3.1, 10.5, 6));
    const mainSpire = new THREE.Mesh(mainSpireGeo, crystalMat);
    mainSpire.position.y = 4.5;
    apexGroup.add(mainSpire);

    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2 + Math.PI / 4;
      const subGeo = trackGeo(new THREE.ConeGeometry(1.35, 6.2, 6));
      const subMesh = new THREE.Mesh(subGeo, crystalMat);
      subMesh.position.set(Math.cos(a) * 3.5, 2.2, Math.sin(a) * 3.5);
      apexGroup.add(subMesh);
    }

    const councilRingGeo = trackGeo(new THREE.TorusGeometry(6.4, 0.22, 10, 48));
    const councilRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf5c542,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.8,
        metalness: 0.9,
        roughness: 0.2
      })
    );
    const councilRing = new THREE.Mesh(councilRingGeo, councilRingMat);
    councilRing.rotation.x = Math.PI / 2;
    councilRing.position.y = 1.0;
    apexGroup.add(councilRing);
    worldTreeGroup.add(apexGroup);

    // 2f. Dynamic Twin Brains Floating Neural Orbs (+2800m)
    const leftBrainGroup = new THREE.Group();
    leftBrainGroup.position.set(-19.5, 4.5, 4);
    const rightBrainGroup = new THREE.Group();
    rightBrainGroup.position.set(19.5, 4.5, 4);

    const brainCoreGeo = trackGeo(new THREE.IcosahedronGeometry(4.1, 2));
    const leftBrainMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa855f7,
        emissive: 0x7e22ce,
        emissiveIntensity: 0.8,
        metalness: 0.35,
        roughness: 0.22,
        wireframe: true
      })
    );
    const rightBrainMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x0891b2,
        emissiveIntensity: 0.8,
        metalness: 0.35,
        roughness: 0.22,
        wireframe: true
      })
    );
    const innerOrbGeo = trackGeo(new THREE.SphereGeometry(2.6, 16, 16));
    const innerOrbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf5c542,
        emissive: 0xd97706,
        emissiveIntensity: 0.6,
        roughness: 0.3,
        metalness: 0.6
      })
    );
    leftBrainGroup.add(new THREE.Mesh(brainCoreGeo, leftBrainMat));
    leftBrainGroup.add(new THREE.Mesh(innerOrbGeo, innerOrbMat));
    rightBrainGroup.add(new THREE.Mesh(brainCoreGeo, rightBrainMat));
    rightBrainGroup.add(new THREE.Mesh(innerOrbGeo, innerOrbMat));
    worldTreeGroup.add(leftBrainGroup, rightBrainGroup);

    // Neural Golden Filaments connecting Twin Brains to Trunk
    const leftTether = trackGeo(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-15.5, 4.5, 4),
          new THREE.Vector3(-9.5, 1.5, 2),
          new THREE.Vector3(-3.5, 3.5, 0)
        ]),
        16,
        0.18,
        6,
        false
      )
    );
    const rightTether = trackGeo(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(15.5, 4.5, 4),
          new THREE.Vector3(9.5, 1.5, 2),
          new THREE.Vector3(3.5, 3.5, 0)
        ]),
        16,
        0.18,
        6,
        false
      )
    );
    worldTreeGroup.add(new THREE.Mesh(leftTether, spiralMat), new THREE.Mesh(rightTether, spiralMat));

    // 3. InstancedMesh Bioluminescent Spore Swarm
    const sporeCount = isSoftwareGl ? 64 : 140;
    const sporeGeo = trackGeo(new THREE.OctahedronGeometry(0.42, 0));
    const sporeMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending
      })
    );
    const sporeInstanced = new THREE.InstancedMesh(sporeGeo, sporeMat, sporeCount);
    const sporePalette = [
      new THREE.Color('#22d3ee'),
      new THREE.Color('#10b981'),
      new THREE.Color('#f5c542'),
      new THREE.Color('#a855f7')
    ];
    const sporeMeta: Array<{ radius: number; angle: number; speed: number; yBase: number; vy: number; scale: number }> = [];
    const dummy = new THREE.Object3D();

    for (let i = 0; i < sporeCount; i++) {
      const radius = 11 + Math.random() * 34;
      const angle = Math.random() * Math.PI * 2;
      const yBase = (Math.random() - 0.5) * 56;
      const scale = 0.55 + Math.random() * 1.1;
      sporeMeta.push({
        radius,
        angle,
        speed: (0.003 + Math.random() * 0.008) * (Math.random() > 0.5 ? 1 : -1),
        yBase,
        vy: 0.03 + Math.random() * 0.055,
        scale
      });
      sporeInstanced.setColorAt(i, sporePalette[i % sporePalette.length]);
    }
    if (sporeInstanced.instanceColor) sporeInstanced.instanceColor.needsUpdate = true;
    scene.add(sporeInstanced);

    // 4. Custom GLSL ShaderMaterial Reactive Cursor Trail
    const trailGeo = trackGeo(new THREE.BufferGeometry());
    const trailPositions = new Float32Array(TRAIL_POINTS * 3);
    const trailLifes = new Float32Array(TRAIL_POINTS);
    const trailSizes = new Float32Array(TRAIL_POINTS);
    for (let i = 0; i < TRAIL_POINTS; i++) {
      trailSizes[i] = 5.5 + (i % 4) * 1.4;
      trailLifes[i] = 0;
    }
    const trailPosAttr = new THREE.BufferAttribute(trailPositions, 3);
    const trailLifeAttr = new THREE.BufferAttribute(trailLifes, 1);
    trailGeo.setAttribute('position', trailPosAttr);
    trailGeo.setAttribute('aLife', trailLifeAttr);
    trailGeo.setAttribute('aSize', new THREE.BufferAttribute(trailSizes, 1));

    const trailMaterial = trackMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uIntensity: { value: tweaksRef.current.vfxIntensity },
          uPixelRatio: { value: dpr },
          uColorStart: { value: new THREE.Color('#22d3ee') },
          uColorEnd: { value: new THREE.Color('#f5c542') }
        },
        vertexShader: TRAIL_VERTEX_SHADER,
        fragmentShader: TRAIL_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    const trailPoints = new THREE.Points(trailGeo, trailMaterial);
    trailPoints.frustumCulled = false;
    scene.add(trailPoints);

    let trailHead = 0;

    // 5. Pointer + Scroll Parallax Tracking
    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;

      if (!inside) {
        pointerWorldRef.current.active = false;
        return;
      }

      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

      mouseRef.current.targetX = nx * 10 * tweaksRef.current.tiltSensitivity;
      mouseRef.current.targetY = ny * 5.5 * tweaksRef.current.tiltSensitivity;

      const vFovRad = (camera.fov * Math.PI) / 180;
      const planeDist = camera.position.z - 18;
      const visibleH = 2 * Math.tan(vFovRad / 2) * planeDist;
      const visibleW = visibleH * camera.aspect;

      pointerWorldRef.current.active = true;
      pointerWorldRef.current.x = nx * (visibleW * 0.5);
      pointerWorldRef.current.y = ny * (visibleH * 0.5);
      pointerWorldRef.current.moved = true;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleScroll = () => {
      const doc = document.documentElement;
      const max = Math.max(1, doc.scrollHeight - window.innerHeight);
      scrollRatioRef.current = Math.min(1, Math.max(0, window.scrollY / max));
    };
    window.addEventListener('scroll', handleScroll, { passive: true });

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // 6. Render Loop with Software-WebGL Pacing & Off-Screen Pause
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let isInViewport = true;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed || !isInViewport) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const scheduleNext = () => {
      if (disposed || !isInViewport) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const visible = Boolean(entries[0]?.isIntersecting);
              const wasVisible = isInViewport;
              isInViewport = visible;
              if (visible && !wasVisible && !disposed) {
                clock.getDelta();
                scheduleNext();
              } else if (!visible) {
                cancelAnimationFrame(frameId);
                clearTimeout(frameId);
              }
            },
            { threshold: 0.02 }
          )
        : null;
    if (observer) observer.observe(container);

    const tick = () => {
      if (disposed || !isInViewport) return;
      const delta = Math.min(clock.getDelta(), 0.08);
      const elapsedTime = clock.elapsedTime;
      const tw = tweaksRef.current;

      const dampFactor = 1 - Math.exp(-5.0 * delta);
      mouseRef.current.x += (mouseRef.current.targetX - mouseRef.current.x) * dampFactor;
      mouseRef.current.y += (mouseRef.current.targetY - mouseRef.current.y) * dampFactor;

      const scrollOffset = (0.5 - scrollRatioRef.current) * 8;
      camera.position.x = mouseRef.current.x;
      camera.position.y = 2 + mouseRef.current.y + scrollOffset * 0.35;
      camera.lookAt(0, 1, 0);

      if (!prefersReducedMotion) {
        worldTreeGroup.rotation.y = Math.sin(elapsedTime * 0.22) * 0.14;
        ouroborosTorus.rotation.z = elapsedTime * 0.32;
        ouroborosCage.rotation.z = -elapsedTime * 0.4;
        ouroborosGroup.position.y = Math.sin(elapsedTime * 0.75) * 0.9;
        councilRing.rotation.z = elapsedTime * 0.45;

        leftBrainGroup.rotation.y = elapsedTime * 0.35;
        leftBrainGroup.position.y = 4.5 + Math.sin(elapsedTime * 1.1) * 1.1;
        rightBrainGroup.rotation.y = -elapsedTime * 0.35;
        rightBrainGroup.position.y = 4.5 + Math.cos(elapsedTime * 1.1) * 1.1;

        const speedMul = Math.max(0.3, tw.vfxIntensity);
        for (let i = 0; i < sporeCount; i++) {
          const sp = sporeMeta[i];
          sp.angle += sp.speed * speedMul;
          sp.yBase += sp.vy * speedMul;
          if (sp.yBase > 30) sp.yBase = -28;
          dummy.position.set(
            Math.cos(sp.angle) * sp.radius,
            sp.yBase + Math.sin(elapsedTime + i) * 1.1,
            Math.sin(sp.angle) * sp.radius * 0.48
          );
          dummy.rotation.set(elapsedTime * 0.5 + i, elapsedTime * 0.4, 0);
          dummy.scale.setScalar(sp.scale);
          dummy.updateMatrix();
          sporeInstanced.setMatrixAt(i, dummy.matrix);
        }
        sporeInstanced.instanceMatrix.needsUpdate = true;
      }

      trailMaterial.uniforms.uIntensity.value = tw.shaderTrailEnabled ? tw.vfxIntensity : 0;
      if (tw.shaderTrailEnabled && !prefersReducedMotion) {
        if (pointerWorldRef.current.active && pointerWorldRef.current.moved) {
          pointerWorldRef.current.moved = false;
          const idx = trailHead % TRAIL_POINTS;
          trailPositions[idx * 3] = pointerWorldRef.current.x + (Math.random() - 0.5) * 0.8;
          trailPositions[idx * 3 + 1] = pointerWorldRef.current.y + (Math.random() - 0.5) * 0.8;
          trailPositions[idx * 3 + 2] = 18;
          trailLifes[idx] = 1.0;
          trailHead++;
        }

        const decayPerFrame = Math.pow(tw.trailDecay, delta * 60);
        for (let i = 0; i < TRAIL_POINTS; i++) {
          if (trailLifes[i] > 0.005) {
            trailLifes[i] *= decayPerFrame;
            trailPositions[i * 3 + 1] += delta * 2.2;
          } else {
            trailLifes[i] = 0;
          }
        }
        trailPosAttr.needsUpdate = true;
        trailLifeAttr.needsUpdate = true;
      }

      for (let s = shockwavesRef.current.length - 1; s >= 0; s--) {
        const sw = shockwavesRef.current[s];
        sw.age += delta;
        const progress = Math.min(sw.age / sw.duration, 1);
        sw.material.uniforms.uProgress.value = progress;
        sw.material.uniforms.uIntensity.value = tw.vfxIntensity;

        if (progress >= 1) {
          scene.remove(sw.mesh);
          sw.mesh.geometry.dispose();
          sw.material.dispose();
          shockwavesRef.current.splice(s, 1);
        }
      }

      renderer.render(scene, camera);
      scheduleNext();
    };

    tick();

    return () => {
      disposed = true;
      observer?.disconnect();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('scroll', handleScroll);

      shockwavesRef.current.forEach((sw) => {
        scene.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        sw.material.dispose();
      });
      shockwavesRef.current = [];

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTarget.dispose();

      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (energyPulseTrigger <= 0 || !sceneRef.current) return;
    const planeGeo = new THREE.PlaneGeometry(78, 78);
    const shaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uProgress: { value: 0 },
        uIntensity: { value: tweaksRef.current.vfxIntensity },
        uPrimaryColor: { value: new THREE.Color('#f5c542') },
        uSecondaryColor: { value: new THREE.Color('#22d3ee') }
      },
      vertexShader: SHOCKWAVE_VERTEX_SHADER,
      fragmentShader: SHOCKWAVE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });

    const mesh = new THREE.Mesh(planeGeo, shaderMat);
    mesh.position.set(0, 0, 14);
    sceneRef.current.add(mesh);

    shockwavesRef.current.push({
      mesh,
      material: shaderMat,
      age: 0,
      duration: 1.05
    });
  }, [energyPulseTrigger]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 w-full h-full pointer-events-none z-10 overflow-hidden"
    />
  );
};
