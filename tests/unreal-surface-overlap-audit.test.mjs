import test from 'node:test';
import assert from 'node:assert/strict';
import { auditTriangles, classifyExposure, parseObjTriangles } from '../scripts/unreal/surface-overlap-audit.mjs';

const objects=['a','b','c','d'].map(id=>({id,name:id,enabled:true,group:'fixture'}));
const triangle=(objectId,points)=>({objectId,points});

test('finds real same-facing overlap even across rounded plane buckets',()=>{
  const overlaps=[];
  const result=auditTriangles([
    triangle('a',[[0,0,.149],[20,0,.149],[0,20,.149]]),
    triangle('b',[[0,0,.151],[20,0,.151],[0,20,.151]]),
  ],objects,{onOverlap:value=>overlaps.push(value)});
  assert.equal(result.findings.length,1);
  assert.equal(result.findings[0].overlapAreaMm2,200);
  assert.ok(Math.abs(result.findings[0].maximumPlaneSeparationMm-.002)<1e-8);
  assert.deepEqual(overlaps,[{triangleIndex:1,otherTriangleIndex:0,areaMm2:200}]);
});

test('can audit duplicate coplanar geometry inside one logical mesh',()=>{
  const points=[[0,0,0],[20,0,0],[0,20,0]];
  assert.equal(auditTriangles([triangle('a',points),triangle('a',points)],objects).findings.length,0);
  const result=auditTriangles([triangle('a',points),triangle('a',points)],objects,{includeSelfOverlaps:true});
  assert.equal(result.findings.length,1);
  assert.deepEqual(result.findings[0].objectIds,['a','a']);
  assert.equal(result.findings[0].overlapAreaMm2,200);
});

test('does not miss normals across quantization boundaries far from the origin',()=>{
  const make=slope=>[[100000,0,0],[100010,0,slope*10],[100000,10,0]];
  const result=auditTriangles([triangle('a',make(4.9e-6)),triangle('b',make(5.1e-6))],objects,
    {planeToleranceMm:.01});
  assert.equal(result.findings.length,1);
  assert.ok(result.findings[0].overlapAreaMm2>49.99);
});

test('neighbor cache sees an orientation bucket created after the query was cached',()=>{
  const make=(slope,y)=>[[100000,y,0],[100010,y,slope*10],[100000,y+10,0]];
  const result=auditTriangles([
    triangle('a',make(4.9e-6,0)),
    triangle('c',make(4.9e-6,1000)), // Populate the zero-normal-bin cache.
    triangle('b',make(5.1e-6,2000)), // New adjacent bin invalidates that cache.
    triangle('d',make(4.9e-6,2000)),
  ],objects,{planeToleranceMm:.01});
  assert.equal(result.findings.length,1);
  assert.deepEqual(result.findings[0].objectIds,['b','d']);
});

test('detects a near plane across a world-cell boundary',()=>{
  const result=auditTriangles([
    triangle('a',[[0,0,-.001],[10,0,-.001],[0,10,-.001]]),
    triangle('b',[[0,0,.001],[10,0,.001],[0,10,.001]]),
  ],objects,{planeToleranceMm:.01});
  assert.equal(result.findings.length,1);
});

test('optional opposite-facing audit marks contacts and probes both sides',()=>{
  const result=auditTriangles([
    triangle('a',[[0,0,0],[10,0,0],[0,10,0]]),
    triangle('b',[[0,0,0],[0,10,0],[10,0,0]]),
  ],objects,{includeOppositeFaces:true});
  assert.equal(result.findings.length,1);
  assert.equal(result.findings[0].oppositeTrianglePairs,1);
  assert.equal(result.findings[0].faces[0].probeBothSides,true);
});

test('excludes edge-only contacts, opposing construction faces, and bounds-only intersection',()=>{
  const result=auditTriangles([
    triangle('a',[[0,0,0],[10,0,0],[0,10,0]]),
    // Same plane and touching at the diagonal, with a real AABB overlap.
    triangle('b',[[10,10,0],[0,10,0],[10,0,0]]),
    // Same geometry but facing the other way is an intentional solid contact.
    triangle('c',[[0,0,0],[0,10,0],[10,0,0]]),
    triangle('d',[[0,0,2],[10,0,2],[0,10,2]]),
  ],objects);
  assert.equal(result.findings.length,0);
});

test('clips oblique triangles and ignores hidden geometry',()=>{
  const triangles=[triangle('a',[[0,0,0],[10,0,10],[0,10,0]]),
    triangle('b',[[0,0,0],[10,0,10],[0,10,0]])];
  const result=auditTriangles(triangles,objects);
  assert.equal(result.findings.length,1);
  assert.ok(Math.abs(result.findings[0].overlapAreaMm2-50*Math.sqrt(2))<1e-6);
  assert.equal(auditTriangles(triangles,objects.map(row=>({...row,enabled:row.id!=='b'}))).findings.length,0);
});

test('parses OBJ polygon fans and negative indices',()=>{
  assert.deepEqual(parseObjTriangles('o a\nv 0 0 0\nv 10 0 0\nv 10 10 0\nv 0 10 0\nf -4 -3 -2 -1\n'),[
    triangle('a',[[0,0,0],[10,0,0],[10,10,0]]),triangle('a',[[0,0,0],[10,10,0],[0,10,0]])]);
});

test('exposure distinguishes a shared face buried inside an actual closed solid',()=>{
  const points=[[0,0,0],[10,0,0],[10,10,0],[0,10,0],[0,0,10],[10,0,10],[10,10,10],[0,10,10]];
  const closedBox=[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],
    [3,7,6],[3,6,2],[0,4,7],[0,7,3],[1,2,6],[1,6,5]].map(face=>triangle('c',face.map(i=>points[i])));
  const sourceObjects=objects.map(row=>({...row,materialSlots:['opaque'],boundsMm:{min:[0,0,0],max:[10,10,10]}}));
  const audit={findings:[{faces:[{normal:[0,0,1],pointMm:[5,5,5]}]}]};
  assert.equal(classifyExposure(audit,closedBox,sourceObjects,{opaque:{alpha:1}})[0].exposure.status,
    'sampled-overlap-covered-by-opaque-solids');
  assert.equal(classifyExposure(audit,closedBox,sourceObjects,{opaque:{alpha:.3}})[0].exposure.status,
    'potentially-exposed-competing-faces');
});
