import * as THREE from 'three';

export type AthletePose =
  | 'soccer_kick'
  | 'long_jump_judge'
  | 'long_jump_runner'
  | 'long_jump_flight'
  | 'golf_swing'
  | 'football_kick'
  | 'shot_put_throw'
  | 'javelin_throw'
  | 'basketball_shot'
  | 'archery_draw'
  | 'diver_ready'
  | 'goalkeeper_ready';

export interface AthleteOptions {
  pose: AthletePose;
  jerseyColor?: string;
  shortsColor?: string;
  skinColor?: string;
  hairColor?: string;
  helmetColor?: string;
  accentColor?: string;
}

const _crowdDummy = new THREE.Object3D();

/**
 * Builds a stylized, anatomically proportioned procedural athlete mannequin
 * with LatheGeometry athletic torso, rounded deltoid/elbow/knee joint caps,
 * smooth capsule limbs, sculpted sneakers, and pre-launch windup animation
 * (`setWindup(t)` for t in 0..1) + victory celebration.
 */
export function createAthleteRig(
  opts: AthleteOptions,
  track: <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(item: T) => T,
): {
  group: THREE.Group;
  setReleaseHeight?: (c: number) => void;
  setWindup?: (t: number) => void;
  setCelebrate?: (active: boolean, phaseT?: number) => void;
} {
  const group = new THREE.Group();

  const jerseyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: opts.jerseyColor ?? '#0284c7',
      roughness: 0.48,
      metalness: 0.06,
      sheen: 0.35,
      sheenRoughness: 0.6,
    }),
  );
  const shortsMat = track(
    new THREE.MeshStandardMaterial({ color: opts.shortsColor ?? '#0f172a', roughness: 0.62, metalness: 0.04 }),
  );
  const skinMat = track(
    new THREE.MeshPhysicalMaterial({
      color: opts.skinColor ?? '#eab676',
      roughness: 0.58,
      metalness: 0.0,
      clearcoat: 0.08,
    }),
  );
  const shoeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: opts.accentColor ?? '#f8fafc',
      roughness: 0.32,
      metalness: 0.14,
      clearcoat: 0.35,
    }),
  );
  const soleMat = track(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.85 }));
  const hairMat = track(
    new THREE.MeshStandardMaterial({ color: opts.hairColor ?? '#1e293b', roughness: 0.78 }),
  );

  const makeLimb = (radius: number, len: number, mat: THREE.Material) => {
    const geo = track(new THREE.CapsuleGeometry(radius, Math.max(0.05, len - radius * 2), 10, 18));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    return mesh;
  };

  const hipGroup = new THREE.Group();
  hipGroup.position.set(0, 0.92, 0);
  group.add(hipGroup);

  // Sculpted athletic pelvis / shorts using LatheGeometry
  const pelvisPts = [
    new THREE.Vector2(0.11, -0.09),
    new THREE.Vector2(0.155, -0.02),
    new THREE.Vector2(0.15, 0.07),
    new THREE.Vector2(0.132, 0.12),
  ];
  const pelvis = new THREE.Mesh(track(new THREE.LatheGeometry(pelvisPts, 24)), shortsMat);
  pelvis.scale.set(0.88, 1, 1.08);
  pelvis.castShadow = true;
  hipGroup.add(pelvis);

  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.1, 0);
  hipGroup.add(torsoGroup);

  // Sculpted athletic torso tapering from waist up to broad chest/shoulders
  const chestPts = [
    new THREE.Vector2(0.132, 0.0),
    new THREE.Vector2(0.138, 0.12),
    new THREE.Vector2(0.168, 0.26),
    new THREE.Vector2(0.195, 0.39),
    new THREE.Vector2(0.16, 0.455),
    new THREE.Vector2(0.068, 0.47),
  ];
  const chest = new THREE.Mesh(track(new THREE.LatheGeometry(chestPts, 28)), jerseyMat);
  chest.scale.set(0.84, 1, 1.14);
  chest.castShadow = true;
  torsoGroup.add(chest);

  const stripe = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.184, 0.168, 0.075, 24)),
    track(new THREE.MeshStandardMaterial({ color: opts.accentColor ?? '#facc15', roughness: 0.38 })),
  );
  stripe.scale.set(0.85, 1, 1.14);
  stripe.position.set(0, 0.29, 0);
  torsoGroup.add(stripe);

  const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.052, 0.064, 0.11, 16)), skinMat);
  neck.position.set(0, 0.5, 0);
  const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.122, 28, 28)), skinMat);
  head.scale.set(1.02, 1.1, 0.94);
  head.position.set(0.01, 0.64, 0);
  head.castShadow = true;

  if (opts.helmetColor) {
    const helmet = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.148, 28, 28)),
      track(
        new THREE.MeshPhysicalMaterial({
          color: opts.helmetColor,
          roughness: 0.18,
          metalness: 0.35,
          clearcoat: 0.95,
          clearcoatRoughness: 0.1,
        }),
      ),
    );
    helmet.position.copy(head.position);
    helmet.castShadow = true;
    const facemask = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.082, 0.011, 10, 20, Math.PI)),
      track(new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.88, roughness: 0.22 })),
    );
    facemask.position.set(0.11, 0.61, 0);
    facemask.rotation.y = Math.PI / 2;
    torsoGroup.add(helmet, facemask);
  } else if (opts.pose === 'diver_ready') {
    const swimCap = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.132, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.64)),
      track(new THREE.MeshPhysicalMaterial({ color: '#facc15', roughness: 0.18, clearcoat: 0.85 })),
    );
    swimCap.position.set(0.005, 0.652, 0);
    const goggles = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.068, 0.016, 12, 24)),
      track(new THREE.MeshPhysicalMaterial({ color: '#0284c7', roughness: 0.08, metalness: 0.7, clearcoat: 1.0 })),
    );
    goggles.rotation.y = Math.PI / 2;
    goggles.position.set(0.108, 0.655, 0);
    torsoGroup.add(swimCap, goggles);
  } else {
    const hair = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.128, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      hairMat,
    );
    hair.scale.set(1.02, 1.08, 0.96);
    hair.position.set(-0.005, 0.655, 0);
    torsoGroup.add(hair);
  }
  torsoGroup.add(neck, head);

  const isDiver = opts.pose === 'diver_ready';

  const makeLeg = (zSide: number) => {
    const legRoot = new THREE.Group();
    legRoot.position.set(0, -0.04, zSide * 0.1);
    const hipCap = new THREE.Mesh(track(new THREE.SphereGeometry(0.078, 16, 16)), shortsMat);
    const thigh = makeLimb(0.072, 0.44, isDiver ? skinMat : shortsMat);
    thigh.position.set(0, -0.22, 0);
    legRoot.add(hipCap, thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.44, 0);
    legRoot.add(knee);

    const kneeCap = new THREE.Mesh(track(new THREE.SphereGeometry(0.056, 16, 16)), skinMat);
    const calf = makeLimb(0.049, 0.43, skinMat);
    calf.position.set(0, -0.215, 0);

    // Sculpted sneaker (or barefoot for diver)
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0.045, -0.43, 0);
    if (isDiver) {
      const bareFoot = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.038, 0.13, 8, 14)), skinMat);
      bareFoot.rotation.z = Math.PI / 2;
      bareFoot.castShadow = true;
      shoeGroup.add(bareFoot);
    } else {
      const shoeSole = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.042, 0.14, 8, 14)), soleMat);
      shoeSole.rotation.z = Math.PI / 2;
      shoeSole.position.y = -0.015;
      const shoeUpper = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.048, 0.12, 8, 14)), shoeMat);
      shoeUpper.rotation.z = Math.PI / 2;
      shoeUpper.position.y = 0.015;
      shoeUpper.castShadow = true;
      shoeGroup.add(shoeSole, shoeUpper);
    }

    knee.add(kneeCap, calf, shoeGroup);
    hipGroup.add(legRoot);
    return { legRoot, knee };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  const makeArm = (zSide: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0, 0.42, zSide * 0.225);
    const deltoid = new THREE.Mesh(track(new THREE.SphereGeometry(0.062, 16, 16)), isDiver ? skinMat : jerseyMat);
    const upper = makeLimb(0.046, 0.28, skinMat);
    upper.position.set(0, -0.15, 0);
    if (!isDiver) {
      const sleeve = makeLimb(0.054, 0.14, jerseyMat);
      sleeve.position.set(0, -0.06, 0);
      shoulder.add(sleeve);
    }
    shoulder.add(deltoid, upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.295, 0);
    shoulder.add(elbow);

    const elbowCap = new THREE.Mesh(track(new THREE.SphereGeometry(0.044, 14, 14)), skinMat);
    const fore = makeLimb(0.039, 0.27, skinMat);
    fore.position.set(0, -0.135, 0);
    const hand = new THREE.Mesh(track(new THREE.SphereGeometry(0.046, 16, 16)), skinMat);
    hand.scale.set(1.1, 1.25, 0.78);
    hand.position.set(0, -0.285, 0);
    elbow.add(elbowCap, fore, hand);
    torsoGroup.add(shoulder);
    return { shoulder, elbow, hand };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  let setReleaseHeight: ((c: number) => void) | undefined;
  let setWindup: ((t: number) => void) | undefined;
  let setCelebrate: ((active: boolean, phaseT?: number) => void) | undefined;
  let currentC = 1.8;
  let currentWindup = 0;

  switch (opts.pose) {
    case 'shot_put_throw': {
      const heldShot = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.18, 32, 32)),
        track(
          new THREE.MeshPhysicalMaterial({
            color: '#475569',
            roughness: 0.18,
            metalness: 0.94,
            clearcoat: 0.55,
          }),
        ),
      );
      heldShot.position.set(0, -0.32, 0);
      heldShot.castShadow = true;
      rightArm.elbow.add(heldShot);

      const applyShotPose = (t: number) => {
        currentWindup = t;
        const s = THREE.MathUtils.smoothstep(t, 0, 1);
        const pitch = THREE.MathUtils.clamp((currentC - 1.75) * 0.45, -0.45, 0.55);
        hipGroup.position.x = THREE.MathUtils.lerp(-1.45, -0.52, s);
        hipGroup.position.y = THREE.MathUtils.lerp(0.76, Math.max(0.75, currentC - 0.85), s);
        hipGroup.position.z = THREE.MathUtils.lerp(0, -0.22, s);
        torsoGroup.rotation.y = THREE.MathUtils.lerp(-1.3, -0.15, s);
        torsoGroup.rotation.z = THREE.MathUtils.lerp(0.28, -0.26, s);
        leftLeg.legRoot.rotation.z = THREE.MathUtils.lerp(0.6, 0.42, s);
        rightLeg.legRoot.rotation.z = THREE.MathUtils.lerp(-0.25, -0.42, s);
        leftArm.shoulder.rotation.z = THREE.MathUtils.lerp(-0.35, -0.95, s);
        rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(0.85, 2.2 + pitch, s);
        rightArm.elbow.rotation.z = THREE.MathUtils.lerp(1.8, 0.08, s);
        heldShot.visible = t < 0.985;
      };
      applyShotPose(0);

      setReleaseHeight = (c: number) => {
        currentC = c;
        applyShotPose(currentWindup);
      };
      setWindup = applyShotPose;
      break;
    }

    case 'javelin_throw': {
      const heldJavGroup = new THREE.Group();
      const jShaft = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.036, 0.03, 2.7, 24)),
        track(new THREE.MeshPhysicalMaterial({ color: '#f8fafc', metalness: 0.78, roughness: 0.2, clearcoat: 0.6 })),
      );
      jShaft.rotation.z = Math.PI / 2;
      const jGrip = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.048, 0.048, 0.38, 24)),
        track(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.65 })),
      );
      jGrip.rotation.z = Math.PI / 2;
      const jTip = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.048, 0.4, 24)),
        track(new THREE.MeshPhysicalMaterial({ color: '#f59e0b', metalness: 0.92, roughness: 0.14 })),
      );
      jTip.rotation.z = -Math.PI / 2;
      jTip.position.x = 1.5;
      heldJavGroup.add(jShaft, jGrip, jTip);
      heldJavGroup.position.set(0.08, -0.28, 0);
      heldJavGroup.rotation.z = 1.25;
      rightArm.elbow.add(heldJavGroup);

      const applyJavPose = (t: number) => {
        currentWindup = t;
        const s = THREE.MathUtils.smoothstep(t, 0, 1);
        const adj = THREE.MathUtils.clamp((currentC - 1.95) * 0.35, -0.45, 0.55);
        hipGroup.position.x = THREE.MathUtils.lerp(-5.8, -0.42, s);
        const stride = s < 0.82 ? Math.sin(s * Math.PI * 6) : 0;
        hipGroup.position.y = THREE.MathUtils.lerp(
          0.88 + Math.abs(stride) * 0.08,
          Math.max(0.82, currentC - 0.95),
          THREE.MathUtils.smoothstep(s, 0.72, 1),
        );
        hipGroup.position.z = THREE.MathUtils.lerp(0, -0.22, s);
        torsoGroup.rotation.z = THREE.MathUtils.lerp(0.24, -0.2, Math.max(0, (s - 0.65) / 0.35));
        rightArm.shoulder.rotation.z =
          s < 0.7 ? 2.8 : THREE.MathUtils.lerp(2.8, 2.0 + adj, (s - 0.7) / 0.3);
        rightArm.elbow.rotation.z = s < 0.75 ? 0.55 : 0.08;
        leftLeg.legRoot.rotation.z = s < 0.82 ? stride * 0.65 : 0.55;
        rightLeg.legRoot.rotation.z = s < 0.82 ? -stride * 0.65 : -0.55;
        leftArm.shoulder.rotation.z = s < 0.82 ? -stride * 0.55 + 0.4 : 0.85;
        heldJavGroup.visible = t < 0.985;
      };
      applyJavPose(0);

      setReleaseHeight = (c: number) => {
        currentC = c;
        applyJavPose(currentWindup);
      };
      setWindup = applyJavPose;
      break;
    }

    case 'long_jump_runner': {
      const applyRunPose = (t: number) => {
        const s = THREE.MathUtils.smoothstep(t, 0, 1);
        hipGroup.position.x = THREE.MathUtils.lerp(-8.5, 0, s);
        const cycle = t * Math.PI * 7.5;
        const swing = Math.sin(cycle);
        const blendTakeoff = THREE.MathUtils.smoothstep(t, 0.8, 1);
        hipGroup.position.y = THREE.MathUtils.lerp(0.92 + Math.abs(swing) * 0.12, 0.96, blendTakeoff);
        torsoGroup.rotation.z = THREE.MathUtils.lerp(-0.22, -0.14, blendTakeoff);
        leftLeg.legRoot.rotation.z = THREE.MathUtils.lerp(swing * 0.78, 0.62, blendTakeoff);
        leftLeg.knee.rotation.z = THREE.MathUtils.lerp(
          Math.min(0, -Math.cos(cycle) * 0.85 - 0.25),
          -0.28,
          blendTakeoff,
        );
        rightLeg.legRoot.rotation.z = THREE.MathUtils.lerp(-swing * 0.78, -0.45, blendTakeoff);
        rightLeg.knee.rotation.z = THREE.MathUtils.lerp(
          Math.min(0, Math.cos(cycle) * 0.85 - 0.25),
          -0.22,
          blendTakeoff,
        );
        leftArm.shoulder.rotation.z = THREE.MathUtils.lerp(-swing * 0.85 + 0.15, 0.95, blendTakeoff);
        leftArm.elbow.rotation.z = THREE.MathUtils.lerp(1.1, 0.75, blendTakeoff);
        rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(swing * 0.85 + 0.15, -0.55, blendTakeoff);
        rightArm.elbow.rotation.z = THREE.MathUtils.lerp(1.1, 0.65, blendTakeoff);
      };
      applyRunPose(0);
      setWindup = applyRunPose;
      break;
    }

    case 'long_jump_flight': {
      const applyFlightPose = (p: number) => {
        const s = THREE.MathUtils.clamp(p, 0, 1);
        const hang = Math.sin(s * Math.PI);
        const land = THREE.MathUtils.smoothstep(s, 0.65, 1);
        hipGroup.position.set(0, THREE.MathUtils.lerp(0.96, 0.78, land), 0);
        torsoGroup.rotation.z = THREE.MathUtils.lerp(-0.14, 0.16, land) - hang * 0.12;
        leftLeg.legRoot.rotation.z = THREE.MathUtils.lerp(0.62, 0.86, land) + hang * 0.2;
        leftLeg.knee.rotation.z = THREE.MathUtils.lerp(-0.28, -0.78, land);
        rightLeg.legRoot.rotation.z = THREE.MathUtils.lerp(-0.45, 0.74, s);
        rightLeg.knee.rotation.z = THREE.MathUtils.lerp(-0.22, -0.7, land);
        leftArm.shoulder.rotation.z = THREE.MathUtils.lerp(0.95, 1.35, hang) * (1 - land * 0.35);
        leftArm.elbow.rotation.z = 0.55;
        rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(-0.55, 1.15, s);
        rightArm.elbow.rotation.z = 0.55;
      };
      applyFlightPose(0);
      setWindup = applyFlightPose;
      break;
    }

    case 'soccer_kick': {
      hipGroup.position.set(-0.45, 0.88, 0);
      torsoGroup.rotation.set(0.18, 0, -0.18);
      leftLeg.legRoot.rotation.set(0.1, 0, -0.15);
      rightLeg.legRoot.rotation.set(-0.1, 0, 0.85);
      rightLeg.knee.rotation.set(0, 0, -0.35);
      leftArm.shoulder.rotation.set(-0.5, 0, 0.7);
      rightArm.shoulder.rotation.set(0.4, 0, -0.55);

      setWindup = (t: number) => {
        const s = THREE.MathUtils.smoothstep(t, 0, 1);
        hipGroup.position.x = THREE.MathUtils.lerp(-1.45, -0.45, s);
        rightLeg.legRoot.rotation.z = THREE.MathUtils.lerp(-0.95, 0.85, s);
        rightLeg.knee.rotation.z = THREE.MathUtils.lerp(-0.9, -0.35, s);
        torsoGroup.rotation.z = THREE.MathUtils.lerp(0.12, -0.18, s);
      };
      break;
    }

    case 'football_kick': {
      hipGroup.position.set(-0.5, 0.88, 0);
      torsoGroup.rotation.set(0.12, 0, 0.14);
      leftLeg.legRoot.rotation.set(0, 0, -0.1);
      rightLeg.legRoot.rotation.set(0, 0, 1.05);
      rightLeg.knee.rotation.set(0, 0, -0.1);
      leftArm.shoulder.rotation.set(-0.6, 0, 0.8);
      rightArm.shoulder.rotation.set(0.5, 0, -0.6);

      setWindup = (t: number) => {
        const s = THREE.MathUtils.smoothstep(t, 0, 1);
        hipGroup.position.x = THREE.MathUtils.lerp(-1.5, -0.5, s);
        rightLeg.legRoot.rotation.z = THREE.MathUtils.lerp(-0.9, 1.05, s);
        rightLeg.knee.rotation.z = THREE.MathUtils.lerp(-0.8, -0.1, s);
      };
      break;
    }

    case 'golf_swing': {
      hipGroup.position.set(-0.15, 0.9, -0.65);
      torsoGroup.rotation.set(0.15, 0.45, -0.25);
      leftLeg.legRoot.rotation.set(0.15, 0, 0.1);
      rightLeg.legRoot.rotation.set(-0.15, 0, -0.12);
      leftArm.shoulder.rotation.set(0.6, 0, 1.9);
      rightArm.shoulder.rotation.set(0.4, 0, 1.7);

      const clubPivot = new THREE.Group();
      const shaft = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.012, 0.01, 1.25, 14)),
        track(new THREE.MeshPhysicalMaterial({ color: '#e2e8f0', metalness: 0.92, roughness: 0.15 })),
      );
      shaft.position.set(-0.2, 0.75, 0.25);
      shaft.rotation.set(0.4, 0, 0.8);
      const clubHead = new THREE.Mesh(
        track(new THREE.CapsuleGeometry(0.04, 0.09, 6, 12)),
        track(new THREE.MeshPhysicalMaterial({ color: '#1e293b', metalness: 0.85, roughness: 0.16, clearcoat: 0.9 })),
      );
      clubHead.rotation.z = Math.PI / 2;
      clubHead.position.set(-0.65, 1.15, 0.48);
      clubPivot.add(shaft, clubHead);
      torsoGroup.add(clubPivot);

      setWindup = (t: number) => {
        const s = THREE.MathUtils.smoothstep(t, 0, 1);
        torsoGroup.rotation.y = THREE.MathUtils.lerp(-1.1, 0.55, s);
        leftArm.shoulder.rotation.z = THREE.MathUtils.lerp(-0.9, 1.9, s);
        rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(-1.0, 1.7, s);
        clubPivot.rotation.z = THREE.MathUtils.lerp(-2.2, 0, s);
      };
      break;
    }

    case 'basketball_shot': {
      const heldBall = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.18, 36, 36)),
        track(new THREE.MeshPhysicalMaterial({ color: '#ea580c', roughness: 0.52, metalness: 0.04, clearcoat: 0.14 })),
      );
      heldBall.position.set(0.06, -0.34, -0.18);
      heldBall.castShadow = true;
      rightArm.elbow.add(heldBall);

      const applyShotPose = (t: number) => {
        currentWindup = t;
        const s = THREE.MathUtils.smoothstep(t, 0, 1);
        const releaseHipY = Math.max(0.84, currentC - 1.14);
        hipGroup.position.x = THREE.MathUtils.lerp(-0.46, -0.34, s);
        hipGroup.position.y = THREE.MathUtils.lerp(0.76, releaseHipY, s);
        torsoGroup.rotation.set(0, 0, THREE.MathUtils.lerp(0.08, -0.1, s));
        leftLeg.legRoot.rotation.set(0, 0, THREE.MathUtils.lerp(0.28, 0.08, s));
        leftLeg.knee.rotation.set(0, 0, THREE.MathUtils.lerp(-0.65, -0.12, s));
        rightLeg.legRoot.rotation.set(0, 0, THREE.MathUtils.lerp(-0.18, -0.05, s));
        rightLeg.knee.rotation.set(0, 0, THREE.MathUtils.lerp(-0.55, -0.1, s));
        rightArm.shoulder.rotation.set(0, 0, THREE.MathUtils.lerp(1.25, 2.55, s));
        rightArm.elbow.rotation.set(0, 0, THREE.MathUtils.lerp(1.15, 0.08, s));
        leftArm.shoulder.rotation.set(0.15, 0, THREE.MathUtils.lerp(1.15, 2.2, s));
        leftArm.elbow.rotation.set(0, 0, THREE.MathUtils.lerp(0.95, 0.2, s));
        heldBall.visible = t < 0.985;
      };
      applyShotPose(0);
      setReleaseHeight = (c: number) => {
        currentC = c;
        applyShotPose(currentWindup);
      };
      setWindup = applyShotPose;
      break;
    }

    case 'archery_draw': {
      hipGroup.position.set(-0.62, 0.92, 0);
      torsoGroup.rotation.set(0, -Math.PI / 2 + 0.15, 0);
      leftLeg.legRoot.rotation.set(0.18, 0, 0);
      rightLeg.legRoot.rotation.set(-0.18, 0, 0);
      leftArm.shoulder.rotation.set(0, 0, 1.55);
      rightArm.shoulder.rotation.set(0.2, 0, 1.45);
      rightArm.elbow.rotation.set(0, 0, 1.4);

      const bowGroup = new THREE.Group();
      bowGroup.position.set(0.35, 0.42, 0.35);
      const bowCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.08, -0.62, 0),
        new THREE.Vector3(0.06, -0.25, 0),
        new THREE.Vector3(0.12, 0, 0),
        new THREE.Vector3(0.06, 0.25, 0),
        new THREE.Vector3(-0.08, 0.62, 0),
      ]);
      const bowLimb = new THREE.Mesh(
        track(new THREE.TubeGeometry(bowCurve, 32, 0.022, 12, false)),
        track(new THREE.MeshPhysicalMaterial({ color: '#0ea5e9', roughness: 0.22, metalness: 0.58, clearcoat: 0.8 })),
      );
      const bowString = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.004, 0.004, 1.24, 8)),
        track(new THREE.MeshBasicMaterial({ color: '#f8fafc' })),
      );
      bowString.position.set(-0.08, 0, 0);

      const heldArrow = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.018, 0.018, 1.25, 16)),
        track(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3, metalness: 0.55 })),
      );
      heldArrow.rotation.z = Math.PI / 2;
      heldArrow.position.set(0.22, 0, 0);
      bowGroup.add(bowLimb, bowString, heldArrow);
      torsoGroup.add(bowGroup);

      const applyArchPose = (t: number) => {
        currentWindup = t;
        hipGroup.position.y = Math.max(0.55, currentC - 0.52);
        const s = THREE.MathUtils.smoothstep(t, 0, 1);
        rightArm.elbow.rotation.z = THREE.MathUtils.lerp(0.65, 1.48, Math.min(1, s * 1.15));
        heldArrow.position.x = THREE.MathUtils.lerp(0.26, 0.08, s);
        heldArrow.visible = t < 0.985;
      };
      applyArchPose(0);
      setReleaseHeight = (c: number) => {
        currentC = c;
        applyArchPose(currentWindup);
      };
      setWindup = applyArchPose;
      break;
    }

    case 'long_jump_judge': {
      hipGroup.position.set(0, 0.9, 0);
      torsoGroup.rotation.set(0, 0, 0);
      leftArm.shoulder.rotation.set(0, 0, 0.2);
      rightArm.shoulder.rotation.set(0.3, 0, 0.8);
      const flagPole = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.012, 0.012, 0.65, 10)),
        track(new THREE.MeshStandardMaterial({ color: '#f8fafc' })),
      );
      flagPole.position.set(0.12, -0.35, 0);
      const flagCloth = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.28, 0.2, 0.02)),
        track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 })),
      );
      flagCloth.position.set(0.24, -0.58, 0);
      rightArm.elbow.add(flagPole, flagCloth);
      break;
    }

    case 'diver_ready': {
      const applyDiverReadyPose = (t: number) => {
        currentWindup = t;
        const crouch = t < 0.4 ? Math.sin((t / 0.4) * Math.PI) : 0;
        const spring = THREE.MathUtils.smoothstep(t, 0.35, 1);
        hipGroup.position.set(
          THREE.MathUtils.lerp(-0.18, 0.05, spring),
          THREE.MathUtils.lerp(0.92, 0.78, crouch) + spring * 0.22,
          0,
        );
        torsoGroup.rotation.set(0, 0, THREE.MathUtils.lerp(-0.08, -0.48, spring) + crouch * 0.16);
        leftLeg.legRoot.rotation.set(0, 0, THREE.MathUtils.lerp(0.08, 0.45, crouch) - spring * 0.22);
        leftLeg.knee.rotation.set(0, 0, THREE.MathUtils.lerp(-0.12, -0.82, crouch) * (1 - spring));
        rightLeg.legRoot.rotation.set(0, 0, THREE.MathUtils.lerp(-0.04, 0.45, crouch) - spring * 0.22);
        rightLeg.knee.rotation.set(0, 0, THREE.MathUtils.lerp(-0.12, -0.82, crouch) * (1 - spring));
        leftArm.shoulder.rotation.set(0, 0, THREE.MathUtils.lerp(-0.35, 2.95, spring) - crouch * 0.45);
        leftArm.elbow.rotation.set(0, 0, THREE.MathUtils.lerp(0.25, 0.06, spring));
        rightArm.shoulder.rotation.set(0, 0, THREE.MathUtils.lerp(-0.35, 2.95, spring) - crouch * 0.45);
        rightArm.elbow.rotation.set(0, 0, THREE.MathUtils.lerp(0.25, 0.06, spring));
      };
      applyDiverReadyPose(0);
      setWindup = applyDiverReadyPose;
      break;
    }

    case 'goalkeeper_ready': {
      hipGroup.position.set(0, 0.84, 0);
      torsoGroup.rotation.set(0, 0, -0.14);
      leftLeg.legRoot.rotation.set(0.24, 0, 0.14);
      leftLeg.knee.rotation.set(0, 0, -0.32);
      rightLeg.legRoot.rotation.set(-0.24, 0, -0.14);
      rightLeg.knee.rotation.set(0, 0, -0.32);
      leftArm.shoulder.rotation.set(-0.45, 0, 0.85);
      leftArm.elbow.rotation.set(0, 0, 0.85);
      rightArm.shoulder.rotation.set(0.45, 0, 0.85);
      rightArm.elbow.rotation.set(0, 0, 0.85);
      break;
    }
  }

  setCelebrate = (active: boolean, phaseT = 0) => {
    if (!active) return;
    const bounce = Math.abs(Math.sin(phaseT * Math.PI * 3)) * 0.22;
    hipGroup.position.y = 0.92 + bounce;
    leftArm.shoulder.rotation.set(0.2, 0, 2.75);
    leftArm.elbow.rotation.set(0, 0, 0.2);
    rightArm.shoulder.rotation.set(-0.2, 0, 2.75);
    rightArm.elbow.rotation.set(0, 0, 0.2);
  };

  return { group, setReleaseHeight, setWindup, setCelebrate };
}

/**
 * Architectural stadium pavilion with stepped concrete tiers, cantilevered roof canopy,
 * and an InstancedMesh stylized crowd with natural apparel variety and subtle ambient motion.
 */
export function createBleacherSection(
  length: number,
  rows: number,
  track: <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(item: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const concreteMat = track(new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.85, metalness: 0.04 }));
  const treadMat = track(new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.65, metalness: 0.08 }));
  const steelMat = track(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.32, metalness: 0.72 }));

  for (let r = 0; r < rows; r++) {
    const step = new THREE.Mesh(track(new THREE.BoxGeometry(length, 0.52, 1.1)), concreteMat);
    step.position.set(0, r * 0.52 + 0.26, -r * 1.1);
    step.receiveShadow = true;
    step.castShadow = true;
    const tread = new THREE.Mesh(track(new THREE.BoxGeometry(length - 0.2, 0.07, 0.62)), treadMat);
    tread.position.set(0, r * 0.52 + 0.555, -r * 1.1);
    tread.receiveShadow = true;
    group.add(step, tread);
  }

  const topY = rows * 0.52;
  const backZ = -(rows - 1) * 1.1 - 0.55;
  const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(length, topY + 1.4, 0.28)), concreteMat);
  backWall.position.set(0, (topY + 1.4) / 2, backZ);
  backWall.castShadow = true;
  backWall.receiveShadow = true;

  const roof = new THREE.Mesh(track(new THREE.BoxGeometry(length + 0.6, 0.16, rows * 0.72 + 1.2)), steelMat);
  roof.position.set(0, topY + 1.65, backZ + (rows * 0.72) / 2);
  roof.rotation.x = 0.06;
  roof.castShadow = true;

  const accentStrip = new THREE.Mesh(
    track(new THREE.BoxGeometry(length - 0.4, 0.06, 0.08)),
    track(new THREE.MeshStandardMaterial({ color: '#e2e8f0', emissive: '#38bdf8', emissiveIntensity: 0.65 })),
  );
  accentStrip.position.set(0, topY + 1.42, backZ + rows * 0.68);
  group.add(backWall, roof, accentStrip);

  // Stylized InstancedMesh spectators (smooth LatheGeometry torso+shoulders + SphereGeometry head)
  const seats: Array<{ x: number; y: number; z: number; scale: number; phase: number }> = [];
  let seed = Math.round(length * 31 + rows * 17);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed & 0xffff) / 0xffff;
  };

  for (let r = 0; r < rows; r++) {
    const baseY = r * 0.52 + 0.59;
    const baseZ = -r * 1.1 + 0.04;
    for (let sx = -length / 2 + 0.8; sx <= length / 2 - 0.8; sx += 0.92) {
      if (rand() < 0.16) continue; // natural sparse empty seats
      seats.push({
        x: sx + (rand() - 0.5) * 0.18,
        y: baseY,
        z: baseZ + (rand() - 0.5) * 0.12,
        scale: 0.88 + rand() * 0.22,
        phase: rand() * Math.PI * 2,
      });
    }
  }

  if (seats.length > 0) {
    const torsoPts = [
      new THREE.Vector2(0.15, 0.0),
      new THREE.Vector2(0.19, 0.18),
      new THREE.Vector2(0.22, 0.42),
      new THREE.Vector2(0.17, 0.55),
      new THREE.Vector2(0.06, 0.58),
    ];
    const specTorsoGeo = track(new THREE.LatheGeometry(torsoPts, 14));
    specTorsoGeo.scale(1.08, 1.0, 0.78);
    const specTorsoMat = track(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7, metalness: 0.05 }));

    const specHeadGeo = track(new THREE.SphereGeometry(0.135, 14, 14));
    const specHeadMat = track(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65 }));

    const torsoInst = new THREE.InstancedMesh(specTorsoGeo, specTorsoMat, seats.length);
    const headInst = new THREE.InstancedMesh(specHeadGeo, specHeadMat, seats.length);
    torsoInst.castShadow = true;
    torsoInst.frustumCulled = false;
    headInst.frustumCulled = false;

    const shirtPalette = [0x0284c7, 0x0f172a, 0xf8fafc, 0xdc2626, 0xfacc15, 0x059669, 0x475569, 0x7c3aed, 0xf97316];
    const headPalette = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xf5d0a9, 0x1e293b];
    const tmpColor = new THREE.Color();

    seats.forEach((s, i) => {
      _crowdDummy.position.set(s.x, s.y, s.z);
      _crowdDummy.rotation.set(0, (rand() - 0.5) * 0.25, 0);
      _crowdDummy.scale.setScalar(s.scale);
      _crowdDummy.updateMatrix();
      torsoInst.setMatrixAt(i, _crowdDummy.matrix);

      _crowdDummy.position.set(s.x, s.y + 0.72 * s.scale, s.z);
      _crowdDummy.scale.setScalar(s.scale);
      _crowdDummy.updateMatrix();
      headInst.setMatrixAt(i, _crowdDummy.matrix);

      tmpColor.setHex(shirtPalette[Math.floor(rand() * shirtPalette.length)]);
      torsoInst.setColorAt(i, tmpColor);
      tmpColor.setHex(headPalette[Math.floor(rand() * headPalette.length)]);
      headInst.setColorAt(i, tmpColor);
    });
    torsoInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    if (torsoInst.instanceColor) torsoInst.instanceColor.needsUpdate = true;
    if (headInst.instanceColor) headInst.instanceColor.needsUpdate = true;
    group.add(torsoInst, headInst);

    group.userData.updateCrowd = (elapsedSec: number, celebrating: boolean) => {
      const amp = celebrating ? 0.24 : 0.032;
      const freq = celebrating ? 7.8 : 1.5;
      for (let i = 0; i < seats.length; i++) {
        const s = seats[i];
        const wave = celebrating
          ? Math.abs(Math.sin(elapsedSec * freq + s.phase)) * amp
          : Math.sin(elapsedSec * freq + s.phase) * amp;
        const sway = Math.cos(elapsedSec * 1.1 + s.phase) * 0.04;

        _crowdDummy.position.set(s.x, s.y + wave, s.z);
        _crowdDummy.rotation.set(0, 0, sway);
        _crowdDummy.scale.setScalar(s.scale);
        _crowdDummy.updateMatrix();
        torsoInst.setMatrixAt(i, _crowdDummy.matrix);

        _crowdDummy.position.set(s.x - sway * 0.35, s.y + wave + 0.72 * s.scale, s.z);
        _crowdDummy.rotation.set(0, 0, sway * 0.5);
        _crowdDummy.scale.setScalar(s.scale);
        _crowdDummy.updateMatrix();
        headInst.setMatrixAt(i, _crowdDummy.matrix);
      }
      torsoInst.instanceMatrix.needsUpdate = true;
      headInst.instanceMatrix.needsUpdate = true;
    };
  }

  return group;
}

/**
 * Stadium floodlight tower with HDR-emissive LED panels for subtle UnrealBloomPass glow.
 */
export function createFloodlightTower(
  height: number,
  track: <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(item: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const steelMat = track(new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.82, roughness: 0.28 }));
  const lampHeadMat = track(new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.55, roughness: 0.38 }));
  const bulbMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#fef3c7',
      emissiveIntensity: 1.55,
      roughness: 0.2,
    }),
  );

  const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.3, height, 16)), steelMat);
  pole.position.y = height / 2;
  const rack = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 1.3, 0.32)), lampHeadMat);
  rack.position.set(0, height + 0.4, 0);
  const face = new THREE.Mesh(track(new THREE.PlaneGeometry(2.9, 1.05)), bulbMat);
  face.position.set(0, height + 0.4, 0.17);
  group.add(pole, rack, face);
  return group;
}

/**
 * Organic multi-lobe botanical trees with tapered trunks and smooth foliage volumes.
 */
export function createTreeCluster(
  positions: Array<[number, number, number]>,
  track: <T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(item: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.88 }));
  const foliageMatA = track(new THREE.MeshStandardMaterial({ color: '#2d6a4f', roughness: 0.86 }));
  const foliageMatB = track(new THREE.MeshStandardMaterial({ color: '#40916c', roughness: 0.84 }));

  positions.forEach(([x, z, scale], i) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(x, 0, z);
    tGroup.scale.setScalar(scale);

    const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.22, 2.1, 14)), trunkMat);
    trunk.position.y = 1.05;
    trunk.castShadow = true;
    const crownA = new THREE.Mesh(
      track(new THREE.IcosahedronGeometry(1.32, 2)),
      i % 2 === 0 ? foliageMatA : foliageMatB,
    );
    crownA.position.y = 2.9;
    crownA.scale.set(1.1, 0.9, 1.08);
    crownA.castShadow = true;
    const crownB = new THREE.Mesh(track(new THREE.IcosahedronGeometry(0.9, 2)), foliageMatB);
    crownB.position.set(0.45, 3.65, -0.2);
    crownB.castShadow = true;
    const crownC = new THREE.Mesh(track(new THREE.IcosahedronGeometry(0.75, 2)), foliageMatA);
    crownC.position.set(-0.48, 3.35, 0.28);
    tGroup.add(trunk, crownA, crownB, crownC);
    group.add(tGroup);
  });
  return group;
}

export function createAthleticsSectorTexture(
  maxAnisotropy: number,
  maxDistanceMeters: number,
  arcDistances: number[],
  sectorHalfAngleDeg = 17.46,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const stripes = 14;
  const sw = canvas.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#27703b' : '#318648';
    ctx.fillRect(i * sw, 0, sw, canvas.height);
  }

  let seed = 101;
  for (let i = 0; i < 9000; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    ctx.fillStyle = (seed & 1) === 0 ? 'rgba(187, 247, 208, 0.05)' : 'rgba(10, 40, 18, 0.07)';
    ctx.fillRect(seed % 1024, (seed >>> 10) % 512, 2, 3);
  }

  const ox = 85;
  const oy = 256;
  const pxPerMeter = (canvas.width - 130) / maxDistanceMeters;
  const rad = (sectorHalfAngleDeg * Math.PI) / 180;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ox, oy);
  ctx.arc(ox, oy, maxDistanceMeters * pxPerMeter, -rad, rad);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(ox, oy);
  ctx.lineTo(ox + Math.cos(-rad) * maxDistanceMeters * pxPerMeter, oy + Math.sin(-rad) * maxDistanceMeters * pxPerMeter);
  ctx.moveTo(ox, oy);
  ctx.lineTo(ox + Math.cos(rad) * maxDistanceMeters * pxPerMeter, oy + Math.sin(rad) * maxDistanceMeters * pxPerMeter);
  ctx.stroke();

  ctx.font = 'bold 20px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const dist of arcDistances) {
    const r = dist * pxPerMeter;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ox, oy, r, -rad, rad);
    ctx.stroke();

    const lx = ox + r * Math.cos(rad * 0.72);
    const ly = oy + r * Math.sin(rad * 0.72);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.fillRect(lx - 26, ly - 13, 52, 26);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${dist}m`, lx, ly);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy || 1);
  tex.needsUpdate = true;
  return tex;
}

export function createGridironTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const bands = 10;
  const bw = canvas.width / bands;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i === 9 ? '#1e3a8a' : i % 2 === 0 ? '#167638' : '#1b8a42';
    ctx.fillRect(i * bw, 0, bw, canvas.height);
  }

  let seed = 202;
  for (let i = 0; i < 9000; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    ctx.fillStyle = (seed & 1) === 0 ? 'rgba(187, 247, 208, 0.05)' : 'rgba(5, 35, 15, 0.07)';
    ctx.fillRect(seed % 1024, (seed >>> 10) % 512, 2, 3);
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 16, canvas.width - 16, canvas.height - 32);

  for (let i = 1; i < bands; i++) {
    const x = i * bw;
    ctx.beginPath();
    ctx.moveTo(x, 16);
    ctx.lineTo(x, canvas.height - 16);
    ctx.stroke();
  }

  ctx.lineWidth = 3;
  for (let x = 20; x < canvas.width - bw; x += bw / 5) {
    ctx.beginPath();
    ctx.moveTo(x, 180);
    ctx.lineTo(x, 194);
    ctx.moveTo(x, 318);
    ctx.lineTo(x, 332);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.font = 'bold 28px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  const labels = ['10', '20', '30', '40', '50', '40', '30', '20', '10'];
  labels.forEach((lbl, i) => {
    const x = (i + 1) * bw;
    if (i < 8) {
      ctx.fillText(lbl, x, 435);
      ctx.fillText(lbl, x, 95);
    }
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy || 1);
  tex.needsUpdate = true;
  return tex;
}

export function createSoccerPitchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const stripes = 12;
  const sw = canvas.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#27743d' : '#318749';
    ctx.fillRect(i * sw, 0, sw, canvas.height);
  }

  let seed = 303;
  for (let i = 0; i < 10000; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    ctx.fillStyle = (seed & 1) === 0 ? 'rgba(187, 247, 208, 0.05)' : 'rgba(10, 40, 18, 0.07)';
    ctx.fillRect(seed % 1024, (seed >>> 10) % 512, 2, 3);
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 24, canvas.width - 36, canvas.height - 48);
  ctx.strokeRect(canvas.width - 250, 96, 232, 320);
  ctx.strokeRect(canvas.width - 105, 168, 87, 176);
  ctx.beginPath();
  ctx.arc(canvas.width - 185, 256, 95, Math.PI * 0.65, Math.PI * 1.35);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(170, 256, 6, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy || 1);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Staggered maple hardwood basketball court texture with realistic wood grain and satin markings.
 */
export function createBasketballCourtTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d49456';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Staggered maple wood planks with natural amber/oak color variation & fine grain lines
  const plankH = 16;
  const plankW = 160;
  let seed = 555;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed & 0xffff) / 0xffff;
  };

  for (let row = 0; row < canvas.height / plankH; row++) {
    const y = row * plankH;
    const offset = ((row * 73) % plankW) - plankW;
    for (let x = offset; x < canvas.width; x += plankW) {
      const shade = Math.round((rand() - 0.5) * 26);
      const r = Math.min(245, Math.max(175, 214 + shade));
      const g = Math.min(190, Math.max(120, 152 + Math.round(shade * 0.78)));
      const b = Math.min(125, Math.max(60, 90 + Math.round(shade * 0.55)));
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(x, y, plankW - 1, plankH - 1);

      // Fine organic wood grain streaks inside each plank
      ctx.strokeStyle = 'rgba(110, 58, 20, 0.14)';
      ctx.lineWidth = 1;
      for (let k = 0; k < 2; k++) {
        const gy = y + 4 + k * 6 + (rand() - 0.5) * 2;
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.bezierCurveTo(x + 50, gy + 2, x + 110, gy - 2, x + plankW - 2, gy);
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(92, 48, 16, 0.22)';
    ctx.fillRect(0, y + plankH - 1, canvas.width, 1);
  }

  // Painted blue key & border
  ctx.fillStyle = '#0369a1';
  ctx.fillRect(670, 170, 270, 172);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.strokeRect(40, 28, canvas.width - 80, canvas.height - 56);
  ctx.strokeRect(670, 170, 270, 172);

  ctx.beginPath();
  ctx.arc(670, 256, 86, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(840, 256, 330, Math.PI * 0.56, Math.PI * 1.44);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy || 1);
  tex.needsUpdate = true;
  return tex;
}
