// Detect competing same-facing surfaces in an exported source OBJ. Bounds only
// accelerate candidates: a finding requires positive clipped triangle area.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const sub = (a,b) => a.map((v,i)=>v-b[i]);
const dot = (a,b) => a.reduce((v,x,i)=>v+x*b[i],0);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const signedArea = p => p.reduce((a,v,i)=>{const w=p[(i+1)%p.length];return a+v[0]*w[1]-w[0]*v[1];},0)/2;
const side = (a,b,p) => (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export function clipTriangle(subject, clip) {
  let polygon=subject;
  const orientation=Math.sign(signedArea(clip));
  for(let i=0;i<3 && polygon.length;i++) {
    const a=clip[i],b=clip[(i+1)%3],input=polygon;polygon=[];
    for(let j=0;j<input.length;j++) {
      const p=input[j],q=input[(j+1)%input.length];
      const dp=side(a,b,p)*orientation,dq=side(a,b,q)*orientation;
      if(dp>=-1e-7)polygon.push(p);
      if((dp>1e-7&&dq< -1e-7)||(dp< -1e-7&&dq>1e-7)) {
        const t=dp/(dp-dq);polygon.push(p.map((v,k)=>v+t*(q[k]-v)));
      }
    }
  }
  return polygon;
}

export function parseObjTriangles(obj) {
  const vertices=[],triangles=[];let objectId=null;
  for(const line of obj.split('\n')) {
    if(line.startsWith('v '))vertices.push(line.slice(2).trim().split(/\s+/).map(Number));
    else if(line.startsWith('o '))objectId=line.slice(2).trim();
    else if(line.startsWith('f ')) {
      const face=line.slice(2).trim().split(/\s+/).map(value=>{const i=Number(value.split('/')[0]);return vertices[i<0?vertices.length+i:i-1];});
      for(let j=1;j<face.length-1;j++)triangles.push({objectId,points:[face[0],face[j],face[j+1]]});
    }
  }
  return triangles;
}

export function auditTriangles(triangles, objects, { planeToleranceMm=.15, normalTolerance=1e-5,
  minimumAreaMm2=1, cellSizeMm=500, includeSelfOverlaps=false, includeOppositeFaces=false, onOverlap }={}) {
  const rows=new Map(objects.map(row=>[row.id,row])),buckets=new Map(),neighborCache=new Map(),findings=new Map();
  const adjacentKeys=coordinates=>{
    const keys=[];
    for(let nx=-1;nx<=1;nx++)for(let ny=-1;ny<=1;ny++)for(let nz=-1;nz<=1;nz++)
      keys.push((coordinates[0]+nx)+','+(coordinates[1]+ny)+','+(coordinates[2]+nz));
    return keys;
  };
  let enabledTriangles=0,degenerateTriangles=0,candidateChecks=0,triangleOverlaps=0;
  for(let index=0;index<triangles.length;index++) {
    const triangle=triangles[index],row=rows.get(triangle.objectId);
    if(!row?.enabled)continue;
    const raw=cross(sub(triangle.points[1],triangle.points[0]),sub(triangle.points[2],triangle.points[0]));
    const length=Math.hypot(...raw);if(length<1e-7){degenerateTriangles++;continue;}
    enabledTriangles++;
    const rawNormal=raw.map(v=>v/length),normal=[...rawNormal];
    if(includeOppositeFaces) {
      const dominant=normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)));
      if(normal[dominant]<0)for(let axis=0;axis<3;axis++)normal[axis]*=-1;
    }
    const plane=dot(normal,triangle.points[0]);
    const axis=normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)));
    const axes=[0,1,2].filter(v=>v!==axis),projected=triangle.points.map(p=>axes.map(i=>p[i]));
    const min=axes.map((_,i)=>Math.min(...projected.map(p=>p[i]))),max=axes.map((_,i)=>Math.max(...projected.map(p=>p[i])));
    const normalCoordinates=normal.map(v=>Math.round(v/normalTolerance)),normalKey=normalCoordinates.join(',');
    const bounds=[0,1,2].map(axis=>[Math.min(...triangle.points.map(p=>p[axis])),Math.max(...triangle.points.map(p=>p[axis]))]);
    const ranges=bounds.map(([min,max])=>[Math.floor((min-planeToleranceMm)/cellSizeMm),Math.floor((max+planeToleranceMm)/cellSizeMm)]);
    const cellCount=ranges.reduce((product,[min,max])=>product*(max-min+1),1),seen=new Set();
    // Adjacent orientation buckets avoid normal-rounding blind spots. World
    // cells deliberately omit plane-distance hashing: tiny normal differences
    // far from the origin can otherwise move a genuinely shared plane by many
    // distance buckets, despite satisfying the exact point-to-plane check.
    let neighbors=neighborCache.get(normalKey);
    if(!neighbors) {
      neighbors=adjacentKeys(normalCoordinates).flatMap(key=>buckets.has(key)?[buckets.get(key)]:[]);
      neighborCache.set(normalKey,neighbors);
    }
    for(const group of neighbors) {
      const candidates=[];
      if(cellCount>256)for(const other of group.all)candidates.push(other);
      else {
        candidates.push(...group.large);
        for(let x=ranges[0][0];x<=ranges[0][1];x++)for(let y=ranges[1][0];y<=ranges[1][1];y++)for(let z=ranges[2][0];z<=ranges[2][1];z++)
          for(const other of group.cells.get(x+','+y+','+z)??[])candidates.push(other);
      }
      for(const other of candidates) {
        if(other.objectId===triangle.objectId&&!includeSelfOverlaps)continue;
        if(bounds[0][1]<other.bounds[0][0]-planeToleranceMm||bounds[0][0]>other.bounds[0][1]+planeToleranceMm
          ||bounds[1][1]<other.bounds[1][0]-planeToleranceMm||bounds[1][0]>other.bounds[1][1]+planeToleranceMm
          ||bounds[2][1]<other.bounds[2][0]-planeToleranceMm||bounds[2][0]>other.bounds[2][1]+planeToleranceMm)continue;
        if(normal[0]*other.normal[0]+normal[1]*other.normal[1]+normal[2]*other.normal[2]<1-1e-8)continue;
        const p=other.points[0];
        if(Math.abs(normal[0]*p[0]+normal[1]*p[1]+normal[2]*p[2]-plane)>planeToleranceMm)continue;
        if(seen.has(other.index))continue;seen.add(other.index);
        if(min[0]>=other.bounds[axes[0]][1]-1e-7||max[0]<=other.bounds[axes[0]][0]+1e-7
          ||min[1]>=other.bounds[axes[1]][1]-1e-7||max[1]<=other.bounds[axes[1]][0]+1e-7)continue;
        candidateChecks++;
        const separation=Math.max(...other.points.map(point=>Math.abs(dot(normal,point)-plane)),
          ...triangle.points.map(point=>Math.abs(dot(other.normal,point)-other.plane)));
        if(separation>planeToleranceMm)continue;
        const otherProjected=other.points.map(p=>axes.map(i=>p[i]));
        const polygon=clipTriangle(projected,otherProjected);
        if(polygon.length<3)continue;
        const area=Math.abs(signedArea(polygon))/Math.abs(normal[axis]);
        if(area<minimumAreaMm2)continue;
        triangleOverlaps++;
        const oppositeFacing=dot(rawNormal,other.rawNormal)<0;
        onOverlap?.({triangleIndex:index,otherTriangleIndex:other.index,areaMm2:area,...(includeOppositeFaces?{oppositeFacing}:{})});
        const ids=[triangle.objectId,other.objectId].sort(),key=ids.join(':');
        const entry=findings.get(key)??{objectIds:ids,objects:ids.map(id=>({id,name:rows.get(id).name,
          group:rows.get(id).group,materialNames:rows.get(id).materialNames,metadata:rows.get(id).metadata})),
          overlapAreaMm2:0,trianglePairs:0,oppositeTrianglePairs:0,maximumPlaneSeparationMm:0,faces:[]};
        entry.overlapAreaMm2+=area;entry.trianglePairs++;
        if(oppositeFacing)entry.oppositeTrianglePairs++;
        entry.maximumPlaneSeparationMm=Math.max(entry.maximumPlaneSeparationMm,separation);
        if(entry.faces.length<6||area>entry.faces.at(-1).overlapAreaMm2) {
          const centroid2d=polygon.reduce((a,p)=>a.map((v,i)=>v+p[i]/polygon.length),[0,0]);
          const point=[0,0,0];axes.forEach((v,i)=>point[v]=centroid2d[i]);
          point[axis]=(plane-axes.reduce((sum,v)=>sum+normal[v]*point[v],0))/normal[axis];
          entry.faces.push({normal,pointMm:point,overlapAreaMm2:area,triangleIndices:[index,other.index],
            ...(includeOppositeFaces?{oppositeFacing,probeBothSides:true}:{})});
          entry.faces.sort((a,b)=>b.overlapAreaMm2-a.overlapAreaMm2);entry.faces.length=Math.min(6,entry.faces.length);
        }
        findings.set(key,entry);
      }
    }
    let group=buckets.get(normalKey);
    if(!group) {
      group={cells:new Map(),large:[],all:[]};buckets.set(normalKey,group);
      // Cached lists contain live group references. Only a newly created
      // orientation group changes neighboring membership; invalidate all 27
      // affected query keys, including a cache populated before this group.
      for(const key of adjacentKeys(normalCoordinates))neighborCache.delete(key);
    }
    const item={...triangle,index,normal,rawNormal,plane,bounds};
    group.all.push(item);
    if(cellCount>256)group.large.push(item);
    else for(let x=ranges[0][0];x<=ranges[0][1];x++)for(let y=ranges[1][0];y<=ranges[1][1];y++)for(let z=ranges[2][0];z<=ranges[2][1];z++) {
      const key=x+','+y+','+z,cell=group.cells.get(key)??[];cell.push(item);group.cells.set(key,cell);
    }
  }
  return {statistics:{inputTriangles:triangles.length,enabledTriangles,degenerateTriangles,candidateChecks,triangleOverlaps},
    settings:{planeToleranceMm,normalTolerance,minimumAreaMm2,cellSizeMm,includeSelfOverlaps,includeOppositeFaces},
    findings:[...findings.values()].sort((a,b)=>b.overlapAreaMm2-a.overlapAreaMm2)};
}

function rayTriangle(origin,direction,points) {
  const e1=sub(points[1],points[0]),e2=sub(points[2],points[0]),h=cross(direction,e2),a=dot(e1,h);
  if(Math.abs(a)<1e-9)return null;
  const f=1/a,s=sub(origin,points[0]),u=f*dot(s,h);if(u< -1e-8||u>1+1e-8)return null;
  const q=cross(s,e1),v=f*dot(direction,q);if(v< -1e-8||u+v>1+1e-8)return null;
  const t=f*dot(e2,q);return t>1e-6?{t,exit:dot(cross(e1,e2),direction)>0}:null;
}

// A point slightly outside the shared face can still lie inside another solid.
// For watertight outward-wound geometry its nearest generic ray hit is an exit.
// This refines exposure without treating a bounding box as the actual shape.
export function classifyExposure(audit,triangles,objects,materials={}) {
  const rows=new Map(objects.map(row=>[row.id,row])),byObject=new Map();
  for(const triangle of triangles){const list=byObject.get(triangle.objectId)??[];list.push(triangle);byObject.set(triangle.objectId,list);}
  const opaque=objects.filter(row=>row.enabled&&(row.native?.materials?.length
    ?row.native.materials.every(material=>material.blend?.includes('BLEND_OPAQUE'))
    :row.materialSlots?.length&&row.materialSlots.every(id=>(materials[id]?.alpha??1)>.99)));
  const direction=[.831,.373,.417];
  const blockersAt=point=>opaque.filter(row=>row.boundsMm.min.every((v,i)=>point[i]>v+.05&&point[i]<row.boundsMm.max[i]-.05))
    .filter(row=>{
      let nearest=null;
      for(const triangle of byObject.get(row.id)??[]){const hit=rayTriangle(point,direction,triangle.points);if(hit&&(!nearest||hit.t<nearest.t))nearest=hit;}
      return nearest?.exit;
    }).map(row=>row.id);
  return audit.findings.map(finding=>{
    const samples=finding.faces.flatMap(face=>(face.probeBothSides?[-1,1]:[1]).map(sign=>{const point=face.pointMm.map((v,i)=>v+face.normal[i]*.5*sign);
      return {...face,probeSign:sign,exteriorProbePointMm:point,coveringSolidIds:blockersAt(point)};}));
    const exposedSamples=samples.filter(sample=>!sample.coveringSolidIds.length);
    return {...finding,exposure:{status:exposedSamples.length?'potentially-exposed-competing-faces':'sampled-overlap-covered-by-opaque-solids',
      exposedSampleCount:exposedSamples.length,sampleCount:samples.length,
      coveringObjects:[...new Set(samples.flatMap(s=>s.coveringSolidIds))].map(id=>({id,name:rows.get(id).name})),samples}};
  });
}

export function classifyNativeVisibility(audit,representations) {
  const active=new Map();
  for(const row of representations.filter(r=>r.active)) {
    assert(!active.has(row.id),'Multiple active native representations for '+row.id);active.set(row.id,row);
  }
  return audit.findings.map(finding=>{
    const nativeRepresentations=finding.objectIds.map(id=>{const row=active.get(id);return row?{id,actor:row.actor,
      name:row.name,mesh:row.mesh,materials:row.materials,kind:row.mesh.includes('/Geometry/brezi-twin/')?'original-source':'native-derived'}
      :{id,kind:'no-visible-source-representation'};});
    return {...finding,nativeRepresentations,nativeDisposition:nativeRepresentations.some(r=>r.kind==='no-visible-source-representation')
      ?'source-pair-not-concurrently-visible':nativeRepresentations.some(r=>r.kind==='native-derived')
        ?'requires-native-derived-triangle-check':'original-source-pair-visible'};
  });
}

export async function auditSourceDirectory(directory, outputPath, options={}) {
  const source=resolve(directory),sceneBytes=await readFile(resolve(source,'scene.json'));
  const objBytes=await readFile(resolve(source,'dom-mm.obj')),scene=JSON.parse(sceneBytes);
  assert.deepEqual(scene.activeDesign,{variant:'C',heatingLayout:'B',livingLayout:'B'});
  const triangles=parseObjTriangles(objBytes.toString());
  const result={schemaVersion:1,status:'same-facing-positive-area-triangle-overlaps-detected',
    scope:'Actual enabled exported triangles only. '+(options.includeOppositeFaces
      ?'Opposite-facing contacts are included for two-sided material review, with probes on both sides. '
      :'Opposite-facing contacts are excluded. ')
      +'Edge-only contacts are excluded. Findings require semantic/exposure review before repair; overlap alone does not establish visible flicker.',
    activeDesign:scene.activeDesign,source:{directory:source,sceneSha256:sha(sceneBytes),objSha256:sha(objBytes)},
    ...auditTriangles(triangles,scene.objects,options)};
  result.findings=classifyExposure(result,triangles,scene.objects,scene.materials);
  if(options.nativeVisibilityPath) {
    const bytes=await readFile(resolve(options.nativeVisibilityPath));
    result.nativeVisibility={path:resolve(options.nativeVisibilityPath),sha256:sha(bytes)};
    result.findings=classifyNativeVisibility(result,JSON.parse(bytes));
  }
  if(outputPath)await writeFile(resolve(outputPath),JSON.stringify(result,null,2)+'\n');
  return result;
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const [directory,outputPath,...flags]=process.argv.slice(2);assert(directory,'Use surface-overlap-audit.mjs <source-export-directory> [report.json] [--plane-tolerance-mm=.01] [--include-self] [--include-opposite] [--native-visibility=path]');
  const options={includeSelfOverlaps:flags.includes('--include-self'),includeOppositeFaces:flags.includes('--include-opposite')};
  for(const flag of flags) {
    if(flag.startsWith('--plane-tolerance-mm='))options.planeToleranceMm=Number(flag.split('=')[1]);
    if(flag.startsWith('--native-visibility='))options.nativeVisibilityPath=flag.slice('--native-visibility='.length);
  }
  assert(!('planeToleranceMm' in options)||Number.isFinite(options.planeToleranceMm)&&options.planeToleranceMm>0,'Plane tolerance must be positive');
  const result=await auditSourceDirectory(directory,outputPath,options);
  console.log(JSON.stringify({source:result.source,...result.statistics,pairs:result.findings.length,
    findings:result.findings.map(row=>({ids:row.objectIds,names:row.objects.map(o=>o.name),areaM2:row.overlapAreaMm2/1e6,
      planes:row.faces.map(f=>({n:f.normal,p:f.pointMm})),materials:row.objects.map(o=>o.materialNames)}))},null,2));
}
