import { K1 } from './kylie-masonry';
import { kylieFootprint, kyliePlan } from './kylie-xtra';
import { SCENE_CENTER_MM } from './twin-render-frame';

/** Project the native K1 coordinates into the house plan, in millimetres. */
const at = (x:number, y:number) => ({x:SCENE_CENTER_MM.x+x,y:SCENE_CENTER_MM.y-y});
const shaft = at(K1.shaft.x,K1.shaft.y);
const square = (width:number) => ({
  x0:shaft.x-width/2, x1:shaft.x+width/2,
  y0:shaft.y-width/2, y1:shaft.y+width/2,
});
const body = square(K1.shaft.width);
const windowX = SCENE_CENTER_MM.x+K1.terrace.window;

/** The interior finish meets both the jamb and the TV front. The shaft and hatch stay coaxial. */
export const K1_PLAN = {
  shaft, body, windowX,
  finish:{...body,x1:windowX,y0:body.y1-K1.finish.depth},
  liner:square(K1.shaft.liner),
  stove:at(K1.stove.x,K1.stove.y),
  footprint:{...kylieFootprint,
    y0:kylieFootprint.y0-K1.stoveTravel,y1:kylieFootprint.y1-K1.stoveTravel},
  hatch:at(K1.hatch.x,K1.terrace.face),
  hinge:at(K1.hatch.pivot[0],K1.hatch.pivot[1]),
} as const;

export function masonryPlan(right:number,depth:number) {
  const {x,y} = kyliePlan(right,depth);
  return {x,y:y-K1.stoveTravel};
}
