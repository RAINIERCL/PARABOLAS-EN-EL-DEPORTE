import * as THREE from 'three';
import type { ScenarioId } from '../types/quadratic';
import {
  createArcheryTargetTexture,
  createDiamondPlateBumpTexture,
  createGrainBumpTexture,
  createMetricRulerTexture,
  createPoolTileTexture,
  createPoolWaterTexture,
  createTrackTexture,
  createTurfRoughnessTexture,
  createTurfTexture,
  createWaterRippleBumpTexture,
  createWoodGrainBumpTexture,
  createWoodRoughnessTexture,
} from './proceduralTextures';
import {
  createAthleteRig,
  createAthleticsSectorTexture,
  createBasketballCourtTexture,
  createBleacherSection,
  createFloodlightTower,
  createGridironTexture,
  createSoccerPitchTexture,
  createTreeCluster,
} from './venueProps';

export interface ScenarioEnvironment {
  group: THREE.Group;
  updateLaunchHeight: (c: number) => void;
  setWindupProgress: (t: number) => void;
  setCelebration: (active: boolean, phaseT: number) => void;
  setElapsedTime: (elapsedSec: number, celebrating: boolean) => void;
  dispose: () => void;
}

function addFloorMetricRuler(
  parent: THREE.Group,
  xMin: number,
  xMax: number,
  step: number,
  zOffset: number,
  maxAnisotropy: number,
  track: <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(item: T) => T,
) {
  const span = Math.max(2, xMax - xMin);
  const rulerTex = track(createMetricRulerTexture(maxAnisotropy, xMin, xMax, step));
  const geo = track(new THREE.PlaneGeometry(span, 0.72));
  geo.rotateX(-Math.PI / 2);
  const mat = track(
    new THREE.MeshStandardMaterial({
      map: rulerTex,
      roughness: 0.55,
      metalness: 0.1,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const strip = new THREE.Mesh(geo, mat);
  strip.position.set((xMin + xMax) / 2, 0.02, zOffset);
  strip.receiveShadow = true;
  parent.add(strip);
}

export function createScenarioEnvironment(
  scenarioId: ScenarioId,
  maxAnisotropy: number,
  initialC: number,
  isSoftwareGl = false,
): ScenarioEnvironment {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  let updateLaunchHeight: (c: number) => void = () => {};
  let setWindupProgress: (t: number) => void = () => {};
  let setCelebration: (active: boolean, phaseT: number) => void = () => {};
  let waterUpdater: ((elapsedSec: number) => void) | null = null;

  const track = <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const grainBump = track(createGrainBumpTexture(maxAnisotropy, 10, 10));
  let cachedTurfRoughness: THREE.CanvasTexture | null = null;
  const getTurfRoughness = () => {
    if (!cachedTurfRoughness) {
      cachedTurfRoughness = track(createTurfRoughnessTexture(maxAnisotropy));
    }
    return cachedTurfRoughness;
  };

  // Extended natural horizon ground
  const horizonGeo = track(new THREE.PlaneGeometry(280, 220));
  horizonGeo.rotateX(-Math.PI / 2);
  const isTurfHorizon =
    scenarioId !== 'motocross_fmx' && scenarioId !== 'basketball_3pt' && scenarioId !== 'platform_dive';
  const horizonColor =
    scenarioId === 'motocross_fmx'
      ? '#7c5d41'
      : scenarioId === 'basketball_3pt'
        ? '#1e293b'
        : scenarioId === 'platform_dive'
          ? '#1e3a5f'
          : '#ffffff';
  const horizonTurfTex = isTurfHorizon
    ? track(createTurfTexture(maxAnisotropy, '#235933', '#2a683c'))
    : undefined;
  if (horizonTurfTex) {
    horizonTurfTex.repeat.set(24, 18);
  }
  const horizonMat = track(
    new THREE.MeshStandardMaterial({
      color: horizonColor,
      map: horizonTurfTex,
      roughnessMap: isTurfHorizon ? getTurfRoughness() : undefined,
      bumpMap: grainBump,
      bumpScale: 0.03,
      roughness: 0.94,
    }),
  );
  const horizonFloor = new THREE.Mesh(horizonGeo, horizonMat);
  horizonFloor.position.set(18, scenarioId === 'motocross_fmx' ? -1.8 : -0.04, 0);
  horizonFloor.receiveShadow = true;
  group.add(horizonFloor);

  switch (scenarioId) {
    case 'soccer_freekick': {
      const pitchTex = track(createSoccerPitchTexture(maxAnisotropy));
      const pitchLen = 42;
      const pitchDepth = 24;
      const fieldGeo = track(new THREE.PlaneGeometry(pitchLen, pitchDepth));
      fieldGeo.rotateX(-Math.PI / 2);
      const field = new THREE.Mesh(
        fieldGeo,
        track(
          new THREE.MeshStandardMaterial({
            map: pitchTex,
            roughnessMap: getTurfRoughness(),
            bumpMap: grainBump,
            bumpScale: 0.025,
            roughness: 0.9,
          }),
        ),
      );
      // Place painted right goal line (x_px = 1006/1024) at exact x = 21 m under the goalposts
      field.position.set(21 - (1006 / 1024 - 0.5) * pitchLen, 0, 0);
      field.receiveShadow = true;

      const goalApronGeo = track(new THREE.PlaneGeometry(4.5, pitchDepth));
      goalApronGeo.rotateX(-Math.PI / 2);
      const goalApron = new THREE.Mesh(
        goalApronGeo,
        track(new THREE.MeshStandardMaterial({ color: '#27743d', roughness: 0.92 })),
      );
      goalApron.position.set(23.8, -0.005, 0);
      goalApron.receiveShadow = true;
      group.add(field, goalApron);

      const kicker = createAthleteRig(
        { pose: 'soccer_kick', jerseyColor: '#0284c7', shortsColor: '#f8fafc', accentColor: '#facc15' },
        track,
      );
      kicker.group.position.set(-0.22, 0, 0);
      group.add(kicker.group);
      setWindupProgress = (t) => kicker.setWindup?.(t);

      // Sleek architectural free-kick wall barrier (4 matte silhouettes on a wheeled aluminum rail)
      const wallBaseMat = track(new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.7, roughness: 0.3 }));
      const wallSilhouetteMat = track(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55, metalness: 0.08 }));
      const wallRail = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.06, 2.3)), wallBaseMat);
      wallRail.position.set(9.15, 0.03, 0);
      group.add(wallRail);
      for (const z of [-0.9, -0.3, 0.3, 0.9]) {
        const silhouette = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.19, 1.38, 6, 12)), wallSilhouetteMat);
        silhouette.position.set(9.15, 0.91, z);
        silhouette.castShadow = true;
        group.add(silhouette);
      }

      const keeper = createAthleteRig(
        { pose: 'goalkeeper_ready', jerseyColor: '#84cc16', shortsColor: '#0f172a', accentColor: '#1e293b' },
        track,
      );
      keeper.group.position.set(20.6, 0, -0.6);
      keeper.group.rotation.y = Math.PI;
      group.add(keeper.group);

      const postMat = track(
        new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.2, metalness: 0.45, clearcoat: 0.7 }),
      );
      const postL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.07, 0.07, 2.44, 14)), postMat);
      postL.position.set(21, 1.22, -3.66);
      const postR = new THREE.Mesh(track(new THREE.CylinderGeometry(0.07, 0.07, 2.44, 14)), postMat);
      postR.position.set(21, 1.22, 3.66);
      const crossbar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.07, 0.07, 7.46, 14)), postMat);
      crossbar.rotation.x = Math.PI / 2;
      crossbar.position.set(21, 2.44, 0);

      const backBar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.04, 7.32, 10)), postMat);
      backBar.rotation.x = Math.PI / 2;
      backBar.position.set(22.8, 0.06, 0);
      const netMat = track(
        new THREE.MeshBasicMaterial({ color: '#f8fafc', wireframe: true, transparent: true, opacity: 0.38 }),
      );
      const netBox = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 2.42, 7.32)), netMat);
      netBox.position.set(21.95, 1.21, 0);
      [postL, postR, crossbar].forEach((m) => {
        m.castShadow = true;
      });
      group.add(postL, postR, crossbar, backBar, netBox);

      const adMat = track(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 }));
      const adAccent = track(
        new THREE.MeshStandardMaterial({ color: '#0284c7', emissive: '#0ea5e9', emissiveIntensity: 1.35 }),
      );
      const adWall = new THREE.Mesh(track(new THREE.BoxGeometry(38, 0.9, 0.2)), adMat);
      adWall.position.set(11, 0.45, -12.4);
      const adStripe = new THREE.Mesh(track(new THREE.BoxGeometry(37.8, 0.22, 0.22)), adAccent);
      adStripe.position.set(11, 0.65, -12.4);
      group.add(adWall, adStripe);

      setCelebration = (active, phaseT) => {
        kicker.setCelebrate?.(active, phaseT);
        adAccent.emissive.setHex(active ? 0x10b981 : 0x0ea5e9);
        adAccent.emissiveIntensity = active ? 2.1 : 1.35;
        netMat.color.setHex(active ? 0x6ee7b7 : 0xf8fafc);
      };

      const stands = createBleacherSection(36, 6, track);
      stands.position.set(11, 0, -13.6);
      const tower1 = createFloodlightTower(15, track);
      tower1.position.set(-5, 0, -17);
      const tower2 = createFloodlightTower(15, track);
      tower2.position.set(28, 0, -17);
      group.add(stands, tower1, tower2);
      addFloorMetricRuler(group, -2, 26, 2, 2.4, maxAnisotropy, track);
      break;
    }

    case 'long_jump': {
      const trackTex = track(createTrackTexture(maxAnisotropy));
      const runwayGeo = track(new THREE.PlaneGeometry(16, 4.4));
      runwayGeo.rotateX(-Math.PI / 2);
      const runway = new THREE.Mesh(
        runwayGeo,
        track(
          new THREE.MeshStandardMaterial({
            map: trackTex,
            bumpMap: grainBump,
            bumpScale: 0.03,
            roughness: 0.78,
          }),
        ),
      );
      runway.position.set(-6.5, 0, 0);
      runway.receiveShadow = true;
      group.add(runway);

      const board = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.28, 0.03, 2.4)),
        track(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 })),
      );
      board.position.set(-0.08, 0.015, 0);
      const foulStrip = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.1, 0.035, 2.4)),
        track(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 })),
      );
      foulStrip.position.set(0.1, 0.017, 0);
      group.add(board, foulStrip);

      const sandPit = new THREE.Mesh(
        track(new THREE.BoxGeometry(8.8, 0.1, 3.6)),
        track(
          new THREE.MeshStandardMaterial({
            color: '#e6c98a',
            bumpMap: grainBump,
            bumpScale: 0.04,
            roughness: 0.96,
          }),
        ),
      );
      sandPit.position.set(5.9, -0.02, 0);
      sandPit.receiveShadow = true;
      const rimMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 }));
      const rimF = new THREE.Mesh(track(new THREE.BoxGeometry(8.9, 0.12, 0.14)), rimMat);
      rimF.position.set(5.9, 0.03, 1.85);
      const rimB = rimF.clone();
      rimB.position.z = -1.85;
      group.add(sandPit, rimF, rimB);

      const judge = createAthleteRig(
        { pose: 'long_jump_judge', jerseyColor: '#1e293b', shortsColor: '#0f172a', accentColor: '#f8fafc' },
        track,
      );
      judge.group.position.set(0.4, 0, -2.6);
      group.add(judge.group);

      // Animated sprinting long-jumper on the runway (-8.5m -> 0m takeoff)
      const runner = createAthleteRig(
        { pose: 'long_jump_runner', jerseyColor: '#0284c7', shortsColor: '#0f172a', accentColor: '#facc15' },
        track,
      );
      group.add(runner.group);
      setWindupProgress = (t) => {
        runner.group.visible = t < 0.995;
        runner.setWindup?.(t);
      };
      setCelebration = (active, phaseT) => {
        judge.setCelebrate?.(active, phaseT);
      };

      const coneMat = track(new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.4 }));
      for (const cx of [-10, -6, -2]) {
        const cone = new THREE.Mesh(track(new THREE.ConeGeometry(0.16, 0.38, 12)), coneMat);
        cone.position.set(cx, 0.19, 1.8);
        cone.castShadow = true;
        group.add(cone);
      }

      const stands = createBleacherSection(24, 5, track);
      stands.position.set(4, 0, -8.5);
      const tower = createFloodlightTower(13, track);
      tower.position.set(14, 0, -12);
      group.add(stands, tower);
      addFloorMetricRuler(group, -1, 10, 1, 2.35, maxAnisotropy, track);
      break;
    }

    case 'golf_drive': {
      const turfTex = track(createTurfTexture(maxAnisotropy, '#2d7a40', '#38914d'));
      const fairwayGeo = track(new THREE.PlaneGeometry(80, 26));
      fairwayGeo.rotateX(-Math.PI / 2);
      const fairway = new THREE.Mesh(
        fairwayGeo,
        track(
          new THREE.MeshStandardMaterial({
            map: turfTex,
            roughnessMap: getTurfRoughness(),
            bumpMap: grainBump,
            bumpScale: 0.025,
            roughness: 0.9,
          }),
        ),
      );
      fairway.position.set(22, 0, 0);
      fairway.receiveShadow = true;
      group.add(fairway);

      const teeMat = new THREE.Mesh(
        track(new THREE.BoxGeometry(3.2, 0.04, 3.2)),
        track(new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.85 })),
      );
      teeMat.position.set(-0.2, 0.01, 0);
      const teePeg = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.03, 0.015, 0.1, 10)),
        track(new THREE.MeshStandardMaterial({ color: '#f8fafc' })),
      );
      teePeg.position.set(0, 0.04, 0);
      const teeBallM = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 }));
      const markerL = new THREE.Mesh(track(new THREE.SphereGeometry(0.14, 14, 14)), teeBallM);
      markerL.position.set(-0.2, 0.14, -1.25);
      const markerR = markerL.clone();
      markerR.position.z = 1.25;
      group.add(teeMat, teePeg, markerL, markerR);

      const golfer = createAthleteRig(
        { pose: 'golf_swing', jerseyColor: '#0f766e', shortsColor: '#d6d3d1', accentColor: '#f8fafc' },
        track,
      );
      golfer.group.position.set(-0.1, 0, 0);
      group.add(golfer.group);
      setWindupProgress = (t) => golfer.setWindup?.(t);

      const bagBody = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.16, 0.14, 0.92, 14)),
        track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 })),
      );
      bagBody.position.set(-1.3, 0.48, -1.6);
      bagBody.rotation.z = 0.2;
      group.add(bagBody);

      const bunkerMat = track(
        new THREE.MeshStandardMaterial({ color: '#e6c98a', bumpMap: grainBump, bumpScale: 0.04, roughness: 0.95 }),
      );
      const bunker1 = new THREE.Mesh(track(new THREE.CylinderGeometry(3.2, 3.5, 0.05, 24)), bunkerMat);
      bunker1.scale.set(1.4, 1, 0.75);
      bunker1.position.set(34, 0.015, -4.8);
      const bunker2 = bunker1.clone();
      bunker2.position.set(43, 0.015, 4.5);
      group.add(bunker1, bunker2);

      const green = new THREE.Mesh(
        track(new THREE.CylinderGeometry(5.2, 5.2, 0.04, 32)),
        track(new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.78 })),
      );
      green.position.set(40, 0.015, 0);
      green.receiveShadow = true;
      const pole = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.04, 0.04, 3.4, 12)),
        track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 })),
      );
      pole.position.set(40, 1.7, 0);
      pole.castShadow = true;
      const flag = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.25, 0.72, 0.04)),
        track(new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 })),
      );
      flag.position.set(40.62, 3.02, 0);
      group.add(green, pole, flag);

      const trees = createTreeCluster(
        [
          [-4, -10, 1.1], [4, -11, 1.35], [14, -10.5, 1.2], [24, -11.5, 1.4],
          [34, -11, 1.25], [44, -10, 1.3], [49, -4, 1.15], [49, 6, 1.3],
        ],
        track,
      );
      group.add(trees);
      addFloorMetricRuler(group, -2, 44, 4, 2.8, maxAnisotropy, track);
      break;
    }

    case 'motocross_fmx': {
      const diamondBump = track(createDiamondPlateBumpTexture(maxAnisotropy));
      const dirtMat = track(
        new THREE.MeshStandardMaterial({ color: '#9a6b42', bumpMap: grainBump, bumpScale: 0.05, roughness: 0.94 }),
      );
      const steelMat = track(
        new THREE.MeshPhysicalMaterial({
          color: '#dc2626',
          bumpMap: diamondBump,
          bumpScale: 0.025,
          roughness: 0.32,
          metalness: 0.65,
          clearcoat: 0.6,
        }),
      );
      const meshDeckMat = track(
        new THREE.MeshStandardMaterial({
          color: '#475569',
          bumpMap: diamondBump,
          bumpScale: 0.03,
          roughness: 0.45,
          metalness: 0.75,
        }),
      );

      const launchShape = new THREE.Shape();
      launchShape.moveTo(-6, -1.8);
      launchShape.lineTo(0, -1.8);
      launchShape.lineTo(0, 0);
      launchShape.quadraticCurveTo(-2.5, -0.35, -6, -1.8);
      const launchGeo = track(new THREE.ExtrudeGeometry(launchShape, { depth: 3.4, bevelEnabled: false }));
      launchGeo.translate(0, 0, -1.7);
      const launchRamp = new THREE.Mesh(launchGeo, steelMat);
      launchRamp.castShadow = true;
      launchRamp.receiveShadow = true;

      const launchDeck = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 0.1, 3.45)), meshDeckMat);
      launchDeck.position.set(-0.3, -0.02, 0);

      const archMat = track(new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.7, roughness: 0.28 }));
      const archL = new THREE.Mesh(track(new THREE.BoxGeometry(0.3, 3.6, 0.3)), archMat);
      archL.position.set(-6.5, 0, -2.1);
      const archR = archL.clone();
      archR.position.z = 2.1;
      const archTop = new THREE.Mesh(track(new THREE.BoxGeometry(0.35, 0.7, 4.6)), steelMat);
      archTop.position.set(-6.5, 1.85, 0);
      group.add(launchRamp, launchDeck, archL, archR, archTop);

      const landShape = new THREE.Shape();
      landShape.moveTo(19.5, -1.8);
      landShape.lineTo(31, -1.8);
      landShape.lineTo(20, 0);
      landShape.lineTo(19.5, -1.8);
      const landGeo = track(new THREE.ExtrudeGeometry(landShape, { depth: 4.4, bevelEnabled: false }));
      landGeo.translate(0, 0, -2.2);
      const landRamp = new THREE.Mesh(landGeo, dirtMat);
      landRamp.castShadow = true;
      landRamp.receiveShadow = true;
      const landLip = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 0.1, 4.45)), steelMat);
      landLip.position.set(20.1, -0.02, 0);

      // Extended flat dirt runout track so motorcyclist rides away unharmed
      const runoutTrack = new THREE.Mesh(track(new THREE.BoxGeometry(20, 0.08, 4.6)), dirtMat);
      runoutTrack.position.set(39, -1.78, 0);
      runoutTrack.receiveShadow = true;
      const finishArchL = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 3.8, 0.28)), archMat);
      finishArchL.position.set(33, 0.1, -2.35);
      const finishArchR = finishArchL.clone();
      finishArchR.position.z = 2.35;
      const finishBanner = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.32, 0.65, 5.0)),
        track(new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#059669', emissiveIntensity: 0.7 })),
      );
      finishBanner.position.set(33, 2.0, 0);
      group.add(landRamp, landLip, runoutTrack, finishArchL, finishArchR, finishBanner);

      const barrierMat = track(new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.45 }));
      for (let bx = 2; bx <= 18; bx += 4) {
        const barrier = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 0.75, 0.35)), barrierMat);
        barrier.position.set(bx, -1.42, -3.5);
        group.add(barrier);
      }

      setCelebration = (active) => {
        finishBanner.material.emissive.setHex(active ? 0xfacc15 : 0x059669);
        finishBanner.material.emissiveIntensity = active ? 1.8 : 0.7;
      };

      const stands = createBleacherSection(28, 5, track);
      stands.position.set(10, -1.8, -8.5);
      const tower = createFloodlightTower(14, track);
      tower.position.set(10, -1.8, -14);
      group.add(stands, tower);
      addFloorMetricRuler(group, -2, 24, 2, 2.75, maxAnisotropy, track);
      break;
    }

    case 'american_football': {
      const gridTex = track(createGridironTexture(maxAnisotropy));
      const fieldGeo = track(new THREE.PlaneGeometry(52, 26));
      fieldGeo.rotateX(-Math.PI / 2);
      const field = new THREE.Mesh(
        fieldGeo,
        track(
          new THREE.MeshStandardMaterial({
            map: gridTex,
            roughnessMap: getTurfRoughness(),
            bumpMap: grainBump,
            bumpScale: 0.025,
            roughness: 0.9,
          }),
        ),
      );
      field.position.set(16, 0, 0);
      field.receiveShadow = true;
      group.add(field);

      const kicker = createAthleteRig(
        {
          pose: 'football_kick',
          jerseyColor: '#1d4ed8',
          shortsColor: '#f8fafc',
          helmetColor: '#f8fafc',
          accentColor: '#facc15',
        },
        track,
      );
      kicker.group.position.set(-0.25, 0, 0);
      group.add(kicker.group);
      setWindupProgress = (t) => kicker.setWindup?.(t);

      const holder = createAthleteRig(
        {
          pose: 'long_jump_judge',
          jerseyColor: '#1d4ed8',
          shortsColor: '#f8fafc',
          helmetColor: '#f8fafc',
          accentColor: '#facc15',
        },
        track,
      );
      holder.group.scale.setScalar(0.75);
      holder.group.position.set(-0.1, 0, -0.75);
      group.add(holder.group);

      const postMat = track(
        new THREE.MeshPhysicalMaterial({ color: '#facc15', roughness: 0.2, metalness: 0.4, clearcoat: 0.8 }),
      );
      const padMat = track(new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.7 }));
      const basePost = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.12, 3.05, 16)), postMat);
      basePost.position.set(28.6, 1.525, 0);
      const basePad = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.24, 1.75, 16)), padMat);
      basePad.position.set(28.6, 0.88, 0);
      const gooseNeck = new THREE.Mesh(track(new THREE.BoxGeometry(0.7, 0.14, 0.14)), postMat);
      gooseNeck.position.set(28.3, 3.05, 0);
      const crossbar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 5.64, 16)), postMat);
      crossbar.rotation.x = Math.PI / 2;
      crossbar.position.set(28, 3.05, 0);
      const uprightL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 6.2, 14)), postMat);
      uprightL.position.set(28, 6.15, -2.82);
      const uprightR = uprightL.clone();
      uprightR.position.z = 2.82;

      const ribbonMat = track(new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 }));
      const ribL = new THREE.Mesh(track(new THREE.BoxGeometry(0.75, 0.1, 0.04)), ribbonMat);
      ribL.position.set(28.35, 9.2, -2.82);
      const ribR = ribL.clone();
      ribR.position.z = 2.82;

      [basePost, basePad, gooseNeck, crossbar, uprightL, uprightR].forEach((m) => {
        m.castShadow = true;
      });
      group.add(basePost, basePad, gooseNeck, crossbar, uprightL, uprightR, ribL, ribR);

      const stands = createBleacherSection(42, 6, track);
      stands.position.set(16, 0, -14.5);
      const tower1 = createFloodlightTower(16, track);
      tower1.position.set(0, 0, -18);
      const tower2 = createFloodlightTower(16, track);
      tower2.position.set(32, 0, -18);
      group.add(stands, tower1, tower2);
      addFloorMetricRuler(group, -2, 42, 4, 2.8, maxAnisotropy, track);
      break;
    }

    case 'shot_put': {
      const sectorTex = track(createAthleticsSectorTexture(maxAnisotropy, 28, [5, 10, 15, 20, 25], 17.46));
      const fieldGeo = track(new THREE.PlaneGeometry(34, 19));
      fieldGeo.rotateX(-Math.PI / 2);
      const field = new THREE.Mesh(
        fieldGeo,
        track(
          new THREE.MeshStandardMaterial({
            map: sectorTex,
            roughnessMap: getTurfRoughness(),
            bumpMap: grainBump,
            bumpScale: 0.025,
            roughness: 0.9,
          }),
        ),
      );
      field.position.set(13, 0, 0);
      field.receiveShadow = true;
      group.add(field);

      const rimMetal = track(
        new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.25, metalness: 0.45, clearcoat: 0.6 }),
      );
      const circle = new THREE.Mesh(
        track(new THREE.CylinderGeometry(1.07, 1.07, 0.04, 32)),
        track(new THREE.MeshStandardMaterial({ color: '#94a3b8', bumpMap: grainBump, bumpScale: 0.02, roughness: 0.82 })),
      );
      circle.position.set(-0.98, 0.02, 0);
      circle.receiveShadow = true;
      const circleRim = new THREE.Mesh(track(new THREE.TorusGeometry(1.07, 0.035, 10, 36)), rimMetal);
      circleRim.rotation.x = Math.PI / 2;
      circleRim.position.set(-0.98, 0.04, 0);

      const stopBoard = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.18, 0.14, 1.22)),
        track(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45 })),
      );
      stopBoard.position.set(0.06, 0.07, 0);
      stopBoard.castShadow = true;
      group.add(circle, circleRim, stopBoard);

      const thrower = createAthleteRig(
        { pose: 'shot_put_throw', jerseyColor: '#dc2626', shortsColor: '#0f172a', accentColor: '#facc15' },
        track,
      );
      thrower.group.position.set(0, 0, 0);
      group.add(thrower.group);
      setWindupProgress = (t) => thrower.setWindup?.(t);
      setCelebration = (active, phaseT) => thrower.setCelebrate?.(active, phaseT);

      // Sleek architectural origin height indicator at x = 0 showing initial height (0, c)
      const beaconMat = track(new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.72, roughness: 0.3 }));
      const beaconGlow = track(
        new THREE.MeshStandardMaterial({ color: '#0284c7', emissive: '#0ea5e9', emissiveIntensity: 0.9, roughness: 0.25 }),
      );
      const standMast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.032, 1, 12)), beaconMat);
      const standArm = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.03, 0.5)), beaconGlow);
      const originRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.018, 10, 28)), beaconGlow);
      group.add(standMast, standArm, originRing);

      updateLaunchHeight = (c: number) => {
        const h = Math.max(0.05, c);
        standMast.scale.y = h;
        standMast.position.set(0, h / 2, -0.5);
        standArm.position.set(0, h, -0.25);
        originRing.position.set(0, h, 0);
        thrower.setReleaseHeight?.(c);
      };
      updateLaunchHeight(initialC);

      const stands = createBleacherSection(28, 5, track);
      stands.position.set(11, 0, -10.5);
      const tower = createFloodlightTower(14, track);
      tower.position.set(22, 0, -14.5);
      group.add(stands, tower);
      addFloorMetricRuler(group, -2, 24, 2, 3.2, maxAnisotropy, track);
      break;
    }

    case 'javelin_throw': {
      const sectorTex = track(createAthleticsSectorTexture(maxAnisotropy, 60, [15, 30, 45, 60], 14.48));
      const fieldGeo = track(new THREE.PlaneGeometry(66, 30));
      fieldGeo.rotateX(-Math.PI / 2);
      const field = new THREE.Mesh(
        fieldGeo,
        track(
          new THREE.MeshStandardMaterial({
            map: sectorTex,
            roughnessMap: getTurfRoughness(),
            bumpMap: grainBump,
            bumpScale: 0.025,
            roughness: 0.9,
          }),
        ),
      );
      field.position.set(26, 0, 0);
      field.receiveShadow = true;
      group.add(field);

      const runway = new THREE.Mesh(
        track(new THREE.BoxGeometry(14, 0.03, 4.0)),
        track(
          new THREE.MeshStandardMaterial({
            map: track(createTrackTexture(maxAnisotropy)),
            bumpMap: grainBump,
            bumpScale: 0.03,
            roughness: 0.78,
          }),
        ),
      );
      runway.position.set(-7, 0.015, 0);
      runway.receiveShadow = true;
      const foulLine = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.16, 0.04, 4.2)),
        track(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 })),
      );
      foulLine.position.set(0, 0.02, 0);
      group.add(runway, foulLine);

      const thrower = createAthleteRig(
        { pose: 'javelin_throw', jerseyColor: '#0284c7', shortsColor: '#0f172a', accentColor: '#facc15' },
        track,
      );
      thrower.group.position.set(0, 0, 0);
      group.add(thrower.group);
      setWindupProgress = (t) => thrower.setWindup?.(t);
      setCelebration = (active, phaseT) => thrower.setCelebrate?.(active, phaseT);

      const beaconMat = track(new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.72, roughness: 0.3 }));
      const beaconGlow = track(
        new THREE.MeshStandardMaterial({ color: '#0284c7', emissive: '#0ea5e9', emissiveIntensity: 0.9, roughness: 0.25 }),
      );
      const standMast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.038, 1, 12)), beaconMat);
      const standArm = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.03, 0.5)), beaconGlow);
      const originRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.24, 0.02, 10, 28)), beaconGlow);
      group.add(standMast, standArm, originRing);
      updateLaunchHeight = (c: number) => {
        const h = Math.max(0.05, c);
        standMast.scale.y = h;
        standMast.position.set(0, h / 2, -0.5);
        standArm.position.set(0, h, -0.25);
        originRing.position.set(0, h, 0);
        thrower.setReleaseHeight?.(c);
      };
      updateLaunchHeight(initialC);

      const stands = createBleacherSection(44, 6, track);
      stands.position.set(22, 0, -16);
      const tower = createFloodlightTower(18, track);
      tower.position.set(42, 0, -20);
      group.add(stands, tower);
      addFloorMetricRuler(group, -2, 50, 5, 3.8, maxAnisotropy, track);
      break;
    }

    case 'basketball_3pt': {
      const courtTex = track(createBasketballCourtTexture(maxAnisotropy));
      const woodBump = track(createWoodGrainBumpTexture(maxAnisotropy));
      const woodRoughness = track(createWoodRoughnessTexture(maxAnisotropy));
      const courtGeo = track(new THREE.PlaneGeometry(18, 12));
      courtGeo.rotateX(-Math.PI / 2);
      const court = new THREE.Mesh(
        courtGeo,
        track(
          new THREE.MeshPhysicalMaterial({
            map: courtTex,
            bumpMap: woodBump,
            bumpScale: 0.015,
            roughnessMap: woodRoughness,
            roughness: 0.28,
            metalness: 0.04,
            clearcoat: 0.88,
            clearcoatRoughness: 0.14,
            envMapIntensity: 1.25,
          }),
        ),
      );
      court.position.set(3.2, 0, 0);
      court.receiveShadow = true;
      group.add(court);

      const shooter = createAthleteRig(
        { pose: 'basketball_shot', jerseyColor: '#7c3aed', shortsColor: '#1e1b4b', accentColor: '#facc15' },
        track,
      );
      shooter.group.position.set(-0.1, 0, 0);
      group.add(shooter.group);
      setWindupProgress = (t) => shooter.setWindup?.(t);

      const metalMat = track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.3, metalness: 0.72 }));
      const padMat = track(new THREE.MeshStandardMaterial({ color: '#0369a1', roughness: 0.65 }));
      const glassMat = track(
        new THREE.MeshPhysicalMaterial({
          color: '#e0f2fe',
          roughness: 0.06,
          metalness: 0.05,
          ior: 1.5,
          thickness: 0.25,
          clearcoat: 1.0,
          transmission: isSoftwareGl ? 0 : 0.75,
          transparent: true,
          opacity: isSoftwareGl ? 0.42 : 1.0,
        }),
      );
      const rimMat = track(
        new THREE.MeshPhysicalMaterial({ color: '#ea580c', roughness: 0.22, metalness: 0.45, clearcoat: 0.6 }),
      );
      const netMat = track(
        new THREE.MeshBasicMaterial({ color: '#f8fafc', wireframe: true, transparent: true, opacity: 0.72 }),
      );

      const basePad = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 1.0, 1.1)), padMat);
      basePad.position.set(8.35, 0.5, 0);
      const stanchion = new THREE.Mesh(track(new THREE.BoxGeometry(0.3, 3.3, 0.3)), metalMat);
      stanchion.position.set(8.2, 1.65, 0);
      const arm = new THREE.Mesh(track(new THREE.BoxGeometry(1.25, 0.2, 0.2)), metalMat);
      arm.position.set(7.6, 3.35, 0);
      const backboard = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 1.08, 1.82)), glassMat);
      backboard.position.set(7.08, 3.4, 0);
      const boardFrame = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.07, 1.1, 1.84)),
        track(new THREE.MeshBasicMaterial({ color: '#f8fafc', wireframe: true })),
      );
      boardFrame.position.copy(backboard.position);

      const shotClock = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.42, 0.65)), metalMat);
      shotClock.position.set(7.15, 4.25, 0);
      const clockLed = new THREE.Mesh(
        track(new THREE.PlaneGeometry(0.45, 0.26)),
        track(new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.5 })),
      );
      clockLed.rotation.y = -Math.PI / 2;
      clockLed.position.set(7.02, 4.25, 0);

      const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.23, 0.025, 10, 28)), rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(6.75, 3.05, 0);
      const net = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.14, 0.44, 12, 3, true)), netMat);
      net.position.set(6.75, 2.83, 0);

      [basePad, stanchion, arm, rim].forEach((m) => {
        m.castShadow = true;
      });
      group.add(basePad, stanchion, arm, backboard, boardFrame, shotClock, clockLed, rim, net);

      const table = new THREE.Mesh(
        track(new THREE.BoxGeometry(4.5, 0.78, 0.75)),
        track(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 })),
      );
      table.position.set(3.2, 0.39, -6.5);
      const stands = createBleacherSection(18, 5, track);
      stands.position.set(3.2, 0, -7.8);
      group.add(table, stands);

      const shooterPost = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.026, 0.032, 1, 12)),
        track(new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.72, roughness: 0.3 })),
      );
      const shooterArm = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.04, 0.03, 0.5)),
        track(new THREE.MeshStandardMaterial({ color: '#0284c7', emissive: '#0ea5e9', emissiveIntensity: 0.9 })),
      );
      const shooterRing = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.22, 0.018, 10, 28)),
        track(new THREE.MeshStandardMaterial({ color: '#0284c7', emissive: '#0ea5e9', emissiveIntensity: 0.9 })),
      );
      group.add(shooterPost, shooterArm, shooterRing);
      updateLaunchHeight = (c: number) => {
        const h = Math.max(0.05, c);
        shooterPost.scale.y = h;
        shooterPost.position.set(0, h / 2, -0.5);
        shooterArm.position.set(0, h, -0.25);
        shooterRing.position.set(0, h, 0);
        shooter.setReleaseHeight?.(c);
      };
      updateLaunchHeight(initialC);
      setCelebration = (active, phaseT) => {
        shooter.setCelebrate?.(active, phaseT);
        (clockLed.material as THREE.MeshStandardMaterial).emissive.setHex(active ? 0x10b981 : 0xef4444);
        (clockLed.material as THREE.MeshStandardMaterial).emissiveIntensity = active ? 2.4 : 1.5;
        net.scale.setScalar(active ? 1 + Math.sin(phaseT * Math.PI * 6) * 0.08 : 1);
      };
      addFloorMetricRuler(group, -2, 10, 1, 2.2, maxAnisotropy, track);
      break;
    }

    case 'platform_dive': {
      // Deep 3.2m ceramic-tiled underwater pool basin so diver fully submerges below translucent water at y = 0
      const poolTileTex = track(createPoolTileTexture(maxAnisotropy));
      const poolTileMat = track(
        new THREE.MeshStandardMaterial({
          map: poolTileTex,
          bumpMap: grainBump,
          bumpScale: 0.012,
          roughness: 0.36,
          metalness: 0.05,
        }),
      );
      const basinFloor = new THREE.Mesh(track(new THREE.PlaneGeometry(18, 12)), poolTileMat);
      basinFloor.rotation.x = -Math.PI / 2;
      basinFloor.position.set(6, -3.2, 0);
      basinFloor.receiveShadow = true;

      const basinBackWall = new THREE.Mesh(track(new THREE.BoxGeometry(18, 3.25, 0.3)), poolTileMat);
      basinBackWall.position.set(6, -1.62, -6.05);
      const basinEndWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.3, 3.25, 12.2)), poolTileMat);
      basinEndWall.position.set(15.05, -1.62, 0);
      const basinNearWall = basinEndWall.clone();
      basinNearWall.position.set(-3.05, -1.62, 0);
      group.add(basinFloor, basinBackWall, basinEndWall, basinNearWall);

      // Semitransparent physical water surface at y = 0 with subtle animated vertex ripples + scrolling bump
      const waterTex = track(createPoolWaterTexture(maxAnisotropy));
      const waterBump = track(createWaterRippleBumpTexture(maxAnisotropy));
      const poolGeo = track(new THREE.PlaneGeometry(18, 12, 48, 32));
      poolGeo.rotateX(-Math.PI / 2);
      const waterUniforms = { uTime: { value: 0 } };
      const waterMat = track(
        new THREE.MeshPhysicalMaterial({
          map: waterTex,
          bumpMap: waterBump,
          bumpScale: 0.042,
          roughness: 0.06,
          metalness: 0.04,
          ior: 1.333,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
          envMapIntensity: 1.45,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
        }),
      );
      waterMat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = waterUniforms.uTime;
        shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           transformed.y += sin(transformed.x * 1.4 + uTime * 2.1) * 0.025 + cos(transformed.z * 1.8 - uTime * 1.7) * 0.02;`,
        );
      };
      waterUpdater = (elapsedSec: number) => {
        waterUniforms.uTime.value = elapsedSec;
        waterBump.offset.set(elapsedSec * 0.03, elapsedSec * 0.018);
      };
      const water = new THREE.Mesh(poolGeo, waterMat);
      water.position.set(6, 0, 0);
      water.renderOrder = 2;
      water.receiveShadow = true;
      group.add(water);

      // Clean architectural aquatic center backdrop
      const arenaWall = new THREE.Mesh(
        track(new THREE.BoxGeometry(34, 15, 0.6)),
        track(
          new THREE.MeshStandardMaterial({
            color: '#0f2744',
            bumpMap: grainBump,
            bumpScale: 0.018,
            roughness: 0.72,
          }),
        ),
      );
      arenaWall.position.set(4, 7.5, -10.5);
      const poolCoping = new THREE.Mesh(
        track(new THREE.BoxGeometry(19, 0.25, 0.45)),
        track(new THREE.MeshStandardMaterial({ color: '#0284c7', emissive: '#0369a1', emissiveIntensity: 0.65 })),
      );
      poolCoping.position.set(6, 0.12, -6.1);
      group.add(arenaWall, poolCoping);

      const deckMat = track(
        new THREE.MeshStandardMaterial({ color: '#334155', bumpMap: grainBump, bumpScale: 0.02, roughness: 0.7 }),
      );
      const deck = new THREE.Mesh(track(new THREE.BoxGeometry(8, 0.45, 14)), deckMat);
      deck.position.set(-4.2, -0.1, 0);
      deck.receiveShadow = true;
      group.add(deck);

      const concreteMat = track(new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.55 }));
      const boardMat = track(new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.35 }));
      const railMat = track(
        new THREE.MeshPhysicalMaterial({ color: '#e2e8f0', metalness: 0.9, roughness: 0.18, clearcoat: 0.5 }),
      );

      const towerPillar = new THREE.Mesh(track(new THREE.BoxGeometry(1.3, 1, 2.0)), concreteMat);
      towerPillar.castShadow = true;
      const midPlatform = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 0.28, 1.8)), concreteMat);
      midPlatform.position.set(-1.6, 5.0, 0);
      const divingBoard = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.24, 1.5)), boardMat);
      divingBoard.castShadow = true;
      const railL = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 0.85, 0.06)), railMat);
      const railR = railL.clone();

      const diverStand = createAthleteRig(
        { pose: 'diver_ready', jerseyColor: '#f97316', shortsColor: '#f97316', accentColor: '#fb923c' },
        track,
      );
      diverStand.group.scale.setScalar(1.06);
      group.add(towerPillar, midPlatform, divingBoard, railL, railR, diverStand.group);

      let currentH = initialC;
      updateLaunchHeight = (c: number) => {
        currentH = Math.max(0.5, c);
        towerPillar.scale.y = currentH;
        towerPillar.position.set(-2.2, currentH / 2, 0);
        midPlatform.visible = currentH > 6.2;
        divingBoard.position.set(-1.55, currentH - 0.12, 0);
        railL.position.set(-1.85, currentH + 0.42, -0.68);
        railR.position.set(-1.85, currentH + 0.42, 0.68);
        diverStand.group.position.set(-0.12, currentH, 0);
      };
      updateLaunchHeight(initialC);
      setWindupProgress = (t) => {
        diverStand.group.visible = t < 0.99;
        diverStand.setWindup?.(t);
        diverStand.group.position.y = currentH;
      };
      setCelebration = (active) => {
        poolCoping.material.emissive.setHex(active ? 0x34d399 : 0x0369a1);
        poolCoping.material.emissiveIntensity = active ? 2.0 : 0.65;
      };

      const stands = createBleacherSection(20, 4, track);
      stands.position.set(5, 0, -9.2);
      group.add(stands);
      addFloorMetricRuler(group, -2, 10, 1, 3.2, maxAnisotropy, track);
      break;
    }

    case 'archery': {
      const turfTex = track(createTurfTexture(maxAnisotropy, '#2f7d44', '#399151'));
      const fieldGeo = track(new THREE.PlaneGeometry(55, 22));
      fieldGeo.rotateX(-Math.PI / 2);
      const field = new THREE.Mesh(
        fieldGeo,
        track(
          new THREE.MeshStandardMaterial({
            map: turfTex,
            roughnessMap: getTurfRoughness(),
            bumpMap: grainBump,
            bumpScale: 0.025,
            roughness: 0.9,
          }),
        ),
      );
      field.position.set(14, 0, 0);
      field.receiveShadow = true;
      group.add(field);

      const shootMat = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.8, 0.03, 4.2)),
        track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 })),
      );
      shootMat.position.set(-0.4, 0.015, 0);
      const line = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.14, 0.035, 5)),
        track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 })),
      );
      line.position.set(0, 0.018, 0);
      group.add(shootMat, line);

      const archer = createAthleteRig(
        { pose: 'archery_draw', jerseyColor: '#059669', shortsColor: '#1e293b', accentColor: '#facc15' },
        track,
      );
      archer.group.position.set(-0.35, 0, 0);
      group.add(archer.group);
      setWindupProgress = (t) => archer.setWindup?.(t);
      setCelebration = (active, phaseT) => archer.setCelebrate?.(active, phaseT);

      const quiverCyl = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.1, 0.08, 0.75, 12)),
        track(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6 })),
      );
      quiverCyl.position.set(-0.7, 0.375, -1.2);
      group.add(quiverCyl);

      const targetTex = track(createArcheryTargetTexture(maxAnisotropy));
      const woodMat = track(new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 }));
      const targetFace = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.95, 0.95, 0.18, 32)),
        [
          woodMat,
          track(new THREE.MeshStandardMaterial({ map: targetTex, roughness: 0.55 })),
          woodMat,
        ],
      );
      targetFace.rotation.z = Math.PI / 2;
      targetFace.position.set(25.09, 1.5, 0);
      targetFace.castShadow = true;

      const legL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.045, 2.1, 10)), woodMat);
      legL.position.set(25.25, 0.95, -0.5);
      legL.rotation.x = 0.22;
      const legR = legL.clone();
      legR.position.z = 0.5;
      legR.rotation.x = -0.22;
      const legBack = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.045, 2.1, 10)), woodMat);
      legBack.position.set(25.65, 0.95, 0);
      legBack.rotation.z = 0.34;

      const backstop = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.6, 3.2, 6.5)),
        track(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.9 })),
      );
      backstop.position.set(27.6, 1.6, 0);
      group.add(targetFace, legL, legR, legBack, backstop);

      const bowPost = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.025, 0.032, 1, 12)),
        track(new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.72, roughness: 0.3 })),
      );
      const bowArm = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.04, 0.03, 0.5)),
        track(new THREE.MeshStandardMaterial({ color: '#0284c7', emissive: '#0ea5e9', emissiveIntensity: 0.9 })),
      );
      const bowRing = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.2, 0.016, 10, 28)),
        track(new THREE.MeshStandardMaterial({ color: '#0284c7', emissive: '#0ea5e9', emissiveIntensity: 0.9 })),
      );
      group.add(bowPost, bowArm, bowRing);
      updateLaunchHeight = (c: number) => {
        const h = Math.max(0.05, c);
        bowPost.scale.y = h;
        bowPost.position.set(0, h / 2, -0.5);
        bowArm.position.set(0, h, -0.25);
        bowRing.position.set(0, h, 0);
        archer.setReleaseHeight?.(c);
      };
      updateLaunchHeight(initialC);

      const trees = createTreeCluster(
        [
          [-3, -8.5, 1.1], [6, -9.5, 1.3], [16, -9, 1.2], [26, -8.5, 1.35],
          [32, -4, 1.2], [32, 5, 1.15],
        ],
        track,
      );
      group.add(trees);
      addFloorMetricRuler(group, -5, 32, 5, 2.6, maxAnisotropy, track);
      break;
    }
  }

  const crowdUpdaters: Array<(elapsedSec: number, celebrating: boolean) => void> = [];
  group.traverse((obj) => {
    const updater = obj.userData?.updateCrowd;
    if (typeof updater === 'function') {
      crowdUpdaters.push(updater as (elapsedSec: number, celebrating: boolean) => void);
    }
  });

  return {
    group,
    updateLaunchHeight,
    setWindupProgress,
    setCelebration,
    setElapsedTime: (elapsedSec: number, celebrating: boolean) => {
      waterUpdater?.(elapsedSec);
      for (const updateCrowd of crowdUpdaters) {
        updateCrowd(elapsedSec, celebrating);
      }
    },
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
