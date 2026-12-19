import { Box } from '@/app/koncept-2d/plan-svg';
import type { CoreStudy } from '@/lib/archive/technical-room-study';
import { cm } from './units';

const depth = (r:{ y0:number; y1:number }) => cm(r.y1-r.y0);

function straightDescription(check:NonNullable<CoreStudy['passageCheck']>) {
  return `Motor podávača doň zasahuje o ${depth(check.motorOverlap)} a horák o ${depth(check.burnerOverlap)}.`;
}

export function PassageConflict({ study }: { study:CoreStudy }) {
  const check = study.passageCheck;
  if (!check) return null;
  const label = `Priamy priechod široký ${cm(check.widthMm)}. ${straightDescription(check)}`;
  return <g role="img" aria-label={label}>
    <title>{label}</title>
    <Box r={check.straight} fill="none" stroke="#ad372c" strokeDasharray="5 4"
      strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
    <g fill="#e54830" stroke="#fff" strokeWidth="5">
      <Box r={check.motorOverlap}><title>{`Motor podávača · ${depth(check.motorOverlap)}`}</title></Box>
      <Box r={check.burnerOverlap}><title>{`Horák · ${depth(check.burnerOverlap)}`}</title></Box>
    </g>
  </g>;
}

export function PassageComparison({ study }: { study:CoreStudy }) {
  const check = study.passageCheck;
  if (!check) return null;
  return <p className="core-caption">
    <strong style={{color:'var(--primary)'}}>Zelený priechod má {cm(check.widthMm)}.</strong>{' '}
    Od jeho okraja zostáva {cm(check.motorMarginMm)} k motoru a {cm(check.cabinetMarginMm)} ku skrini.
    Pri otvorených vonkajších dverách je voľných {cm(check.doorWidthMm)}.{' '}
    <strong style={{color:'#a13223'}}>Červený obrys ukazuje priamy priechod od dverí.</strong>{' '}
    {straightDescription(check)}
  </p>;
}
