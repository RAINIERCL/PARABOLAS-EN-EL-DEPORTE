import * as THREE from 'three';
import type { ScenarioId } from '../types/quadratic';
import {
  createBasketballBumpTexture,
  createBasketballTexture,
  createCarbonFiberBumpTexture,
  createFootballTexture,
  createGolfDimpleBumpTexture,
  createGrainBumpTexture,
  createSoccerBallBumpTexture,
  createSoccerBallTexture,
} from './proceduralTextures';
import { createAthleteRig } from './venueProps';

export interface SportsObjectRig {
  group: THREE.Group;
  orientWithSlope: boolean;
  spinAxis: 'z' | 'none';
  spinWheels?: (deltaRadians: number) => void;
  setFlightPhase?: (progress: number) => void;
  setCelebrate?: (celebrating: boolean) => void;
}

export function createSportsObject(scenarioId: ScenarioId, maxAnisotropy: number): SportsObjectRig {
  const group = new THREE.Group();
  const grainBump = createGrainBumpTexture(maxAnisotropy, 2, 2);

  switch (scenarioId) {
    case 'soccer_freekick': {
      const ballMat = new THREE.MeshPhysicalMaterial({
        map: createSoccerBallTexture(maxAnisotropy),
        bumpMap: createSoccerBallBumpTexture(maxAnisotropy),
        bumpScale: 0.016,
        roughness: 0.32,
        metalness: 0.04,
        clearcoat: 0.42,
        clearcoatRoughness: 0.18,
      });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 64, 64), ballMat);
      ball.castShadow = true;

      const valve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.012, 24),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.4 }),
      );
      valve.position.y = 0.236;
      group.add(ball, valve);
      return { group, orientWithSlope: false, spinAxis: 'z' };
    }

    case 'long_jump': {
      const rig = createAthleteRig(
        {
          pose: 'long_jump_flight',
          jerseyColor: '#0284c7',
          shortsColor: '#0f172a',
          accentColor: '#facc15',
        },
        (item) => item,
      );
      group.add(rig.group);
      return {
        group,
        orientWithSlope: false,
        spinAxis: 'none',
        setFlightPhase: (progress: number) => {
          rig.setWindup?.(progress);
        },
        setCelebrate: (celebrating: boolean) => {
          if (celebrating) rig.setCelebrate?.(true, 0.25);
        },
      };
    }

    case 'golf_drive': {
      const dimpleBump = createGolfDimpleBumpTexture(maxAnisotropy);
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 64, 64),
        new THREE.MeshPhysicalMaterial({
          color: '#ffffff',
          bumpMap: dimpleBump,
          bumpScale: 0.024,
          roughness: 0.16,
          metalness: 0.04,
          clearcoat: 0.95,
          clearcoatRoughness: 0.08,
        }),
      );
      const alignBand = new THREE.Mesh(
        new THREE.TorusGeometry(0.221, 0.009, 16, 64),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.25 }),
      );
      ball.castShadow = true;
      group.add(ball, alignBand);
      return { group, orientWithSlope: false, spinAxis: 'z' };
    }

    case 'motocross_fmx': {
      const frameMat = new THREE.MeshPhysicalMaterial({
        color: '#dc2626',
        roughness: 0.2,
        metalness: 0.42,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      });
      const alloyMat = new THREE.MeshPhysicalMaterial({
        color: '#e2e8f0',
        roughness: 0.14,
        metalness: 0.94,
        anisotropy: 0.7,
        clearcoat: 0.65,
      });
      const forkGoldMat = new THREE.MeshPhysicalMaterial({
        color: '#f59e0b',
        roughness: 0.18,
        metalness: 0.88,
        clearcoat: 0.7,
      });
      const tireMat = new THREE.MeshStandardMaterial({
        color: '#18181b',
        bumpMap: grainBump,
        bumpScale: 0.03,
        roughness: 0.88,
      });
      const seatMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.75 });
      const riderMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.45, metalness: 0.12 });
      const helmetMat = new THREE.MeshPhysicalMaterial({
        color: '#facc15',
        roughness: 0.15,
        metalness: 0.25,
        clearcoat: 1.0,
      });

      const rearWheelGroup = new THREE.Group();
      rearWheelGroup.position.set(-0.62, 0.0, 0);
      const frontWheelGroup = new THREE.Group();
      frontWheelGroup.position.set(0.64, 0.0, 0);

      const buildWheel = (target: THREE.Group) => {
        const tire = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.095, 20, 64), tireMat);
        tire.castShadow = true;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.024, 14, 48), alloyMat);
        const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.02, 32), alloyMat);
        rotor.rotation.x = Math.PI / 2;
        rotor.position.z = 0.05;
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 24), alloyMat);
        hub.rotation.x = Math.PI / 2;
        target.add(tire, rim, rotor, hub);
        for (let s = 0; s < 6; s++) {
          const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.46, 8), alloyMat);
          spoke.rotation.z = (s * Math.PI) / 6;
          target.add(spoke);
        }
      };
      buildWheel(rearWheelGroup);
      buildWheel(frontWheelGroup);

      // Sculpted aerodynamic fairing & tank using beveled ExtrudeGeometry
      const shroudShape = new THREE.Shape();
      shroudShape.moveTo(-0.68, 0.28);
      shroudShape.quadraticCurveTo(-0.42, 0.45, -0.05, 0.38);
      shroudShape.quadraticCurveTo(0.22, 0.52, 0.46, 0.46);
      shroudShape.lineTo(0.56, 0.36);
      shroudShape.lineTo(0.34, 0.18);
      shroudShape.lineTo(-0.48, 0.18);
      shroudShape.closePath();
      const shroudGeo = new THREE.ExtrudeGeometry(shroudShape, {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 4,
      });
      shroudGeo.translate(0, 0, -0.11);
      const fairing = new THREE.Mesh(shroudGeo, frameMat);

      const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.46, 8, 16), seatMat);
      seat.rotation.z = Math.PI / 2 - 0.08;
      seat.position.set(-0.18, 0.46, 0);

      const swingarm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.18), alloyMat);
      swingarm.position.set(-0.32, 0.1, 0);
      swingarm.rotation.z = -0.12;

      const engineBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.24, 16), alloyMat);
      engineBlock.position.set(-0.02, 0.22, 0);

      for (const zSide of [-0.09, 0.09]) {
        const forkLower = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.025, 0.46, 16), alloyMat);
        forkLower.rotation.z = 0.38;
        forkLower.position.set(0.54, 0.22, zSide);
        const forkUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.38, 16), forkGoldMat);
        forkUpper.rotation.z = 0.38;
        forkUpper.position.set(0.39, 0.52, zSide);
        forkLower.castShadow = true;
        forkUpper.castShadow = true;
        group.add(forkLower, forkUpper);
      }

      const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.18), frameMat);
      frontFender.position.set(0.56, 0.48, 0);
      frontFender.rotation.z = -0.22;

      const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.58, 14), alloyMat);
      handlebar.rotation.x = Math.PI / 2;
      handlebar.position.set(0.34, 0.7, 0);

      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.034, 0.58, 16), alloyMat);
      exhaust.rotation.z = Math.PI / 2 - 0.15;
      exhaust.position.set(-0.48, 0.28, 0.14);

      const headlight = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 18, 18),
        new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fef08a', emissiveIntensity: 1.8 }),
      );
      headlight.position.set(0.52, 0.56, 0);

      // Smooth rider figure gripping bars
      const riderTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.34, 10, 20), riderMat);
      riderTorso.rotation.z = -0.4;
      riderTorso.position.set(-0.08, 0.7, 0);
      const riderLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.34, 8, 14), seatMat);
      riderLeg.rotation.z = 0.55;
      riderLeg.position.set(-0.06, 0.38, 0.14);
      const riderLegL = riderLeg.clone();
      riderLegL.position.z = -0.14;
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.145, 28, 28), helmetMat);
      helmet.position.set(0.08, 0.99, 0);
      const visor = new THREE.Mesh(
        new THREE.SphereGeometry(0.125, 20, 14, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.35, Math.PI * 0.24),
        new THREE.MeshPhysicalMaterial({ color: '#0f172a', roughness: 0.05, metalness: 0.6, clearcoat: 1.0 }),
      );
      visor.position.set(0.11, 0.99, 0);
      visor.rotation.y = Math.PI / 2;

      const victoryArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.32, 8, 14), riderMat);
      victoryArm.position.set(0.04, 1.04, 0.16);
      victoryArm.rotation.z = 0.35;
      victoryArm.visible = false;

      [
        fairing,
        seat,
        swingarm,
        engineBlock,
        frontFender,
        handlebar,
        exhaust,
        headlight,
        riderTorso,
        riderLeg,
        riderLegL,
        helmet,
        visor,
        victoryArm,
      ].forEach((m) => {
        m.castShadow = true;
        group.add(m);
      });
      group.add(rearWheelGroup, frontWheelGroup);

      return {
        group,
        orientWithSlope: true,
        spinAxis: 'none',
        spinWheels: (deltaRadians: number) => {
          rearWheelGroup.rotation.z -= deltaRadians;
          frontWheelGroup.rotation.z -= deltaRadians;
        },
        setCelebrate: (celebrating: boolean) => {
          victoryArm.visible = celebrating;
        },
      };
    }

    case 'american_football': {
      const leatherMat = new THREE.MeshPhysicalMaterial({
        map: createFootballTexture(maxAnisotropy),
        bumpMap: grainBump,
        bumpScale: 0.022,
        roughness: 0.48,
        metalness: 0.06,
        clearcoat: 0.16,
      });
      const laceMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.38 });
      const bodyGeo = new THREE.SphereGeometry(0.22, 64, 48);
      bodyGeo.scale(1.65, 1.0, 1.0);
      const body = new THREE.Mesh(bodyGeo, leatherMat);
      body.castShadow = true;

      // Raised longitudinal spine & 7 cross-laces
      const laceSpine = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.18, 6, 12), laceMat);
      laceSpine.rotation.z = Math.PI / 2;
      laceSpine.position.y = 0.215;
      group.add(body, laceSpine);
      for (let i = -3; i <= 3; i++) {
        const crossLace = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.044, 6, 10), laceMat);
        crossLace.rotation.x = Math.PI / 2;
        crossLace.position.set(i * 0.026, 0.218, 0);
        group.add(crossLace);
      }

      return { group, orientWithSlope: true, spinAxis: 'none' };
    }

    case 'shot_put': {
      const ironMat = new THREE.MeshPhysicalMaterial({
        color: '#475569',
        bumpMap: grainBump,
        bumpScale: 0.008,
        roughness: 0.18,
        metalness: 0.94,
        anisotropy: 0.75,
        clearcoat: 0.55,
        clearcoatRoughness: 0.15,
      });
      const ringMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.65,
      });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.2, 64, 64), ironMat);
      sphere.castShadow = true;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.201, 0.011, 14, 64), ringMat);
      group.add(sphere, ring);
      return { group, orientWithSlope: false, spinAxis: 'none' };
    }

    case 'javelin_throw': {
      const carbonBump = createCarbonFiberBumpTexture(maxAnisotropy);
      const shaftMat = new THREE.MeshPhysicalMaterial({
        color: '#f1f5f9',
        bumpMap: carbonBump,
        bumpScale: 0.006,
        emissive: '#0284c7',
        emissiveIntensity: 0.2,
        roughness: 0.18,
        metalness: 0.78,
        anisotropy: 0.8,
        clearcoat: 0.75,
      });
      const tipMat = new THREE.MeshPhysicalMaterial({
        color: '#fbbf24',
        roughness: 0.12,
        metalness: 0.95,
        anisotropy: 0.85,
        clearcoat: 0.6,
      });
      const gripMat = new THREE.MeshStandardMaterial({
        color: '#dc2626',
        bumpMap: grainBump,
        bumpScale: 0.028,
        roughness: 0.72,
      });

      // Aerodynamic LatheGeometry profile along Y, then rotated along X
      const points = [
        new THREE.Vector2(0.008, -1.72),
        new THREE.Vector2(0.042, -1.1),
        new THREE.Vector2(0.06, -0.18),
        new THREE.Vector2(0.062, 0.24),
        new THREE.Vector2(0.056, 1.38),
        new THREE.Vector2(0.002, 1.92),
      ];
      const bodyGeo = new THREE.LatheGeometry(points, 48);
      bodyGeo.rotateZ(-Math.PI / 2);
      const body = new THREE.Mesh(bodyGeo, shaftMat);
      body.castShadow = true;

      const tipGeo = new THREE.ConeGeometry(0.058, 0.56, 48);
      tipGeo.rotateZ(-Math.PI / 2);
      const tip = new THREE.Mesh(tipGeo, tipMat);
      tip.position.x = 1.66;
      tip.castShadow = true;

      const gripGeo = new THREE.CylinderGeometry(0.066, 0.066, 0.48, 48);
      gripGeo.rotateZ(-Math.PI / 2);
      const grip = new THREE.Mesh(gripGeo, gripMat);
      grip.castShadow = true;

      group.add(body, tip, grip);
      return { group, orientWithSlope: true, spinAxis: 'none' };
    }

    case 'basketball_3pt': {
      const mat = new THREE.MeshPhysicalMaterial({
        map: createBasketballTexture(maxAnisotropy),
        bumpMap: createBasketballBumpTexture(maxAnisotropy),
        bumpScale: 0.024,
        roughness: 0.54,
        metalness: 0.04,
        clearcoat: 0.14,
        clearcoatRoughness: 0.42,
      });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.18, 64, 64), mat);
      ball.castShadow = true;
      group.add(ball);
      return { group, orientWithSlope: false, spinAxis: 'z' };
    }

    case 'platform_dive': {
      // Streamlined anatomical diver sculpted with LatheGeometry torso + smooth limbs + goggles
      const suitMat = new THREE.MeshPhysicalMaterial({
        color: '#f97316',
        emissive: '#ea580c',
        emissiveIntensity: 0.18,
        roughness: 0.28,
        metalness: 0.12,
        clearcoat: 0.45,
      });
      const skinMat = new THREE.MeshStandardMaterial({ color: '#eab676', roughness: 0.58 });
      const capMat = new THREE.MeshPhysicalMaterial({ color: '#facc15', roughness: 0.18, clearcoat: 0.85 });
      const goggleMat = new THREE.MeshPhysicalMaterial({ color: '#0284c7', roughness: 0.08, metalness: 0.7, clearcoat: 1.0 });

      const torsoPts = [
        new THREE.Vector2(0.08, -0.42),
        new THREE.Vector2(0.14, -0.2),
        new THREE.Vector2(0.19, 0.05),
        new THREE.Vector2(0.22, 0.28),
        new THREE.Vector2(0.17, 0.44),
        new THREE.Vector2(0.07, 0.48),
      ];
      const torsoGeo = new THREE.LatheGeometry(torsoPts, 32);
      torsoGeo.rotateZ(-Math.PI / 2);
      const torso = new THREE.Mesh(torsoGeo, suitMat);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 32, 32), capMat);
      head.position.set(0.56, 0.04, 0);
      const goggles = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 12, 24), goggleMat);
      goggles.rotation.y = Math.PI / 2;
      goggles.position.set(0.67, 0.06, 0);

      for (const zSide of [-0.14, 0.14]) {
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.62, 10, 20), skinMat);
        arm.rotation.z = Math.PI / 2 - 0.04;
        arm.position.set(0.88, 0.06, zSide * 0.72);
        arm.castShadow = true;
        group.add(arm);

        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.82, 10, 20), skinMat);
        leg.rotation.z = Math.PI / 2 + 0.08;
        leg.position.set(-0.76, -0.05, zSide * 0.65);
        leg.castShadow = true;
        group.add(leg);
      }

      [torso, head, goggles].forEach((m) => {
        m.castShadow = true;
        group.add(m);
      });
      return { group, orientWithSlope: true, spinAxis: 'none' };
    }

    case 'archery': {
      const carbonBump = createCarbonFiberBumpTexture(maxAnisotropy);
      const shaftMat = new THREE.MeshPhysicalMaterial({
        color: '#1e293b',
        bumpMap: carbonBump,
        bumpScale: 0.008,
        roughness: 0.25,
        metalness: 0.55,
        clearcoat: 0.5,
      });
      const tipMat = new THREE.MeshPhysicalMaterial({
        color: '#e2e8f0',
        roughness: 0.12,
        metalness: 0.95,
        anisotropy: 0.8,
        clearcoat: 0.6,
      });
      const fletchMat = new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#dc2626',
        emissiveIntensity: 0.25,
        roughness: 0.5,
        side: THREE.DoubleSide,
      });

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.38, 32), shaftMat);
      shaft.rotation.z = -Math.PI / 2;

      const tipGeo = new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.024, 0),
          new THREE.Vector2(0.054, 0.03),
          new THREE.Vector2(0.026, 0.14),
          new THREE.Vector2(0.002, 0.22),
        ],
        32,
      );
      tipGeo.rotateZ(-Math.PI / 2);
      const tip = new THREE.Mesh(tipGeo, tipMat);
      tip.position.x = 0.68;

      const nock = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.08, 24), fletchMat);
      nock.rotation.z = -Math.PI / 2;
      nock.position.x = -0.7;

      group.add(shaft, tip, nock);
      for (let i = 0; i < 3; i++) {
        const vane = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.095), fletchMat);
        vane.position.set(-0.52, 0, 0);
        vane.rotation.x = (i * Math.PI * 2) / 3;
        group.add(vane);
      }
      group.traverse((c) => {
        if (c instanceof THREE.Mesh) c.castShadow = true;
      });
      return { group, orientWithSlope: true, spinAxis: 'none' };
    }
  }
}
