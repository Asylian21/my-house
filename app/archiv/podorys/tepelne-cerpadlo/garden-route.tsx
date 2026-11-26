import { numberSk } from '@/lib/plan-documentation';
import { HOUSE } from '@/lib/twin-active-house';
import { INTERIOR_DOORS, INTERIOR_ROOMS, type InteriorDoor } from '@/lib/twin-interior';
import { GALLERY_STUDY } from '@/lib/archive/heat-pump-gallery-study';
import { Label } from '@/app/koncept-2d/plan-svg';

const { faceXmm: terraceThresholdX, opening } = HOUSE.facades.wingWest;
// The northern half of the lift-and-slide portal opens onto the living room.
const passageY = opening.startYmm + opening.widthMm * 0.75;
const hallX = INTERIOR_ROOMS.find(room => room.number === '1.02')!.standingPointMm.x;
const wcDoor = INTERIOR_DOORS.find(door => door.id === 'DOOR-102-106')!;
const doorCentreY = (door: InteriorDoor) => door.startMm + door.widthMm / 2;

function walkToDoorM(door: InteriorDoor) {
  const thresholdX = (door.wallSpanMm[0] + door.wallSpanMm[1]) / 2;
  const alongHall = passageY - doorCentreY(door);
  return (hallX - terraceThresholdX + alongHall + thresholdX - hallX) / 1000;
}

export const gardenWalkM = walkToDoorM(wcDoor);
export const previousGardenWalkM = walkToDoorM(GALLERY_STUDY.wcDoor);

export function GardenRoute() {
  const yardX = terraceThresholdX - 800;
  const endX = wcDoor.wallSpanMm[1] + 270;
  const endY = -doorCentreY(wcDoor);
  const route = `M${terraceThresholdX} ${-passageY}H${hallX}V${endY}H${endX}`;
  const arrow = `M${endX - 110} ${endY - 72}l110 72 -110 72`;

  return <g data-study="garden-wc-route" pointerEvents="none" color="#9a4832">
    <title>Z dvora cez terasové dvere a chodbu na WC</title>
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={`M${yardX} ${-passageY}H${terraceThresholdX}`} stroke="currentColor" strokeWidth="1.7" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      <path d={route} stroke="white" strokeWidth="4.5" vectorEffect="non-scaling-stroke" />
      <path d={route} stroke="currentColor" strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
      <path d={arrow} stroke="currentColor" strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
    </g>
    <circle cx={terraceThresholdX} cy={-passageY} r="52" fill="white" stroke="currentColor" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
    <Label x={hallX + 103} y={(passageY - endY) / 2} fill="currentColor" textAnchor="start" fontSize="156" fontWeight="650"
      stroke="white" strokeWidth="27" paintOrder="stroke">{numberSk(gardenWalkM, 1)} m</Label>
    <Label x={yardX} y={passageY + 155} fill="currentColor" fontSize="190" fontWeight="650"
      stroke="white" strokeWidth="24" paintOrder="stroke">Dvor</Label>
  </g>;
}
