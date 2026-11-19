// Separate diagnostic pass for two-sided materials. It never edits geometry:
// opposite-facing construction contacts need exposure review before repair.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseObjTriangles } from './surface-overlap-audit.mjs';

const [directoryArg,reportArg,outputArg]=process.argv.slice(2);
assert(directoryArg&&reportArg&&outputArg,'Use opposite-surface-review.mjs <native-export-dir> <opposite-audit.json> <review.json>');
const directory=resolve(directoryArg),scene=JSON.parse(await readFile(resolve(directory,'scene.json'),'utf8'));
const audit=JSON.parse(await readFile(resolve(reportArg),'utf8'));
const rows=new Map(scene.objects.map(row=>[row.id,row]));
const findings=audit.findings.filter(finding=>finding.oppositeTrianglePairs>0
  &&finding.objectIds.some(id=>rows.get(id).native.materials.some(material=>material.twoSided)));
const needed=new Set(findings.flatMap(finding=>finding.objectIds)),byObject=new Map();
const allTriangles=parseObjTriangles(await readFile(resolve(directory,'dom-mm.obj'),'utf8'));
for(const [index,triangle] of allTriangles.entries()) {
  if(!needed.has(triangle.objectId))continue;
  triangle.index=index;
  const list=byObject.get(triangle.objectId)??[];list.push(triangle);byObject.set(triangle.objectId,list);
}
const topology=new Map(),uniqueGeometry=new Map();
for(const id of needed) {
  const row=rows.get(id),origin=row.boundsMm.min,edges=new Map(),seenTriangles=new Set(),uniqueTriangles=[];let volume=0;
  for(const triangle of byObject.get(id)??[]) {
    const vertices=triangle.points.map(point=>point.map(value=>Math.round(value*1000)).join(','));
    const triangleKey=[...vertices].sort().join('/');
    if(seenTriangles.has(triangleKey))continue;
    seenTriangles.add(triangleKey);uniqueTriangles.push(triangle);
    const p=triangle.points.map(point=>point.map((v,i)=>v-origin[i]));
    const cross=[p[1][1]*p[2][2]-p[1][2]*p[2][1],p[1][2]*p[2][0]-p[1][0]*p[2][2],p[1][0]*p[2][1]-p[1][1]*p[2][0]];
    volume+=p[0].reduce((sum,v,i)=>sum+v*cross[i],0)/6;
    for(let edge=0;edge<3;edge++) {
      const a=vertices[edge],b=vertices[(edge+1)%3];if(a===b)continue;
      const key=a<b?a+'/'+b:b+'/'+a;edges.set(key,(edges.get(key)??0)+1);
    }
  }
  const unpairedEdgeCount=[...edges.values()].filter(count=>count!==2).length;
  const minimumExtentMm=Math.min(...row.boundsMm.min.map((v,i)=>row.boundsMm.max[i]-v));
  uniqueGeometry.set(id,uniqueTriangles);
  topology.set(id,{minimumExtentMm,signedVolumeMm3:volume,absoluteVolumeMm3:Math.abs(volume),unpairedEdgeCount,
    inputTriangles:byObject.get(id)?.length??0,uniqueGeometricTriangles:uniqueTriangles.length,
    reverseOrIdenticalDuplicateTriangles:(byObject.get(id)?.length??0)-uniqueTriangles.length,
    kind:minimumExtentMm<.05?'thin-planar-surface':unpairedEdgeCount===0&&Math.abs(volume)>1
      ?'closed-solid':'open-or-nonmanifold-surface'});
}
// Parity works for either native winding convention. Generic non-axis rays
// avoid box diagonals; matching distances are welded to count one surface.
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const direction=[.831,.373,.417];
const pointInside=(point,id)=>{
  const row=rows.get(id);
  if(!row.boundsMm.min.every((v,i)=>point[i]>v+.01&&point[i]<row.boundsMm.max[i]-.01))return false;
  const hits=[];
  for(const triangle of uniqueGeometry.get(id)??[]) {
    const e1=sub(triangle.points[1],triangle.points[0]),e2=sub(triangle.points[2],triangle.points[0]);
    const h=cross(direction,e2),a=dot(e1,h);if(Math.abs(a)<1e-9)continue;
    const f=1/a,s=sub(point,triangle.points[0]),u=f*dot(s,h);if(u< -1e-8||u>1+1e-8)continue;
    const q=cross(s,e1),v=f*dot(direction,q);if(v< -1e-8||u+v>1+1e-8)continue;
    const t=f*dot(e2,q);if(t>1e-6)hits.push(t);
  }
  hits.sort((a,b)=>a-b);
  return hits.filter((t,i)=>i===0||t-hits[i-1]>.01).length%2===1;
};
const sameTriangle=(a,b)=>a.points.every(point=>b.points.some(other=>point.every((value,i)=>Math.abs(value-other[i])<.01)));
const counts={};
const reviewed=findings.map(finding=>{
  const objects=finding.objectIds.map(id=>rows.get(id));
  const samples=finding.exposure.samples.filter(sample=>sample.oppositeFacing);
  const closedParticipantIds=finding.objectIds.filter(id=>topology.get(id).kind==='closed-solid');
  const paritySamples=samples.map(sample=>({...sample,
    windingIndependentParticipantCoverIds:closedParticipantIds.filter(id=>pointInside(sample.exteriorProbePointMm,id))}));
  const exposed=paritySamples.filter(sample=>!sample.windingIndependentParticipantCoverIds.length);
  const reversedSamples=finding.faces.filter(face=>face.oppositeFacing
    &&sameTriangle(...face.triangleIndices.map(index=>allTriangles[index]))).length;
  const dynamic=objects.some(row=>row.native.dynamic||!row.native.mobility?.includes('STATIC'));
  const opaque=objects.every(row=>row.native.materials.every(material=>material.blend.includes('BLEND_OPAQUE')));
  const status=!samples.length?'opposite-contact-needs-unsampled-face-check':!exposed.length
    ?'opposite-contact-covered-on-both-probed-sides':reversedSamples&&objects.every(row=>topology.get(row.id).absoluteVolumeMm3<1)
      ?'reverse-paired-zero-volume-double-sided-geometry':dynamic?'exposed-moving-opposite-contact-needs-track-review'
      :!opaque?'exposed-transparent-opposite-contact-needs-optical-review':'exposed-opaque-two-sided-opposite-contact';
  counts[status]=(counts[status]??0)+1;
  return {objectIds:finding.objectIds,objects:objects.map(row=>({id:row.id,name:row.name,native:row.native,
    topology:topology.get(row.id)})),status,oppositeTrianglePairs:finding.oppositeTrianglePairs,
    overlapAreaMm2:finding.overlapAreaMm2,oppositeProbeCount:samples.length,
    reverseDuplicateTriangleSampleCount:reversedSamples,exposedOppositeProbeCount:exposed.length,exposedSamples:exposed,
    coveringObjects:finding.exposure.coveringObjects};
});
const result={schemaVersion:1,status:'opposite-two-sided-material-contacts-reviewed',
  scope:'Opposite-facing overlap review only. Probes test both sides of shared planes; closed solid contacts are retained. Topology checks use actual welded world triangles. Largest-face sampling is diagnostic and does not justify deleting all opposite faces.',
  sourceReport:resolve(reportArg),counts,findings:reviewed};
await writeFile(resolve(outputArg),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({counts,objectPairs:reviewed.length,exposedOpaque:reviewed.filter(row=>row.status==='exposed-opaque-two-sided-opposite-contact')
  .map(row=>({ids:row.objectIds,names:row.objects.map(o=>o.name),topology:row.objects.map(o=>o.topology.kind),areaMm2:row.overlapAreaMm2}))},null,2));
