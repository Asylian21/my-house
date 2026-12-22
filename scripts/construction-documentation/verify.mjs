import { readFile,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { drawingCuts, stoveSection, openingRows,sectionRoof,sectionGarageGable,sectionRoomSpans,sectionDimensionPoints,terraceIntervals,sectionPorchEnvelope } from './render.mjs';
import { foundationViewPoint } from './foundation-axon.mjs';
import { derivePartitionLoads,verifyPartitionLoads } from './partition-loads.mjs';

const out=resolve(import.meta.dirname,'../../output/pdf/construction-cbb');
const d=JSON.parse(await readFile(resolve(out,'model-snapshot.json'),'utf8'));
const register=JSON.parse(await readFile(resolve(out,'drawing-register.json'),'utf8'));
for(const [file,hash] of Object.entries(d.provenance.files))assert.equal(createHash('sha256').update(await readFile(resolve(import.meta.dirname,'../..',file))).digest('hex'),hash,`Changed source after export: ${file}`);
const CUTS=drawingCuts(d);
assert.equal(CUTS.length,3);
const k1=stoveSection(d,CUTS.find(c=>c.id==='B-B'));
const stove=d.living.stove;
assert.deepEqual([stove.product.article,k1.x,CUTS[1].at,k1.base,k1.top,k1.outlet,k1.joint,k1.end],
  ['077101',21853,18298,8,1409,130,1740,6160]);
assert(Math.abs(k1.portX-(21853-110*300/537))<1e-6);
assert.deepEqual(d.house.flues,[stove.flue]);
assert.deepEqual(stove.product.axis,stove.centerMm);
assert.deepEqual(stove.flue.centerMm,{x:21743,y:18835});
assert.deepEqual(stove.bodyMm,{x0:21543,x1:21943,y0:18635,y1:19035});
assert.deepEqual(stove.finishMm,{...stove.bodyMm,x1:stove.bodyMm.x1+247,y0:stove.bodyMm.y0-37});
assert.deepEqual(stove.linerMm,{x0:21663,x1:21823,y0:18755,y1:18915});
assert.deepEqual(stove.hatchMm,{x:stove.flue.centerMm.x,y:19571});
assert.deepEqual(stove.hatch,{widthMm:240,heightMm:330,centerElevationMm:670});
assert(stove.footprintMm.y1<stove.finishMm.y0);
assert(k1.portX-k1.outlet/2>stove.bodyMm.x0 && k1.portX+k1.outlet/2<stove.bodyMm.x1);
assert.equal(stove.flue.widthMm,stove.bodyMm.x1-stove.bodyMm.x0);
assert.equal(stove.flue.linerWidthMm,stove.linerMm.x1-stove.linerMm.x0);
assert(Math.abs(d.livingFlueRoofEdgesMm.reduce((a,b)=>a+b)/2-d.livingFlueRoofMm)<1e-6);
assert(k1.left>21543 && k1.left<k1.x-k1.outlet/2 && k1.right>k1.x+k1.outlet/2);
assert(k1.joint>k1.top && k1.joint<d.livingFlueRoofMm && d.livingFlueRoofMm<k1.end);
assert.equal(new Set(register.map(s=>s.id)).size,register.length);
assert(register.every(s=>s.status==='NOT_FOR_CONSTRUCTION'));
assert(!('foundations' in d),'Archived foundation solids must not be current design input');
assert.equal(d.design.livingLayout,'B');
assert.equal(d.design.heatingLayout,'B');
assert.equal(d.heating.layout,d.design.heatingLayout);
assert.equal(d.heating.boiler.front,'WEST');
assert.equal(d.heating.shelving,null);
assert.equal(d.heating.storage,null);
assert.equal(d.heating.hydraulicReserve,null);
const outerDoor=d.house.facades.east.openings.find(o=>o.id==='EAST-03');
assert.deepEqual([outerDoor.startYmm,outerDoor.widthMm],[9500,900]);
const sideApproach=d.surfaces.sideEntryApproach;
const sideLanding=sideApproach.privatePolygonMm.filter(p=>Math.abs(p.x-d.house.facades.east.faceXmm)<=2);
assert.equal(sideLanding.length,2);
const sideAxis=outerDoor.startYmm+outerDoor.widthMm/2;
const {gate,leaf,curb,rack,arm,paving,roof,block}=d.sideAccess;
for(const polygon of [sideApproach.privatePolygonMm,sideApproach.roadReservePolygonMm,sideApproach.polygonMm]){
  assert.deepEqual([...new Set(polygon.map(p=>p.y))].sort((a,b)=>a-b),[sideAxis-800,sideAxis+800]);
}
assert.equal((curb.gateStart.y+curb.gateEnd.y)/2,sideAxis);
assert.equal((gate.physicalStartMm.y+gate.physicalEndMm.y)/2,sideAxis);
assert.deepEqual([gate.clearWidthMm,gate.postSizeMm,leaf.widthMm,leaf.openingDeg],[1200,120,1187,96]);
assert.equal(leaf.swingSign,-1);
assert(leaf.startMm.y>sideAxis && leaf.openEndMm.y>leaf.startMm.y);
assert.equal(roof[2].y,paving.y1);
assert(leaf.openEndMm.x<leaf.openStartMm.x,'The side gate opens towards the house');
assert.deepEqual([rack.bays,rack.widthMm,arm.bays,arm.widthMm],[6,6070,2,1450]);
assert.deepEqual([rack.roofDropMm,rack.depthMm,arm.depthMm],[75,970,485]);
assert.deepEqual(arm.footprintMm[1],rack.footprintMm[3],'The short arm meets the long one at the front fence');
assert.deepEqual(roof,[arm.footprintMm[0],...rack.footprintMm.slice(0,3),arm.footprintMm[2],arm.footprintMm[3]]);
assert.equal(Math.round(gate.supportPostCentersMm[0].y-gate.postSizeMm/2-roof[2].y),80,'The roof ends next to the gate post');
assert.equal(roof[0].x,paving.x0);
assert.equal(paving.x0-d.house.facades.east.faceXmm,450,'The entire gravel strip stays clear');
assert.equal(paving.y1,curb.gateStart.y,'The slab surface meets the side path');
assert.deepEqual([rack.baseMm,arm.baseMm,block.baseMm],[paving.topMm,paving.topMm,paving.topMm]);
const [livingAC,officeAC]=d.heating.equipment.outdoorUnits;
assert.equal(livingAC.footprintMm.y0-(outerDoor.startYmm+outerDoor.widthMm),406);
assert.equal(officeAC.centerYmm,d.officeComfort.cooling.centerYmm);
assert.equal(officeAC.mount,'ground');
assert.equal(livingAC.mount,'wall');
assert.equal(block.centerMm.x-block.diameterMm/2-d.house.facades.east.faceXmm,900);
const {accumulator,boiler,flue,equipment:{dhw,ventilation,rack:serviceRack}}=d.heating;
const body=boiler.body.footprintMm,hopper=boiler.hopper.footprintMm,burner=boiler.burner.footprintMm;
assert.equal(boiler.hopper.side,'NORTH');
assert.deepEqual(body,{x0:26694,y0:8227,x1:27350,y1:8715});
assert.deepEqual(burner,{x0:26265,y0:8361,x1:26694,y1:8581});
assert.deepEqual(hopper,{x0:26806,y0:8801,x1:27420,y1:9415});
assert.equal(outerDoor.startYmm-hopper.y1,85);
assert.deepEqual(accumulator.centerMm,{x:25560,y:10135});
assert.equal(accumulator.connectionAzimuthDegrees,240);
const techBounds=d.rooms.find(r=>r.number==='1.07').rectsMm[0],bufferRadius=accumulator.outerDiameterMm/2;
assert.equal(techBounds.y1-10-accumulator.centerMm.y-bufferRadius,88);
assert.equal(accumulator.centerMm.x-bufferRadius-techBounds.x0-10,180);
assert.equal(dhw.code,'140370602');
assert.equal(dhw.bottomMm,1200);
assert.deepEqual(dhw.footprintMm,{x0:24901,y0:8211,x1:25441,y1:8731});
assert.equal(burner.x0-dhw.footprintMm.x1,824);
assert.equal(dhw.ports.length,5);
assert.equal(ventilation,null);
assert.equal(serviceRack,null);
assert(!d.interiorMeshes.some(({mesh})=>/ · (HRV|SERVICE-RACK) · /.test(mesh.name)));
assert.deepEqual([boiler.frontServiceClearanceMm,boiler.modeledSideClearanceMm,boiler.modeledRearClearanceMm],[1253,216,150]);
assert.deepEqual(flue.centerMm,{x:27489,y:8471});
assert.equal(flue.wallClearanceMm,11);
assert.deepEqual(d.kitchenAir,JSON.parse(await readFile(resolve(import.meta.dirname,'../../lib/kitchen-air.json'),'utf8')));
const {exhaust,sanitary:{wc,bath,common}}=d.kitchenAir;
assert.deepEqual([exhaust.diameterMm,wc.diameterMm,bath.diameterMm,common.diameterMm],[150,100,125,160]);
assert.deepEqual(exhaust.axisMm,[[24996,11332,1950],[24996,11332,2180],[24996,10102,3410],[24996,7620,3380],[26400,7620,3365],[26900,7620,2865],[28040,7620,2845]]);
assert.deepEqual(wc.axisMm.at(-1),common.axisMm[0]);
assert.deepEqual(bath.axisMm.at(-1),common.axisMm[0]);
assert.deepEqual(common.axisMm,[[25020,6200,3380],[26400,6200,3365],[26900,6200,2865],[28040,6200,2845]]);
assert.deepEqual([wc.flowM3h,bath.flowM3h],[50,100]);
assert.deepEqual([wc.valveDiameterMm,bath.valveDiameterMm],[150,175]);
assert.deepEqual([wc.valveDepthMm,bath.valveDepthMm],[8,8]);
const partTop=id=>Math.max(...d.interiorMeshes.filter(({mesh})=>mesh.name.includes(id)).map(({mesh})=>mesh.z1));
const studyTop=partTop('IW-STUDY-NORTH'),wcTop=partTop('IW-BATH-105-NORTH');
assert.deepEqual([studyTop,wcTop,partTop('IW-BATH-105-SOUTH-E')],[3125,3125,3125]);
for(const [branch,number] of [[wc,'1.06'],[bath,'1.05']]){
  const room=d.rooms.find(r=>r.number===number);
  const [x,y,z]=branch.axisMm[0];
  assert.equal(z,room.clearHeightMm);
  assert(room.rectsMm.some(r=>x>r.x0&&x<r.x1&&y>r.y0&&y<r.y1));
  assert(branch.axisMm.slice(1).every(p=>p[2]-branch.diameterMm/2>Math.max(studyTop,wcTop)));
}
const kitchenWall=d.walls.find(w=>w.id==='C-KITCHEN-BEARING-WALL').rectMm;
const [,low,high]=exhaust.axisMm;
assert.equal(low[1]-high[1],high[2]-low[2]);
assert.deepEqual([kitchenWall.y1,kitchenWall.y0].map(y=>low[2]+low[1]-y),[2500,2800]);
assert(2500+exhaust.diameterMm/Math.SQRT2<d.airDetail.extension.topMm);
assert(2800-exhaust.diameterMm/Math.SQRT2>d.rooms.find(r=>r.number==='1.07').clearHeightMm);
assert.equal(d.airDetail.hood.bottomMm+d.airDetail.hood.bodyHeightMm,exhaust.axisMm[0][2]);
const office=d.rooms.find(r=>r.number==='1.04');
assert(office.rectsMm.some(r=>common.axisMm[0][1]>r.y0&&common.axisMm[0][1]<r.y1&&common.fanCenterXmm>r.x0&&common.fanCenterXmm<r.x1));
assert(common.fanCenterXmm-common.fanLengthMm/2>common.axisMm[0][0]);
assert(common.fanCenterXmm+common.fanLengthMm/2<common.axisMm[1][0]);
assert(common.axisMm[1][2]-common.fanDiameterMm/2>studyTop);
const showerWindow=d.house.facades.east.openings.find(o=>o.id==='EAST-02');
const openingEnd=showerWindow.startYmm+showerWindow.widthMm;
const [v1Start,v1End]=[-1,1].map(s=>exhaust.axisMm.at(-1)[1]+s*exhaust.terminalWidthMm/2);
const v2End=common.axisMm.at(-1)[1]+common.terminalWidthMm/2;
assert.deepEqual([showerWindow.startYmm-v2End,v1Start-openingEnd,v1Start-v2End],[481.5,98.5,1180]);
assert.equal(outerDoor.startYmm-v1End,1760);
assert.equal(flue.stack.centerMm.y-flue.stack.diameterMm/2-v1End,616);
for(const duct of [exhaust,common]){
  const [[xa,,za],[xb,,zb],[,,z]]=duct.axisMm.slice(-3);
  assert.equal(xb-xa,za-zb);
  assert.equal(d.airDetail.apronZ-z-duct.terminalHeightMm/2,55);
  assert.equal(z-duct.terminalHeightMm/2-showerWindow.sillMm-showerWindow.heightMm,225);
}
assert.equal(d.rooms.find(r=>r.number==='1.05').activeDesignAreaM2,8.021981);
assert.equal(d.rooms.find(r=>r.number==='1.06').activeDesignAreaM2,3.5442);
assert.deepEqual(d.showerFootprint,{x0:26291,y0:6652,x1:27541,y1:7812});
assert.equal(d.heating.equipment.condensers.wallXmm,d.house.facades.east.faceXmm);
assert.equal(d.rooms.find(r=>r.number==='1.07').activeDesignAreaM2,7.100109);
assert.equal(d.heating.flue.termination,'EXTERIOR_WALL_STACK');
const stack=d.heating.flue.stack;
assert.deepEqual(stack.centerMm,{x:28315,y:8471});
assert.equal(stack.facadeXmm,d.house.facades.east.faceXmm);
assert.equal(stack.branchElevationMm,1014);
assert.equal(stack.branchElevationMm,boiler.baseElevationMm+flue.outletElevationMm);
assert.equal(flue.elbowCenterlineRadiusMm,0);
for(const y of [flue.centerMm.y,dhw.centerYmm,(body.y0+body.y1)/2,(d.sideAccess.bracket.y0+d.sideAccess.bracket.y1)/2])assert.equal(y,stack.centerMm.y);
const {branch,cleanout,jointElevationsMm,auger,hose,tankPorts}=d.serviceProjection;
assert(Math.abs((branch.z0+branch.z1)/2-stack.branchElevationMm)<1);
assert(cleanout.z1<branch.z0);
assert(jointElevationsMm.some(z=>Math.abs(z-1220)<1));
assert(jointElevationsMm.every(z=>z<branch.z0||z>branch.z1));
assert(auger.length&&hose.length&&tankPorts.length>=2,'The 1:20 drawing needs the feed assembly and both projected tank outlets');
assert.equal(stack.topElevationMm,6160);
assert.deepEqual(d.walls.find(w=>w.id==='C-GARAGE-PARTITION').rectMm,{x0:11003,y0:5744,x1:11143,y1:8749});
assert.deepEqual(d.walls.find(w=>w.id==='C-GARAGE-BAY-RETURN').rectMm,{x0:11003,y0:5604,x1:12982,y1:5744});
assert.equal(d.rooms.find(r=>r.number==='1.12').activeDesignAreaM2,25.151355);
assert.deepEqual(d.walls.find(w=>w.id==='C-GARAGE-SPINE-N').rectMm,{x0:10842,y0:8749,x1:11143,y1:10699});
assert.equal(d.gridX.find(a=>a.label==='B').at,10993,'Thin internal partition must not move the original grid');
assert(d.interiorMeshes.some(({mesh})=>mesh.name.includes('C-GARAGE-PARTITION')&&Math.abs(mesh.rect.x1-mesh.rect.x0-140)<.01),'Export must contain the measured 140 mm wall');
assert.equal(d.clientBrief.datum.elevationM,184.2);
assert.equal(d.clientBrief.datum.finishedFloorAboveRoadMm,null,'Street datum must not silently become FFL');
assert.equal(d.elevations.floor.absoluteM,null);
assert.equal(d.elevations.roofEdge.absoluteM,null);
assert.equal(d.clientBrief.foundations.requestedUpperStrip.widthMm,350);
assert.equal(d.clientBrief.foundations.requestedUpperStrip.heightMm,600);
assert.equal(d.clientBrief.foundations.slab.selectedThicknessMm,null);
assert.equal(d.clientBrief.foundations.requestedRibs.reinforcement,null);
assert.equal(d.clientBrief.foundations.permanentConcreteBlocks,false);
assert.equal(d.clientBrief.services.drilledSlabPenetrations,false);
assert.equal(d.clientBrief.roof.atticUse,'STORAGE_ONLY');
assert.equal(d.clientBrief.roof.floorStructure,'TIMBER');
assert.equal(d.clientBrief.roof.concreteFloorSlab,false);
assert.equal(d.clientBrief.roof.concreteFloorTopping,false);
assert.equal(d.clientBrief.foundations.system,'MONOLITHIC_CAST_IN_PLACE');
const ax=d.foundationIllustration;
assert.equal(register.find(s=>s.id==='D1.1.ZA-03')?.scale,'axonometria');
assert.equal(ax.perimeterWidthMm,350);
assert.equal(ax.upperHeightMm,600);
assert.equal(ax.absoluteElevations,null);
assert.equal(ax.asBuiltOffsetMm,null);
assert.equal(ax.excavation.designDepthMm,null,'A reported lower strip depth is not an excavation design');
assert.equal(ax.excavation.widthMm,null);
assert.equal(ax.lowerStrip.widthMm,null);
assert.equal(ax.lowerStrip.bottomElevationMm,null);
assert.equal(ax.graphicWidthIsDesign,false);
assert.equal(ax.foundationLoadApproval,false);
assert.equal(d.clientBrief.foundations.reportedCastScope.includesLoggia,true);
assert.equal(d.clientBrief.foundations.reportedCastScope.includesCoveredTerrace,true);
assert.equal(ax.castExtentEvidence.evidence,'CLIENT_REPORTED');
assert.equal(ax.castExtentEvidence.surveyVerified,false);
assert.equal(ax.castExtentEvidence.measuredBoundaryMm,null);
assert.equal(ax.castExtentEvidence.existingRibLayout,null);
assert.deepEqual(ax.castOutline,d.house.footprintMm.slice(0,-1).map(p=>[p.x,p.y]),'The declared cast extent includes the whole L, with loggia and covered terrace');
assert.equal(Math.max(...ax.castOutline.map(p=>p[1])),d.house.porches.wingEnd.frontYmm);
assert.equal(Math.max(...ax.perimeterAxis.map(p=>p[1])),21685,'Use the outer terrace edge, never NN.inner as a masonry face');
assert.equal(ax.ribs.length,7);
assert.deepEqual(ax.ribs.find(r=>r.id==='R4').points,[[21393,19185],[27691,19185]]);
assert.deepEqual(ax.ribs.find(r=>r.id==='R5').points,[[6794,8897],[10993,8897]]);
assert.deepEqual(ax.ribs.find(r=>r.id==='R6').points,[[10993,8897],[10993,10849]]);
const partitionRib=ax.ribs.find(r=>r.id==='R7');
assert.deepEqual(partitionRib.points,[[15093,3354],[15093,10849]]);
assert.equal(partitionRib.sourceKind,'OWN_WEIGHT_PARTITION_SUPPORT');
assert.deepEqual(partitionRib.loadedIntervalsMm.slice().sort((a,b)=>a.from-b.from),[{code:'AK-02',from:3504,to:6552},{code:'AK-01',from:7651,to:10699}]);
verifyPartitionLoads(d.partitionLoads);
assert.deepEqual(d.partitionLoads,derivePartitionLoads(d),'Stored load values must reproduce from the exact exported model');
assert.equal(d.partitionLoads.totals.unplasteredKg,null);
assert.equal(d.partitionLoads.totals.bricksOnlyKg,null);
for(const wall of d.partitionLoads.walls){
  assert.equal(wall.heightMm,3125,'Use the real masonry height, not the suspended ceiling');
  assert.equal(wall.lengthMm,3048);
  assert.equal(wall.unplastered.kgPerM,null);
  assert.equal(wall.bricksOnly.kgPerM,null);
  assert.deepEqual(wall.leaves.map(l=>l.centerlineMm[0][0]-partitionRib.points[0][0]),[0]);
}
const streetW=foundationViewPoint([6440,3000]),streetE=foundationViewPoint([28040,3000]),gardenE=foundationViewPoint([28040,22035]);
assert(streetE[0]>streetW[0]);assert.equal(streetE[1],streetW[1],'Street edge should be horizontal');
assert(gardenE[1]<streetE[1],'Garden and long wing should extend above the street');
assert(gardenE[0]>streetE[0],'Long wing remains on the right');
assert.equal(ax.view.reflected,false);
assert.equal(Math.max(...ax.closedOutline.map(p=>p[1])),d.house.porches.wingEnd.glazingFaceYmm,'The covered terrace is not enclosed house');
assert(ax.closedOutline.some(p=>p[0]===d.house.porches.gardenLoggia.eastInnerXmm&&p[1]===d.house.porches.gardenLoggia.backFaceYmm),'Keep the garage loggia recess');
for(const r of ax.ribs){
  assert.equal(r.designWidthMm,null);assert.equal(r.designReinforcement,null);assert.equal(r.foundationSupport,null);
  if(r.sourceKind==='MODEL_LOAD_BEARING_WALL')assert(r.sourceIds.every(id=>d.walls.some(w=>w.id===id&&w.role==='LOAD_BEARING')));
  else if(r.sourceKind==='FACADE_BOUNDARY')assert(r.sourceIds.every(id=>d.facades.some(f=>f.def.id===id)));
  else if(r.sourceKind==='PARTITION_BOUNDARY_COORDINATION'){
    assert.equal(r.id,'R6');assert.equal(r.sourceKind,'PARTITION_BOUNDARY_COORDINATION');
    assert(r.sourceIds.every(id=>d.walls.some(w=>w.id===id&&w.role==='PARTITION')));
  }
  else {
    assert.equal(r.id,'R7');assert.equal(r.sourceKind,'OWN_WEIGHT_PARTITION_SUPPORT');
    assert(r.sourceIds.every(id=>d.walls.some(w=>w.id===id&&w.role==='PARTITION')));
    assert(r.sourceIds.every(id=>d.partitionLoads.walls.some(w=>w.wallId===id)));
  }
  if(r.sourceKind==='MODEL_LOAD_BEARING_WALL')assert(!r.sourceIds.some(id=>ax.notRoofLoadBearingWalls.includes(id)),'SM30 own-weight support must not turn it into a roof or ceiling bearing wall');
}
assert.equal(d.foundationFloorLevelMm,null,'An unknown strip/slab/floor joint cannot determine FFL');
assert.equal(d.entryProposal.status,'COORDINATION_PROPOSAL');
assert.equal(d.entryProposal.doorCode,'D2');
assert.equal(d.entryProposal.minimumStepCount,1);
assert.equal(d.entryProposal.stepHeightMm,150);
assert.equal(d.entryProposal.absoluteElevations,null,'A 150 mm local step is not an absolute site level');
const landing=d.entryProposal.landingRectMm;
assert.equal(landing.y1,d.surfaces.entry.streetConnection.houseFaceYmm);
assert(landing.y0>=d.surfaces.entry.streetConnection.cadastralBoundaryYmm);
assert.equal(landing.x1-landing.x0,1500);
assert.equal(landing.y1-landing.y0,1500);
assert.deepEqual(d.clientBrief.services.heatedRoomExclusions,['1.07','1.12']);
assert.equal(d.roofParameters.wingEndYmm,d.house.porches.wingEnd.frontYmm);
assert(d.rooms.some(r=>r.number==='1.05'&&r.rectsMm.some(s=>s.x0<=d.showerFootprint.x0&&s.x1>=d.showerFootprint.x1&&s.y0<=d.showerFootprint.y0&&s.y1>=d.showerFootprint.y1)));
assert(Number.isFinite(d.livingFlueRoofMm));
const rows=openingRows(d);
assert.equal(rows.length,d.openings.length);
assert.equal(new Set(rows.map(o=>o.code)).size,rows.length);
for(const o of rows){assert.equal(o.end-o.start,o.width,`${o.code}: opening width`);assert(Number.isFinite(o.plane));}
const officeGlazing=rows.find(o=>o.code==='O4');
assert.equal(officeGlazing.kind,'fixed');
assert.deepEqual([officeGlazing.start,officeGlazing.end,officeGlazing.sill,officeGlazing.height],[24442,26442,900,1600]);
assert.equal(rows.filter(o=>o.room==='1.04'&&o.code.startsWith('O')).length,1);
assert(!rows.some(o=>o.code==='O5'||o.id.includes('EAST-01')));
assert.deepEqual(rows.filter(o=>o.facade==='E').map(o=>o.code),['O6','D3','O7']);
const fixedPane=rows.find(o=>o.code==='O8'),{tvWall,dining}=d.living.fitout;
assert.equal(fixedPane.id,'Krytá terasa-glazing-R25');
assert.deepEqual([fixedPane.start,fixedPane.end,fixedPane.width],[22190,24040,1850]);
assert.deepEqual([fixedPane.item.rect.x0,fixedPane.item.rect.x1],[fixedPane.start,fixedPane.end]);
assert.equal(fixedPane.start,stove.finishMm.x1);
assert.deepEqual(tvWall.rectMm,{x0:fixedPane.end,x1:27541,y0:stove.finishMm.y0,y1:stove.finishMm.y1});
assert.deepEqual(tvWall.centralBayMm,[24741,27041]);
assert.deepEqual(dining.tableCenterMm,{x:22950,y:16363});
assert.deepEqual(dining.chairs.map(c=>c.centerMm.y).sort(),[15713,15713,16363,16363,17013,17013]);
assert.deepEqual(d.triangle.vertices.slice(0,2),[[fixedPane.start,3050],[fixedPane.end,3050]]);
assert.equal(d.triangle.vertices[2][0],fixedPane.end);
assert.equal(d.triangle.frame.length,3);
assert.equal(d.upperMeshes.filter(m=>m.name.includes('štít nad vencom')).length,1);
assert.equal(d.shellMeshes.find(m=>m.name.includes('murovaný pilier pri rohu · murivo')).rect.x1,fixedPane.start);
for(const [x,z] of d.triangle.pane)assert(x>fixedPane.start&&x<fixedPane.end&&z>3050&&z<d.triangle.vertices[2][1]);
assert.deepEqual(d.house.facades.east.openings.map(o=>o.id),['EAST-02','EAST-03','EAST-04']);
assert.equal(d.officeComfort.cooling.centerYmm,5712);
const {armchair,footstool}=d.officeComfort;
assert.equal(armchair.heightMm,1080);
assert(footstool.heightMm<armchair.seatHeightMm);
const column=d.showerColumn;
const partition=d.walls.find(w=>w.id===column.wallId);
assert.equal(partition.rectMm.y0,column.wallYmm);
assert(column.riserYmm>column.headYmm && column.mixerYmm<column.wallYmm-column.tileThicknessMm);
assert(column.headYmm-column.headDiameterMm/2>d.showerFootprint.y0);
assert(column.headYmm+column.headDiameterMm/2<d.showerFootprint.y1);
assert.equal(rows.find(o=>o.code==='D8').width,901);
assert.equal(rows.find(o=>o.code==='D9').start,6701.5);
const gardenPortal=rows.find(o=>o.code==='D5');
assert.equal(gardenPortal.id,'Terasové presklenie 2200');
assert.equal(gardenPortal.width,2200);
assert.equal(gardenPortal.height,2400);
assert.equal(gardenPortal.sill,0);
assert.equal(gardenPortal.start,11990);
assert.equal(gardenPortal.end,14190);
const [[westX,sill],,[eastX,apex]]=d.triangle.vertices;
const livingCeiling=d.rooms.find(room=>room.number==='1.03').ceilingPoints;
const eave=livingCeiling[0],ridge=livingCeiling.find(p=>p.x===d.roofParameters.wingRidgeXmm);
const vaultSlope=(ridge.z-eave.z)/(ridge.x-eave.x);
assert(Math.abs(apex-sill-(eastX-westX)*vaultSlope)<1e-6,'O11 head must follow the living room ceiling');
for(const [[a,za],[b,zb]] of [[d.triangle.pane[0],d.triangle.pane[2]],d.triangle.frame[2]]){
  assert(Math.abs(zb-za-(b-a)*vaultSlope)<1e-6,'Parallel frame and pane');
}
assert.equal(Math.max(...sectionRoof(d,CUTS[2]).flatMap(s=>[s.a[1],s.b[1]])),4312.804878048781);
assert.deepEqual(sectionGarageGable(d,CUTS[2]),{at:6432,bottom:3125,top:4312.804878048781});
assert.equal(sectionGarageGable(d,CUTS[0]),null);
assert.deepEqual(sectionRoomSpans(d,CUTS[0],d.rooms.find(r=>r.number==='1.03')),[[11012,19035]]);
assert.deepEqual(sectionRoomSpans(d,CUTS[1],d.rooms.find(r=>r.number==='1.03')),[[21543,27541]]);
assert.deepEqual(terraceIntervals(d,'x',CUTS[1].at),[[18040,21040]]);
assert.equal(d.exteriorSteps.length,2);
for(const s of d.exteriorSteps){assert.equal(s.rect.x1-s.rect.x0,2400);assert.equal(s.rect.y1-s.rect.y0,380);assert.equal(s.z1-s.z0,70);}
assert.equal(d.h200Joints.J1.x1-d.h200Joints.J1.x0,5);
assert.equal(d.h200Joints.J2.y1-d.h200Joints.J2.y0,5);
assert.equal(sectionPorchEnvelope(d,CUTS[0]).filter(p=>p.kind==='LARCH_GABLE').at(-1).points[2][1],5500);
for(const c of CUTS){const points=sectionDimensionPoints(d,c);assert(points.every(Number.isFinite));assert(points.every((v,i)=>!i||v>points[i-1]));}
const report={sheetCount:register.length,checks:['codes and opening chains','three shared cuts','active B/B','R21 equipment, straight K2 and 1:20 detail','no historical foundation input','O4 fixed','O11 profile','real cut roof height','full cast L and unreflected view','R7 own-weight intervals and unchanged partition role','SM30 single masonry layer and explicitly unknown mass pending product selection'],partitionSelfWeight:{status:d.partitionLoads.status,unplasteredKg:d.partitionLoads.totals.unplasteredKg,bricksOnlyKg:d.partitionLoads.totals.bricksOnlyKg,finalDesignApproved:false},color:{},mono:{}};
report.checks.push('R25 K1 masonry, 1:10 finish, 1:20 K1/O8/TV alignment, B-B through stove outlet, roof penetration and terrace cleanout',
  'R26 O11 frame and pane parallel to the vault, 1:10 interior elevation and opening schedule',
  'Hidden V1 hood rise, attic runs, V2 above the office and two white ceiling valves, high facade outlets and apron gaps');
const browser=await chromium.launch({headless:true});
try{for(const variant of ['color','mono']){
  const page=await browser.newPage();await page.goto(new URL(`file://${resolve(out,`drawing-set-${variant}.html`)}`).href);await page.evaluate(()=>document.fonts.ready);
  const currentBrief=await page.locator('[data-sheet="D1.1.ZA-02"]').innerText();
  const siteSheet=page.locator('[data-sheet="C.SI-01"]');
  assert.equal(await siteSheet.locator('[data-side-access="EAST-03"]').count(),1);
  assert.equal(await siteSheet.locator('[data-woodcourt="roof"] polygon').count(),1);
  assert.equal(await siteSheet.locator('[data-woodcourt="roof"] line').count(),1,'One diagonal joint without a ridge');
  for(const direction of ['east','south'])assert.equal(await siteSheet.locator(`[data-woodcourt="roof"] [data-roof-fall="${direction}"]`).count(),1);
  assert.equal(await siteSheet.locator('[data-woodcourt="paving"] line').count(),paving.rows+paving.columns-2);
  const siteText=await siteSheet.innerText();
  for(const name of ['DREVNÍK','BOČNÝ VSTUP','K2','96°'])assert(siteText.includes(name));
  assert.match(siteText,/K2 · Y 8\s*471/);
  const section=page.locator('[data-sheet="D1.1.RE-02"]');
  const panel=section.locator('[data-detail="K1"][data-scale="10"]');
  const finish=panel.locator('[data-k1-finish] rect');
  assert.equal(Number(await finish.getAttribute('width')),64.7);
  assert.equal(Number(await finish.getAttribute('height')),43.7);
  const wall=section.locator('[data-detail="gable"][data-scale="20"] [data-tv-wall] rect');
  assert.equal(Number(await wall.getAttribute('width')),175.05);
  assert.equal(Number(await wall.getAttribute('height')),21.85);
  const windows=await page.locator('[data-sheet="D1.1.OT-01"]').innerText();
  assert.equal((windows.match(/X 22\s*190 → 24\s*040/g)??[]).length,2);
  assert(!/22\s*040/.test(windows));
  for(const sheetId of ['D1.1.ZA-01','D1.1.TZ-01']){
    const footprint=page.locator(`[data-sheet="${sheetId}"] [data-k1-footprint] rect`).first();
    assert.equal(Number(await footprint.getAttribute('width')),12.94);
    assert.equal(Number(await footprint.getAttribute('height')),8.74);
  }
  const roofPage=page.locator('[data-sheet="D1.1.ST-01"]');
  for(const sheet of [section,roofPage]){
    const caption=await sheet.innerText();
    assert.match(caption,/X 21\s*743(?: mm)?, Y 18\s*835/);
    for(const term of [stove.system,'400 × 400 mm','160 × 160 mm','M+6,160'])assert(caption.includes(term),term);
  }
  for(const [i,side] of [8,3.2].entries()){
    const square=roofPage.locator('[data-k1-roof] rect').nth(i);
    for(const dim of ['width','height'])assert.equal(Number(await square.getAttribute(dim)),side);
  }
  for(const [view,axis] of Object.entries({S:'x',E:'y',WW:'y',NN:'x','B-B':'x'})){
    const stack=page.locator(`[data-k1-stack="${view}"]`);
    assert.equal(Number(await stack.getAttribute('data-axis-mm')),stove.flue.centerMm[axis]);
  }
  const door=page.locator('[data-sheet="D1.1.PO-07"] [data-k1-hatch="NN2"] rect');
  assert.equal(await page.locator('[data-sheet="D1.1.PO-07"] [data-gable-light="O11"] polygon').count(),4);
  const light=page.locator('[data-sheet="D1.1.PO-07"] [data-detail="O11"][data-scale="10"]');
  for(const field of ['head','vault']){
    const edge=light.locator(`[data-${field}="O11"]`);
    const [x0,y0,x1,y1]=await edge.evaluate(line=>['x1','y1','x2','y2'].map(a=>Number(line.getAttribute(a))));
    assert.equal(x1-x0,fixedPane.width/10);
    assert(Math.abs(y0-y1-(x1-x0)*vaultSlope)<1e-6);
  }
  assert((await light.textContent()).includes('M+4,346'));
  assert.match(windows,/1\s*850 × 1\s*296,296/);
  assert.equal(Number(await door.getAttribute('width')),stove.hatch.widthMm/50);
  assert.equal(Number(await door.getAttribute('height')),stove.hatch.heightMm/50);
  for(const view of ['E','S','NN']){
    assert.equal(await page.locator('[data-outdoor-ac="'+view+'"]').count(),2);
    const projection=page.locator(`[data-stack="${view}"]`);
    assert.equal(Number(await projection.getAttribute('data-center-y-mm')),stack.centerMm.y);
    assert.equal(Number(await projection.getAttribute('data-branch-z-mm')),stack.branchElevationMm);
    for(const [id,duct] of [['V1',exhaust],['V2',common]]){
      const outlet=page.locator(`[data-air-outlet="${id}"][data-view="${view}"]`);
      const [x,y,z]=duct.axisMm.at(-1);
      assert.equal(x,stack.facadeXmm);
      assert.equal(Number(await outlet.getAttribute('data-y-mm')),y);
      assert.equal(Number(await outlet.getAttribute('data-z-mm')),z);
      assert.equal(Number(await outlet.locator('rect').getAttribute('width')),(view==='E'?duct.terminalWidthMm:duct.terminalDepthMm)/50);
      assert.equal(Number(await outlet.locator('rect').getAttribute('height')),duct.terminalHeightMm/50);
    }
  }
  const eastSheet=page.locator('[data-sheet="D1.1.PO-02"]');
  const eastText=await eastSheet.innerText();
  for(const term of ['481,5','98,5','616 mm','EAST-02','EAST-03','PBŘ','M+2,845','M+2,500','M+2,800','M+3,020','55 mm'])assert(eastText.includes(term),term);
  assert.match(eastText,/1\s*760/);
  const wcCut=page.locator('[data-sheet="D1.1.RE-01"] [data-air-section="V2"]');
  assert.equal(Number(await wcCut.getAttribute('data-y-mm')),6200);
  assert.equal(Number(await wcCut.getAttribute('data-z-mm')),3385.76);
  assert.equal(Number(await wcCut.locator('circle').getAttribute('r')),wc.diameterMm/100);
  const attic=eastSheet.locator('[data-detail="attic"][data-scale="50"]');
  for(const [id,duct] of [['V1',exhaust],['V2',common]]){
    const grille=attic.locator(`[data-air-plan="${id}"] > rect`);
    assert.equal(Number(await grille.getAttribute('width')),duct.terminalDepthMm/50);
    assert.equal(Number(await grille.getAttribute('height')),duct.terminalWidthMm/50);
  }
  for(const [detailId,duct] of [['hood-rise',exhaust],['outlet-fall',common]]){
    const pipe=eastSheet.locator(`[data-detail="${detailId}"][data-scale="20"] path`).first();
    assert.equal(Number(await pipe.getAttribute('stroke-width')),duct.diameterMm/20);
  }
  const fan=attic.locator('[data-fan="V2"] rect');
  assert.equal(Number(await fan.getAttribute('width')),common.fanLengthMm/50);
  assert.equal(Number(await fan.getAttribute('height')),common.fanDiameterMm/50);
  for(const sheetId of ['D1.1.ST-01','D1.1.PO-02']){
    const caption=await page.locator(`[data-sheet="${sheetId}"]`).innerText();
    assert.match(caption,/8\s*471/);
    assert(caption.includes('M+1,014'));
  }
  assert(currentBrief.includes('1 : 10')&&currentBrief.includes('200 mm = 20 mm'));
  const heavyWallsSheet=await page.locator('[data-sheet="D1.1.ZA-01"]').innerText();
  assert(heavyWallsSheet.includes('neurčené')&&!heavyWallsSheet.includes('456,25')&&heavyWallsSheet.includes('AK-01')&&heavyWallsSheet.includes('AK-02'));
  assert((await page.locator('[data-sheet="D1.1.ZA-03"]').innerText()).includes('R7'));
  const serviceSheet=page.locator('[data-sheet="D1.1.TZ-01"]'),hvac=await serviceSheet.innerText();
  for(const name of ['1.07','NEDOSTATOČNÉ ODSTUPY KOTLA','Vývody vody na strane technickej miestnosti',d.officeComfort.cooling.model,d.kitchenAir.cooling.model,'PRIAMY DYMOVOD','Akumulačná nádrž','Bojler','Pelety','Kotol'])assert(hvac.includes(name));
  const detail=serviceSheet.locator('[data-detail="technical-room"][data-scale="20"]');
  assert.equal(await detail.count(),1);
  for(const term of ['V1','V2',exhaust.model,'náhradného vzduchu','150 m³/h'])assert(hvac.includes(term),term);
  assert(hvac.includes('biele ventily')&&hvac.includes('8 mm'));
  assert.equal(await serviceSheet.locator('[data-air-plan], [data-fan]').count(),0);
  for(const [room,duct] of [['1.05',bath],['1.06',wc]]){
    const valve=serviceSheet.locator(`[data-ceiling-valve="${room}"] circle`).first();
    assert.equal(Number(await valve.getAttribute('r')),duct.valveDiameterMm/100);
    assert.equal(await valve.getAttribute('fill'),'white');
  }
  const pipe=detail.locator('[data-flue="K2"] rect');
  assert.equal(Number(await pipe.getAttribute('width')),(stack.centerMm.x-body.x1)/20);
  assert.equal(Number(await pipe.getAttribute('height')),flue.diameterMm/20);
  const results=await page.evaluate(()=>Array.from(document.querySelectorAll('.page')).map(el=>{
    const svg=el.querySelector('svg'),box=svg.getBoundingClientRect(),scale=box.width/841;
    const overflow=Array.from(svg.querySelectorAll('text')).filter(t=>!t.closest('defs')&&t.textContent.trim()).flatMap(t=>{const r=t.getBoundingClientRect();const b={x:(r.x-box.x)/scale,y:(r.y-box.y)/scale,w:r.width/scale,h:r.height/scale};return b.x<4||b.y<4||b.x+b.w>837||b.y+b.h>590?[{text:t.textContent,...b}]:[];});
    return {sheet:el.getAttribute('data-sheet'),overflow};
  }));
  report[variant]={pages:results};
  await page.close();
}}
finally{await browser.close();}
await writeFile(resolve(out,'verification.json'),JSON.stringify(report,null,2));
const overflowing=Object.entries(report).filter(([k])=>['color','mono'].includes(k)).flatMap(([k,v])=>v.pages.filter(p=>p.overflow.length).map(p=>({variant:k,...p})));
console.log(JSON.stringify({sheetCount:register.length,overflowing},null,2));
assert.equal(overflowing.length,0,'Sheet text overflows: see verification.json');
