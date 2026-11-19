import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Scene } from '@babylonjs/core/scene';
import { describe, expect, it } from 'vitest';
import { TwinSceneController } from '../lib/babylon-scene';
import { buildOpening, type OpeningBuildContext } from '../lib/babylon-openings';
import { KITCHEN_ISLAND } from '../lib/twin-interior';
import { HOUSE } from '../lib/twin-active-house';
import { SCENE_CENTER_MM } from '../lib/twin-render-frame';

describe('kitchen window sill and countertop joint', () => {
  it('ends the kitchen sill beyond the countertop while keeping its height and all other sills', () => {
    const engine = new NullEngine(), scene = new Scene(engine);
    const material = new PBRMaterial('frame', scene);
    const materials = new Proxy<Record<string, PBRMaterial>>({}, { get: (target, key) =>
      target[String(key)] ??= new PBRMaterial(String(key), scene) });
    const identity = <T,>(mesh: T) => mesh;
    const shell = Object.create(TwinSceneController.prototype);
    Object.assign(shell, { scene, materials, realisticMaterials: materials, register: identity,
      realisticOnly: identity, castShadow: identity, larchFor: () => material, appearance: identity,
      doors: { register: () => undefined }, renderQuality: { anisotropy: 1 } });
    try {
      shell.buildRealisticHouseShell();
      const sills = scene.meshes.filter(mesh => mesh.name.endsWith('vnútorný parapet'));
      expect(sills).toHaveLength(9);
      const kitchen = sills.find(mesh => mesh.name.includes('EAST-04'))!;
      kitchen.computeWorldMatrix(true);
      const bounds = kitchen.getBoundingInfo().boundingBox;
      const frontMm = bounds.minimumWorld.x * 1000 + SCENE_CENTER_MM.x;
      expect(frontMm - KITCHEN_ISLAND.eastReturnWorktopRectMm.x1).toBeCloseTo(2, 3);
      expect(bounds.maximumWorld.x * 1000 + SCENE_CENTER_MM.x).toBeCloseTo(HOUSE.facades.east.faceXmm - 195, 3);
      expect(bounds.maximumWorld.y * 1000).toBeCloseTo(900, 3);
      expect((bounds.maximumWorld.z - bounds.minimumWorld.z) * 1000).toBeCloseTo(1080, 3);
      expect(kitchen.checkCollisions).toBe(false);
      for (const sill of sills.filter(mesh => mesh !== kitchen)) {
        const size = sill.getBoundingInfo().boundingBox.extendSize;
        expect(Math.min(size.x, size.z) * 2000, sill.name).toBeCloseTo(375, 3);
      }
    } finally { scene.dispose(); engine.dispose(); }
  });

  it('rejects a trim that would invert the board or extend it into the room', () => {
    const engine = new NullEngine(), scene = new Scene(engine);
    const material = new PBRMaterial('frame', scene), identity = <T,>(mesh: T) => mesh;
    const context: OpeningBuildContext = { scene, register: identity, realisticOnly: identity,
      castShadow: identity, appearance: identity, materials: { glass: material, technicalGlass: material,
        sillInterior: material, sillExterior: material, handle: material, doorLeaf: material,
        curtain: material, track: material } };
    try {
      for (const interiorSillFrontMm of [28000, 27000, Number.NaN]) {
        expect(() => buildOpening(context, { name: 'invalid trim', axis: 'X', faceMm: 28040,
          centerMm: 12300, widthMm: 1000, heightMm: 1600, sillMm: 900, outward: 1,
          wallThicknessMm: 530, kind: 'window', frameMaterial: material, interiorSillFrontMm })).toThrow(/predná hrana/);
      }
    } finally { scene.dispose(); engine.dispose(); }
  });
});
