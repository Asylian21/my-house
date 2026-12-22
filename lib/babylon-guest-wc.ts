import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.pure';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.pure';
import { ExtrudePolygon } from '@babylonjs/core/Meshes/Builders/polygonBuilder.pure';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import earcut from 'earcut';
import type { InteriorMaterials } from './babylon-interior';
import { ACTIVE_WC_FITOUT } from './technical-design';
import { MM_TO_M as mm, sceneXM, sceneZM } from './twin-render-frame';

const prefix = ACTIVE_WC_FITOUT.id + ' · VANITY · ';
const { counter, cabinet, basin, drain, tap, mirror, drawerBreaksYmm, drawerBreakZmm } = ACTIVE_WC_FITOUT.vanity;
type Finish = (mesh: Mesh, material: InteriorMaterials[keyof InteriorMaterials]) => void;

// All rings have matching corner vertices so the stone cut-out and the
// ceramic lip share an exact edge. Dimensions are half-extents in mm.
function roundedLoop(u: number, v: number, r: number, x = 0, z = 0) {
  const ring: Vector3[] = [];
  for (let corner = 0; corner < 4; ++corner) {
    const cx = (corner === 0 || corner === 3 ? 1 : -1) * (u - r);
    const cz = (corner < 2 ? 1 : -1) * (v - r);
    for (let step = 0; step <= 10; ++step) {
      const angle = (corner + step / 10) * Math.PI / 2;
      ring.push(new Vector3(x + (cx + r * Math.cos(angle)) * mm, 0, z + (cz + r * Math.sin(angle)) * mm));
    }
  }
  return ring;
}

function recessedBasin(scene: Scene, rim: Vector3[]) {
  const dx = (drain.x - (basin.x0 + basin.x1) / 2) * mm;
  const dz = ((basin.y0 + basin.y1) / 2 - drain.y) * mm;
  const u = (basin.x1 - basin.x0) / 2, v = (basin.y1 - basin.y0) / 2;
  const lip = (inset: number) => roundedLoop(u - inset, v - inset, basin.radiusMm - inset);
  const waste = rim.map((_, i) => {
    const angle = (i + 0.5) * 2 * Math.PI / rim.length;
    return new Vector3(dx + Math.cos(angle) * drain.diameterMm * mm / 2, 0, dz + Math.sin(angle) * drain.diameterMm * mm / 2);
  });
  const rings: [number, Vector3[]][] = [
    [basin.z1, rim], [basin.z1 - 1, lip(4)], [basin.z1 - 5, lip(8)], [basin.z1 - 12, lip(10)],
    [basin.z0 + 43, lip(29)], [basin.z0 + 26, lip(36)], [basin.z0 + 16, lip(48)],
    [basin.z0 + 11, roundedLoop(u - 65, v - 65, 34)],
    [basin.z0 + 4, roundedLoop(49, 108, 38, dx * 0.65, dz * 0.65)], [drain.z, waste],
  ];
  const positions: number[] = [], indices: number[] = [], normals: number[] = [], uvs: number[] = [];
  rings.forEach(([height, loop], row) => {
    loop.forEach((point, i) => {
      positions.push(point.x, height * mm, point.z);
      uvs.push(point.x, point.z);
      if (row === 0) return;
      const start = (row - 1) * rim.length, a = start + i, b = start + (i + 1) % rim.length;
      indices.push(a, b, a + rim.length, b, b + rim.length, a + rim.length);
    });
  });
  VertexData.ComputeNormals(positions, indices, normals);
  const mesh = new Mesh(prefix + 'BASIN', scene);
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.uvs = uvs;
  data.indices = indices;
  data.applyToMesh(mesh);
  mesh.position.set(sceneXM((basin.x0 + basin.x1) / 2), 0, sceneZM((basin.y0 + basin.y1) / 2));
  return mesh;
}

export function buildGuestVanity(scene: Scene, materials: InteriorMaterials, finish: Finish) {
  const { hallwayWardrobeOak: oak, fireplace: graphite } = materials;
  function box(name: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, material = oak) {
    const mesh = CreateBox(prefix + name, { width: (x1 - x0) * mm, depth: (y1 - y0) * mm, height: (z1 - z0) * mm }, scene);
    mesh.position.set(sceneXM((x0 + x1) / 2), (z0 + z1) * mm / 2, sceneZM((y0 + y1) / 2));
    finish(mesh, material);
  }
  // Keep the cabinet hollow above the lower drawers, including the waste
  // space. A dark inner reveal is visible in the recessed finger pulls.
  const c = cabinet;
  box('Korpus', c.x0 + 20, c.x1, c.y0, c.y1, c.z0, drawerBreakZmm);
  box('Tieňová škára', c.x0 + 20, c.x0 + 25, c.y0, c.y1, drawerBreakZmm, c.z1, graphite);
  for (const y of [c.y0, c.y1 - 18]) box('Bočnica ' + y, c.x0 + 25, c.x1, y, y + 18, drawerBreakZmm, c.z1);
  const breaks = [c.y0, ...drawerBreaksYmm, c.y1];
  for (let i = 1; i < breaks.length; ++i) {
    const a = breaks[i - 1] + 2, b = breaks[i] - 2;
    box('Spodné čelo ' + i, c.x0, c.x0 + 20, a, b, c.z0, drawerBreakZmm);
    box('Horné čelo ' + i, c.x0, c.x0 + 20, a, b, drawerBreakZmm + 18, c.z1 - 18);
  }

  const cx = (counter.x0 + counter.x1) / 2, cy = (counter.y0 + counter.y1) / 2;
  const rim = roundedLoop((basin.x1 - basin.x0) / 2, (basin.y1 - basin.y0) / 2, basin.radiusMm);
  const offset = new Vector3(((basin.x0 + basin.x1) / 2 - cx) * mm, 0, (cy - (basin.y0 + basin.y1) / 2) * mm);
  const top = ExtrudePolygon(prefix + 'COUNTER', {
    shape: roundedLoop(cx - counter.x0, cy - counter.y0, 3),
    holes: [rim.map(p => p.add(offset)).reverse()],
    depth: (counter.z1 - counter.z0) * mm,
  }, scene, earcut);
  top.position.set(sceneXM(cx), counter.z1 * mm, sceneZM(cy));
  finish(top, materials.sanitaryCeramic);
  finish(recessedBasin(scene, rim), materials.sanitaryCeramic);

  function cylinder(name: string, x: number, y: number, z: number, diameter: number, length: number, horizontal = false) {
    const mesh = CreateCylinder(prefix + name, { diameter: diameter * mm, height: length * mm, tessellation: 32 }, scene);
    mesh.position.set(sceneXM(x), z * mm, sceneZM(y));
    if (horizontal) mesh.rotation.z = Math.PI / 2;
    finish(mesh, graphite);
  }
  cylinder('DRAIN', drain.x, drain.y, drain.z, drain.diameterMm, 5);
  cylinder('TAP · päta', tap.x, tap.y, counter.z1 + 3, 48, 6);
  cylinder('TAP · stojan', tap.x, tap.y, (counter.z1 + tap.spoutZ + 40) / 2, 36, tap.spoutZ + 40 - counter.z1);
  // The shared elevation is the underside of the aerator.
  cylinder('TAP · výtok', (tap.x + tap.outletX) / 2, tap.y, tap.spoutZ + 17, 20, tap.x - tap.outletX, true);
  cylinder('TAP · perlátor', tap.outletX, tap.y, tap.spoutZ + 9, 20, 18);
  cylinder('TAP · páka', tap.x - 29, tap.y, tap.spoutZ + 39, 10, 78, true);

  const m = mirror;
  const frame = (inset: number) => roundedLoop((m.z1 - m.z0) / 2 - inset, (m.y1 - m.y0) / 2 - inset, m.radiusMm - inset);
  const glass = ExtrudePolygon(prefix + 'MIRROR', { shape: frame(0), depth: (m.x1 - m.x0) * mm }, scene, earcut);
  glass.rotation.z = Math.PI / 2;
  glass.position.set(sceneXM(m.x0), (m.z0 + m.z1) * mm / 2, sceneZM((m.y0 + m.y1) / 2));
  finish(glass, materials.mirrorGlass);
  const led = ExtrudePolygon(prefix + 'MIRROR · svetelný lem', { shape: frame(14), holes: [frame(21).reverse()], depth: mm }, scene, earcut);
  led.rotation.copyFrom(glass.rotation);
  led.position.copyFrom(glass.position);
  led.position.x -= mm;
  finish(led, materials.warmLight);
}
