import { PLAN_ROOMS } from '../plan-documentation';
import { HEATING_MODELS, R20_HEATING } from '../technical-design';

// R20 is frozen. The approved side of this comparison follows the main
// equipment model and plan projection, without a second rotation in SVG.
export const base = R20_HEATING;
export const room = PLAN_ROOMS.find(r => r.number === '1.07')!;
const {boiler, accumulator, equipment, flue} = HEATING_MODELS['B-wall'];
export const proposed = {
  body:boiler.body.footprintMm, burner:boiler.burner.footprintMm, hopper:boiler.hopper.footprintMm,
  tank:accumulator.centerMm, dhwBox:equipment.dhw.footprintMm,
  stack:flue.stack.centerMm, chimneyShift:flue.stack.centerMm.y-base.flue.stack.centerMm.y,
  gaps: {
    hopperToOpening:boiler.hopper.openingGapMm,
    burnerToHeater:boiler.clearFloorBeyondBurnerMm,
    bodyToShower:boiler.modeledSideClearanceMm,
    bodyToFacade:boiler.modeledRearClearanceMm,
  },
};

export function hideCurrentPlant(item:{id:string}) {
  return item.id.startsWith(base.id+'-') || item.id==='TECHNICAL-SERVICE-DHW';
}
