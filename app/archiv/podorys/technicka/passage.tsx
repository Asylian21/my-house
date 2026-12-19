import { Label } from '@/app/koncept-2d/plan-svg';
import { PASSAGE_WIDTH_MM, type CoreStudy } from '@/lib/archive/technical-room-study';
import { cm } from './units';

function distances(check:NonNullable<CoreStudy['passageCheck']>) {
  return `Od okraja pásu zostáva ${cm(check.motorMarginMm)} k motoru podávača a ${cm(check.burnerMarginMm)} k horáku.`;
}

export function PassageClearance({ study }: { study:CoreStudy }) {
  const check = study.passageCheck;
  if (!check) return null;
  const { edgeY, motor, burner, motorMarginMm, burnerMarginMm } = check;
  const label = `Priamy priechod široký ${cm(PASSAGE_WIDTH_MM)}. ${distances(check)}`;
  const marks = [
    {part:burner, margin:burnerMarginMm},
    {part:motor, margin:motorMarginMm},
  ].sort((a,b) => a.part.x0-b.part.x0);
  // Keep the text inside the room when the burner is next to the facade.
  const right = marks[1].part, spread = 95;
  const shift = Math.min(0, study.clear.x1-220-(right.x0+right.x1)/2-spread);
  return <g role="img" aria-label={label} fill="#07533f" fontSize="104" fontWeight="680">
    <title>{label}</title>
    <path d={`M${marks[0].part.x0+25} ${-edgeY}H${study.clear.x1}`} stroke="#197461" strokeWidth="9" />
    {marks.map(({part,margin},index) => {
      const x = (part.x0+part.x1)/2;
      return <g key={x}>
        <path d={`M${x} ${-edgeY}v${margin}m-34 0h68M${x-34} ${-edgeY}h68`}
          stroke="#07533f" strokeWidth="12" />
        <Label x={x+shift+(index?spread:-spread)} y={edgeY+58} stroke="#edf9f4" strokeWidth="28" paintOrder="stroke">{cm(margin)}</Label>
      </g>;
    })}
    <Label x={study.clear.x1-124} y={study.entry.axisY+91}>{cm(PASSAGE_WIDTH_MM)}</Label>
  </g>;
}

export function PassageComparison({ study }: { study:CoreStudy }) {
  const check = study.passageCheck;
  if (!check) return null;
  return <p className="core-caption">
    <strong style={{color:'var(--primary)'}}>Zvonka sa dá prejsť rovno popri kotle.</strong>{' '}
    Zelený pás má šírku {cm(PASSAGE_WIDTH_MM)}. {distances(check)}{' '}
    Pri otvorených vonkajších dverách je voľných {cm(study.entry.clearWidthMm)}.
  </p>;
}
