import { Box, Label } from '@/app/koncept-2d/plan-svg';
import { OFFICE_SOFA, OFFICE_STORAGE_BED } from '@/lib/archive/heat-pump-office-sofa';

export function OfficeSofa({ open, detail }: { open: boolean; detail: boolean }) {
  const floor = open ? OFFICE_SOFA.openMm : OFFICE_SOFA.foldedMm;
  const { x0, x1, y0, y1 } = floor;
  const width = x1 - x0;
  const depth = y1 - y0;
  const bedLabel = `Lôžko ${depth / 10} × ${width / 10} cm`;
  return <g data-study="office-sofa" data-state={open ? 'open' : 'folded'}
    stroke="#726857" strokeWidth="12" strokeLinejoin="round">
    <title>{open ? bedLabel : `Trojmiestna rozkladacia pohovka, ${width / 10} × ${depth / 10} cm`}</title>
    <Box r={floor} rx={open ? 55 : 78} fill={open ? '#eee9de' : '#cebfa9'} />
    <g transform={`translate(${x0} ${-y1})`}>
      {open ? <>
        <rect x="460" y="38" width={width - 505} height={depth - 76} rx="35" fill="#ded8c7" />
        <path d={`M600 43V${depth - 43}`} stroke="#aaa08d" strokeWidth="9" />
        {[100, depth / 2 + 50].map(y => <rect key={y} x="82" y={y} width="314" height="514" rx="77" fill="#faf7f0" stroke="#aca291" />)}
      </> : <>
        <rect x="37" y="39" width={width - 74} height="222" rx="53" fill="#bcad95" />
        <rect x="37" y="290" width={width - 74} height={depth - 335} rx="57" fill="#dcd0bb" />
        {[width / 3, width * 2 / 3].map(x => <path key={x} d={`M${x} 329v${depth - 422}`} stroke="#b5a68d" strokeWidth="8" strokeDasharray="14 16" />)}
      </>}
    </g>
    {detail && <Label className="heat-study-symbol" x={x0 + width * (open ? .61 : .5)} y={y0 + depth * (open ? .45 : .34)}
      stroke={open ? '#ded8c7' : '#dcd0bb'} strokeWidth="24" paintOrder="stroke" style={{ fill: '#514b41' }}>
      {open ? bedLabel : 'Pohovka'}
    </Label>}
  </g>;
}

export function OfficeStorageBed({ open, detail }: { open: boolean; detail: boolean }) {
  const { frameMm: frame, mattressMm: mattress, drawerOpenMm: drawer, tableOpenMm: table, name, article } = OFFICE_STORAGE_BED;
  const length = mattress.x1 - mattress.x0;
  const width = mattress.y1 - mattress.y0;
  const concrete = '#50504e';
  const timber = '#ac8e70';
  const state = open ? 'open' : 'closed';
  const drawerFace = open ? drawer.y0 : frame.y0;
  const tableFace = open ? table.y0 : frame.y0;
  const drawerWidth = drawer.x1 - drawer.x0;
  const tableWidth = table.x1 - table.x0;

  return <g data-study="office-storage-bed" data-state={state} data-article={article} strokeLinejoin="round">
    <title>{`${name}, pevná posteľ s lôžkom 120 × 200 cm. ${open ? 'Zásuvka a nočný stolík sú vysunuté do izby.' : 'Zásuvka a nočný stolík sú zasunuté pod lôžkom.'}`}</title>
    <Box r={frame} data-study="storage-bed-frame" fill={timber} stroke="#776752" strokeWidth="10" />
    <Box r={mattress} data-study="storage-bed-mattress" rx="26" fill="#cbc9c4" stroke="#a7a39b" strokeWidth="10" />
    <g transform={`translate(${mattress.x0} ${-mattress.y1})`}>
      <rect x={length * .18} y="18" width={length * .47} height={width - 36} rx="15" fill="#beb5a2" stroke="#a39883" strokeWidth="9" />
      <path d={`M${length * .22} 19v${width - 38}m${length * .39} 0v${38 - width}`} fill="none" stroke="#a99f8d" strokeWidth="8" />
      {[width * .08, width * .53].map(y => <rect key={y} x={length * .725} y={y} width={length * .24} height={width * .38}
        rx="70" fill="#eeeae0" stroke="#b3ac9e" strokeWidth="10" />)}
    </g>
    <path data-study="storage-bed-headboard" d={`M${frame.x1 - (frame.x1 - frame.x0) * .57} ${-frame.y1 + 12}H${frame.x1 - 12}V${-frame.y0 + 1}`}
      fill="none" stroke={concrete} strokeWidth="24" strokeLinejoin="miter">
      <title>Čelo pri pravej stene a bočná zástena pri kúpeľni</title>
    </path>
    <g data-study="bed-drawer" data-state={state} stroke="#736a5a" strokeWidth="9">
      <title>Úložná zásuvka na kolieskach</title>
      {open && <>
        <Box r={drawer} fill={timber} />
        <Box r={{ x0: drawer.x0 + 22.5, x1: drawer.x1 - 22.5, y0: drawer.y0 + 18, y1: drawer.y1 - 17 }}
          fill="#e4d6be" stroke="#bbad94" />
      </>}
      <rect x={drawer.x0} y={-drawerFace - 18} width={drawerWidth} height="18" fill={concrete} stroke="none" />
    </g>
    <g data-study="bed-nightstand" data-state={state} stroke="#826c57" strokeWidth="9">
      <title>Výsuvný nočný stolík pri hlave postele</title>
      {open && <>
        <Box r={table} fill="#a78a6f" />
        <g transform={`translate(${table.x0 + 5} ${-table.y1 + 7.5})`}>
          <rect width={tableWidth - 10} height="410" fill="#c2a27f" />
          <path d="M0 136h395M0 278h395m-248 -278v136m129 0v142m-162 0v132" fill="none" stroke="#a48b70" strokeWidth="7" />
        </g>
      </>}
      <rect x={table.x0} y={-tableFace - 18} width={tableWidth} height="18" fill={timber} stroke="none" />
    </g>
    {detail && <Label className="heat-study-symbol" x={mattress.x0 + length * .415} y={mattress.y0 + width * .47}
      stroke="#beb5a2" strokeWidth="25" paintOrder="stroke" style={{ fill: '#49473e' }}>{name}</Label>}
  </g>;
}
