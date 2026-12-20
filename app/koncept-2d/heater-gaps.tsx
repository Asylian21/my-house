import type { wallHeatingFitout, HEATING_MODELS } from '@/lib/technical-design';
import { Label } from './plan-svg';

type WallRow = Pick<ReturnType<typeof wallHeatingFitout>|typeof HEATING_MODELS['B-wall'], 'accumulator' | 'equipment'>;

/** Measure along the WC wall, including the controls only in the R18 study. */
export function HeaterGaps({ heating, format }: { heating: WallRow; format: (mm: number) => string }) {
  const { accumulator, equipment } = heating;
  if (!equipment || equipment.dhw.mountWall !== 'wc' || (equipment.ventilation && equipment.ventilation.mountWall !== 'wc')) return null;
  const heater = equipment.dhw.footprintMm;
  const x = heater.x1 - 46;
  const gaps = [
    [accumulator.centerMm.y + accumulator.outerDiameterMm / 2, heater.y0],
    ...(equipment.ventilation ? [[heater.y1, equipment.ventilation.footprintMm.y0]] : []),
  ];
  return <g pointerEvents="none" fill="#285a68" aria-label="Odstupy bojlera pozdĺž steny">
    {gaps.map(([y0, y1]) => <g key={y0}>
      <path d={`M${x} ${-y0}V${-y1} M${x-26} ${-y0}h52 M${x-26} ${-y1}h52`} stroke="#285a68" strokeWidth="9"/>
      <Label x={x-199} y={(y0+y1)/2-27} fontSize="80" fontWeight="650" stroke="white" strokeWidth="16" paintOrder="stroke">{format(y1-y0)}</Label>
    </g>)}
  </g>;
}
