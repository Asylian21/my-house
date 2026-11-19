import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder.pure";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import { FIREWOOD_RACK } from "./twin-active-site";
import { MM_TO_M, sceneXM, sceneZM } from "./twin-render-frame";
import { EXTERIOR_RENDER_STABILITY } from "./twin-viewport-contract";

const { widthMm, depthMm, heightMm, label } = FIREWOOD_RACK;
const postMm = 36;
const endPostX = widthMm / 2 - 44;
const deckTopMm = 155;

function finish(scene: Scene, name: string, hex: string, roughness: number, metallic = 0) {
  const material = new PBRMaterial(name, scene);
  material.albedoColor = Color3.FromHexString(hex).toLinearSpace();
  material.roughness = roughness;
  material.metallic = metallic;
  return material;
}

// Rack-local +X follows the fence toward the wicket. The open front is at -Z.
function createFrame(scene: Scene) {
  const parts: Mesh[] = [];
  function box(x: number, y: number, z: number, w: number, h: number, d: number, pitch = 0) {
    const mesh = CreateBox(label, { width: w * MM_TO_M, height: h * MM_TO_M, depth: d * MM_TO_M }, scene);
    mesh.position.set(x * MM_TO_M, y * MM_TO_M, z * MM_TO_M);
    mesh.rotation.x = pitch;
    parts.push(mesh);
  }
  const railZ = depthMm / 2 - 47;
  const roofRise = 48;
  const slope = roofRise / depthMm;
  const pitch = -Math.atan(slope);
  const roofY = (z: number) => heightMm - 13 - roofRise / 2 + z * slope;

  for (const x of [-endPostX, 0, endPostX]) {
    for (const z of [-railZ, railZ]) {
      const uprightHeight = roofY(z) - 12;
      box(x, uprightHeight / 2, z, postMm, uprightHeight, postMm);
      box(x, 4, z, 68, 8, 68);
    }
    for (const y of [deckTopMm - 50, 565, 1050]) {
      box(x, y, 0, 28, 28, 2 * railZ - postMm);
    }
    box(x, roofY(0) - 19, 0, postMm, 26, 2 * railZ - postMm, pitch);
  }
  for (const z of [-railZ, railZ, 0]) {
    box(0, deckTopMm - 23, z, 2 * endPostX, 46, 42);
  }
  for (const z of [-railZ, railZ]) {
    box(0, roofY(z) - 25, z, 2 * endPostX, 36, 26);
  }
  // Folded eaves and standing seams on the shallow sheet canopy.
  box(0, roofY(0), 0, widthMm, 8, depthMm - 3, pitch);
  for (const z of [-depthMm / 2 + 3, depthMm / 2 - 3]) {
    box(0, roofY(z) - 10, z, widthMm, 24, 4);
  }
  for (let x = -widthMm / 2 + 160; x < widthMm / 2; x += 320) {
    box(x, roofY(0) + 7, 0, 7, 9, depthMm - 14, pitch);
  }
  const mesh = Mesh.MergeMeshes(parts, true)!;
  mesh.name = `${label} · oceľový rám a strieška`;
  mesh.material = finish(scene, "Stojan · antracitová oceľ", "#464b4b", 0.64, 0.35);
  return mesh;
}

function createSplitLogs(scene: Scene) {
  // Batch by finish so the pile costs a handful of draw calls in both render modes.
  const finishes = [
    ["svetlý rez", "#d9b078"], ["medový rez", "#c79a65"], ["tmavší rez", "#b88a58"],
    ["letokruhy", "#9f764c"], ["kôra", "#554434"],
  ];
  const groups = finishes.map(() => ({ positions: [] as number[], indices: [] as number[] }));
  function face(group: number, vertices: Vector3[]) {
    const { positions, indices } = groups[group];
    const offset = positions.length / 3;
    for (const v of vertices) positions.push(v.x * MM_TO_M, v.y * MM_TO_M, v.z * MM_TO_M);
    for (let i = 2; i < vertices.length; i++) indices.push(offset, offset + i - 1, offset + i);
  }
  let seed = 6827;
  function random() {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    return seed / 4294967296;
  }
  function billet(x: number, y: number, w: number, h: number) {
    const frontZ = -depthMm / 2 + 27 + random() * 49;
    const length = 340 + random() * 55;
    const cut = Math.floor(random() * 3);
    const tilt = (random() - 0.5) * 0.18 + (random() < 0.5 ? Math.PI : 0);
    const cos = Math.cos(tilt), sin = Math.sin(tilt);
    // Two cleft faces meet at the pith. The natural, bark-covered arc forms the opposite edge.
    const profile = [
      [random() * 0.4 - 0.2, -0.5], [0.5, -0.23 + random() * 0.20],
      [0.46, 0.18], [0.25, 0.44], [-0.06, 0.50], [-0.34, 0.36], [-0.50, 0.03],
    ].map(([u, v]) => new Vector3(x + u * w * cos - v * h * sin, y + u * w * sin + v * h * cos, frontZ));
    const back = profile.map(p => new Vector3(p.x, p.y, p.z + length));
    const arc = profile.slice(1);
    let inner = arc.map(() => profile[0]);
    // End grain is part of the cap mesh so rings and bark remain visible at an oblique angle.
    for (const [radius, material] of [[0.34, cut], [0.354, 3], [0.64, cut], [0.654, 3], [0.94, cut], [1, 4]]) {
      const outer = arc.map(p => Vector3.Lerp(profile[0], p, radius));
      for (let i = 1; i < arc.length; i++) {
        face(material, inner[i] === profile[0]
          ? [inner[i], outer[i - 1], outer[i]]
          : [inner[i - 1], outer[i - 1], outer[i], inner[i]]);
      }
      inner = outer;
    }
    face(cut, [...back].reverse());
    for (let i = 0; i < profile.length; i++) {
      const next = (i + 1) % profile.length;
      face(i === 0 || next === 0 ? cut : 4, [profile[i], back[i], back[next], profile[next]]);
    }
  }
  for (const bayStart of [-endPostX, 0]) {
    const clearWidth = endPostX - postMm - 14;
    let rowBase = deckTopMm;
    const rows = bayStart === 0 ? 14 : 15;
    for (let row = 0; row < rows; row++) {
      const count = 7 + Math.floor(random() * 2);
      const weights = Array.from({ length: count }, () => 0.73 + random() * 0.54);
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      const rowHeight = 86 + random() * 16;
      let left = bayStart + postMm / 2 + 7;
      for (const weight of weights) {
        const cell = clearWidth * weight / total;
        billet(left + cell / 2, rowBase + rowHeight / 2, cell - 3, rowHeight + 4);
        left += cell;
      }
      rowBase += rowHeight - 9;
    }
  }
  return groups.map(({ positions, indices }, i) => {
    const [name, color] = finishes[i];
    const mesh = new Mesh(`${label} · štiepané polená · ${name}`, scene);
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    data.normals = normals;
    data.applyToMesh(mesh);
    mesh.material = finish(scene, `Palivové drevo · ${name}`, color, 0.96);
    return mesh;
  });
}

export function createFirewoodRack(scene: Scene) {
  const frame = createFrame(scene);
  const firewood = createSplitLogs(scene);
  const collider = CreateBox(`${label} · kolízia`, {
    width: widthMm * MM_TO_M, height: heightMm * MM_TO_M, depth: depthMm * MM_TO_M,
  }, scene);
  collider.isVisible = false;
  collider.isPickable = false;
  collider.checkCollisions = true;
  const { centerMm, along } = FIREWOOD_RACK;
  for (const mesh of [frame, ...firewood, collider]) {
    mesh.position.set(sceneXM(centerMm.x), EXTERIOR_RENDER_STABILITY.parcelGrassElevationM, sceneZM(centerMm.y));
    mesh.rotation.y = Math.atan2(along.y, along.x);
    mesh.receiveShadows = mesh !== collider;
  }
  collider.position.y += heightMm * MM_TO_M / 2;
  return { frame, firewood, collider };
}
