// Stage the same rack and split-log meshes used by the interactive parcel.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';

const root = resolve(import.meta.dirname, '../..');
assert(process.env.DOM_VISUAL_OUTPUT, 'Set DOM_VISUAL_OUTPUT to the staged Unreal project directory');
const output = resolve(process.env.DOM_VISUAL_OUTPUT, 'assets/firewood');
const server = await createServer({
  root, configFile: false, appType: 'custom', server: { middlewareMode: true, ws: false },
  // Only the SSR modules requested below participate in this export.
  optimizeDeps: { noDiscovery: true, include: [] },
});
const engine = new NullEngine();
try {
  const { createFirewoodRack } = await server.ssrLoadModule('/lib/babylon-firewood-rack.ts');
  const { FIREWOOD_RACK: rack } = await server.ssrLoadModule('/lib/twin-active-site.ts');
  const { sceneXM, sceneZM } = await server.ssrLoadModule('/lib/twin-render-frame.ts');
  const { frame, firewood, collider } = createFirewoodRack(new Scene(engine));
  const origin = [sceneXM(rack.centerMm.x) * 100, sceneZM(rack.centerMm.y) * 100, 0];
  const along = [rack.along.x, -rack.along.y];
  const inward = [rack.inward.x, -rack.inward.y];

  function positions(mesh) {
    const data = mesh.getVerticesData('position');
    assert(data && data.length >= 9);
    const world = mesh.computeWorldMatrix(true);
    const points = [];
    for (let i = 0; i < data.length; i += 3) {
      const p = Vector3.TransformCoordinates(Vector3.FromArray(data, i), world);
      points.push([p.x * 100 - origin[0], p.z * 100 - origin[1], p.y * 100]);
    }
    return points;
  }

  function bounds(points) {
    return [Math.min, Math.max].map(fn => [0, 1, 2].map(axis => fn(...points.map(p => p[axis]))));
  }
  const parts = [frame, ...firewood].map((mesh, i) => {
    const verticesCm = positions(mesh);
    const normals = mesh.getVerticesData('normal');
    const indices = Array.from(mesh.getIndices());
    const uvs = mesh.getVerticesData('uv');
    const normalMatrix = Matrix.Transpose(Matrix.Invert(mesh.computeWorldMatrix(true)));
    // Unreal is Z-up/left-handed. Match the transformed Babylon normals even
    // when a source mesh has mirrored axes or a different winding convention.
    for (let j = 0; j < indices.length; j += 3) {
      const [a,b,c] = indices.slice(j, j + 3).map(k => Vector3.FromArray(verticesCm[k]));
      const n = Vector3.TransformNormal(Vector3.FromArray(normals, indices[j] * 3), normalMatrix);
      if (Vector3.Dot(Vector3.Cross(c.subtract(a), b.subtract(a)), new Vector3(n.x, n.z, n.y)) < 0) {
        [indices[j + 1], indices[j + 2]] = [indices[j + 2], indices[j + 1]];
      }
    }
    const material = mesh.material;
    assert(material?.albedoColor, 'PBR finish required on ' + mesh.name);
    return {
      id: 'FirewoodPart' + String(i).padStart(2, '0'), label: mesh.name, verticesCm, indices,
      ...(uvs ? { uvs: verticesCm.map((_, k) => [uvs[2*k], uvs[2*k+1]]) } : {}),
      bounds: bounds(verticesCm), color: material.albedoColor.asArray(),
      roughness: material.roughness, metallic: material.metallic,
    };
  });
  const hull = bounds(positions(collider).map(([x,y,z]) => [
    x*along[0] + y*along[1], x*inward[0] + y*inward[1], z,
  ]));
  const extent = hull[1].map((value, i) => value - hull[0][i]);
  const middle = hull[1].map((value, i) => (value + hull[0][i]) / 2);
  const sourceFiles = ['lib/twin-active-site.ts', 'lib/twin-render-frame.ts', 'lib/babylon-firewood-rack.ts',
    'scripts/unreal/garden-firewood-export.mjs'];
  const sources = Object.fromEntries(await Promise.all(sourceFiles.map(async file =>
    [file, createHash('sha256').update(await readFile(resolve(root, file))).digest('hex')])));
  const data = { rackId: rack.id, origin, sources, parts, hull: {
    center: [origin[0] + middle[0]*along[0] + middle[1]*inward[0],
      origin[1] + middle[0]*along[1] + middle[1]*inward[1], middle[2]],
    size: extent, yaw: Math.atan2(along[1], along[0]) * 180 / Math.PI,
  }};
  await mkdir(output, { recursive: true });
  await writeFile(resolve(output, 'firewood.json'), JSON.stringify(data));
  console.log('Staged ' + parts.length + ' rack and firewood mesh groups in ' + output);
} finally {
  engine.dispose();
  await server.close();
}
