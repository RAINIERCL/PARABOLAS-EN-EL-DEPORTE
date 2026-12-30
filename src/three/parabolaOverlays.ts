import * as THREE from 'three';
import { evaluateSlope, evaluateY, fmt2 } from '../math/quadraticMath';
import type { AnalysisToggles, QuadraticAnalysis } from '../types/quadratic';
import { createTextSprite } from './proceduralTextures';

export interface OverlayUpdateInput {
  analysis: QuadraticAnalysis;
  toggles: AnalysisToggles;
  showCartesianPlane: boolean;
  showSecondPoints?: boolean;
  isDark: boolean;
  trailProgressX: number; // current math x reached by animated object
  explorerX: number; // current math x for explorer probe
  orthoZoom?: number;
  worldScale?: { x: number; y: number };
  bounds: { xMin: number; xMax: number; yMin: number; yMax: number; gridStep: number };
}

interface LabelBox {
  x: number;
  y: number;
  hw: number;
  hh: number;
}

function disposeObject(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.Line || child instanceof THREE.LineSegments) {
      child.geometry?.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material?.dispose();
      }
    } else if (child instanceof THREE.Sprite) {
      child.material.map?.dispose();
      child.material.dispose();
    }
  });
}

function disposeGroupChildren(group: THREE.Group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    disposeObject(child);
  }
}

function boxesOverlap(a: LabelBox, b: LabelBox, pad: number): boolean {
  return (
    Math.abs(a.x - b.x) < a.hw + b.hw + pad &&
    Math.abs(a.y - b.y) < a.hh + b.hh + pad
  );
}

function placeLabelSafely(
  sprite: THREE.Sprite,
  desiredX: number,
  desiredY: number,
  z: number,
  placed: LabelBox[],
  spriteScale: number,
  minYClamp: number,
) {
  const hw = sprite.scale.x * 0.5;
  const hh = sprite.scale.y * 0.5;
  const pad = 0.14 * spriteScale;
  const stepY = Math.max(0.55 * spriteScale, hh * 2.15);

  const candidates: Array<[number, number]> = [
    [desiredX, desiredY],
    [desiredX, desiredY + stepY],
    [desiredX, Math.max(minYClamp, desiredY - stepY)],
    [desiredX, desiredY + stepY * 2],
    [desiredX + hw * 1.45, desiredY],
    [desiredX - hw * 1.45, desiredY],
    [desiredX + hw * 1.45, desiredY + stepY],
    [desiredX - hw * 1.45, desiredY + stepY],
  ];

  let chosenX = desiredX;
  let chosenY = Math.max(minYClamp, desiredY);

  for (const [cx, cy] of candidates) {
    const safeY = Math.max(minYClamp, cy);
    const box: LabelBox = { x: cx, y: safeY, hw, hh };
    if (!placed.some((p) => boxesOverlap(box, p, pad))) {
      chosenX = cx;
      chosenY = safeY;
      break;
    }
  }

  placed.push({ x: chosenX, y: chosenY, hw, hh });
  sprite.position.set(chosenX, chosenY, z);
}

export class ParabolaOverlays {
  public readonly root = new THREE.Group();
  public readonly gridGroup = new THREE.Group();
  public readonly curveGroup = new THREE.Group();
  public readonly markersGroup = new THREE.Group();
  public readonly explorerGroup = new THREE.Group();
  public readonly tangentGroup = new THREE.Group();
  public hitCurveMesh: THREE.Mesh | null = null;

  private lastTangentKey = '';
  private dxArrow: THREE.ArrowHelper | null = null;
  private dyArrow: THREE.ArrowHelper | null = null;
  private resArrow: THREE.ArrowHelper | null = null;
  private tangentLabel: THREE.Sprite | null = null;
  private lastSlopeText = '';
  private placedBoxes: LabelBox[] = [];

  constructor() {
    this.root.add(
      this.gridGroup,
      this.curveGroup,
      this.markersGroup,
      this.explorerGroup,
      this.tangentGroup,
    );
  }

  public update(input: OverlayUpdateInput) {
    const {
      analysis,
      toggles,
      showCartesianPlane,
      showSecondPoints = false,
      isDark,
      trailProgressX,
      explorerX,
      orthoZoom = 1,
      worldScale = { x: 1, y: 1 },
      bounds,
    } = input;
    const { a, b, c, h, k, x1, xStart, xEnd } = analysis;
    const sx = worldScale.x;
    const sy = worldScale.y;

    const minX = Math.min(bounds.xMin, x1 !== null ? Math.floor(x1) - 1 : -1);
    const maxX = Math.max(bounds.xMax, Math.ceil(xEnd) + 1);
    const minY = Math.min(bounds.yMin, c < 0 ? Math.floor(c) - 1 : 0);
    const maxY = Math.max(bounds.yMax, Math.ceil(k) + 2);

    const minWX = minX * sx;
    const maxWX = maxX * sx;
    const minWY = minY * sy;
    const maxWY = maxY * sy;

    const mathSpanX = maxX - minX;
    const mathSpanY = maxY - minY;

    const worldSpan = Math.max(maxWX - minWX, maxWY - minWY);
    const zoomComp = showCartesianPlane && orthoZoom > 1 ? 1 / Math.pow(orthoZoom, 0.72) : 1;
    const spriteScale = Math.max(0.82, Math.min(2.2, worldSpan / 15)) * zoomComp;
    const tickScale = spriteScale * 0.56;
    const tubeRadius = Math.max(0.036, Math.min(0.13, worldSpan / 260));
    const pinScale = Math.max(0.62, Math.min(1.85, worldSpan / 17)) * zoomComp;

    // Guarantee generous world-meter separation based on actual sprite height (0.48 * scale)
    const candidateSteps = [1, 2, 3, 4, 5, 10, 15, 20, 25];
    const spriteH = 0.48 * tickScale;
    const minWorldGapX = Math.max(0.85, spriteH * 2.35);
    const minWorldGapY = Math.max(0.55, spriteH * 1.48);
    const stepX =
      candidateSteps.find((s) => s * sx >= minWorldGapX && mathSpanX / s <= 12) ??
      Math.max(1, Math.ceil(minWorldGapX / Math.max(0.05, sx)));
    const stepY =
      candidateSteps.find((s) => s * sy >= minWorldGapY && mathSpanY / s <= 10) ??
      Math.max(1, Math.ceil(minWorldGapY / Math.max(0.05, sy)));

    // 1. Cartesian Plane Grid (drawn at world coordinates, labeled in exact math units)
    disposeGroupChildren(this.gridGroup);
    if (showCartesianPlane) {
      const zPlane = -0.06;
      const minorColor = isDark ? 0x334155 : 0xcbd5e1;
      const majorColor = isDark ? 0x64748b : 0x64748b;
      const axisColor = isDark ? 0x38bdf8 : 0x0f172a;
      const bgAlpha = isDark ? 0.72 : 0.78;
      const bgColor = isDark ? 0x0f172a : 0xf8fafc;

      const backdrop = new THREE.Mesh(
        new THREE.PlaneGeometry(maxWX - minWX + 2 * sx, maxWY - minWY + 2 * Math.max(1, sy)),
        new THREE.MeshBasicMaterial({
          color: bgColor,
          transparent: true,
          opacity: bgAlpha,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      backdrop.position.set((minWX + maxWX) / 2, (minWY + maxWY) / 2, zPlane - 0.04);
      backdrop.renderOrder = 1;
      this.gridGroup.add(backdrop);

      const minorPts: number[] = [];
      const majorPts: number[] = [];
      const minorStepX = stepX >= 4 ? stepX / 2 : stepX === 2 || stepX === 3 ? 1 : 0.5;
      const minorStepY = stepY >= 4 ? stepY / 2 : stepY === 2 || stepY === 3 ? 1 : 0.5;

      for (let gx = Math.ceil(minX / minorStepX) * minorStepX; gx <= maxX; gx += minorStepX) {
        const isMajor = Math.abs(gx % stepX) < 0.001;
        const target = isMajor ? majorPts : minorPts;
        const wx = gx * sx;
        target.push(wx, minWY, zPlane, wx, maxWY, zPlane);
      }
      for (let gy = Math.ceil(minY / minorStepY) * minorStepY; gy <= maxY; gy += minorStepY) {
        const isMajor = Math.abs(gy % stepY) < 0.001;
        const target = isMajor ? majorPts : minorPts;
        const wy = gy * sy;
        target.push(minWX, wy, zPlane, maxWX, wy, zPlane);
      }

      if (minorPts.length > 0) {
        const gMinor = new THREE.BufferGeometry();
        gMinor.setAttribute('position', new THREE.Float32BufferAttribute(minorPts, 3));
        const lMinor = new THREE.LineSegments(
          gMinor,
          new THREE.LineBasicMaterial({ color: minorColor, transparent: true, opacity: 0.45 }),
        );
        lMinor.renderOrder = 2;
        this.gridGroup.add(lMinor);
      }
      if (majorPts.length > 0) {
        const gMajor = new THREE.BufferGeometry();
        gMajor.setAttribute('position', new THREE.Float32BufferAttribute(majorPts, 3));
        const lMajor = new THREE.LineSegments(
          gMajor,
          new THREE.LineBasicMaterial({ color: majorColor, transparent: true, opacity: 0.8 }),
        );
        lMajor.renderOrder = 3;
        this.gridGroup.add(lMajor);
      }

      const axesGeo = new THREE.BufferGeometry();
      axesGeo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [minWX, 0, zPlane + 0.02, maxWX, 0, zPlane + 0.02, 0, minWY, zPlane + 0.02, 0, maxWY, zPlane + 0.02],
          3,
        ),
      );
      const axesLines = new THREE.LineSegments(
        axesGeo,
        new THREE.LineBasicMaterial({ color: axisColor }),
      );
      axesLines.renderOrder = 4;
      this.gridGroup.add(axesLines);

      const labelBg = isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.95)';
      const labelText = isDark ? '#f1f5f9' : '#0f172a';
      for (let gx = Math.ceil(minX / stepX) * stepX; gx <= maxX; gx += stepX) {
        if (Math.abs(gx) < 0.001) continue;
        const sp = createTextSprite(fmt2(gx), {
          bgColor: labelBg,
          borderColor: 'none',
          textColor: labelText,
          fontSize: 24,
          paddingX: 10,
          paddingY: 4,
          scale: tickScale,
        });
        sp.position.set(gx * sx, -0.45 * spriteScale, zPlane + 0.05);
        this.gridGroup.add(sp);
      }
      for (let gy = Math.ceil(minY / stepY) * stepY; gy <= maxY; gy += stepY) {
        if (Math.abs(gy) < 0.001) continue;
        const sp = createTextSprite(fmt2(gy), {
          bgColor: labelBg,
          borderColor: 'none',
          textColor: labelText,
          fontSize: 24,
          paddingX: 10,
          paddingY: 4,
          scale: tickScale,
        });
        sp.position.set(-0.58 * spriteScale, gy * sy, zPlane + 0.05);
        this.gridGroup.add(sp);
      }

      const xTitle = createTextSprite('x', {
        bgColor: isDark ? 'rgba(2, 132, 199, 0.95)' : 'rgba(15, 23, 42, 0.95)',
        borderColor: 'none',
        textColor: '#ffffff',
        fontSize: 23,
        paddingX: 12,
        paddingY: 5,
        scale: spriteScale * 0.72,
      });
      xTitle.position.set(maxWX - 0.55 * spriteScale, 0.42 * spriteScale, zPlane + 0.05);
      const yTitle = createTextSprite('y', {
        bgColor: isDark ? 'rgba(2, 132, 199, 0.95)' : 'rgba(15, 23, 42, 0.95)',
        borderColor: 'none',
        textColor: '#ffffff',
        fontSize: 23,
        paddingX: 12,
        paddingY: 5,
        scale: spriteScale * 0.72,
      });
      yTitle.position.set(-0.58 * spriteScale, maxWY + 0.48 * spriteScale, zPlane + 0.05);
      this.gridGroup.add(xTitle, yTitle);
    }

    // 2. Parabola curves
    disposeGroupChildren(this.curveGroup);
    this.hitCurveMesh = null;

    const fullPts: THREE.Vector3[] = [];
    const segs = 96;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const px = xStart + t * (xEnd - xStart);
      const py = evaluateY(a, b, c, px);
      fullPts.push(new THREE.Vector3(px * sx, py * sy, 0));
    }

    const hitStart = x1 !== null ? Math.min(x1, xStart) : xStart;
    const hitPts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const px = hitStart + (i / segs) * (xEnd - hitStart);
      hitPts.push(new THREE.Vector3(px * sx, evaluateY(a, b, c, px) * sy, 0));
    }
    const hitCurve = new THREE.CatmullRomCurve3(hitPts);

    const guideGeo = new THREE.BufferGeometry().setFromPoints(fullPts);
    const guideLine = new THREE.Line(
      guideGeo,
      new THREE.LineBasicMaterial({
        color: isDark ? 0x38bdf8 : 0x0284c7,
        transparent: true,
        opacity: 0.42,
      }),
    );
    this.curveGroup.add(guideLine);

    const hitGeo = new THREE.TubeGeometry(hitCurve, 84, Math.max(0.55, tubeRadius * 7), 8, false);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.layers.set(1);
    this.hitCurveMesh = hitMesh;
    this.curveGroup.add(hitMesh);

    const clampedProgress = Math.max(xStart + 0.02, Math.min(xEnd, trailProgressX));
    if (clampedProgress > xStart + 0.01) {
      const activePts: THREE.Vector3[] = [];
      const activeSegs = 72;
      for (let i = 0; i <= activeSegs; i++) {
        const px = xStart + (i / activeSegs) * (clampedProgress - xStart);
        activePts.push(new THREE.Vector3(px * sx, evaluateY(a, b, c, px) * sy, 0));
      }
      const activeCurve = new THREE.CatmullRomCurve3(activePts);
      const tubeGeo = new THREE.TubeGeometry(activeCurve, 72, tubeRadius, 12, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: isDark ? 0x38bdf8 : 0x0ea5e9,
        emissive: isDark ? 0x38bdf8 : 0x0284c7,
        emissiveIntensity: isDark ? 1.5 : 1.25,
        roughness: 0.2,
        metalness: 0.1,
      });
      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      tubeMesh.renderOrder = 10;
      this.curveGroup.add(tubeMesh);
    }

    // 3. Geometric Analysis Markers with collision-free label placement
    disposeGroupChildren(this.markersGroup);
    this.placedBoxes = [];

    const hwWorld = h * sx;
    const kwWorld = k * sy;
    const xEndWorld = xEnd * sx;
    const cWorld = c * sy;

    if (toggles.vertex) {
      const vColor = 0xf59e0b;
      const pin = new THREE.Mesh(
        new THREE.SphereGeometry(0.14 * pinScale, 20, 20),
        new THREE.MeshStandardMaterial({
          color: vColor,
          emissive: vColor,
          emissiveIntensity: 1.4,
          roughness: 0.2,
        }),
      );
      pin.position.set(hwWorld, kwWorld, 0.04);
      pin.renderOrder = 15;

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.24 * pinScale, 0.025 * pinScale, 10, 28),
        new THREE.MeshBasicMaterial({ color: 0xfde047 }),
      );
      halo.position.set(hwWorld, kwWorld, 0.04);
      halo.renderOrder = 15;

      const vLabel = createTextSprite(`V (${fmt2(h)}, ${fmt2(k)})`, {
        bgColor: 'rgba(180, 83, 9, 0.96)',
        borderColor: '#fde047',
        textColor: '#ffffff',
        fontSize: 25,
        paddingX: 13,
        paddingY: 6,
        scale: spriteScale * 0.95,
      });
      placeLabelSafely(
        vLabel,
        hwWorld,
        kwWorld + 0.72 * spriteScale,
        0.1,
        this.placedBoxes,
        spriteScale,
        0.4 * spriteScale,
      );
      this.markersGroup.add(pin, halo, vLabel);
    }

    if (toggles.symmetryAxis) {
      const topY = Math.max(kwWorld + 1.85 * spriteScale, maxWY - 0.35);
      const axisGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(hwWorld, Math.min(0, minWY), 0.02),
        new THREE.Vector3(hwWorld, topY, 0.02),
      ]);
      const axisLine = new THREE.Line(
        axisGeo,
        new THREE.LineDashedMaterial({
          color: isDark ? 0xa855f7 : 0x7e22ce,
          dashSize: 0.35 * pinScale,
          gapSize: 0.22 * pinScale,
        }),
      );
      axisLine.computeLineDistances();
      axisLine.renderOrder = 12;

      const symLabel = createTextSprite(`Eje: x = ${fmt2(h)}`, {
        bgColor: 'rgba(107, 33, 168, 0.92)',
        borderColor: '#d8b4fe',
        textColor: '#ffffff',
        fontSize: 20,
        paddingX: 11,
        paddingY: 5,
        scale: spriteScale * 0.84,
      });
      placeLabelSafely(
        symLabel,
        hwWorld,
        topY + 0.32 * spriteScale,
        0.1,
        this.placedBoxes,
        spriteScale,
        0.4 * spriteScale,
      );
      this.markersGroup.add(axisLine, symLabel);
    }

    if (toggles.roots) {
      const rootColor = 0x10b981;
      const r2Sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.14 * pinScale, 18, 18),
        new THREE.MeshStandardMaterial({
          color: rootColor,
          emissive: rootColor,
          emissiveIntensity: 1.35,
        }),
      );
      r2Sphere.position.set(xEndWorld, 0, 0.05);
      r2Sphere.renderOrder = 15;

      const r2Ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.24 * pinScale, 0.024 * pinScale, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0x6ee7b7 }),
      );
      r2Ring.position.set(xEndWorld, 0, 0.05);

      const r2Label = createTextSprite(`x₂ = ${fmt2(xEnd)}`, {
        bgColor: 'rgba(6, 95, 70, 0.96)',
        borderColor: '#6ee7b7',
        textColor: '#ffffff',
        fontSize: 24,
        paddingX: 13,
        paddingY: 6,
        scale: spriteScale * 0.9,
      });
      placeLabelSafely(
        r2Label,
        xEndWorld,
        0.62 * spriteScale,
        0.1,
        this.placedBoxes,
        spriteScale,
        0.4 * spriteScale,
      );
      this.markersGroup.add(r2Sphere, r2Ring, r2Label);

      if (x1 !== null && Math.abs(x1) > 0.03) {
        const extPts: THREE.Vector3[] = [];
        const extSegs = 36;
        const startExt = Math.min(x1, 0);
        const endExt = Math.max(x1, 0);
        for (let i = 0; i <= extSegs; i++) {
          const px = startExt + (i / extSegs) * (endExt - startExt);
          extPts.push(new THREE.Vector3(px * sx, evaluateY(a, b, c, px) * sy, 0.02));
        }
        const extGeo = new THREE.BufferGeometry().setFromPoints(extPts);
        const extLine = new THREE.Line(
          extGeo,
          new THREE.LineDashedMaterial({
            color: isDark ? 0x6ee7b7 : 0x059669,
            dashSize: 0.28 * pinScale,
            gapSize: 0.18 * pinScale,
            transparent: true,
            opacity: 0.72,
          }),
        );
        extLine.computeLineDistances();
        extLine.renderOrder = 11;

        const r1Sphere = new THREE.Mesh(
          new THREE.SphereGeometry(0.13 * pinScale, 18, 18),
          new THREE.MeshStandardMaterial({
            color: 0x34d399,
            emissive: 0x10b981,
            emissiveIntensity: 1.25,
            transparent: true,
            opacity: 0.88,
          }),
        );
        r1Sphere.position.set(x1 * sx, 0, 0.05);

        const r1Label = createTextSprite(`x₁ = ${fmt2(x1)}`, {
          bgColor: 'rgba(6, 95, 70, 0.94)',
          borderColor: '#6ee7b7',
          textColor: '#ffffff',
          fontSize: 24,
          paddingX: 13,
          paddingY: 6,
          scale: spriteScale * 0.88,
        });
        placeLabelSafely(
          r1Label,
          x1 * sx,
          0.62 * spriteScale,
          0.1,
          this.placedBoxes,
          spriteScale,
          0.4 * spriteScale,
        );
        this.markersGroup.add(extLine, r1Sphere, r1Label);
      }
    }

    if (toggles.yIntercept) {
      const yIntColor = 0xf43f5e;
      const yIntSphere = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16 * pinScale, 0),
        new THREE.MeshStandardMaterial({
          color: yIntColor,
          emissive: yIntColor,
          emissiveIntensity: 1.35,
        }),
      );
      yIntSphere.position.set(0, cWorld, 0.06);
      yIntSphere.renderOrder = 16;

      const yIntLabel = createTextSprite(`(0, ${fmt2(c)})`, {
        bgColor: 'rgba(159, 18, 57, 0.95)',
        borderColor: '#fda4af',
        textColor: '#ffffff',
        fontSize: 24,
        paddingX: 13,
        paddingY: 6,
        scale: spriteScale * 0.9,
      });
      placeLabelSafely(
        yIntLabel,
        -0.4 * spriteScale,
        cWorld + 0.65 * spriteScale,
        0.12,
        this.placedBoxes,
        spriteScale,
        0.4 * spriteScale,
      );
      this.markersGroup.add(yIntSphere, yIntLabel);
    }

    // 3b. Second-by-second integer trajectory points (x, y)
    if (showSecondPoints) {
      const startInt = Math.ceil(xStart);
      const maxReachedInt = Math.min(Math.floor(xEnd), Math.floor(trailProgressX + 1e-4));
      for (let px = startInt; px <= maxReachedInt; px += 1) {
        const py = evaluateY(a, b, c, px);
        const wx = px * sx;
        const wy = py * sy;
        const isLatest = px === maxReachedInt;

        const ptDot = new THREE.Mesh(
          new THREE.SphereGeometry((isLatest ? 0.145 : 0.11) * pinScale, 18, 18),
          new THREE.MeshStandardMaterial({
            color: isLatest ? 0xfacc15 : 0x22d3ee,
            emissive: isLatest ? 0xf59e0b : 0x06b6d4,
            emissiveIntensity: isLatest ? 1.55 : 1.25,
            roughness: 0.2,
          }),
        );
        ptDot.position.set(wx, wy, 0.065);
        ptDot.renderOrder = 17;
        this.markersGroup.add(ptDot);

        if (isLatest) {
          const ptRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.23 * pinScale, 0.025 * pinScale, 10, 26),
            new THREE.MeshBasicMaterial({ color: 0xfef08a }),
          );
          ptRing.position.set(wx, wy, 0.065);
          ptRing.renderOrder = 17;
          this.markersGroup.add(ptRing);
        }

        const alreadyHasPrimaryLabel =
          (toggles.vertex && Math.abs(px - h) < 1e-4) ||
          (toggles.yIntercept && Math.abs(px) < 1e-4) ||
          (toggles.roots && (Math.abs(px - xEnd) < 1e-4 || (x1 !== null && Math.abs(px - x1) < 1e-4)));

        if (!alreadyHasPrimaryLabel) {
          const ptLabel = createTextSprite(`(${px}, ${fmt2(py)})`, {
            bgColor: isLatest ? 'rgba(14, 116, 144, 0.96)' : 'rgba(15, 23, 42, 0.92)',
            borderColor: isLatest ? '#fde047' : '#38bdf8',
            textColor: '#ffffff',
            fontSize: 21,
            paddingX: 10,
            paddingY: 4,
            scale: spriteScale * 0.78,
          });
          const offsetDir = px % 2 === 0 ? 1 : -1;
          placeLabelSafely(
            ptLabel,
            wx,
            wy + offsetDir * 0.52 * spriteScale,
            0.13,
            this.placedBoxes,
            spriteScale,
            0.34 * spriteScale,
          );
          this.markersGroup.add(ptLabel);
        }
      }
    }

    // 4. Interactive Explorer Point
    disposeGroupChildren(this.explorerGroup);
    if (toggles.explorer) {
      const exX = Math.max(x1 !== null ? x1 : 0, Math.min(xEnd, explorerX));
      const exY = evaluateY(a, b, c, exX);
      const exWorldX = exX * sx;
      const exWorldY = exY * sy;

      const probe = new THREE.Mesh(
        new THREE.SphereGeometry(0.18 * pinScale, 24, 24),
        new THREE.MeshStandardMaterial({
          color: 0x06b6d4,
          emissive: 0x22d3ee,
          emissiveIntensity: 1.5,
        }),
      );
      probe.position.set(exWorldX, exWorldY, 0.08);
      probe.renderOrder = 20;

      const probeHalo = new THREE.Mesh(
        new THREE.TorusGeometry(0.29 * pinScale, 0.03 * pinScale, 10, 28),
        new THREE.MeshBasicMaterial({ color: 0xa5f3fc }),
      );
      probeHalo.position.set(exWorldX, exWorldY, 0.08);
      probeHalo.renderOrder = 20;

      const dropGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(exWorldX, 0, 0.03),
        new THREE.Vector3(exWorldX, exWorldY, 0.03),
        new THREE.Vector3(0, exWorldY, 0.03),
      ]);
      const dropLines = new THREE.Line(
        dropGeo,
        new THREE.LineDashedMaterial({
          color: 0x06b6d4,
          dashSize: 0.22 * pinScale,
          gapSize: 0.15 * pinScale,
        }),
      );
      dropLines.computeLineDistances();
      dropLines.renderOrder = 14;

      const onLabeledVertex = toggles.vertex && Math.abs(exX - h) < 0.08;
      const onLabeledRoot =
        toggles.roots &&
        (Math.abs(exX - xEnd) < 0.08 || (x1 !== null && Math.abs(exX - x1) < 0.08));
      const onLabeledYInt = toggles.yIntercept && Math.abs(exX) < 0.08;

      this.explorerGroup.add(probe, probeHalo, dropLines);

      if (!onLabeledVertex && !onLabeledRoot && !onLabeledYInt) {
        const probeLabel = createTextSprite(`P (${fmt2(exX)}, ${fmt2(exY)})`, {
          bgColor: 'rgba(14, 116, 144, 0.98)',
          borderColor: '#a5f3fc',
          textColor: '#ffffff',
          fontSize: 25,
          paddingX: 14,
          paddingY: 6,
          scale: spriteScale * 0.95,
        });
        const nearVertex = toggles.vertex && Math.abs(exWorldX - hwWorld) < 2.4 * spriteScale;
        const desiredProbeY = nearVertex ? exWorldY - 0.82 * spriteScale : exWorldY + 0.72 * spriteScale;
        placeLabelSafely(
          probeLabel,
          exWorldX + 0.55 * spriteScale,
          desiredProbeY,
          0.16,
          this.placedBoxes,
          spriteScale,
          0.42 * spriteScale,
        );
        this.explorerGroup.add(probeLabel);
      }
    }

    const vecX = toggles.explorer ? explorerX : trailProgressX;
    this.updateTangentVectors(vecX, a, b, c, toggles.tangentVectors, worldSpan, zoomComp, worldScale);
  }

  public updateTangentVectors(
    x: number,
    a: number,
    b: number,
    c: number,
    enabled: boolean,
    worldSpan: number,
    zoomComp = 1,
    worldScale: { x: number; y: number } = { x: 1, y: 1 },
  ) {
    if (!enabled) {
      this.tangentGroup.visible = false;
      return;
    }
    this.tangentGroup.visible = true;

    const sx = worldScale.x;
    const sy = worldScale.y;
    const key = `${x.toFixed(3)}|${a.toFixed(4)}|${b.toFixed(4)}|${c.toFixed(3)}|${worldSpan.toFixed(1)}|${zoomComp.toFixed(2)}|${sx.toFixed(2)}|${sy.toFixed(2)}`;
    if (key === this.lastTangentKey && this.dxArrow) return;
    this.lastTangentKey = key;

    const y = evaluateY(a, b, c, x);
    const wx = x * sx;
    const wy = y * sy;
    const slope = evaluateSlope(a, b, x);
    const visualSlope = slope * (sy / sx);
    const spriteScale = Math.max(0.82, Math.min(2.2, worldSpan / 15)) * zoomComp;
    const unitLen = Math.max(0.95, Math.min(2.6, worldSpan / 14)) * zoomComp;
    const headLen = unitLen * 0.24;
    const headWid = unitLen * 0.14;
    const zPos = 0.22;

    if (!this.dxArrow || !this.dyArrow || !this.resArrow) {
      this.dxArrow = new THREE.ArrowHelper(
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(wx, wy, zPos),
        unitLen,
        0x38bdf8,
        headLen,
        headWid,
      );
      this.dyArrow = new THREE.ArrowHelper(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(wx + unitLen, wy, zPos),
        unitLen,
        0xf59e0b,
        headLen,
        headWid,
      );
      this.resArrow = new THREE.ArrowHelper(
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(wx, wy, zPos),
        unitLen,
        0x34d399,
        headLen * 1.1,
        headWid * 1.1,
      );
      this.tangentGroup.add(this.dxArrow, this.dyArrow, this.resArrow);
    }

    this.dxArrow.position.set(wx, wy, zPos);
    this.dxArrow.setDirection(new THREE.Vector3(1, 0, 0));
    this.dxArrow.setLength(unitLen, headLen, headWid);

    const rawDy = visualSlope * unitLen;
    const maxDy = unitLen * 2.2;
    const clampedDy = Math.max(-maxDy, Math.min(maxDy, rawDy));
    const dyAbs = Math.abs(clampedDy);
    if (dyAbs > 0.06) {
      this.dyArrow.visible = true;
      this.dyArrow.position.set(wx + unitLen, wy, zPos);
      this.dyArrow.setDirection(new THREE.Vector3(0, clampedDy >= 0 ? 1 : -1, 0));
      this.dyArrow.setLength(dyAbs, Math.min(headLen, dyAbs * 0.45), headWid);
    } else {
      this.dyArrow.visible = false;
    }

    const tanVec = new THREE.Vector3(unitLen, clampedDy, 0);
    const resLen = Math.max(0.25, tanVec.length());
    tanVec.normalize();
    this.resArrow.position.set(wx, wy, zPos + 0.02);
    this.resArrow.setDirection(tanVec);
    this.resArrow.setLength(resLen, headLen * 1.05, headWid * 1.05);

    const slopeText = `dy/dx = ${fmt2(slope)}`;
    if (!this.tangentLabel || slopeText !== this.lastSlopeText) {
      this.lastSlopeText = slopeText;
      if (this.tangentLabel) {
        this.tangentGroup.remove(this.tangentLabel);
        this.tangentLabel.material.map?.dispose();
        this.tangentLabel.material.dispose();
      }
      this.tangentLabel = createTextSprite(slopeText, {
        bgColor: 'rgba(6, 78, 59, 0.96)',
        borderColor: '#6ee7b7',
        textColor: '#ffffff',
        fontSize: 23,
        paddingX: 12,
        paddingY: 5,
        scale: spriteScale * 0.88,
      });
      this.tangentGroup.add(this.tangentLabel);
    }

    const tempBoxes = [...this.placedBoxes];
    placeLabelSafely(
      this.tangentLabel,
      wx + unitLen * 1.25,
      wy + clampedDy - 0.65 * spriteScale,
      zPos + 0.08,
      tempBoxes,
      spriteScale,
      0.38 * spriteScale,
    );
  }

  public dispose() {
    disposeGroupChildren(this.gridGroup);
    disposeGroupChildren(this.curveGroup);
    disposeGroupChildren(this.markersGroup);
    disposeGroupChildren(this.explorerGroup);
    disposeGroupChildren(this.tangentGroup);
    this.dxArrow = null;
    this.dyArrow = null;
    this.resArrow = null;
    this.tangentLabel = null;
  }
}
