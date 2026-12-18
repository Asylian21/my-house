// Cross-check a packaged Metal runtime's component-level evidence against the
// authored luminous flux, not against the state the UI merely requested.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const read = async file => JSON.parse(await readFile(file, 'utf8'));
const sorted = items => [...items].sort((a,b) => a - b);
const close = (value, target, epsilon = .001) =>
  Number.isFinite(value) && Number.isFinite(target) && Math.abs(value - target) < epsilon;

// Numbers of live surfaces and indicators for a settled device. The pump
// has no visible local component, and audio can be disabled in benchmark runs.
const meshCounts = {
  shower:25, faucet:9, flush:1, tub:1, pool:12,
  tv:0, stove:0, hood:1, hob:4, oven:1, washer:1, dryer:1, dishwasher:1, boiler:4
};
const withLight = new Set(['tv','stove','hood','oven']);

export function verifyDevices({items,effects}) {
  const active = [];
  for (const {id,kind,level} of items) {
    if (!Object.hasOwn(meshCounts,kind)) continue;
    const state = effects.active[id];
    if (!level) {
      assert.equal(state,undefined, 'Stale effect ' + id);
      continue;
    }
    assert(close(state?.level,level), 'Effect level ' + id);
    assert.equal(state.meshes,meshCounts[kind], 'Missing geometry ' + id);
    assert.equal(state.lit,withLight.has(kind), 'Wrong light state ' + id);
    active.push(id);
  }
  return active.sort();
}

export function verifyAtmosphere(runtime, witness, exterior) {
  const ui = runtime.gameplayUI;
  const light = ui?.atmosphere;
  assert(ui?.homeReady && light?.circuits && !light.inTransition, 'Expected a settled interactive scene');
  assert(close(light.hour, light.requestedHour) && light.hour >= 0 && light.hour <= 24, 'The preset has not settled');
  assert(light.nightAlpha >= 0 && light.nightAlpha <= 1);
  if (light.hour === 23) assert.equal(light.nightAlpha, 1);
  if (light.hour === 16.5) assert.equal(light.nightAlpha, 0);
  const reference = {};
  for (const actor of Object.values(witness)) {
    if (!actor.tags?.includes('BreziArchvizInteriorLighting')) continue;
    const id = actor.tags.find(tag => tag.startsWith('ROOM-'));
    const component = actor.components.find(c => c.class.endsWith('.RectLightComponent'));
    assert(id && component?.light?.intensity > 0, 'Unknown room circuit on ' + actor.label);
    (reference[id] ??= []).push(component.light.intensity);
  }
  assert.equal(Object.keys(reference).length,13);
  assert.equal(Object.values(reference).flat().length,40);
  assert.deepEqual(Object.keys(light.circuits).sort(),[...Object.keys(reference),'EXT-POOL','EXT-TERRACE'].sort());
  let diffusers = 0;
  for (const [id, circuit] of Object.entries(light.circuits)) {
    assert(circuit.manual === -1 || (circuit.manual >= 0 && circuit.manual <= 1));
    assert(circuit.effective >= 0 && circuit.effective <= 1);
    const external = id.startsWith('EXT-');
    const fill = ['ROOM-1-01','ROOM-1-02','ROOM-1-05','ROOM-1-06','ROOM-1-07','ROOM-1-11','ROOM-1-12','ROOM-DRESSING'].includes(id);
    const minimum = external ? 0 : fill ? .72 : .17;
    const target = circuit.manual < 0 ? minimum + ((external ? .55 : 1)-minimum)*light.nightAlpha : circuit.manual;
    assert(close(circuit.effective,target), 'Room level mismatch ' + id);
    const expected = sorted(reference[id] ?? []);
    const observed = sorted(circuit.lumens);
    assert.equal(observed.length,expected.length, id);
    for (let i=0; i<observed.length; ++i)
      assert(close(observed[i],expected[i]*target,.1), 'Wrong emitted light in ' + id);
    diffusers += circuit.diffusers;
  }
  assert(diffusers >= 20, 'Visible light bindings missing');
  assert.equal(runtime.exteriorLighting.ready,true);
  assert.equal(runtime.exteriorLighting.fixtures.length,5);
  assert.equal(exterior.fixtures.length,5);
  for (const fixture of exterior.fixtures) {
    const row = runtime.exteriorLighting.fixtures.find(source=>source.id===fixture.id);
    const id = fixture.id.split('-WALL')[0];
    const expected = fixture.nominalConeLumens * light.circuits[id].effective;
    assert(row?.sourceMatches && row.registered && row.componentPresent && row.visible === (expected>0), fixture.id);
    assert(close(row.intensity,expected,.05), 'Wrong exterior light output ' + fixture.id);
  }
  const effects = ui.home.effects;
  assert(effects.assetsLoaded && effects.poolBound, 'Unbound effect resources');
  assert.equal(effects.fireBindings,2);
  assert.equal(effects.soundCount,18);
  return { hour: light.hour, nightAlpha:light.nightAlpha, activeView:runtime.activeView,
    circuits: Object.keys(light.circuits).length, interior:40, exterior:5, diffusers, sounds: effects.soundCount,
    devices:verifyDevices(ui.home) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [output,...reports] = process.argv.slice(2);
  assert(output && reports.length, 'Expected Dom 2 output directory and one or more runtime.json files');
  const witness = await read(resolve(output,'dom2-reloaded-witness.json'));
  const exterior = await read(resolve(output,'Project/BreziTwin/Content/Data/exterior-lighting.json'));
  for (const file of reports) console.log(JSON.stringify(verifyAtmosphere(await read(file), witness, exterior)));
}
