import { fileURLToPath } from 'node:url';

const helper=fileURLToPath(new URL('../lib/kitchen-wall-alignment.ts',import.meta.url));
const kitchenStart='export const KITCHEN_RUN: KitchenRun = Object.freeze({';
const kitchenEnd='\n});\n\n/**\n * Client heating concept';
const studyRect='<Box r={rect(23000,10900,25450,11500)}/>';
const marker='/* dom-archive-kitchen-wall-aligned */';

/** Apply the requested kitchen correction while keeping the pinned source snapshots byte-identical. */
export function correctArchivedKitchenView(code,id){
  if(code.includes(marker))return null;
  const path=id.split('?')[0].replaceAll('\\','/');
  if(/^.*\/versions\/v[12]\/lib\/twin-interior\.ts$/.test(path)){
    if(!code.includes(kitchenStart)||!code.includes(kitchenEnd))throw new Error(`Archived kitchen source changed: ${path}`);
    return `${marker}\nimport { alignArchivedKitchenRunToWall } from ${JSON.stringify(helper)};\n`+
      code.replace(kitchenStart,'export const KITCHEN_RUN: KitchenRun = Object.freeze(alignArchivedKitchenRunToWall({')
        .replace(kitchenEnd,'\n}, INTERIOR_WALLS));\n\n/**\n * Client heating concept');
  }
  if(/^.*\/versions\/v[12]\/lib\/babylon-interior\.ts$/.test(path)){
    const fridgeDepth='fridgeUnit.y1 - fridgeUnit.y0 - 20,';
    if(!code.includes(fridgeDepth))throw new Error(`Archived fridge source changed: ${path}`);
    // The centered historical box left 10 mm behind the fridge as well. Match
    // its declared footprint so neither the plan nor the visible body has a gap.
    return `${marker}\n`+code.replace(fridgeDepth,'fridgeUnit.y1 - fridgeUnit.y0,');
  }
  if(/^.*\/versions\/v2\/app\/koncept-2d\/(?:standard|experiment)-studio\.tsx$/.test(path)){
    if(!code.includes(studyRect)||!code.startsWith("'use client';"))throw new Error(`Archived kitchen study source changed: ${path}`);
    return code.replace("'use client';",`'use client';\n\n${marker}\nimport { studyKitchenRunRect } from ${JSON.stringify(helper)};`)
      .replace(studyRect,'<Box r={studyKitchenRunRect(model.walls)} data-kitchen-back="wall-aligned"/>');
  }
  return null;
}

/** @returns {import('vite').Plugin} */
export function archivedKitchenViewCorrection(){
  return {name:'archived-kitchen-wall-alignment',enforce:'pre',transform:correctArchivedKitchenView};
}
