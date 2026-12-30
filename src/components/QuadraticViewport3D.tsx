import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { stadiumAudio } from '../audio/stadiumAudio';
import { evaluateGoalOutcome, evaluateSlope, evaluateY, type GoalOutcome } from '../math/quadraticMath';
import { ParabolaOverlays } from '../three/parabolaOverlays';
import { createContactShadowTexture } from '../three/proceduralTextures';
import { createSportsObject } from '../three/sportsObjects';
import { createScenarioEnvironment, type ScenarioEnvironment } from '../three/sportsScenarios';
import type {
  AnalysisToggles,
  CameraPreset,
  QuadraticAnalysis,
  ScenarioId,
  ScenarioPreset,
} from '../types/quadratic';

export type SimulationStatus = 'idle' | 'running' | 'paused';

interface QuadraticViewport3DProps {
  scenario: ScenarioPreset;
  analysis: QuadraticAnalysis;
  toggles: AnalysisToggles;
  isAnalysisMode: boolean;
  cameraPreset: CameraPreset;
  cameraResetTick?: number;
  onCameraPresetChange?: (preset: CameraPreset) => void;
  isDark: boolean;
  paused: boolean;
  simPaused: boolean;
  secondBySecond?: boolean;
  explorerX: number;
  onExplorerXChange: (x: number) => void;
  runCounter: number;
  stepCounter?: number;
  clearStepCounter?: number;
  resetCounter: number;
  onSimulationStateChange: (status: SimulationStatus, currentX: number, currentY: number) => void;
  onAutoPauseStep?: () => void;
  onGoalOutcome?: (outcome: GoalOutcome) => void;
}

const _vec3 = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _lookCurrent = new THREE.Vector3();
const _mouse = new THREE.Vector2();
const _xyPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const _dummy = new THREE.Object3D();

type SimPhase = 'idle' | 'windup' | 'flight' | 'impact';

interface ParticleData {
  vx: number;
  vy: number;
  vz: number;
  rotSpeed: number;
  scale: number;
}

function getImpactParticleColor(id: ScenarioId): number {
  switch (id) {
    case 'platform_dive':
      return 0xe0f2fe;
    case 'long_jump':
      return 0xe6c98a;
    case 'motocross_fmx':
      return 0xc28e5a;
    case 'basketball_3pt':
      return 0xfbbf24;
    case 'archery':
      return 0xfde047;
    default:
      return 0x86efac;
  }
}

export function QuadraticViewport3D({
  scenario,
  analysis,
  toggles,
  isAnalysisMode,
  cameraPreset,
  cameraResetTick = 0,
  onCameraPresetChange,
  isDark,
  paused,
  simPaused,
  secondBySecond = false,
  explorerX,
  onExplorerXChange,
  runCounter,
  stepCounter = 0,
  clearStepCounter = 0,
  resetCounter,
  onSimulationStateChange,
  onAutoPauseStep,
  onGoalOutcome,
}: QuadraticViewport3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    scenario,
    analysis,
    toggles,
    isAnalysisMode,
    cameraPreset,
    cameraResetTick,
    onCameraPresetChange,
    isDark,
    paused,
    simPaused,
    secondBySecond,
    explorerX,
    onExplorerXChange,
    onSimulationStateChange,
    onAutoPauseStep,
    onGoalOutcome,
  });
  propsRef.current = {
    scenario,
    analysis,
    toggles,
    isAnalysisMode,
    cameraPreset,
    cameraResetTick,
    onCameraPresetChange,
    isDark,
    paused,
    simPaused,
    secondBySecond,
    explorerX,
    onExplorerXChange,
    onSimulationStateChange,
    onAutoPauseStep,
    onGoalOutcome,
  };

  const simRef = useRef({
    phase: 'idle' as SimPhase,
    windupProgress: 1,
    progress: 1, // 0..1 flight along xStart -> effectiveEndX
    stepStopAtX: null as number | null,
    impactTimer: 0,
    celebrateTimer: -1,
    celebrateTriggeredInFlight: false,
    shakeAmp: 0,
    completed: true,
    orthoBlend: 0,
    orbitTransitioning: false,
    manualDragToOrbit4: false,
    saved3DPos: new THREE.Vector3(12, 6, 20),
    saved3DTarget: new THREE.Vector3(10, 3, 0),
    orthoZoom: 1,
    orthoPanX: 0,
    orthoPanY: 0,
    lastPreset: cameraPreset,
    lastCameraResetTick: cameraResetTick,
    needsOverlayUpdate: true,
    needsThemeUpdate: true,
    needsScenarioRebuild: true,
    currentScenarioId: scenario.id,
    lastRunCounter: runCounter,
    lastStepCounter: stepCounter,
    lastClearStepCounter: clearStepCounter,
    lastResetCounter: resetCounter,
  });

  const resumeLoopRef = useRef<(() => void) | null>(null);
  const zoom2DRef = useRef<((mode: 'in' | 'out' | 'fit') => void) | null>(null);

  useEffect(() => {
    const sim = simRef.current;
    if (sim.currentScenarioId !== scenario.id) {
      sim.currentScenarioId = scenario.id;
      sim.needsScenarioRebuild = true;
      sim.phase = 'idle';
      sim.windupProgress = 1;
      sim.stepStopAtX = null;
      sim.completed = true;
      sim.progress = 1;
      sim.impactTimer = 0;
      sim.celebrateTimer = -1;
      sim.celebrateTriggeredInFlight = false;
      sim.shakeAmp = 0;
      sim.orthoZoom = 1;
      sim.orthoPanX = 0;
      sim.orthoPanY = 0;
    }
    sim.needsOverlayUpdate = true;
    sim.needsThemeUpdate = true;
  }, [scenario, analysis, toggles, isAnalysisMode, isDark, explorerX, secondBySecond]);

  useEffect(() => {
    if (cameraResetTick !== simRef.current.lastCameraResetTick) {
      simRef.current.lastCameraResetTick = cameraResetTick;
      if (cameraPreset === 4 && !simRef.current.manualDragToOrbit4) {
        simRef.current.orbitTransitioning = true;
      }
      simRef.current.manualDragToOrbit4 = false;
    }
  }, [cameraResetTick, cameraPreset]);

  useEffect(() => {
    if (!paused && resumeLoopRef.current) {
      resumeLoopRef.current();
    }
  }, [paused]);

  useEffect(() => {
    if (runCounter !== simRef.current.lastRunCounter) {
      simRef.current.lastRunCounter = runCounter;
      simRef.current.phase = 'windup';
      simRef.current.windupProgress = 0;
      simRef.current.progress = 0;
      simRef.current.stepStopAtX = null;
      simRef.current.impactTimer = 0;
      simRef.current.celebrateTimer = -1;
      simRef.current.celebrateTriggeredInFlight = false;
      simRef.current.shakeAmp = 0;
      simRef.current.completed = false;
      simRef.current.needsOverlayUpdate = true;
      stadiumAudio.playWindup(propsRef.current.scenario.id);
    }
  }, [runCounter]);

  useEffect(() => {
    if (clearStepCounter !== simRef.current.lastClearStepCounter) {
      simRef.current.lastClearStepCounter = clearStepCounter;
      simRef.current.stepStopAtX = null;
    }
  }, [clearStepCounter]);

  useEffect(() => {
    if (stepCounter !== simRef.current.lastStepCounter) {
      simRef.current.lastStepCounter = stepCounter;
      const sim = simRef.current;
      const { analysis: an, scenario: sc } = propsRef.current;
      const outcome = evaluateGoalOutcome(sc.id, an, sc.worldScale);
      const effectiveEndX = outcome.stopAtX ?? an.xEnd;

      if (sim.phase === 'flight') {
        const curX = an.xStart + sim.progress * (effectiveEndX - an.xStart);
        const nextInt = Math.floor(curX + 0.005) + 1;
        sim.stepStopAtX = Math.min(effectiveEndX, nextInt);
        sim.needsOverlayUpdate = true;
      } else if (sim.phase === 'windup') {
        sim.stepStopAtX = Math.min(effectiveEndX, Math.floor(an.xStart + 0.005) + 1);
      } else {
        // Start from xStart and stop at xStart + 1 (t = 1s)
        sim.phase = 'windup';
        sim.windupProgress = 0;
        sim.progress = 0;
        sim.stepStopAtX = Math.min(effectiveEndX, Math.floor(an.xStart + 0.005) + 1);
        sim.impactTimer = 0;
        sim.celebrateTimer = -1;
        sim.celebrateTriggeredInFlight = false;
        sim.shakeAmp = 0;
        sim.completed = false;
        sim.needsOverlayUpdate = true;
        stadiumAudio.playWindup(sc.id);
      }
    }
  }, [stepCounter]);

  useEffect(() => {
    if (resetCounter !== simRef.current.lastResetCounter) {
      simRef.current.lastResetCounter = resetCounter;
      simRef.current.phase = 'idle';
      simRef.current.windupProgress = 0;
      simRef.current.progress = 0;
      simRef.current.stepStopAtX = null;
      simRef.current.impactTimer = 0;
      simRef.current.celebrateTimer = -1;
      simRef.current.celebrateTriggeredInFlight = false;
      simRef.current.shakeAmp = 0;
      simRef.current.completed = false;
      simRef.current.needsOverlayUpdate = true;
    }
  }, [resetCounter]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initW = container.clientWidth || window.innerWidth;
    const initH = container.clientHeight || window.innerHeight;
    renderer.setSize(initW, initH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.4;
    pmrem.dispose();

    const skyUniforms = {
      uTopColor: { value: new THREE.Color(0x0284c7) },
      uHorizonColor: { value: new THREE.Color(0xdbeafe) },
      uBottomColor: { value: new THREE.Color(0x94a3b8) },
      uSunDir: { value: new THREE.Vector3(18, 32, 22).normalize() },
      uSunColor: { value: new THREE.Color(0xfff7ed) },
    };
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(260, 32, 20),
      new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 uTopColor;
          uniform vec3 uHorizonColor;
          uniform vec3 uBottomColor;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          varying vec3 vWorldPos;
          void main() {
            vec3 dir = normalize(vWorldPos);
            float h = dir.y;
            vec3 col = h >= 0.0
              ? mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.55))
              : mix(uHorizonColor, uBottomColor, clamp(-h * 3.0, 0.0, 1.0));
            float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
            float horizonBand = smoothstep(-0.08, 0.45, h);
            col += uSunColor * (pow(sunDot, 12.0) * 0.24 + pow(sunDot, 96.0) * 0.35) * horizonBand;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    );
    scene.add(skyDome);

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x334155, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.98);
    keyLight.position.set(18, 32, 22);
    keyLight.castShadow = !isSoftwareGl;
    const shadowSize = isSoftwareGl ? 1024 : 2048;
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 120;
    const d = 42;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 2.5;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xfffbeb, 0.65);
    fillLight.position.set(-14, 18, 18);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.85);
    rimLight.position.set(-16, 15, -20);
    scene.add(rimLight);

    const aspect = initW / Math.max(1, initH);
    const perspCam = new THREE.PerspectiveCamera(45, aspect, 0.2, 420);
    const orthoCam = new THREE.OrthographicCamera(-10 * aspect, 10 * aspect, 10, -10, 0.1, 420);

    const controls = new OrbitControls(perspCam, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.075;
    controls.enableZoom = true;
    controls.enableRotate = true;
    controls.enablePan = true;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minDistance = 4;
    controls.maxDistance = 135;

    let composer: EffectComposer | null = null;
    let renderPass: RenderPass | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      const maxSamples = renderer.capabilities.maxSamples || 0;
      const composerTarget = new THREE.WebGLRenderTarget(initW, initH, {
        type: THREE.HalfFloatType,
        samples: maxSamples > 0 ? Math.min(4, maxSamples) : 0,
      });
      composer = new EffectComposer(renderer, composerTarget);
      renderPass = new RenderPass(scene, perspCam);
      bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.24, 0.28, 1.18);
      const outputPass = new OutputPass();
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(outputPass);
      composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      composer.setSize(initW, initH);
    }

    const contactShadowTex = createContactShadowTexture();
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.025;
    scene.add(contactShadow);

    // Impact particle burst (28 InstancedMesh)
    const PARTICLE_COUNT = 28;
    const particleGeo = new THREE.DodecahedronGeometry(0.11, 0);
    const particleMat = new THREE.MeshStandardMaterial({
      color: 0x86efac,
      roughness: 0.75,
      transparent: true,
      opacity: 0,
    });
    const particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, PARTICLE_COUNT);
    particleMesh.visible = false;
    scene.add(particleMesh);

    const particleMeta: ParticleData[] = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const ang = (i / PARTICLE_COUNT) * Math.PI * 2 + (i % 3) * 0.25;
      const spd = 1.6 + ((i * 7) % 11) * 0.32;
      particleMeta.push({
        vx: Math.cos(ang) * spd,
        vy: 2.4 + ((i * 5) % 9) * 0.35,
        vz: Math.sin(ang) * spd,
        rotSpeed: 2.5 + (i % 5),
        scale: 0.65 + (i % 4) * 0.25,
      });
    }
    let impactOriginX = 0;
    let impactOriginY = 0;

    // Celebratory Confetti / Sparks Burst (36 glowing InstancedMesh)
    const CONFETTI_COUNT = 36;
    const confettiGeo = new THREE.BoxGeometry(0.16, 0.08, 0.16);
    const confettiMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfacc15,
      emissiveIntensity: 0.9,
      roughness: 0.35,
      transparent: true,
      opacity: 1,
    });
    const confettiMesh = new THREE.InstancedMesh(confettiGeo, confettiMat, CONFETTI_COUNT);
    confettiMesh.visible = false;
    scene.add(confettiMesh);

    const confettiMeta: ParticleData[] = [];
    const confettiPalette = [0xfacc15, 0x10b981, 0x38bdf8, 0xf97316, 0xf43f5e];
    const tmpCol = new THREE.Color();
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const ang = (i / CONFETTI_COUNT) * Math.PI * 2;
      const spd = 2.0 + ((i * 13) % 12) * 0.38;
      confettiMeta.push({
        vx: Math.cos(ang) * spd,
        vy: 4.0 + ((i * 7) % 10) * 0.48,
        vz: Math.sin(ang) * spd,
        rotSpeed: 4 + (i % 7),
        scale: 0.75 + (i % 4) * 0.22,
      });
      tmpCol.setHex(confettiPalette[i % confettiPalette.length]);
      confettiMesh.setColorAt(i, tmpCol);
    }
    if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
    let celebrateOriginX = 0;
    let celebrateOriginY = 0;

    // Expanding concentric water ripple rings for platform_dive impact
    const RIPPLE_COUNT = 3;
    const rippleGeo = new THREE.RingGeometry(0.22, 0.34, 40);
    rippleGeo.rotateX(-Math.PI / 2);
    const rippleMats: THREE.MeshBasicMaterial[] = [];
    const rippleRings: THREE.Mesh[] = [];
    for (let i = 0; i < RIPPLE_COUNT; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const rMesh = new THREE.Mesh(rippleGeo, rMat);
      rMesh.visible = false;
      rMesh.renderOrder = 3;
      scene.add(rMesh);
      rippleMats.push(rMat);
      rippleRings.push(rMesh);
    }
    let waterRippleTimer = -1;
    let waterRippleX = 0;

    const overlays = new ParabolaOverlays();
    scene.add(overlays.root);

    let scenarioEnv: ScenarioEnvironment | null = null;
    let sportsObjGroup: THREE.Group | null = null;
    let orientWithSlope = false;
    let spinAxis: 'z' | 'none' = 'none';
    let spinWheels: ((rad: number) => void) | undefined;
    let setFlightPhase: ((progress: number) => void) | undefined;
    let setObjCelebrate: ((celebrating: boolean) => void) | undefined;

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    let isFirstScenarioBuild = true;
    let smoothOrthoCx = 10;
    let smoothOrthoCy = 3;
    let smoothOrthoBoxW = 20;
    let smoothOrthoBoxH = 12;
    let orthoBoxInitialized = false;

    function computeOrthoBox() {
      const { scenario: sc, analysis: an } = propsRef.current;
      const sx = sc.worldScale.x;
      const sy = sc.worldScale.y;
      const minX = Math.min(-0.6, an.x1 !== null && an.x1 > -6 ? Math.floor(an.x1) - 0.6 : -0.6) * sx;
      const maxX = Math.max(an.xEnd * sx, sc.targetDistance * sx) + 0.65 * sx;
      const minY = sc.id === 'motocross_fmx' ? -2.0 : sc.id === 'platform_dive' ? -1.8 : -0.4;
      const maxY = Math.max(an.k * sy, an.c * sy, 2.5) + 0.6;

      const boxW = Math.max(6, maxX - minX);
      const boxH = Math.max(4, maxY - minY);
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      return { cx, cy, boxW, boxH, span: Math.max(boxW, boxH) };
    }

    function computePresetPose(
      preset: CameraPreset,
      sc: ScenarioPreset,
      an: QuadraticAnalysis,
      curWorldX: number,
      curWorldY: number,
    ) {
      const sx = sc.worldScale.x;
      const sy = sc.worldScale.y;
      const minX = Math.min(0, an.x1 !== null && an.x1 > -6 ? an.x1 : 0) * sx;
      const maxX = Math.max(an.xEnd * sx, sc.targetDistance * sx);
      const minY = sc.id === 'motocross_fmx' ? -1.8 : sc.id === 'platform_dive' ? -1.5 : 0;
      const maxY = Math.max(an.k * sy, an.c * sy, 2.5);

      const boxW = Math.max(6, maxX - minX);
      const boxH = Math.max(4, maxY - minY);
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;

      const vFovRad = THREE.MathUtils.degToRad(45);
      const tanHalfV = Math.tan(vFovRad / 2);
      const asp = Math.max(0.65, perspCam.aspect || 16 / 9);
      const tanHalfH = tanHalfV * asp;

      // Exact camera distance so full parabola [0..x2] and [0..k] fits with clean 15% margin
      const distV = (boxH * 1.15) / (2 * tanHalfV);
      const distH = (boxW * 1.15) / (2 * tanHalfH);
      const fitDist = Math.max(10, distV, distH);

      if (preset === 1) {
        _targetPos.set(cx, cy + boxH * 0.04, fitDist * 1.03);
        _targetLook.set(cx, cy, 0);
      } else if (preset === 2) {
        const followBack = Math.max(4.5, boxW * 0.24);
        const followUp = Math.max(1.8, boxH * 0.22);
        const followSide = Math.max(4.2, fitDist * 0.34);
        _targetPos.set(curWorldX - followBack, Math.max(1.6, curWorldY + followUp), followSide);
        _targetLook.set(curWorldX + followBack * 0.55, Math.max(0.7, curWorldY * 0.78), 0);
      } else if (preset === 3) {
        _targetPos.set(maxX + fitDist * 0.32, Math.max(3.2, cy + fitDist * 0.26), fitDist * 0.62);
        _targetLook.set(cx + boxW * 0.1, cy, 0);
      } else {
        // Angled 3D architectural maquette overview with clean 15% framing margin
        const orbitDist = fitDist * 1.08;
        _targetPos.set(cx - orbitDist * 0.22, cy + orbitDist * 0.24, orbitDist * 0.94);
        _targetLook.set(cx, cy, 0);
      }
    }

    function frame3DCameraForScenario(sc: ScenarioPreset, an: QuadraticAnalysis) {
      computePresetPose(
        propsRef.current.cameraPreset,
        sc,
        an,
        an.xStart * sc.worldScale.x,
        an.c * sc.worldScale.y,
      );
      perspCam.fov = 45;
      perspCam.updateProjectionMatrix();
      perspCam.position.copy(_targetPos);
      controls.target.copy(_targetLook);
      _lookCurrent.copy(_targetLook);
      controls.update();
      simRef.current.saved3DPos.copy(perspCam.position);
      simRef.current.saved3DTarget.copy(controls.target);
    }

    function rebuildScenario() {
      const { scenario: sc, analysis: an } = propsRef.current;
      if (scenarioEnv) {
        scene.remove(scenarioEnv.group);
        scenarioEnv.dispose();
        scenarioEnv = null;
      }
      if (sportsObjGroup) {
        scene.remove(sportsObjGroup);
        sportsObjGroup = null;
      }

      scenarioEnv = createScenarioEnvironment(sc.id, maxAnisotropy, an.c * sc.worldScale.y, isSoftwareGl);
      scene.add(scenarioEnv.group);

      const builtObj = createSportsObject(sc.id, maxAnisotropy);
      sportsObjGroup = builtObj.group;
      orientWithSlope = builtObj.orientWithSlope;
      spinAxis = builtObj.spinAxis;
      spinWheels = builtObj.spinWheels;
      setFlightPhase = builtObj.setFlightPhase;
      setObjCelebrate = builtObj.setCelebrate;
      scene.add(sportsObjGroup);

      particleMat.color.setHex(getImpactParticleColor(sc.id));
      particleMesh.visible = false;
      confettiMesh.visible = false;
      waterRippleTimer = -1;
      for (const r of rippleRings) r.visible = false;

      if (isFirstScenarioBuild) {
        isFirstScenarioBuild = false;
        if (!propsRef.current.isAnalysisMode) {
          frame3DCameraForScenario(sc, an);
        } else {
          computePresetPose(
            propsRef.current.cameraPreset,
            sc,
            an,
            an.xStart * sc.worldScale.x,
            an.c * sc.worldScale.y,
          );
          simRef.current.saved3DPos.copy(_targetPos);
          simRef.current.saved3DTarget.copy(_targetLook);
        }
      } else if (propsRef.current.isAnalysisMode) {
        computePresetPose(
          propsRef.current.cameraPreset,
          sc,
          an,
          an.xStart * sc.worldScale.x,
          an.c * sc.worldScale.y,
        );
        simRef.current.saved3DPos.copy(_targetPos);
        simRef.current.saved3DTarget.copy(_targetLook);
      } else if (propsRef.current.cameraPreset === 4) {
        // Trigger smooth lerp/damp transition to auto-frame the newly selected sport
        simRef.current.orbitTransitioning = true;
      }
    }

    function applyTheme() {
      const dark = propsRef.current.isDark;
      const scId = propsRef.current.scenario.id;
      const ana = propsRef.current.isAnalysisMode;
      const topCol = dark ? 0x050a18 : scId === 'platform_dive' ? 0x0284c7 : 0x0ea5e9;
      const horCol = dark ? 0x13203d : scId === 'platform_dive' ? 0xbae6fd : 0xe0f2fe;
      const botCol = dark ? 0x0b1120 : 0x64748b;

      skyUniforms.uTopColor.value.setHex(topCol);
      skyUniforms.uHorizonColor.value.setHex(horCol);
      skyUniforms.uBottomColor.value.setHex(botCol);
      skyUniforms.uSunColor.value.setHex(dark ? 0x38bdf8 : 0xfff7ed);
      scene.background = new THREE.Color(horCol);
      // Subtle horizon depth fog in 3D without washing out turf/field colors
      const fogDensity = ana
        ? 0
        : scId === 'platform_dive'
          ? 0.00045
          : dark
            ? 0.0014
            : 0.001;
      scene.fog = fogDensity > 0 ? new THREE.FogExp2(horCol, fogDensity) : null;

      scene.environmentIntensity = dark ? 0.52 : 0.38;
      hemiLight.intensity = dark ? 0.54 : 0.64;
      keyLight.intensity = dark ? 2.1 : 2.35;
      fillLight.color.setHex(dark ? 0x38bdf8 : 0xfffbeb);
      fillLight.intensity = dark ? 0.34 : 0.4;
      rimLight.intensity = dark ? 0.95 : 0.72;
      if (bloomPass) {
        bloomPass.strength = dark ? 0.38 : 0.24;
      }
    }

    rebuildScenario();
    applyTheme();
    if (!isSoftwareGl) {
      renderer.compile(scene, perspCam);
    }

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    let isDraggingExplorer = false;
    let pointerDownPos: { x: number; y: number } | null = null;
    let touchPinchDist: number | null = null;

    function get2DPointerWorld(clientX: number, clientY: number, rect: DOMRect): { x: number; y: number } | null {
      if (simRef.current.orthoBlend >= 0.96) {
        const x =
          orthoCam.position.x +
          orthoCam.left +
          ((clientX - rect.left) / Math.max(1, rect.width)) * (orthoCam.right - orthoCam.left);
        const y =
          orthoCam.position.y +
          orthoCam.top -
          ((clientY - rect.top) / Math.max(1, rect.height)) * (orthoCam.top - orthoCam.bottom);
        return { x, y };
      }
      _mouse.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      _mouse.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      raycaster.setFromCamera(_mouse, perspCam);
      if (raycaster.ray.intersectPlane(_xyPlane, _vec3)) {
        return { x: _vec3.x, y: _vec3.y };
      }
      return null;
    }

    function isPointerOverExplorerOrCurve2D(clientX: number, clientY: number): boolean {
      const { toggles: tg, analysis: an, explorerX: exX, scenario: sc } = propsRef.current;
      if (!tg.explorer) return false;
      const sx = sc.worldScale.x;
      const sy = sc.worldScale.y;
      const rect = renderer.domElement.getBoundingClientRect();
      const world = get2DPointerWorld(clientX, clientY, rect);
      if (!world) return false;

      const minBound = an.x1 !== null ? an.x1 : 0;
      const maxBound = an.xEnd;
      const curExX = Math.max(minBound, Math.min(maxBound, exX));
      const curExY = evaluateY(an.a, an.b, an.c, curExX);
      const pxPerMeter = rect.height / Math.max(0.1, orthoCam.top - orthoCam.bottom);

      const distDotPx = Math.hypot(world.x - curExX * sx, world.y - curExY * sy) * pxPerMeter;
      const clampedX = Math.max(minBound, Math.min(maxBound, world.x / sx));
      const curveY = evaluateY(an.a, an.b, an.c, clampedX);
      const distCurvePx = Math.hypot(world.x - clampedX * sx, world.y - curveY * sy) * pxPerMeter;

      return distDotPx <= 34 || distCurvePx <= 24;
    }

    function pickExplorerFromEvent(e: PointerEvent, isInitialDown: boolean): boolean {
      const { toggles: tg, analysis: an, isAnalysisMode: ana, explorerX: exX, scenario: sc } = propsRef.current;
      if (!tg.explorer) return false;
      const sx = sc.worldScale.x;
      const sy = sc.worldScale.y;
      const rect = renderer.domElement.getBoundingClientRect();
      const minBound = an.x1 !== null ? an.x1 : 0;
      const maxBound = an.xEnd;

      if (ana) {
        const world = get2DPointerWorld(e.clientX, e.clientY, rect);
        if (!world) return false;
        if (!isInitialDown || isPointerOverExplorerOrCurve2D(e.clientX, e.clientY)) {
          const clampedX = Math.max(minBound, Math.min(maxBound, world.x / sx));
          propsRef.current.onExplorerXChange(clampedX);
          return true;
        }
        return false;
      }

      // 3D mode picking (probe sphere projection or curve tube raycast)
      _mouse.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      _mouse.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      raycaster.setFromCamera(_mouse, perspCam);

      if (!isInitialDown) {
        if (raycaster.ray.intersectPlane(_xyPlane, _vec3)) {
          const clampedX = Math.max(minBound, Math.min(maxBound, _vec3.x / sx));
          propsRef.current.onExplorerXChange(clampedX);
          return true;
        }
        return false;
      }

      const curExX = Math.max(minBound, Math.min(maxBound, exX));
      const curExY = evaluateY(an.a, an.b, an.c, curExX);
      _vec3.set(curExX * sx, curExY * sy, 0.08).project(perspCam);
      const dotPxX = ((_vec3.x + 1) * 0.5) * rect.width + rect.left;
      const dotPxY = ((-_vec3.y + 1) * 0.5) * rect.height + rect.top;
      if (Math.hypot(e.clientX - dotPxX, e.clientY - dotPxY) <= 30) {
        return true;
      }

      if (overlays.hitCurveMesh) {
        const hits = raycaster.intersectObject(overlays.hitCurveMesh, false);
        if (hits.length > 0) {
          const clampedX = Math.max(minBound, Math.min(maxBound, hits[0].point.x / sx));
          propsRef.current.onExplorerXChange(clampedX);
          return true;
        }
      }
      return false;
    }

    let orthoPanStart: { x: number; y: number; panX: number; panY: number } | null = null;
    const onPointerDown = (e: PointerEvent) => {
      if (propsRef.current.toggles.explorer && pickExplorerFromEvent(e, true)) {
        isDraggingExplorer = true;
        controls.enabled = false;
        renderer.domElement.style.cursor = 'ew-resize';
        return;
      }
      if (propsRef.current.isAnalysisMode) {
        orthoPanStart = {
          x: e.clientX,
          y: e.clientY,
          panX: simRef.current.orthoPanX,
          panY: simRef.current.orthoPanY,
        };
        renderer.domElement.style.cursor = 'grabbing';
      }
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (isDraggingExplorer) {
        pickExplorerFromEvent(e, false);
        return;
      }
      if (orthoPanStart && propsRef.current.isAnalysisMode) {
        const dx = e.clientX - orthoPanStart.x;
        const dy = e.clientY - orthoPanStart.y;
        const h = container.clientHeight || window.innerHeight;
        const worldPerPx = (orthoCam.top - orthoCam.bottom) / Math.max(1, h);
        simRef.current.orthoPanX = orthoPanStart.panX - dx * worldPerPx;
        simRef.current.orthoPanY = orthoPanStart.panY + dy * worldPerPx;
        return;
      }
      if (propsRef.current.isAnalysisMode && e.target === renderer.domElement) {
        renderer.domElement.style.cursor = isPointerOverExplorerOrCurve2D(e.clientX, e.clientY)
          ? 'ew-resize'
          : 'grab';
      }
      if (
        pointerDownPos &&
        !propsRef.current.isAnalysisMode &&
        propsRef.current.cameraPreset !== 4 &&
        Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 8
      ) {
        pointerDownPos = null;
        simRef.current.manualDragToOrbit4 = true;
        simRef.current.orbitTransitioning = false;
        controls.target.copy(_lookCurrent);
        controls.update();
        propsRef.current.onCameraPresetChange?.(4);
      }
    };
    const onPointerUp = () => {
      pointerDownPos = null;
      orthoPanStart = null;
      if (propsRef.current.isAnalysisMode) {
        renderer.domElement.style.cursor = 'grab';
      } else {
        renderer.domElement.style.cursor = '';
      }
      if (isDraggingExplorer) {
        isDraggingExplorer = false;
        controls.enabled = !propsRef.current.isAnalysisMode && propsRef.current.cameraPreset === 4;
      }
    };
    const onWheel2D = (e: WheelEvent) => {
      if (!propsRef.current.isAnalysisMode) return;
      e.preventDefault();
      const rect = renderer.domElement.getBoundingClientRect();
      const fracX = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
      const fracY = 0.5 - (e.clientY - rect.top) / Math.max(1, rect.height);
      const viewW = orthoCam.right - orthoCam.left;
      const viewH = orthoCam.top - orthoCam.bottom;
      const factor = e.deltaY < 0 ? 1.14 : 0.88;
      const oldZoom = simRef.current.orthoZoom;
      const nextZoom = THREE.MathUtils.clamp(oldZoom * factor, 0.35, 8);
      const scaleChange = 1 - oldZoom / nextZoom;
      simRef.current.orthoPanX += fracX * viewW * scaleChange;
      simRef.current.orthoPanY += fracY * viewH * scaleChange;
      simRef.current.orthoZoom = nextZoom;
      simRef.current.needsOverlayUpdate = true;
    };
    const onTouchStart2D = (e: TouchEvent) => {
      if (!propsRef.current.isAnalysisMode) return;
      if (e.touches.length === 2) {
        orthoPanStart = null;
        isDraggingExplorer = false;
        touchPinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY,
        );
      }
    };
    const onTouchMove2D = (e: TouchEvent) => {
      if (!propsRef.current.isAnalysisMode || e.touches.length !== 2 || !touchPinchDist) return;
      e.preventDefault();
      const nextDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY,
      );
      const ratio = nextDist / touchPinchDist;
      touchPinchDist = nextDist;
      simRef.current.orthoZoom = THREE.MathUtils.clamp(simRef.current.orthoZoom * ratio, 0.35, 8);
      simRef.current.needsOverlayUpdate = true;
    };
    const onTouchEnd2D = (e: TouchEvent) => {
      if (e.touches.length < 2) touchPinchDist = null;
    };

    zoom2DRef.current = (mode: 'in' | 'out' | 'fit') => {
      if (mode === 'fit') {
        simRef.current.orthoZoom = 1;
        simRef.current.orthoPanX = 0;
        simRef.current.orthoPanY = 0;
      } else {
        const factor = mode === 'in' ? 1.28 : 0.78;
        simRef.current.orthoZoom = THREE.MathUtils.clamp(simRef.current.orthoZoom * factor, 0.35, 8);
      }
      simRef.current.needsOverlayUpdate = true;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('wheel', onWheel2D, { passive: false });
    renderer.domElement.addEventListener('touchstart', onTouchStart2D, { passive: true });
    renderer.domElement.addEventListener('touchmove', onTouchMove2D, { passive: false });
    renderer.domElement.addEventListener('touchend', onTouchEnd2D);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onOrbitStart = () => {
      simRef.current.orbitTransitioning = false;
      if (!propsRef.current.isAnalysisMode) {
        simRef.current.saved3DPos.copy(perspCam.position);
        simRef.current.saved3DTarget.copy(controls.target);
      }
    };
    controls.addEventListener('start', onOrbitStart);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const asp = w / Math.max(1, h);
      perspCam.aspect = asp;
      perspCam.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer && bloomPass) {
        composer.setSize(w, h);
        bloomPass.resolution.set(w, h);
      }
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let simElapsed = 0;
    let loopRunning = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed || propsRef.current.paused || document.hidden) {
          loopRunning = false;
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
    }

    function scheduleNext() {
      if (disposed) return;
      if (propsRef.current.paused || document.hidden) {
        loopRunning = false;
        return;
      }
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    resumeLoopRef.current = () => {
      if (disposed || loopRunning || propsRef.current.paused || document.hidden) return;
      loopRunning = true;
      clock.getDelta();
      if (isSoftwareGl) {
        frameId = window.setTimeout(tick, 16);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const onVisibilityChange = () => {
      if (!document.hidden && !propsRef.current.paused) {
        resumeLoopRef.current?.();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    function triggerCelebrationBurst(cx: number, cy: number, outcome: GoalOutcome) {
      const sim = simRef.current;
      sim.celebrateTimer = 0;
      celebrateOriginX = cx;
      celebrateOriginY = cy;
      confettiMesh.visible = true;
      stadiumAudio.playCelebration();
      propsRef.current.onGoalOutcome?.(outcome);
    }

    function updateObjectTransform(dt: number, effectiveEndX: number): { curX: number; curY: number } {
      const { scenario: sc, analysis: an } = propsRef.current;
      const sim = simRef.current;
      const sx = sc.worldScale.x;
      const sy = sc.worldScale.y;
      const effectiveEndWorldX = effectiveEndX * sx;

      if (!sportsObjGroup) {
        return { curX: an.xStart, curY: an.c };
      }

      // Hide standalone airborne object while athlete holds it at exact (0, c) release origin
      const carriedDuringWindup =
        sc.id === 'long_jump' ||
        sc.id === 'shot_put' ||
        sc.id === 'javelin_throw' ||
        sc.id === 'basketball_3pt' ||
        sc.id === 'archery' ||
        sc.id === 'platform_dive';

      if (sim.phase === 'windup' || (sim.phase === 'idle' && !sim.completed && carriedDuringWindup)) {
        if (carriedDuringWindup) {
          sportsObjGroup.visible = false;
          contactShadow.visible = false;
          if (sc.id === 'long_jump') {
            const rxWorld = sim.phase === 'windup' ? THREE.MathUtils.lerp(-8.5, 0, sim.windupProgress) : -8.5;
            return { curX: rxWorld / sx, curY: 0.9 / sy };
          }
          return { curX: an.xStart, curY: an.c };
        }

        sportsObjGroup.visible = true;
        contactShadow.visible = true;

        if (sc.id === 'motocross_fmx') {
          const t = sim.windupProgress;
          const smooth = t * t * (3 - 2 * t);
          const rxWorld = -5.6 + smooth * 5.6;
          const ryWorld = -1.8 * (1 - smooth) * (1 - smooth * 0.45);
          const nextRx = Math.min(0, rxWorld + 0.05);
          const nextT = Math.min(1, (nextRx + 5.6) / 5.6);
          const nextRy = -1.8 * (1 - nextT) * (1 - nextT * 0.45);
          const rampAngle = Math.atan2(nextRy - ryWorld, Math.max(0.01, nextRx - rxWorld));

          sportsObjGroup.position.set(rxWorld, ryWorld + 0.415, 0);
          sportsObjGroup.rotation.set(0, 0, rampAngle);
          spinWheels?.(dt * 18);
          setObjCelebrate?.(false);

          contactShadow.position.set(rxWorld, ryWorld + 0.03, 0);
          (contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.48;
          contactShadow.scale.set(1.3, 1.3, 1);
          return { curX: rxWorld / sx, curY: ryWorld / sy };
        }
      }

      sportsObjGroup.visible = true;
      contactShadow.visible = true;

      let curX = an.xStart + sim.progress * (effectiveEndX - an.xStart);
      let curY = evaluateY(an.a, an.b, an.c, curX);
      let worldX = curX * sx;
      let worldY = curY * sy;
      let bounceOffset = 0;

      // Complete underwater submersion in platform_dive (zero feet poking above y = 0!)
      if (sc.id === 'platform_dive' && (sim.phase === 'impact' || (sim.completed && sim.phase === 'idle'))) {
        const subT = sim.phase === 'impact' ? Math.min(1, sim.impactTimer / 0.55) : 1;
        const easeOut = 1 - Math.pow(1 - subT, 2.2);
        const visualSlope = evaluateSlope(an.a, an.b, effectiveEndX) * (sy / sx);
        const entryAngle = Math.atan(visualSlope);
        const underwaterY = THREE.MathUtils.lerp(-0.25, -2.15, easeOut);
        const glideWorldX = effectiveEndWorldX + easeOut * 0.55;
        sportsObjGroup.position.set(glideWorldX, underwaterY, 0);
        sportsObjGroup.rotation.set(0, 0, THREE.MathUtils.lerp(entryAngle, -0.35, Math.max(0, subT - 0.55) * 1.4));
        contactShadow.visible = false;
        return { curX: glideWorldX / sx, curY: underwaterY / sy };
      }

      // Safe Motocross FMX ride-out down the landing ramp & dirt track (flush tire contact y + 0.415)
      if (sc.id === 'motocross_fmx' && (sim.phase === 'impact' || (sim.completed && sim.phase === 'idle'))) {
        const rideT = sim.phase === 'impact' ? Math.min(1, sim.impactTimer / 1.55) : 1;
        const rideDist = rideT * 12.5;
        const rxWorld = effectiveEndWorldX + rideDist;
        let ryWorld = 0;
        let rampAngle = 0;
        if (rxWorld < 20) {
          ryWorld = Math.max(-1.8, evaluateY(an.a, an.b, an.c, rxWorld / sx) * sy);
        } else if (rxWorld <= 31) {
          const frac = (rxWorld - 20) / 11;
          ryWorld = -1.8 * frac;
          rampAngle = Math.atan2(-1.8, 11);
        } else {
          ryWorld = -1.8;
          rampAngle = 0;
        }
        sportsObjGroup.position.set(rxWorld, ryWorld + 0.415, 0);
        const celebratePitch = rxWorld > 31 ? 0.14 : rampAngle;
        sportsObjGroup.rotation.set(0, 0, celebratePitch);
        if (sim.phase === 'impact') spinWheels?.(dt * 16);
        setObjCelebrate?.(rxWorld >= effectiveEndWorldX + 1.5);

        contactShadow.position.set(rxWorld, ryWorld + 0.03, 0);
        (contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.45;
        contactShadow.scale.set(1.35, 1.35, 1);
        return { curX: rxWorld / sx, curY: ryWorld / sy };
      }

      setObjCelebrate?.(false);

      // Subtle ball bounce/settle on impact (keeping math readout anchored cleanly)
      if (sim.phase === 'impact') {
        const t = Math.min(1, sim.impactTimer / 0.95);
        const isBall =
          sc.id === 'soccer_freekick' ||
          sc.id === 'golf_drive' ||
          sc.id === 'basketball_3pt' ||
          sc.id === 'shot_put' ||
          sc.id === 'american_football';
        if (isBall) {
          bounceOffset = Math.abs(Math.sin(t * Math.PI * 2.4)) * 0.48 * Math.pow(1 - t, 1.6);
          worldX = effectiveEndWorldX + t * 0.55;
        }
      }

      // Plant javelin cleanly tip-down into the turf on completion
      if (sc.id === 'javelin_throw' && sim.completed) {
        const visualSlope = evaluateSlope(an.a, an.b, effectiveEndX) * (sy / sx);
        sportsObjGroup.position.set(effectiveEndWorldX, 0.42, 0);
        sportsObjGroup.rotation.set(0, 0, Math.atan(visualSlope));
        contactShadow.position.set(effectiveEndWorldX, 0.025, 0);
        (contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.4;
        return { curX: effectiveEndX, curY: 0.42 / sy };
      }

      // Archery arrow embedded cleanly in target face if it hit target
      if (sc.id === 'archery' && effectiveEndX < an.xEnd - 0.15 && sim.completed) {
        const hitY = evaluateY(an.a, an.b, an.c, effectiveEndX);
        const hitWorldY = hitY * sy;
        const visualSlope = evaluateSlope(an.a, an.b, effectiveEndX) * (sy / sx);
        const quiver =
          sim.phase === 'impact'
            ? Math.sin(sim.impactTimer * 42) * 0.04 * Math.max(0, 1 - sim.impactTimer * 1.8)
            : 0;
        sportsObjGroup.position.set(effectiveEndWorldX - 0.25, hitWorldY, 0);
        sportsObjGroup.rotation.set(0, 0, Math.atan(visualSlope) + quiver);
        contactShadow.position.set(effectiveEndWorldX, 0.025, 0);
        return { curX: effectiveEndX, curY: hitY };
      }

      sportsObjGroup.position.set(worldX, worldY + bounceOffset, 0);
      if (setFlightPhase) {
        setFlightPhase(sim.completed ? 1 : sim.progress);
      }
      if (sc.id === 'long_jump' && sim.celebrateTimer >= 0) {
        setObjCelebrate?.(true);
      }

      if (orientWithSlope) {
        const visualSlope = evaluateSlope(an.a, an.b, Math.min(effectiveEndX, curX)) * (sy / sx);
        sportsObjGroup.rotation.set(0, 0, Math.atan(visualSlope));
        if (spinWheels && sim.phase === 'flight') {
          spinWheels(dt * 14);
        }
      } else if (spinAxis === 'z') {
        const extraSpin = sim.phase === 'impact' ? sim.impactTimer * 2.2 : 0;
        sportsObjGroup.rotation.set(0, 0, -sim.progress * Math.PI * 7 - extraSpin);
      } else {
        sportsObjGroup.rotation.set(0, 0, 0);
      }

      contactShadow.position.set(worldX, 0.025, 0);
      const heightFade = Math.max(0.08, 0.48 * Math.exp(-Math.max(0, worldY + bounceOffset) * 0.22));
      const shadowScale = 0.85 + Math.min(1.8, Math.max(0, worldY + bounceOffset) * 0.12);
      (contactShadow.material as THREE.MeshBasicMaterial).opacity = heightFade;
      contactShadow.scale.set(shadowScale, shadowScale, 1);
      return { curX, curY };
    }

    function updateParticles(dt: number) {
      const sim = simRef.current;

      if (sim.phase === 'impact') {
        sim.impactTimer += dt;
        const impactDur = propsRef.current.scenario.id === 'motocross_fmx' ? 1.55 : 1.05;
        const t = Math.min(1, sim.impactTimer / impactDur);
        if (t >= 1) {
          sim.phase = 'idle';
          particleMesh.visible = false;
        } else {
          particleMesh.visible = true;
          particleMat.opacity = Math.max(0, 1 - t * t);
          const grav = 9.5;
          for (let i = 0; i < PARTICLE_COUNT; i++) {
            const p = particleMeta[i];
            const px = impactOriginX + p.vx * sim.impactTimer;
            const py = Math.max(
              0.05,
              impactOriginY + p.vy * sim.impactTimer - 0.5 * grav * sim.impactTimer * sim.impactTimer,
            );
            const pz = p.vz * sim.impactTimer;
            _dummy.position.set(px, py, pz);
            _dummy.rotation.set(p.rotSpeed * sim.impactTimer, p.rotSpeed * 0.7 * sim.impactTimer, 0);
            const s = p.scale * (1 - t * 0.65);
            _dummy.scale.setScalar(Math.max(0.01, s));
            _dummy.updateMatrix();
            particleMesh.setMatrixAt(i, _dummy.matrix);
          }
          particleMesh.instanceMatrix.needsUpdate = true;
        }
      } else {
        particleMesh.visible = false;
      }

      // Celebratory confetti burst (1.6s)
      if (sim.celebrateTimer >= 0) {
        sim.celebrateTimer += dt;
        const ct = sim.celebrateTimer / 1.65;
        if (ct >= 1) {
          sim.celebrateTimer = -1;
          confettiMesh.visible = false;
          scenarioEnv?.setCelebration(false, 0);
        } else {
          confettiMesh.visible = true;
          confettiMat.opacity = Math.max(0, 1 - ct * ct);
          scenarioEnv?.setCelebration(true, ct);
          const grav = 6.2;
          for (let i = 0; i < CONFETTI_COUNT; i++) {
            const p = confettiMeta[i];
            const px = celebrateOriginX + p.vx * sim.celebrateTimer;
            const py = Math.max(
              0.1,
              celebrateOriginY + p.vy * sim.celebrateTimer - 0.5 * grav * sim.celebrateTimer * sim.celebrateTimer,
            );
            const pz = p.vz * sim.celebrateTimer;
            _dummy.position.set(px, py, pz);
            _dummy.rotation.set(p.rotSpeed * sim.celebrateTimer, p.rotSpeed * 1.2 * sim.celebrateTimer, 0);
            _dummy.scale.setScalar(Math.max(0.01, p.scale * (1 - ct * 0.45)));
            _dummy.updateMatrix();
            confettiMesh.setMatrixAt(i, _dummy.matrix);
          }
          confettiMesh.instanceMatrix.needsUpdate = true;
        }
      } else {
        confettiMesh.visible = false;
      }

      // Expanding concentric water ripple rings on pool entry
      if (waterRippleTimer >= 0) {
        waterRippleTimer += dt;
        const maxDur = 1.65;
        if (waterRippleTimer >= maxDur) {
          waterRippleTimer = -1;
          for (const r of rippleRings) r.visible = false;
        } else {
          for (let i = 0; i < RIPPLE_COUNT; i++) {
            const localT = waterRippleTimer - i * 0.22;
            const ring = rippleRings[i];
            const mat = rippleMats[i];
            if (localT <= 0 || localT >= 1.15) {
              ring.visible = false;
            } else {
              const p = localT / 1.15;
              ring.visible = true;
              ring.position.set(waterRippleX, 0.025 + i * 0.002, 0);
              ring.scale.setScalar(1 + p * 6.8);
              mat.opacity = 0.82 * Math.pow(1 - p, 1.4);
            }
          }
        }
      }
    }

    let lastOverlayZoom = 1;
    let lastReportedKey = '';

    function tick(nowMs = performance.now()) {
      if (disposed || propsRef.current.paused || document.hidden) {
        loopRunning = false;
        return;
      }

      const dt = Math.min(0.05, clock.getDelta());
      simElapsed += dt;
      const sim = simRef.current;
      const {
        scenario: sc,
        analysis: an,
        toggles: tg,
        isAnalysisMode: ana,
        cameraPreset: preset,
        isDark: dark,
        simPaused: isSimPaused,
        explorerX: exX,
      } = propsRef.current;
      const simDt = isSimPaused ? 0 : dt;

      if (sim.needsScenarioRebuild) {
        sim.needsScenarioRebuild = false;
        rebuildScenario();
        applyTheme();
        sim.needsOverlayUpdate = true;
      }

      if (sim.needsThemeUpdate) {
        sim.needsThemeUpdate = false;
        applyTheme();
      }

      const sx = sc.worldScale.x;
      const sy = sc.worldScale.y;

      if (scenarioEnv) {
        scenarioEnv.updateLaunchHeight(an.c * sy);
        // Always lock athlete pose to current simulation phase so held projectiles never reappear mid-flight or on pause
        const windupT =
          sim.phase === 'windup'
            ? sim.windupProgress
            : sim.phase === 'flight' || sim.phase === 'impact' || sim.completed
              ? 1
              : 0;
        scenarioEnv.setWindupProgress(windupT);
        scenarioEnv.setElapsedTime(simElapsed, sim.celebrateTimer >= 0);
      }

      const goalOutcome = evaluateGoalOutcome(sc.id, an, sc.worldScale);
      const effectiveEndX = goalOutcome.stopAtX ?? an.xEnd;

      // Simulation State Machine (advances only when !isSimPaused)
      if (!isSimPaused) {
        if (sim.phase === 'windup') {
          const windupDur =
            sc.id === 'long_jump'
              ? 1.15
              : sc.id === 'shot_put' || sc.id === 'javelin_throw'
                ? 0.95
                : sc.id === 'motocross_fmx'
                  ? 0.72
                  : 0.48;
          sim.windupProgress = Math.min(1, sim.windupProgress + simDt / windupDur);
          scenarioEnv?.setWindupProgress(sim.windupProgress);
          if (sim.windupProgress >= 1) {
            sim.phase = 'flight';
            sim.progress = 0;
            stadiumAudio.playLaunch(sc.id);
          }
        } else if (sim.phase === 'flight') {
          const spanX = Math.max(0.01, effectiveEndX - an.xStart);
          const durationSec =
            propsRef.current.secondBySecond || sim.stepStopAtX !== null
              ? Math.max(1.2, spanX)
              : Math.max(1.75, Math.min(2.65, spanX * sx * 0.065 + 1.4));
          const prevX = an.xStart + sim.progress * spanX;
          sim.progress = Math.min(1, sim.progress + simDt / durationSec);
          sim.needsOverlayUpdate = true;
          let curFlightX = an.xStart + sim.progress * spanX;

          // Auto-pause precisely at the requested 1-second integer point
          if (sim.stepStopAtX !== null && sim.stepStopAtX < effectiveEndX - 1e-4 && curFlightX >= sim.stepStopAtX) {
            curFlightX = sim.stepStopAtX;
            sim.progress = Math.min(1, (curFlightX - an.xStart) / spanX);
            sim.stepStopAtX = null;
            propsRef.current.onAutoPauseStep?.();
          }

          // Mid-flight goal celebrations (soccer goal line 21m, basketball hoop 6.75m, football upright 28m)
          const isMidFlightGoal =
            sc.id === 'soccer_freekick' || sc.id === 'basketball_3pt' || sc.id === 'american_football';
          if (
            isMidFlightGoal &&
            goalOutcome.success &&
            !sim.celebrateTriggeredInFlight &&
            prevX * sx < goalOutcome.celebrateX &&
            curFlightX * sx >= goalOutcome.celebrateX
          ) {
            sim.celebrateTriggeredInFlight = true;
            triggerCelebrationBurst(goalOutcome.celebrateX, goalOutcome.celebrateY, goalOutcome);
          }

          if (sim.progress >= 1) {
            sim.stepStopAtX = null;
            sim.phase = 'impact';
            sim.impactTimer = 0;
            sim.shakeAmp = sc.id === 'motocross_fmx' || sc.id === 'shot_put' ? 0.24 : 0.14;
            impactOriginX = effectiveEndX * sx;
            impactOriginY = evaluateY(an.a, an.b, an.c, effectiveEndX) * sy;
            sim.completed = true;
            if (sc.id === 'platform_dive') {
              waterRippleTimer = 0;
              waterRippleX = effectiveEndX * sx;
            }

            stadiumAudio.playImpact(sc.id, Boolean(goalOutcome.stopAtX));
            if (!sim.celebrateTriggeredInFlight) {
              if (goalOutcome.success) {
                triggerCelebrationBurst(goalOutcome.celebrateX, goalOutcome.celebrateY, goalOutcome);
              } else {
                propsRef.current.onGoalOutcome?.(goalOutcome);
              }
            }
          }
        }
      }

      if (ana && sim.phase === 'idle' && sim.progress < 0.999) {
        sim.progress = 1;
        sim.completed = true;
        sim.needsOverlayUpdate = true;
      }

      const { curX, curY } = updateObjectTransform(simDt, effectiveEndX);
      updateParticles(simDt);

      // Report simulation status & coordinates without redundant React renders
      const activeSimStatus: SimulationStatus =
        sim.phase === 'windup' || sim.phase === 'flight' ? (isSimPaused ? 'paused' : 'running') : 'idle';
      const repKey = `${activeSimStatus}|${curX.toFixed(2)}|${curY.toFixed(2)}`;
      if (repKey !== lastReportedKey) {
        lastReportedKey = repKey;
        propsRef.current.onSimulationStateChange(activeSimStatus, curX, curY);
      }

      const { cx, cy, boxW, boxH, span } = computeOrthoBox();

      if (ana && Math.abs(sim.orthoZoom - lastOverlayZoom) > 0.06) {
        sim.needsOverlayUpdate = true;
      }

      if (sim.needsOverlayUpdate) {
        sim.needsOverlayUpdate = false;
        lastOverlayZoom = sim.orthoZoom;
        const trailX = sim.completed
          ? effectiveEndX
          : an.xStart + sim.progress * (effectiveEndX - an.xStart);
        overlays.update({
          analysis: an,
          toggles: tg,
          showCartesianPlane: ana,
          showSecondPoints: Boolean(propsRef.current.secondBySecond),
          isDark: dark,
          trailProgressX: trailX,
          explorerX: exX,
          orthoZoom: ana ? sim.orthoZoom : 1,
          worldScale: sc.worldScale,
          bounds: sc.defaultBounds,
        });
      } else if (sim.phase === 'flight' && tg.tangentVectors) {
        const zoomComp = ana && sim.orthoZoom > 1 ? 1 / Math.pow(sim.orthoZoom, 0.72) : 1;
        overlays.updateTangentVectors(curX, an.a, an.b, an.c, true, span, zoomComp, sc.worldScale);
      }

      // Camera Preset Transitions (1-4) + 2D Orthogonal Plane
      const targetBlend = ana ? 1 : 0;
      const prevBlend = sim.orthoBlend;
      sim.orthoBlend = THREE.MathUtils.damp(sim.orthoBlend, targetBlend, 6.5, dt);
      if (Math.abs(sim.orthoBlend - targetBlend) < 0.002) {
        sim.orthoBlend = targetBlend;
      }

      if (sim.lastPreset !== preset) {
        sim.lastPreset = preset;
        if (preset === 4) {
          if (!sim.manualDragToOrbit4) {
            sim.orbitTransitioning = true;
          }
          sim.manualDragToOrbit4 = false;
        } else {
          sim.orbitTransitioning = false;
        }
      }

      if (!ana && prevBlend < 0.02 && sim.orthoBlend === 0) {
        if (preset === 4) {
          if (sim.orbitTransitioning) {
            controls.enabled = false;
            computePresetPose(4, sc, an, curX * sx, curY * sy);
            perspCam.position.x = THREE.MathUtils.damp(perspCam.position.x, _targetPos.x, 5.2, dt);
            perspCam.position.y = THREE.MathUtils.damp(perspCam.position.y, _targetPos.y, 5.2, dt);
            perspCam.position.z = THREE.MathUtils.damp(perspCam.position.z, _targetPos.z, 5.2, dt);
            _lookCurrent.x = THREE.MathUtils.damp(_lookCurrent.x, _targetLook.x, 5.2, dt);
            _lookCurrent.y = THREE.MathUtils.damp(_lookCurrent.y, _targetLook.y, 5.2, dt);
            _lookCurrent.z = THREE.MathUtils.damp(_lookCurrent.z, _targetLook.z, 5.2, dt);
            perspCam.lookAt(_lookCurrent);

            if (
              perspCam.position.distanceTo(_targetPos) < 0.12 &&
              _lookCurrent.distanceTo(_targetLook) < 0.12
            ) {
              sim.orbitTransitioning = false;
              controls.target.copy(_targetLook);
              controls.update();
            }
          } else {
            controls.enabled = !isDraggingExplorer;
            controls.update();
            _lookCurrent.copy(controls.target);
          }
        } else {
          controls.enabled = false;
          computePresetPose(preset, sc, an, curX * sx, curY * sy);
          const dampSpeed = preset === 2 ? 5.2 : 4.2;
          perspCam.position.x = THREE.MathUtils.damp(perspCam.position.x, _targetPos.x, dampSpeed, dt);
          perspCam.position.y = THREE.MathUtils.damp(perspCam.position.y, _targetPos.y, dampSpeed, dt);
          perspCam.position.z = THREE.MathUtils.damp(perspCam.position.z, _targetPos.z, dampSpeed, dt);
          _lookCurrent.x = THREE.MathUtils.damp(_lookCurrent.x, _targetLook.x, dampSpeed, dt);
          _lookCurrent.y = THREE.MathUtils.damp(_lookCurrent.y, _targetLook.y, dampSpeed, dt);
          _lookCurrent.z = THREE.MathUtils.damp(_lookCurrent.z, _targetLook.z, dampSpeed, dt);
          perspCam.lookAt(_lookCurrent);
        }
        sim.saved3DPos.copy(perspCam.position);
        sim.saved3DTarget.copy(_lookCurrent);
      } else {
        controls.enabled = false;
      }

      if (!orthoBoxInitialized) {
        orthoBoxInitialized = true;
        smoothOrthoCx = cx;
        smoothOrthoCy = cy;
        smoothOrthoBoxW = boxW;
        smoothOrthoBoxH = boxH;
      } else {
        smoothOrthoCx = THREE.MathUtils.damp(smoothOrthoCx, cx, 6.2, dt);
        smoothOrthoCy = THREE.MathUtils.damp(smoothOrthoCy, cy, 6.2, dt);
        smoothOrthoBoxW = THREE.MathUtils.damp(smoothOrthoBoxW, boxW, 6.2, dt);
        smoothOrthoBoxH = THREE.MathUtils.damp(smoothOrthoBoxH, boxH, 6.2, dt);
      }

      const w = container?.clientWidth || window.innerWidth;
      const h = container?.clientHeight || window.innerHeight;
      const asp = w / Math.max(1, h);
      let halfH = smoothOrthoBoxH / 2;
      let halfW = halfH * asp;
      if (halfW * 2 < smoothOrthoBoxW) {
        halfW = smoothOrthoBoxW / 2;
        halfH = halfW / asp;
      }
      halfH = (halfH * 1.15) / sim.orthoZoom;
      halfW = (halfW * 1.15) / sim.orthoZoom;

      const orthoCx = smoothOrthoCx + sim.orthoPanX;
      const orthoCy = smoothOrthoCy + sim.orthoPanY;
      orthoCam.left = -halfW;
      orthoCam.right = halfW;
      orthoCam.top = halfH;
      orthoCam.bottom = -halfH;
      orthoCam.position.set(orthoCx, orthoCy, 80);
      orthoCam.lookAt(orthoCx, orthoCy, 0);
      orthoCam.updateProjectionMatrix();

      let activeCam: THREE.Camera = perspCam;
      if (sim.orthoBlend >= 0.99) {
        activeCam = orthoCam;
      } else if (sim.orthoBlend > 0) {
        const targetFov = 10;
        const fov = THREE.MathUtils.lerp(45, targetFov, sim.orthoBlend);
        const lateralDist = halfH / Math.tan(THREE.MathUtils.degToRad(fov / 2));
        perspCam.fov = fov;
        perspCam.updateProjectionMatrix();

        _vec3.set(smoothOrthoCx, smoothOrthoCy, lateralDist);
        perspCam.position.lerpVectors(sim.saved3DPos, _vec3, sim.orthoBlend);
        _vec3.set(smoothOrthoCx, smoothOrthoCy, 0);
        const lookPt = new THREE.Vector3().lerpVectors(sim.saved3DTarget, _vec3, sim.orthoBlend);
        perspCam.lookAt(lookPt);
        activeCam = perspCam;
      } else if (perspCam.fov !== 45) {
        perspCam.fov = 45;
        perspCam.updateProjectionMatrix();
      }

      let shakeX = 0;
      let shakeY = 0;
      if (sim.shakeAmp > 0.002) {
        shakeX = Math.sin(nowMs * 0.055) * sim.shakeAmp;
        shakeY = Math.cos(nowMs * 0.07) * sim.shakeAmp * 0.7;
        sim.shakeAmp = THREE.MathUtils.damp(sim.shakeAmp, 0, 8.5, dt);
        activeCam.position.x += shakeX;
        activeCam.position.y += shakeY;
      }

      if (composer && renderPass && !isSoftwareGl) {
        renderPass.camera = activeCam;
        composer.render();
      } else {
        renderer.render(scene, activeCam);
      }

      if (shakeX !== 0 || shakeY !== 0) {
        activeCam.position.x -= shakeX;
        activeCam.position.y -= shakeY;
      }

      scheduleNext();
    }

    loopRunning = true;
    if (isSoftwareGl) {
      frameId = window.setTimeout(tick, 16);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      loopRunning = false;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('wheel', onWheel2D);
      renderer.domElement.removeEventListener('touchstart', onTouchStart2D);
      renderer.domElement.removeEventListener('touchmove', onTouchMove2D);
      renderer.domElement.removeEventListener('touchend', onTouchEnd2D);
      controls.removeEventListener('start', onOrbitStart);
      controls.dispose();
      overlays.dispose();
      if (scenarioEnv) scenarioEnv.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      confettiGeo.dispose();
      confettiMat.dispose();
      rippleGeo.dispose();
      for (const m of rippleMats) m.dispose();
      skyDome.geometry.dispose();
      (skyDome.material as THREE.Material).dispose();
      contactShadow.geometry.dispose();
      (contactShadow.material as THREE.Material).dispose();
      contactShadowTex.dispose();
      envTex.dispose();
      composer?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full">
      <div
        ref={containerRef}
        className="w-full h-full select-none touch-none cursor-grab active:cursor-grabbing"
        aria-label="Escenario 3D interactivo de la función cuadrática"
      />

      {isAnalysisMode && (
        <div className="pointer-events-none fixed bottom-20 left-3 z-20 flex flex-wrap items-center gap-1.5">
          <div className="pointer-events-auto inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 shadow-lg">
            <button
              type="button"
              onClick={() => zoom2DRef.current?.('in')}
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 transition-colors"
              title="Acercar Plano 2D"
              aria-label="Acercar Plano 2D"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => zoom2DRef.current?.('out')}
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 transition-colors"
              title="Alejar Plano 2D"
              aria-label="Alejar Plano 2D"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => zoom2DRef.current?.('fit')}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
              title="Centrar y encuadrar Plano 2D"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Centrar</span>
            </button>
          </div>

          <div className="hidden md:inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 shadow-lg">
            Arrastra el punto sobre la curva · Arrastra el fondo para mover · Rueda para zoom
          </div>
        </div>
      )}
    </div>
  );
}
