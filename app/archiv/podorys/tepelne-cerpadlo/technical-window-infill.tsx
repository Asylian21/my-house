import { MeshSilhouette } from '@/app/koncept-2d/documentation-plan';
import { Box } from '@/app/koncept-2d/plan-svg';
import { CROSS_TECH_WINDOW, TECH_WINDOW_JOINERY, TECH_WINDOW_WALL } from '@/lib/archive/heat-pump-technical-window';

export function TechnicalWindowInfill({ hatchId }: { hatchId: string }) {
  return <g data-study="technical-window-infill">
    <title>Vysoké okno technickej miestnosti v osi pôvodných bočných dverí</title>
    {TECH_WINDOW_WALL.filter(section => section.z0 === 0).map(({ part, layer, rect }) =>
      <Box key={`${part}-${layer}`} data-part={part} data-layer={layer} r={rect}
        fill={layer === 'masonry' ? '#4058a3' : `url(#${hatchId})`} stroke="#2e4079" strokeWidth="8" />)}
    <g data-window={CROSS_TECH_WINDOW.id} transform={`translate(0 ${-TECH_WINDOW_JOINERY.offsetYmm})`}>
      {TECH_WINDOW_JOINERY.meshes.filter(mesh => mesh.z0 <= 2100).map(mesh =>
        <MeshSilhouette key={mesh.id} mesh={mesh} fill="#adcbdc" stroke="#63707b" strokeWidth=".45" vectorEffect="non-scaling-stroke">
          <title>{mesh.name.split(' · ').at(-1)}</title>
        </MeshSilhouette>)}
    </g>
  </g>;
}
