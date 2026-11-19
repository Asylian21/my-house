interface PlanRect {
  readonly x0:number;
  readonly y0:number;
  readonly x1:number;
  readonly y1:number;
}
interface PlanWall {readonly id:string;readonly rectMm:PlanRect}

/** Archived studies retain their layout, but the kitchen must meet its own wall face. */
export function kitchenBackWallFaceMm(walls:readonly PlanWall[]):number {
  const wall=walls.find(w=>w.id==='C-KITCHEN-BEARING-WALL'||w.id==='IW-KITCHEN-BACK');
  if(!wall)throw new Error('Kitchen back wall is missing from this floor plan');
  return wall.rectMm.y1;
}

function alignedRect<T extends PlanRect>(source:T,delta:number):T {
  return {...source,y0:source.y0+delta,y1:source.y1+delta};
}

/** Correct the old 97 mm rear gap without changing cabinet depth or the historical peninsula. */
export function alignArchivedKitchenRunToWall<T extends {readonly rectMm:PlanRect;readonly fridgeUnitRectMm:PlanRect}>(source:T,walls:readonly PlanWall[]):T {
  const delta=kitchenBackWallFaceMm(walls)-source.rectMm.y0;
  return {...source,rectMm:alignedRect(source.rectMm,delta),fridgeUnitRectMm:alignedRect(source.fridgeUnitRectMm,delta)};
}

export function studyKitchenRunRect(walls:readonly PlanWall[]):PlanRect {
  const y0=kitchenBackWallFaceMm(walls);
  return {x0:23000,y0,x1:25450,y1:y0+600};
}
