// Both renderers use the same patterns. The dense tessellation and centimetre
// coordinate conversion are specific to the native GeometryScript import.
import { createHash } from 'node:crypto';
import { readFile,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { require as load } from 'tsx/cjs/api';

const { salon, finishes } = load('../../lib/salon/index.ts', import.meta.url);
const { drivewayGrate } = load('../../lib/rainwater-geometry.ts', import.meta.url);
const { SCENE_CENTER_MM: frame } = load('../../lib/twin-render-frame.ts', import.meta.url);
const { LIVING_LAYOUTS } = load('../../lib/twin-living-layouts.ts', import.meta.url);
const root = resolve(import.meta.dirname,'../..');
export const files = ['lib/salon/index.ts','lib/salon/sofa.ts','lib/salon/tables.ts','lib/salon/mesh.ts',
  'lib/twin-living-layouts.ts','lib/twin-render-frame.ts','lib/rainwater-geometry.ts','lib/rainwater-site.ts','lib/roof-metalwork.ts'];
const cm = ([x,y,z]) => [(x-frame.x)/10,(frame.y-y)/10,z/10];

export async function salonModel() {
  const sources = {};
  for (const file of files) {
    sources[file] = createHash('sha256').update(await readFile(resolve(root,file))).digest('hex');
  }
  const pieces = {};
  for (const [id,part] of Object.entries(salon(true))) {
    const {label,finish,vertices,indices,uvs,shade} = part;
    pieces[id] = {label,finish,vertices:vertices.map(([x,y,z])=>[x,-y,z]),indices,uvs,shade};
  }
  for (const [id,sheet] of Object.entries(drivewayGrate())) {
    const {label,vertices,indices,uvs} = sheet;
    pieces[id] = {label,finish:id,vertices:vertices.map(cm),indices,uvs,shade:vertices.map(()=>1)};
  }
  const {x0,y0,x1,y1} = LIVING_LAYOUTS.B.coffeeTableGuardRectMm;
  const guard = { min:cm([x0,y1,-2000]),max:cm([x1,y0,4000]) };
  return {sources,pieces,finishes,guard};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = await salonModel();
  const parts = Object.values(model.pieces);
  await writeFile(process.argv[2], JSON.stringify(model));
  console.log({pieces:parts.length,triangles:parts.reduce((n,p)=>n+p.indices.length/3,0),guard:model.guard});
}
