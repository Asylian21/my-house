import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { describe, expect, it } from 'vitest';
import { cleanCoplanarSceneSurfaces, isStaticOpaqueSurface } from '../lib/babylon-surface-cleanup';

describe('static opaque surface ownership', () => {
  it('clips a finish footprint with original UVs and preserves the complete collision mesh', () => {
    const engine = new NullEngine(), scene = new Scene(engine), material = new PBRMaterial('opaque', scene);
    try {
      const base = CreateGround('substrate', { width: 2, height: 2 }, scene);
      const finish = CreateGround('finish', { width: 1, height: 1 }, scene);
      base.material = finish.material = material; base.checkCollisions = true;
      const beforePositions = Array.from(base.getVerticesData('position')!);
      const beforeIndices = Array.from(base.getIndices()!);
      const report = cleanCoplanarSceneSurfaces([base, finish]);
      expect(report.changedMeshes).toHaveLength(1);
      expect(report.removedAreaMm2).toBeCloseTo(1_000_000, 4);
      expect(base.checkCollisions).toBe(false);
      const collider = scene.meshes.find(mesh => mesh.metadata?.surfaceCleanupCollider)!;
      expect(collider.isVisible).toBe(false); expect(collider.checkCollisions).toBe(true);
      expect(Array.from(collider.getVerticesData('position')!)).toEqual(beforePositions);
      expect(Array.from(collider.getIndices()!)).toEqual(beforeIndices);
      const positions = base.getVerticesData('position')!, uv = base.getVerticesData('uv')!;
      for (let i = 0; i < positions.length / 3; i++) {
        expect(positions[i * 3 + 1]).toBe(0);
        expect(uv[i * 2]).toBeCloseTo(positions[i * 3] / 2 + .5, 6);
        expect(uv[i * 2 + 1]).toBeCloseTo(positions[i * 3 + 2] / 2 + .5, 6);
      }
      expect(base.getBoundingInfo().boundingBox.minimum.asArray()).toEqual([-1, 0, -1]);
      expect(base.getBoundingInfo().boundingBox.maximum.asArray()).toEqual([1, 0, 1]);
      expect(cleanCoplanarSceneSurfaces([base, finish]).changedMeshes).toHaveLength(0);
    } finally { scene.dispose(); engine.dispose(); }
  });

  it('excludes moving targets and covers, including animated ancestors, and transparent materials', () => {
    const engine = new NullEngine(), scene = new Scene(engine), material = new PBRMaterial('opaque', scene);
    try {
      const base = CreateGround('substrate', { width: 2, height: 2 }, scene);
      const door = CreateGround('moving door', { width: 1, height: 1 }, scene);
      base.material = door.material = material;
      const hinge = new TransformNode('hinge', scene); hinge.metadata = { doorId: 'door-1' }; door.parent = hinge;
      expect(isStaticOpaqueSurface(door)).toBe(false);
      expect(cleanCoplanarSceneSurfaces([base, door]).changedMeshes).toHaveLength(0);
      door.parent = null;
      const glass = new PBRMaterial('glass', scene); glass.alpha = .4; door.material = glass;
      expect(isStaticOpaqueSurface(door)).toBe(false);
      expect(cleanCoplanarSceneSurfaces([base, door]).changedMeshes).toHaveLength(0);
    } finally { scene.dispose(); engine.dispose(); }
  });

  it('bakes only repaired static instances while retaining their original collision transforms', () => {
    const engine = new NullEngine(), scene = new Scene(engine), material = new PBRMaterial('opaque', scene);
    try {
      const base = CreateGround('instanced substrate', { width: 1, height: 1 }, scene);
      const matrices = [Matrix.Scaling(2, 1, 2), Matrix.Scaling(2, 1, 2).multiply(Matrix.Translation(3, 0, 0))];
      base.thinInstanceSetBuffer('matrix', new Float32Array(matrices.flatMap(matrix => Array.from(matrix.asArray()))), 16, true);
      base.thinInstanceRefreshBoundingInfo(true); base.checkCollisions = true; base.material = material;
      const finish = CreateGround('finish', { width: 1, height: 1 }, scene); finish.material = material;
      const report = cleanCoplanarSceneSurfaces([base, finish]);
      expect(report.changedMeshes[0].bakedInstances).toBe(2);
      expect(base.hasThinInstances).toBe(false);
      expect(report.removedAreaMm2).toBeCloseTo(1_000_000, 4);
      const collider = scene.meshes.find(mesh => mesh.metadata?.surfaceCleanupCollider)!;
      expect(collider.hasThinInstances).toBe(true);
      expect((collider as typeof base).thinInstanceGetWorldMatrices().map(matrix => Array.from(matrix.asArray())))
        .toEqual(matrices.map(matrix => Array.from(matrix.asArray())));
      expect(base.getBoundingInfo().boundingBox.minimum.x).toBeCloseTo(-1, 6);
      expect(base.getBoundingInfo().boundingBox.maximum.x).toBeCloseTo(4, 6);
    } finally { scene.dispose(); engine.dispose(); }
  });
});
