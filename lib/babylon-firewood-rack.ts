import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder.pure";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import { FIREWOOD_RACK, RETURN_RACK } from "./twin-active-site";
import { MM_TO_M, sceneXM, sceneZM } from "./twin-render-frame";
import { deriveJoinedRoofGeometry, type RoofPointMm } from "./twin-roof";

type Rack = typeof FIREWOOD_RACK | typeof RETURN_RACK;
const postMm = 37;
const deckTopMm = 155;
const soffitMm = FIREWOOD_RACK.heightMm - 110;
function spans({ widthMm, bays }: Rack) {
  const endPostX = widthMm / 2 - 40;
  return { endPostX, bayWidth: 2 * endPostX / bays };
}

function finish(scene: Scene, name: string, hex: string, roughness: number, metallic = 0) {
  const material = new PBRMaterial(name, scene);
  material.albedoColor = Color3.FromHexString(hex).toLinearSpace();
  material.roughness = roughness;
  material.metallic = metallic;
  return material;
}

// Rack-local +X follows the fence toward the wicket. The open front is at -Z.
function createFrame(scene: Scene, rack: Rack, joined: boolean) {
  const { widthMm, depthMm, heightMm, bays, rows, label } = rack;
  const { endPostX, bayWidth } = spans(rack);
  const parts: Mesh[] = [];
  function box(x: number, y: number, z: number, w: number, h: number, d: number, pitch = 0) {
    const mesh = CreateBox(label, { width: w * MM_TO_M, height: h * MM_TO_M, depth: d * MM_TO_M }, scene);
    mesh.position.set(x * MM_TO_M, y * MM_TO_M, z * MM_TO_M);
    mesh.rotation.x = pitch;
    parts.push(mesh);
  }
  const railZ = depthMm / 2 - 43;
  const roofRise = joined ? 0 : depthMm * .074;
  const slope = roofRise / depthMm;
  const pitch = -Math.atan(slope);
  const roofY = (z: number) => joined ? soffitMm + 6 : heightMm - 13 - roofRise / 2 + z * slope;

  // Both arms meet in a 60 × 50 post at the re-entrant corner. Each half
  // stays inside its own collision hull. No blank infill over the cut ends.
  const isReturn = joined && rows === 1;
  if (joined && rows === 2) {
    for (const y of [43, RETURN_RACK.depthMm - 43]) {
      box(y - widthMm / 2, soffitMm / 2, 15 - depthMm / 2, 50, soffitMm, 30);
    }
  }

  for (let index=0;index<=bays;index++) {
    const shared = isReturn && index === bays;
    const x = shared ? widthMm/2 - 15 : -endPostX+index*bayWidth;
    for (const z of rows === 1 ? [-railZ,railZ] : [-railZ,0,railZ]) {
      if (joined && rows === 2 && index === 0 && z === -railZ) continue;
      if (shared) {
        box(x, soffitMm / 2, z, 30, soffitMm, 50);
        continue;
      }
      const uprightHeight = roofY(z) - 12;
      box(x, uprightHeight / 2, z, postMm, uprightHeight, postMm);
      box(x, 5, z, 73, 10, 73);
    }
    for (const y of [deckTopMm - 30, 560, 1020, 1400]) {
      if (rows === 1) box(x, y, 0, 28, 28, 2 * railZ - postMm);
      else for (const side of [-1,1])box(x, y, side * railZ / 2, 28, 28, railZ - postMm);
    }
    box(x, roofY(0) - 19, 0, shared ? 30 : postMm, 26, 2 * railZ - postMm, pitch);
  }
  const extension = isReturn ? 25 : 0;
  for(let i=0;i<=3*rows;i++){
    box(extension/2,deckTopMm-22,-railZ+i*2*railZ/(3*rows),2*endPostX+extension,44,36);
  }
  for (const z of [-railZ, railZ]) {
    box(extension/2, roofY(z) - 25, z, 2 * endPostX+extension, 36, 26);
  }
  for(const height of [325,765,1195])box(extension/2,height,railZ,2*endPostX+extension,25,30);
  if (!joined) {
    // Standalone racks have an independent lean-to cover.
    box(0, roofY(0), 0, widthMm, 8, depthMm - 3, pitch);
    for (const z of [-depthMm / 2 + 3, depthMm / 2 - 3]) {
      box(0, roofY(z) - 10, z, widthMm, 24, 4);
    }
    const seams=Math.ceil(widthMm/300);
    for(let i=0;i<=seams;i++){
      const x=-widthMm/2+6+i*(widthMm-12)/seams;
      box(x, roofY(0) + 7, 0, 7, 9, depthMm - 14, pitch);
    }
  }
  const mesh = Mesh.MergeMeshes(parts, true)!;
  mesh.name = `${label} · oceľový rám${joined ? "" : " a strieška"}`;
  mesh.material = finish(scene, "Stojan · antracitová oceľ", "#464b4b", 0.64, 0.35);
  return mesh;
}

function createSplitLogs(scene: Scene, rack: Rack) {
  const { depthMm, heightMm, bays, label } = rack;
  const { endPostX, bayWidth } = spans(rack);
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
  let seed = rack.rows === 1 ? 2911 : 6827;
  function random() {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    return seed / 4294967296;
  }
  function billet(x: number, y: number, w: number, h: number, rowZ:number) {
    const frontZ = rowZ + 32 + random() * 18;
    const length = 345 + random() * 30;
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
  // The return has one full-length row, with the cut ends facing the yard.
  const offsets = rack.rows === 1 ? [-depthMm/2] : [-depthMm/2,0];
  for (let bay=0;bay<bays;bay++)for(const rowZ of offsets) {
    const bayStart=-endPostX+bay*bayWidth;
    const clearWidth = bayWidth - postMm - 14;
    let rowBase = deckTopMm;
    const rows = 14+(bay%2);
    for (let row = 0; row < rows; row++) {
      const count = 7 + Math.floor(random() * 2);
      const weights = Array.from({ length: count }, () => 0.73 + random() * 0.54);
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      const rowHeight = 83 + random() * 14;
      if(rowBase + rowHeight + 8 > heightMm - 125)break;
      let left = bayStart + postMm / 2 + 7;
      for (const weight of weights) {
        const cell = clearWidth * weight / total;
        billet(left + cell / 2, rowBase + rowHeight / 2, cell - 3, rowHeight + 4,rowZ);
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

export function createFirewoodRack(scene: Scene, rack: Rack = FIREWOOD_RACK, joined = false) {
  const { widthMm, depthMm, heightMm, label, centerMm, along, baseMm } = rack;
  const frame = createFrame(scene, rack, joined);
  const firewood = createSplitLogs(scene, rack);
  const collider = CreateBox(`${label} · kolízia`, {
    width: widthMm * MM_TO_M, height: heightMm * MM_TO_M, depth: depthMm * MM_TO_M,
  }, scene);
  collider.isVisible = false;
  collider.isPickable = false;
  collider.checkCollisions = true;
  for (const mesh of [frame, ...firewood, collider]) {
    mesh.position.set(sceneXM(centerMm.x), baseMm * MM_TO_M, sceneZM(centerMm.y));
    mesh.rotation.y = Math.atan2(along.y, along.x);
    mesh.receiveShadows = mesh !== collider;
  }
  collider.position.y += heightMm * MM_TO_M / 2;
  return { frame, firewood, collider };
}

function createJoinedCanopy(scene: Scene) {
  const { centerMm, baseMm, heightMm, footprintMm } = FIREWOOD_RACK;
  const [west, , valley] = RETURN_RACK.footprintMm;
  // Use the house's four roof planes, with meeting ridges and seams clipped
  // against the hip and valley. The two spans have different pitches.
  const roof = deriveJoinedRoofGeometry({
    minXmm: west.x, maxXmm: footprintMm[0].x,
    frontEaveYmm: west.y, mainRidgeYmm: RETURN_RACK.centerMm.y, gardenEaveYmm: valley.y,
    wingInnerEaveXmm: valley.x, wingRidgeXmm: centerMm.x, wingEndYmm: footprintMm[1].y,
    eavesElevationMm: soffitMm + 25, ridgeElevationMm: heightMm - 14,
    mainSeamInsetMm: 130, mainSeamSpacingMm: 270,
    wingSeamInsetMm: 100, wingSeamSpacingMm: 270,
  });
  const positions: number[] = [], indices: number[] = [];
  function face(points: readonly RoofPointMm[]) {
    const start = positions.length / 3;
    for (const p of points) {
      positions.push((p.xMm-centerMm.x)*MM_TO_M, p.elevationMm*MM_TO_M, (centerMm.y-p.yMm)*MM_TO_M);
    }
    for (let i=2;i<points.length;i++) indices.push(start, start+i-1, start+i);
  }
  const lower = (p: RoofPointMm) => ({...p, elevationMm: soffitMm});
  const rim = new Map<string, [RoofPointMm,RoofPointMm]>();
  for (const {vertexIndices} of roof.faces) {
    const points = vertexIndices.map(i => roof.vertices[i]);
    face(points.map(lower));
    face([...points].reverse());
    // Cancel shared edges. A single fascia follows the outside contour.
    points.forEach((a,i)=>{
      const b = points[(i+1)%points.length];
      if (!rim.delete(b.id+'/'+a.id)) rim.set(a.id+'/'+b.id,[a,b]);
    });
  }
  for (const [a,b] of rim.values()) face([a,b,lower(b),lower(a)]);

  // Raised folds and broader ridge flashings. The feet extend into the sheet
  // so even the diagonal trim sits flush against both neighbouring pitches.
  function trim(a: RoofPointMm, b: RoofPointMm, width: number, rise: number, start: number, end: number) {
    const x = b.xMm-a.xMm, y = b.yMm-a.yMm, length = Math.hypot(x,y);
    if (length <= start+end) return;
    const point = (at: number, side: number): RoofPointMm => ({
      xMm: a.xMm+(x*at-y*side*width/2)/length,
      yMm: a.yMm+(y*at+x*side*width/2)/length,
      elevationMm: a.elevationMm+(b.elevationMm-a.elevationMm)*at/length+rise,
    });
    const top = [point(start,-1),point(length-end,-1),point(length-end,1),point(start,1)];
    const bottom = top.map(p=>({...p, elevationMm: p.elevationMm-rise-10}));
    face([...top].reverse());
    face(bottom);
    top.forEach((p,i)=>{
      const j = (i+1)%top.length;
      face([p,top[j],bottom[j],bottom[i]]);
    });
  }
  for (const {start,end} of roof.seamSegments) trim(start,end,7,9,22,22);
  const [main,wing] = roof.ridges;
  const v = roof.vertices;
  trim(v[main.startVertexIndex],v[main.endVertexIndex],44,14,2,22);
  trim(v[wing.startVertexIndex],v[wing.endVertexIndex],44,14,-22,2);
  trim(v[roof.hip.startVertexIndex],v[roof.hip.endVertexIndex],36,12,24,38);
  trim(v[roof.valley.startVertexIndex],v[roof.valley.endVertexIndex],24,5,26,24);

  const mesh = new Mesh("Drevník do L · spojená sedlová strecha",scene);
  const data = new VertexData(), normals: number[] = [];
  VertexData.ComputeNormals(positions,indices,normals);
  data.positions=positions;
  data.indices=indices;
  data.normals=normals;
  data.applyToMesh(mesh);
  mesh.position.set(sceneXM(centerMm.x),baseMm*MM_TO_M,sceneZM(centerMm.y));
  mesh.material=finish(scene,"Drevník · falcovaná krytina","#414950",.52,.42);
  mesh.receiveShadows=true;
  return mesh;
}

export function createWoodcourtRack(scene: Scene) {
  const long = createFirewoodRack(scene,FIREWOOD_RACK,true);
  const short = createFirewoodRack(scene,RETURN_RACK,true);
  return { long, short, roof: createJoinedCanopy(scene) };
}
