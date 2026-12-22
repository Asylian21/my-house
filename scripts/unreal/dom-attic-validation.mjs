// R32 removes every exposed R31 duct and reuses the same six camera IDs.
import assert from 'node:assert/strict';
import { atticDonor } from './dom-home-qa.mjs';
import { extractFinishes, verifyVentilation } from './dom-extract-validation.mjs';

const same = assert.deepEqual;
const cm = ([x,y,z]) => [(x-15200)/10, (10800-y)/10, z/10];
const near = (a,b) => assert(Math.abs(a-b) < .05, 'Vent dimension '+a+' vs '+b);

function updateViews(views, poses) {
  same(poses.map(v=>v.id).sort(), ['exhaust-east','hood-duct','hood-outlet','hood-path','sanitary-bath','sanitary-wc']);
  for (const pose of poses) {
    const camera = views.find(v=>v.id === pose.id);
    assert(camera?.walking === false);
    for (const field of ['eyeCm','targetCm','horizontalFovDegrees']) camera[field] = pose[field];
  }
}

export async function verifyAttic(config, clone, changes, report) {
  const {exhaust, sanitary:{wc,bath,common}} = await verifyVentilation(config,clone,changes,report,{
    donor: atticDonor, mapHash: '2a2a329e486b279968edde8cc577338cb959428312b54c2ee4f0250f9339557f',
    kind: 'attic', namespace: 'Attic', finishes: extractFinishes, actorCount: 6924,
    product: 'lib/kitchen-air.json', updateViews,
    retire: Object.keys(extractFinishes).map(key=>'ExtractPart='+key),
  });
  const {geometry} = report.passes[0];
  same([exhaust.diameterMm,wc.diameterMm,bath.diameterMm,common.diameterMm], [150,100,125,160]);
  same([wc.valveDiameterMm,bath.valveDiameterMm,wc.valveDepthMm,bath.valveDepthMm], [150,175,8,8]);
  same(wc.axisMm.at(-1),common.axisMm[0]);
  same(bath.axisMm.at(-1),common.axisMm[0]);
  for (const [key,{bounds:[lo,hi]}] of Object.entries(geometry)) {
    for (const [i,[min,max]] of [[860,1300],[-75,480],[160,360]].entries())
      assert(lo[i] >= min && hi[i] <= max, 'Duct outside the service area '+key);
  }
  for (const [key,run] of [['V2WC',wc],['V2Bath',bath]]) {
    const [x,y,z] = cm(run.axisMm[0]);
    const [lo,hi] = geometry[key].bounds;
    near(z,260);
    const r = run.valveDiameterMm/20;
    near(lo[0],x-r);
    near(lo[1],y-r);
    near(lo[2],z-run.valveDepthMm/10);
    assert(hi[2] > 337, 'Disconnected attic branch '+key);
  }
  assert(geometry.V2Cloud.bounds[0][2] >= 260 && geometry.V2Charcoal.bounds[0][2] >= 259.8,
    'Only the recessed dark slot may be visible inside a valve');
  assert(geometry.V2Common.bounds[0][2] >= 270 && geometry.V2Common.bounds[1][2] > 338,
    'Sanitary collector must run above the partitions');
  assert(geometry.V1Zinc.bounds[1][2] > 338, 'Hood duct must run above the partitions');
  same(exhaust.axisMm.at(-1), [28040,7620,2845]);
  same(common.axisMm.at(-1), [28040,6200,2845]);
  for (const [key,run] of [['V1TerminalCharcoal',exhaust],['V2TerminalCharcoal',common]]) {
    const [upper,lower] = run.axisMm.slice(-3,-1);
    same([upper[0],upper[2],lower[0],lower[2]], [26400,3365,26900,2865]);
    const [x,y,z] = cm(run.axisMm.at(-1));
    const [lo,hi] = geometry[key].bounds;
    near(lo[0],x);
    near(hi[0],x+run.terminalDepthMm/10);
    near(lo[1],y-run.terminalWidthMm/20);
    near(hi[1],y+run.terminalWidthMm/20);
    near(lo[2],z-run.terminalHeightMm/20);
    near(hi[2],z+run.terminalHeightMm/20);
  }
}
