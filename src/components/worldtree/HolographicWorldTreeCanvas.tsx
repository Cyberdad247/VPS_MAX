import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import * as THREE from 'three';
import {
  RotateCcw,
  Sparkles,
  Zap,
  Eye,
  Sliders,
  ShieldCheck,
  HardDrive,
  Maximize2,
  TreeDeciduous,
  Activity,
  Layers,
  Info,
  CheckCircle2,
  AlertTriangle,
  Play,
  RefreshCw,
  Cpu,
  Server
} from 'lucide-react';
import { CamelotService, ServiceCategory, ServiceStatus } from '../../types';
import { CAMELOT_SERVICES } from '../../data/bootstrapData';

export type ArchetypeId = 'roots' | 'ouroboros' | 'brains' | 'memcastle' | 'throne';

interface HolographicWorldTreeCanvasProps {
  services?: CamelotService[];
  onSelectService?: (service: CamelotService) => void;
  selectedServiceId?: string | null;
  onSelectArchetype?: (archetype: ArchetypeId) => void;
  activeArchetype?: ArchetypeId | null;
  className?: string;
  isReducedMotion?: boolean;
  isMobile?: boolean;
}

interface ServiceNodeCoord {
  service: CamelotService;
  position: THREE.Vector3;
  color: number;
}

export const HolographicWorldTreeCanvas: React.FC<HolographicWorldTreeCanvasProps> = ({
  services = CAMELOT_SERVICES,
  onSelectService,
  selectedServiceId,
  onSelectArchetype,
  activeArchetype,
  className = '',
  isReducedMotion = false,
  isMobile = false
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const frameIdRef = useRef<number | null>(null);
  const raycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster());
  const mouseRef = useRef<THREE.Vector2>(new THREE.Vector2(-999, -999));
  const serviceMeshesRef = useRef<Map<string, THREE.Mesh>>(new Map());

  const [hoveredService, setHoveredService] = useState<CamelotService | null>(null);
  const [hoveredArchetype, setHoveredArchetype] = useState<ArchetypeId | null>(null);
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('all');
  const [isRotating, setIsRotating] = useState<boolean>(!isMobile);
  const [focusTarget, setFocusTarget] = useState<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
  const [displayMode, setDisplayMode] = useState<'3d_webgl' | 'mythic_schematic'>('mythic_schematic');
  const [schematicZoom, setSchematicZoom] = useState<number>(1.0);

  // Mobile Touch Gestures (Pinch to Zoom & Double Tap Reset)
  const touchStartDistRef = useRef<number | null>(null);
  const initialZoomRef = useRef<number>(1.0);
  const lastTapRef = useRef<number>(0);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      touchStartDistRef.current = dist;
      initialZoomRef.current = schematicZoom;
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapRef.current < 320) {
        // Double tap toggles between 1.0x and 1.35x
        setSchematicZoom(prev => (prev > 1.05 ? 1.0 : 1.35));
      }
      lastTapRef.current = now;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && touchStartDistRef.current) {
      const currentDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const scaleFactor = currentDist / touchStartDistRef.current;
      const newZoom = Math.min(2.2, Math.max(0.65, initialZoomRef.current * scaleFactor));
      setSchematicZoom(parseFloat(newZoom.toFixed(2)));
    }
  };

  const handleTouchEnd = () => {
    touchStartDistRef.current = null;
  };

  // Three.js object references for animation
  const rootsMeshRef = useRef<THREE.Group | null>(null);
  const ouroborosMeshRef = useRef<THREE.Group | null>(null);
  const twinBrainsRef = useRef<THREE.Group | null>(null);
  const memcastleRef = useRef<THREE.Group | null>(null);
  const throneRef = useRef<THREE.Group | null>(null);
  const servicesGroupRef = useRef<THREE.Group | null>(null);
  const particleSystemRef = useRef<THREE.Points | null>(null);

  // Compute 3D coordinates for active services mapped along World Tree strata
  const serviceNodes = useMemo<ServiceNodeCoord[]>(() => {
    return services.map((service, index) => {
      let y = 0;
      let radius = 7;
      let angle = (index / Math.max(services.length, 1)) * Math.PI * 2;

      // Group position by architecture stratum
      if (service.category === 'core_orchestration') {
        // Upper canopy / throne area
        y = 10 + (index % 4) * 1.5;
        radius = 7.5 + (index % 2) * 1.5;
      } else if (service.category === 'data_memory') {
        // Lower roots & VFS substrate
        y = -8 - (index % 5) * 1.4;
        radius = 8 + (index % 3) * 2;
      } else if (service.category === 'cognitive_intelligence') {
        // Mid-trunk / twin brains level
        y = 2 + (index % 3) * 1.5;
        radius = 8.5;
      } else if (service.category === 'runtimes_routing') {
        // Serpentine Ouroboros trunk zone
        y = -2 + (index % 4) * 1.8;
        radius = 6.2;
      } else {
        // Security mesh / worker perimeter
        y = -4 + (index % 3) * 2;
        radius = 9.5;
      }

      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      // Health status color
      let color = 0x10b981; // emerald active
      if (service.status === 'booting') color = 0xf59e0b; // amber
      else if (service.status === 'failed') color = 0xef4444; // rose
      else if (service.status === 'stopped') color = 0x64748b; // slate
      else if (service.z3Verified) color = 0x00e5ff; // matrix cyan for z3-verified active

      return {
        service,
        position: new THREE.Vector3(x, y, z),
        color
      };
    });
  }, [services]);

  // Initialize Three.js Scene
  useEffect(() => {
    if (!mountRef.current) return;
    const container = mountRef.current;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 500;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x020203); // Obsidian Void
    scene.fog = new THREE.FogExp2(0x020203, 0.015);
    sceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, isMobile ? 6 : 8, isMobile ? 42 : 38);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({
      antialias: !isMobile,
      powerPreference: 'high-performance',
      alpha: true
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Studio Lighting
    const ambientLight = new THREE.AmbientLight(0x091428, 1.8);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xd4af37, 2.2); // Luxora Gold
    keyLight.position.set(20, 30, 20);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x00e5ff, 1.8); // Matrix Cyan
    fillLight.position.set(-20, -10, -15);
    scene.add(fillLight);

    const rimLight = new THREE.PointLight(0x9d4edd, 3.5, 60); // Royal Purple
    rimLight.position.set(0, 15, -10);
    scene.add(rimLight);

    // ==========================================
    // 1. The Roots (Viking Fiber-Optic Conduits)
    // ==========================================
    const rootsGroup = new THREE.Group();
    rootsMeshRef.current = rootsGroup;

    const rootMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x064e3b,
      emissiveIntensity: 0.8,
      roughness: 0.3,
      metalness: 0.8
    });

    const rootCount = isMobile ? 6 : 8;
    for (let i = 0; i < rootCount; i++) {
      const angle = (i / rootCount) * Math.PI * 2;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -6, 0),
        new THREE.Vector3(Math.cos(angle) * 4, -9, Math.sin(angle) * 4),
        new THREE.Vector3(Math.cos(angle) * 9, -13, Math.sin(angle) * 9),
        new THREE.Vector3(Math.cos(angle + 0.3) * 14, -16, Math.sin(angle + 0.3) * 14)
      ]);
      const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.3, 8, false);
      const rootMesh = new THREE.Mesh(tubeGeo, rootMat);
      rootsGroup.add(rootMesh);

      const beaconGeo = new THREE.SphereGeometry(0.45, 10, 10);
      const beaconMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(Math.cos(angle + 0.3) * 14, -16, Math.sin(angle + 0.3) * 14);
      rootsGroup.add(beacon);
    }
    scene.add(rootsGroup);

    // Cybernetic Floor Grid
    const gridHelper = new THREE.GridHelper(36, 18, 0x00e5ff, 0x0c1e36);
    gridHelper.position.y = -16.2;
    scene.add(gridHelper);

    // ==========================================
    // 2. The Trunk & Golden Ouroboros Ring
    // ==========================================
    const ouroborosGroup = new THREE.Group();
    ouroborosMeshRef.current = ouroborosGroup;

    const trunkGeo = new THREE.CylinderGeometry(1.6, 2.6, 18, 20);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x0b172a,
      roughness: 0.4,
      metalness: 0.85
    });
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = -2;
    ouroborosGroup.add(trunk);

    const serpentCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2.5, -8, 0),
      new THREE.Vector3(0, -5, 2.7),
      new THREE.Vector3(-2.5, -2, 0),
      new THREE.Vector3(0, 1, -2.7),
      new THREE.Vector3(2.5, 4, 0),
      new THREE.Vector3(0, 7, 2.3)
    ]);
    const serpentGeo = new THREE.TubeGeometry(serpentCurve, 48, 0.42, 10, false);
    const serpentMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      emissive: 0x785e0c,
      emissiveIntensity: 1.1,
      roughness: 0.2,
      metalness: 0.95
    });
    const serpent = new THREE.Mesh(serpentGeo, serpentMat);
    ouroborosGroup.add(serpent);
    scene.add(ouroborosGroup);

    // ==========================================
    // 3. Dynamic Twin Brains
    // ==========================================
    const brainsGroup = new THREE.Group();
    twinBrainsRef.current = brainsGroup;

    const leftBrainGeo = new THREE.SphereGeometry(2.0, 20, 20, 0, Math.PI);
    const leftBrainMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      emissive: 0xb58900,
      emissiveIntensity: 0.75,
      roughness: 0.3,
      metalness: 0.85,
      transparent: true,
      opacity: 0.88
    });
    const leftBrain = new THREE.Mesh(leftBrainGeo, leftBrainMat);
    leftBrain.position.set(-6, 2, 0);
    leftBrain.rotation.y = Math.PI / 2;
    brainsGroup.add(leftBrain);

    const rightBrainGeo = new THREE.SphereGeometry(2.0, 20, 20, 0, Math.PI);
    const rightBrainMat = new THREE.MeshStandardMaterial({
      color: 0x00e5ff,
      emissive: 0x0099cc,
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.9,
      transparent: true,
      opacity: 0.9
    });
    const rightBrain = new THREE.Mesh(rightBrainGeo, rightBrainMat);
    rightBrain.position.set(6, 2, 0);
    rightBrain.rotation.y = -Math.PI / 2;
    brainsGroup.add(rightBrain);

    const synapseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-4.5, 2, 0),
      new THREE.Vector3(0, 4.2, 1.4),
      new THREE.Vector3(4.5, 2, 0)
    ]);
    const synapseGeo = new THREE.TubeGeometry(synapseCurve, 20, 0.14, 8, false);
    const synapse = new THREE.Mesh(synapseGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    brainsGroup.add(synapse);
    scene.add(brainsGroup);

    // ==========================================
    // 4. Redis MemCastle Canopy
    // ==========================================
    const memcastleGroup = new THREE.Group();
    memcastleRef.current = memcastleGroup;

    const tier1Geo = new THREE.OctahedronGeometry(3.2, 0);
    const tier1Mat = new THREE.MeshStandardMaterial({
      color: 0x00e5ff,
      emissive: 0x004466,
      emissiveIntensity: 1.0,
      roughness: 0.15,
      metalness: 0.95,
      transparent: true,
      opacity: 0.85
    });
    const tier1 = new THREE.Mesh(tier1Geo, tier1Mat);
    tier1.position.y = 11;
    memcastleGroup.add(tier1);

    const shardGeo = new THREE.TetrahedronGeometry(0.7, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      emissive: 0x8a6e16,
      emissiveIntensity: 0.8,
      metalness: 0.9
    });
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(shardGeo, shardMat);
      shard.position.set(Math.cos(angle) * 5.2, 11 + (i % 2 === 0 ? 0.8 : -0.8), Math.sin(angle) * 5.2);
      memcastleGroup.add(shard);
    }
    scene.add(memcastleGroup);

    // ==========================================
    // 5. Canopy (Throne Room / Governance Ring)
    // ==========================================
    const throneGroup = new THREE.Group();
    throneRef.current = throneGroup;

    const ringGeo = new THREE.TorusGeometry(8.2, 0.22, 14, 48);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x9d4edd,
      emissive: 0x4b0082,
      emissiveIntensity: 1.4,
      metalness: 0.9,
      roughness: 0.2
    });
    const throneRing = new THREE.Mesh(ringGeo, ringMat);
    throneRing.rotation.x = Math.PI / 2;
    throneRing.position.y = 15;
    throneGroup.add(throneRing);
    scene.add(throneGroup);

    // ==========================================
    // 6. ACTIVE SYSTEM SERVICE NODES (3D Crystals & Health Beacons)
    // ==========================================
    const servicesGroup = new THREE.Group();
    servicesGroupRef.current = servicesGroup;
    serviceMeshesRef.current.clear();

    const nodeGeo = new THREE.IcosahedronGeometry(0.85, 0);
    const ringHaloGeo = new THREE.TorusGeometry(1.2, 0.06, 8, 24);

    serviceNodes.forEach(({ service, position, color }) => {
      const isSelected = selectedServiceId === service.id;

      // Node mesh
      const nodeMat = new THREE.MeshStandardMaterial({
        color: isSelected ? 0xffffff : color,
        emissive: color,
        emissiveIntensity: isSelected ? 1.8 : 0.8,
        roughness: 0.15,
        metalness: 0.9,
        wireframe: false
      });
      const nodeMesh = new THREE.Mesh(nodeGeo, nodeMat);
      nodeMesh.position.copy(position);
      nodeMesh.userData = { type: 'service', service };
      servicesGroup.add(nodeMesh);

      // Rotating status halo
      const haloMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: isSelected ? 0.9 : 0.5
      });
      const halo = new THREE.Mesh(ringHaloGeo, haloMat);
      halo.position.copy(position);
      halo.rotation.x = Math.PI / 3;
      servicesGroup.add(halo);

      // Conduit line connecting to trunk/center
      const conduitLineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, position.y, 0),
        position
      ]);
      const conduitLineMat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.25
      });
      const conduitLine = new THREE.Line(conduitLineGeo, conduitLineMat);
      servicesGroup.add(conduitLine);

      serviceMeshesRef.current.set(service.id, nodeMesh);
    });
    scene.add(servicesGroup);

    // Background Particle Sphere Field (24D Leech Lattice)
    const particleCount = isMobile ? 300 : 500;
    const particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);
      const r = 16 + Math.random() * 12;

      particlePositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      particlePositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      particlePositions[i * 3 + 2] = r * Math.cos(phi);
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0x00e5ff,
      size: 0.3,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    particleSystemRef.current = particles;
    scene.add(particles);

    // Pointer Interactivity (Mouse & Touch)
    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const clientX = e.clientX;
      const clientY = e.clientY;
      mouseRef.current.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      mouseRef.current.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (hoveredService && onSelectService) {
        onSelectService(hoveredService);
      }
    };

    container.addEventListener('pointermove', handlePointerMove);
    container.addEventListener('pointerdown', handlePointerDown);

    // Animation Loop
    let clock = new THREE.Clock();
    const animate = () => {
      frameIdRef.current = requestAnimationFrame(animate);
      const delta = clock.getDelta();
      const time = clock.getElapsedTime();

      if (isRotating && !isReducedMotion) {
        scene.rotation.y += 0.0025;
      }

      // Parallax camera lerp
      if (!isReducedMotion) {
        const mx = mouseRef.current.x > -900 ? mouseRef.current.x : 0;
        const my = mouseRef.current.y > -900 ? mouseRef.current.y : 0;
        camera.position.x += (mx * 4 - camera.position.x) * 0.02;
        camera.position.y += ((isMobile ? 6 : 8) + my * 3 - camera.position.y) * 0.02;
        camera.lookAt(focusTarget);
      }

      // Raycast for hovered service nodes
      if (camera && servicesGroupRef.current) {
        raycasterRef.current.setFromCamera(mouseRef.current, camera);
        const intersects = raycasterRef.current.intersectObjects(
          servicesGroupRef.current.children.filter(obj => obj.userData?.type === 'service'),
          false
        );

        if (intersects.length > 0) {
          const hit = intersects[0].object.userData.service as CamelotService;
          setHoveredService(hit);
          container.style.cursor = 'pointer';
        } else {
          setHoveredService(null);
          container.style.cursor = 'grab';
        }
      }

      // Subtle pulse on active archetypes
      if (rootsMeshRef.current) {
        const s = 1 + Math.sin(time * 3) * 0.025;
        rootsMeshRef.current.scale.set(s, 1, s);
      }
      if (twinBrainsRef.current) {
        twinBrainsRef.current.position.y = Math.sin(time * 1.5) * 0.35;
      }
      if (memcastleRef.current) {
        memcastleRef.current.rotation.y -= 0.007;
      }

      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container || !camera || !renderer) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      if (frameIdRef.current) cancelAnimationFrame(frameIdRef.current);
      window.removeEventListener('resize', handleResize);
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerdown', handlePointerDown);
      renderer.dispose();
      container.innerHTML = '';
    };
  }, [isReducedMotion, isRotating, focusTarget, isMobile, serviceNodes, selectedServiceId, hoveredService, onSelectService]);

  // Handle Archetype Focus
  const handleArchetypeClick = useCallback((id: ArchetypeId) => {
    if (onSelectArchetype) onSelectArchetype(id);
    switch (id) {
      case 'roots':
        setFocusTarget(new THREE.Vector3(0, -10, 0));
        break;
      case 'ouroboros':
        setFocusTarget(new THREE.Vector3(0, -2, 0));
        break;
      case 'brains':
        setFocusTarget(new THREE.Vector3(0, 2, 0));
        break;
      case 'memcastle':
        setFocusTarget(new THREE.Vector3(0, 11, 0));
        break;
      case 'throne':
        setFocusTarget(new THREE.Vector3(0, 15, 0));
        break;
    }
  }, [onSelectArchetype]);

  const resetCamera = () => {
    setFocusTarget(new THREE.Vector3(0, 0, 0));
    if (cameraRef.current) {
      cameraRef.current.position.set(0, isMobile ? 6 : 8, isMobile ? 42 : 38);
    }
  };

  // Filtered service count
  const activeCount = services.filter(s => s.status === 'active' || s.status === 'converged').length;

  return (
    <div className={`relative w-full h-full min-h-[380px] sm:min-h-[460px] bg-[#020203] overflow-hidden select-none touch-pan-y ${className}`}>
      
      {/* 3D WebGL Canvas Container */}
      <div 
        ref={mountRef} 
        className={`w-full h-full cursor-grab active:cursor-grabbing touch-pan-y transition-opacity duration-300 ${
          displayMode === '3d_webgl' ? 'opacity-100 block' : 'opacity-0 hidden pointer-events-none'
        }`} 
      />

      {/* Mythic Schematic Canonical Artwork Mode */}
      {displayMode === 'mythic_schematic' && (
        <div 
          className="absolute inset-0 flex items-center justify-center overflow-hidden bg-[#03050a] touch-none"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          {/* Subtle background glow grid */}
          <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#00e5ff_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />
          
          {/* Interactive Artwork Frame with Zoom */}
          <div 
            className="relative w-full h-full max-w-[1200px] flex items-center justify-center transition-transform duration-300 ease-out"
            style={{ transform: `scale(${schematicZoom})` }}
          >
            <img 
              src="/1787629062694-01a036fd-ed60-74c1-b1c7-5e5177f9ba69.png" 
              alt="Camelot-OS Sovereign World Tree Control Center" 
              className="w-full h-full object-contain filter drop-shadow-[0_0_35px_rgba(0,229,255,0.25)] select-none pointer-events-none"
            />

            {/* Hotspot 1: REDIS MEMCASTLE (Apex Spire) - Touch Optimized */}
            <div 
              onClick={() => handleArchetypeClick('memcastle')}
              className="absolute top-[13%] left-1/2 -translate-x-1/2 cursor-pointer group z-20 p-2 min-w-[48px] min-h-[48px] flex items-center justify-center active:scale-95 transition-transform"
              title="Click to configure Redis MemCastle Volatile Fortress"
            >
              <div className="relative flex flex-col items-center">
                <span className="w-5 h-5 rounded-full border-2 border-cyan-400 bg-cyan-950/80 flex items-center justify-center shadow-[0_0_15px_rgba(0,229,255,0.8)] group-hover:scale-125 transition-transform animate-pulse">
                  <span className="w-2 h-2 rounded-full bg-cyan-300" />
                </span>
                <div className="mt-1 px-2 py-0.5 sm:px-2.5 sm:py-1 bg-black/90 border border-cyan-500/70 text-[9px] sm:text-[10px] font-mono text-cyan-200 backdrop-blur-md shadow-xl group-hover:border-cyan-300 group-hover:text-white transition-all text-center">
                  <div className="font-bold flex items-center gap-1 justify-center whitespace-nowrap">
                    <span className="text-amber-400">⚜️</span> MEMCASTLE
                  </div>
                  <div className="text-[7px] sm:text-[8px] text-slate-400">:6379</div>
                </div>
              </div>
            </div>

            {/* Hotspot 2: OPEN-NOTEBOOK (Left Canopy) - Touch Optimized */}
            <div 
              onClick={() => handleArchetypeClick('brains')}
              className="absolute top-[32%] left-[28%] -translate-x-1/2 cursor-pointer group z-20 p-2 min-w-[48px] min-h-[48px] flex items-center justify-center active:scale-95 transition-transform"
              title="Click to configure Twin Brains & Deep Reasoning Synapse"
            >
              <div className="relative flex flex-col items-center">
                <span className="w-5 h-5 rounded-full border-2 border-amber-400 bg-amber-950/80 flex items-center justify-center shadow-[0_0_15px_rgba(245,158,11,0.8)] group-hover:scale-125 transition-transform animate-pulse">
                  <span className="w-2 h-2 rounded-full bg-amber-300" />
                </span>
                <div className="mt-1 px-1.5 py-0.5 sm:px-2 bg-black/90 border border-amber-500/70 text-[8px] sm:text-[9px] font-mono text-amber-200 backdrop-blur-md shadow-xl group-hover:border-amber-300 transition-all text-center">
                  <div className="font-bold whitespace-nowrap">OPEN-NOTEBOOK</div>
                  <div className="text-[7px] sm:text-[8px] text-slate-400">:8502</div>
                </div>
              </div>
            </div>

            {/* Hotspot 3: NOTEBOOKLM (Right Canopy) - Touch Optimized */}
            <div 
              onClick={() => handleArchetypeClick('brains')}
              className="absolute top-[32%] left-[72%] -translate-x-1/2 cursor-pointer group z-20 p-2 min-w-[48px] min-h-[48px] flex items-center justify-center active:scale-95 transition-transform"
              title="Click to balance NotebookLM Cognitive Sink"
            >
              <div className="relative flex flex-col items-center">
                <span className="w-5 h-5 rounded-full border-2 border-purple-400 bg-purple-950/80 flex items-center justify-center shadow-[0_0_15px_rgba(192,132,252,0.8)] group-hover:scale-125 transition-transform animate-pulse">
                  <span className="w-2 h-2 rounded-full bg-purple-300" />
                </span>
                <div className="mt-1 px-1.5 py-0.5 sm:px-2 bg-black/90 border border-purple-500/70 text-[8px] sm:text-[9px] font-mono text-purple-200 backdrop-blur-md shadow-xl group-hover:border-purple-300 transition-all text-center">
                  <div className="font-bold whitespace-nowrap">NOTEBOOKLM</div>
                  <div className="text-[7px] sm:text-[8px] text-slate-400">1M Ctx</div>
                </div>
              </div>
            </div>

            {/* Hotspot 4: OUROBOROS SSM (Mid Trunk) - Touch Optimized */}
            <div 
              onClick={() => handleArchetypeClick('ouroboros')}
              className="absolute top-[53%] left-1/2 -translate-x-1/2 cursor-pointer group z-20 p-2 min-w-[48px] min-h-[48px] flex items-center justify-center active:scale-95 transition-transform"
              title="Click to inspect Ouroboros 1.58b Ternary State Transitions"
            >
              <div className="relative flex flex-col items-center">
                <span className="w-5 h-5 rounded-full border-2 border-amber-400 bg-amber-950/80 flex items-center justify-center shadow-[0_0_15px_rgba(245,158,11,0.8)] group-hover:scale-125 transition-transform animate-pulse">
                  <span className="w-2 h-2 rounded-full bg-amber-300" />
                </span>
                <div className="mt-1 px-2 py-0.5 sm:px-2.5 sm:py-1 bg-black/90 border border-amber-500/70 text-[9px] sm:text-[10px] font-mono text-amber-200 backdrop-blur-md shadow-xl group-hover:border-amber-300 transition-all text-center">
                  <div className="font-bold text-amber-300 whitespace-nowrap">OUROBOROS SSM</div>
                  <div className="text-[7px] sm:text-[8px] text-emerald-400">W_ij ∈ {'{-1, 0, 1}'}</div>
                </div>
              </div>
            </div>

            {/* Hotspot 5: VFS REFRACTIONS (Roots Substrate) - Touch Optimized */}
            <div 
              onClick={() => handleArchetypeClick('roots')}
              className="absolute top-[78%] left-1/2 -translate-x-1/2 cursor-pointer group z-20 p-2 min-w-[48px] min-h-[48px] flex items-center justify-center active:scale-95 transition-transform"
              title="Click to explore Open Viking VFS Refractions"
            >
              <div className="relative flex flex-col items-center">
                <span className="w-5 h-5 rounded-full border-2 border-emerald-400 bg-emerald-950/80 flex items-center justify-center shadow-[0_0_15px_rgba(52,211,153,0.8)] group-hover:scale-125 transition-transform animate-pulse">
                  <span className="w-2 h-2 rounded-full bg-emerald-300" />
                </span>
                <div className="mt-1 px-2 py-0.5 sm:px-2.5 sm:py-1 bg-black/90 border border-emerald-500/70 text-[9px] sm:text-[10px] font-mono text-emerald-200 backdrop-blur-md shadow-xl group-hover:border-emerald-300 transition-all text-center">
                  <div className="font-bold text-emerald-300 whitespace-nowrap">VFS REFRACTIONS</div>
                  <div className="text-[7px] sm:text-[8px] text-cyan-300">DMA 12μs</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Tactical Overlay Ribbon */}
      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none z-30 gap-2">
        <div className="bg-[#0d0d11]/90 backdrop-blur-md border border-[#2a2a35] px-2.5 py-1.5 flex items-center gap-2 font-mono text-[11px] sm:text-xs shadow-xl">
          <span className="w-2 h-2 rounded-full bg-[#10b981] animate-ping shrink-0" />
          <span className="text-white font-bold tracking-wider truncate">
            {isMobile ? 'WORLD TREE' : '3D HOLOGRAPHIC WORLD TREE'}
          </span>
          <span className="text-[#2a2a35]">|</span>
          <span className="text-[#10b981] font-bold text-[10px] sm:text-[11px] shrink-0">
            {activeCount}/{services.length} SERVICES ONLINE
          </span>
        </div>

        {/* View Controls & Mode Toggle */}
        <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
          <div className="bg-[#0d0d11]/90 border border-[#2a2a35] p-0.5 flex items-center">
            <button
              onClick={() => setDisplayMode('mythic_schematic')}
              className={`px-2 py-0.5 text-[10px] font-mono font-bold transition-all ${
                displayMode === 'mythic_schematic'
                  ? 'bg-amber-500 text-black shadow-[0_0_10px_rgba(245,158,11,0.5)]'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Canonical Mythic Artwork Schematic"
            >
              SCHEMATIC
            </button>
            <button
              onClick={() => setDisplayMode('3d_webgl')}
              className={`px-2 py-0.5 text-[10px] font-mono font-bold transition-all ${
                displayMode === '3d_webgl'
                  ? 'bg-cyan-500 text-black shadow-[0_0_10px_rgba(0,229,255,0.5)]'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Interactive 3D WebGL Mesh"
            >
              3D WEBGL
            </button>
          </div>

          {displayMode === '3d_webgl' ? (
            <>
              <button
                onClick={() => setIsRotating(!isRotating)}
                className={`px-2 py-1 text-[11px] font-mono border transition-all ${
                  isRotating
                    ? 'bg-[#00e5ff]/20 border-[#00e5ff]/60 text-[#00e5ff]'
                    : 'bg-[#0d0d11] border-[#2a2a35] text-slate-400'
                }`}
                title="Toggle Continuous Axis Rotation"
              >
                <RotateCcw className={`w-3.5 h-3.5 inline sm:mr-1 ${isRotating ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{isRotating ? 'ORBITING' : 'STATIC'}</span>
              </button>

              <button
                onClick={resetCamera}
                className="px-2 py-1 text-[11px] font-mono bg-[#0d0d11] border border-[#2a2a35] text-slate-300 hover:text-white transition-all"
                title="Reset Camera Center"
              >
                <Maximize2 className="w-3.5 h-3.5 inline sm:mr-1" />
                <span className="hidden sm:inline">RESET</span>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-1 bg-[#0d0d11] border border-[#2a2a35] px-1 py-0.5 text-[10px] font-mono">
              <button 
                onClick={() => setSchematicZoom(prev => Math.min(2.0, prev + 0.15))}
                className="px-1 text-slate-300 hover:text-cyan-400 font-bold"
                title="Zoom In"
              >
                +
              </button>
              <span className="text-slate-500 text-[9px]">{Math.round(schematicZoom * 100)}%</span>
              <button 
                onClick={() => setSchematicZoom(prev => Math.max(0.65, prev - 0.15))}
                className="px-1 text-slate-300 hover:text-cyan-400 font-bold"
                title="Zoom Out"
              >
                -
              </button>
              <button 
                onClick={() => setSchematicZoom(1.0)}
                className="px-1 text-cyan-400 hover:text-white font-bold ml-1 border-l border-slate-700"
                title="Reset Zoom"
              >
                1:1
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Hovered Service Node HUD Tooltip */}
      {hoveredService && displayMode === '3d_webgl' && (
        <div className="absolute top-12 left-1/2 -translate-x-1/2 pointer-events-none bg-[#0d0d11]/95 border-2 border-[#00e5ff]/60 px-4 py-2 font-mono text-xs z-30 shadow-[0_0_20px_rgba(0,229,255,0.3)] animate-in fade-in zoom-in-95 duration-100 max-w-[90vw]">
          <div className="flex items-center justify-between gap-3 mb-1">
            <span className="font-bold text-white text-sm flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#10b981]" />
              {hoveredService.name}
            </span>
            <span className="text-[10px] px-1.5 py-0.2 bg-emerald-950 text-emerald-300 border border-emerald-500/40 font-bold uppercase">
              {hoveredService.status}
            </span>
          </div>
          <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2">
            <span>Unit: <b className="text-cyan-300">{hoveredService.unitName}</b></span>
            <span>·</span>
            <span>RAM: <b className="text-white">{hoveredService.currentRamMB} MB</b> / {hoveredService.cgroupLimitMB} MB</span>
            {hoveredService.port && (
              <>
                <span>·</span>
                <span>Port: <b className="text-amber-300">:{hoveredService.port}</b></span>
              </>
            )}
            {hoveredService.z3Verified && (
              <>
                <span>·</span>
                <span className="text-[#34d399] font-bold">Z3 SAT ✓</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Archetype Quick Selector HUD (Horizontally scrollable on mobile, min-h-[38px] touch targets) */}
      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-start sm:justify-center gap-1.5 overflow-x-auto pointer-events-auto z-30 py-1 no-scrollbar">
        {[
          { id: 'roots' as ArchetypeId, label: '01 ROOTS', color: '#34d399', desc: 'VFS Data Substrate' },
          { id: 'ouroboros' as ArchetypeId, label: '02 OUROBOROS', color: '#d4af37', desc: '1.58b Ternary SSM' },
          { id: 'brains' as ArchetypeId, label: '03 TWIN BRAINS', color: '#00e5ff', desc: 'Local ↔ Cloud Synapse' },
          { id: 'memcastle' as ArchetypeId, label: '04 MEMCASTLE', color: '#00e5ff', desc: 'Redis Volatile Fortress' },
          { id: 'throne' as ArchetypeId, label: '05 THRONE ROOM', color: '#9d4edd', desc: 'Governance & Leases' }
        ].map((item) => {
          const isActive = activeArchetype === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleArchetypeClick(item.id)}
              className={`min-h-[38px] px-2.5 py-1 text-[11px] font-mono font-bold border transition-all text-left flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 ${
                isActive
                  ? 'bg-[#121217] border-white text-white shadow-[0_0_12px_rgba(255,255,255,0.2)]'
                  : 'bg-[#0d0d11]/90 backdrop-blur-md border-[#2a2a35] text-slate-400 hover:text-white hover:border-[#00e5ff]/50'
              }`}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
              <span className="leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
