// Stage only explicitly declared changes on the installed, receipt-bound workshop map.
// Build products are generated here. The original bundle is only a comparison source.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { copyFile, mkdir, readdir, readFile, writeFile, rename, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { configuration, ROOT, hashFile, inventory, contentChanges, verifyDonor, verifyBoilerWalking, requireNativeIdle } from './visual-upgrade.mjs';
import { inspectStartupEntry } from './startup-entry.mjs';

const read = async file => JSON.parse(await readFile(file, 'utf8'));
const exists = file => stat(file).then(() => true, error => { if (error.code !== 'ENOENT') throw error; return false; });
const write = async (file, value) => {
  const temp = file + '.' + process.pid;
  await writeFile(temp, JSON.stringify(value, null, 2) + '\n', {flag: 'wx'});
  await rename(temp, file);
};
const authored = path => inventory(path, {authoring:true});
const sourceRoot = resolve(ROOT, 'unreal/BreziTwin/Source');
const sourcePolicy = /^BreziTwin\/Brezi(?:AdaptiveQualityPolicy|Atmosphere\w*|Avatar\w*|CharacterMovementComponent|Dashboard\w*|Door\w*|DoubleGlass\w*|ExteriorLighting|Firewood|GameMode|GameUI|GameEngine|LoadingScreen|NavigationPolicy|PointerProbe|StartupEntry|Home\w*|Interface\w*|NativeAccessibility|AXInitializer|Pawn\w*|PlayerController|Pose\w*|RenderQuality\w*|RuntimeDiagnostics|Twin\.Build|VegetationPatch|WalkingContract|WalkingTraversal|ViewportAutomation|GameViewportClient)\.(?:cpp|h|cs|mm)$/;
const metadata = 'dom2-runtime.json';
const proof = 'dom2-build.json';
const scriptDir = 'Engine/Build/BatchFiles/Mac';
const ns = 'Brezi/VisualUpgrade/Dom2/';

// The verified package receipt fixes all required edits, even during a retry.
const doorSources = ['Doors.cpp','HomeQA.cpp','HomeTechnical.cpp','PlayerController.cpp'];
const serviceMaterials = ['Blue','Charcoal','Cloud','Porcelain','Red','Zinc'];
const doorRevisions = new Map([
  ['02af5e9abceecedc4afd1989af2f55709b29e5ca00a12de27521e669a7a261e1', { // R6 → R7
    folder: null, materials: [], extraData: ['hidden-collision.json','dom-fittings.json'],
    sources: [...doorSources,'Home.cpp','Home.h','HomeScenes.cpp'],
  }],
  ['9952bd351e45943c5954ccbf70eac8efa44b05bb5bfe6282ad02bbe98852bf95', { // R7 → R8
    folder: 'Service', materials: serviceMaterials, extraData: [], sources: doorSources,
  }],
  ['25f88d98506bbd8da2a81b99b0af67ce5c055820a283e88369ae424d1933406f', { // R8 → R9
    folder: 'West', materials: [...serviceMaterials,'Linen','Steel','Graphite','Instruments'],
    extraData: [], sources: null,
  }],
  ['bfd311db7e3939c1794e423fbc91d8dc8f686ca18f0e2d792901611838eb4334', { // R9 → R10
    folder: 'Facade', materials: ['Steel','Graphite','Enamel','Amber','Instruments','Connector'],
    extraData: ['hidden-collision.json'], sources: [...doorSources,'HomeInventory.cpp'],
  }],
]);

function doorRevision(clone) {
  const revision = doorRevisions.get(clone.packageReceiptSha256);
  assert(revision, 'Unexpected technical room donor');
  return revision;
}

// A failed commandlet may have written only a subset. The content validator
// additionally requires the complete result and its saved/reloaded witnesses.
export function verifyDoorChanges(clone, changes, {complete = false} = {}) {
  const {folder, materials, extraData} = doorRevision(clone);
  const edits = new Set(['Brezi/Maps/Brezi.umap','Data/viewpoints.json','Data/walking.json']);
  for (const file of extraData) edits.add('Data/'+file);
  const additions = new Set();
  if (folder) {
    const root = ns+folder+'/';
    additions.add(root+'ImportSettings.uasset');
    for (const key of materials)
      additions.add(root+'Geometry/HeatingBHardware/StaticMeshes/Utility'+key+'_LOD0.uasset');
  }
  for (const {file,beforeSha256,afterSha256} of changes)
    assert(afterSha256 && (beforeSha256 ? edits : additions).delete(file), 'Unexpected technical room content: '+file);
  if (complete) assert.deepEqual([...edits,...additions], [], 'Incomplete technical room import');
}

// Keep even unsuccessful imports intact. Never merge partial packages with a
// subsequent commandlet run, or reuse their witnesses as proof of the next one.
async function retryContent(c, clone, door = false) {
  await requireNativeIdle({ isolatedEditorProject: resolve(c.project,'BreziTwin.uproject') });
  assert.equal(clone.project, c.project);
  assert.notEqual(clone.sourceProject, c.project);
  assert(!await exists(resolve(c.output,'visual-package.json')) && !await exists(resolve(c.output,'package')));
  await verifyDonor(c,clone);
  const content = resolve(c.project,'Content');
  const changes = contentChanges(clone.sourceHashes.Content,await authored(content));
  const boiler = !door && changes.find(row => row.file === 'Data/hidden-collision.json');
  if (boiler) await verifyBoilerWalking(c,clone,boiler);
  if (door) {
    const { roomsDonor, verifyRoomsChanges } = await import('./dom-rooms-validation.mjs');
    const { entranceDonor, turnDonor, kylieDonor, chimneyDonor, masonryDonor, gableDonor, windowDonor } = await import('./dom-home-qa.mjs');
    if ([gableDonor, windowDonor].includes(clone.packageReceiptSha256)) {
      const { verifyGableChanges } = await import('./dom-gable-validation.mjs');
      verifyGableChanges(clone,changes,{complete:false});
    } else if (clone.packageReceiptSha256 === masonryDonor) {
      const { verifyMasonryChanges } = await import('./dom-masonry-validation.mjs');
      verifyMasonryChanges(clone,changes,{complete:false});
    } else if (clone.packageReceiptSha256 === chimneyDonor) {
      const { verifyChimneyChanges } = await import('./dom-chimney-validation.mjs');
      verifyChimneyChanges(clone,changes,{complete:false});
    } else if (clone.packageReceiptSha256 === kylieDonor) {
      const { verifyKylieChanges } = await import('./dom-kylie-validation.mjs');
      verifyKylieChanges(clone,changes,{complete:false});
    } else if (clone.packageReceiptSha256 === turnDonor) {
      const { verifyTurnChanges } = await import('./dom-turn-validation.mjs');
      verifyTurnChanges(clone,changes,{complete:false});
    } else if (clone.packageReceiptSha256 === entranceDonor) {
      const { verifyEntranceChanges } = await import('./dom-entrance-validation.mjs');
      verifyEntranceChanges(clone,changes,{complete:false});
    } else if (clone.packageReceiptSha256 === roomsDonor) verifyRoomsChanges(clone,changes,{complete:false});
    else verifyDoorChanges(clone,changes);
  }
  else for (const {file, afterSha256} of changes) {
    if (boiler && file === boiler.file) continue;
    assert(afterSha256 && (file==='Brezi/Maps/Brezi.umap' || file==='Data/viewpoints.json' || file.startsWith(ns) ||
      /^Data\/dom-(fittings|atmosphere)\.json$/.test(file)), 'Unexpected local content: '+file);
  }
  const attempt = resolve(c.output,'attempts',String(Date.now()));
  await mkdir(attempt,{recursive:true});
  const fresh = resolve(attempt,'Fresh');
  await promisify(execFile)('/bin/cp',['-cRp',resolve(clone.sourceProject,'Content'),fresh]);
  assert.deepEqual(await authored(fresh),clone.sourceHashes.Content);
  await rename(content,resolve(attempt,'Content'));
  await rename(fresh,content);
  if (boiler) await rename(resolve(c.output,'final-geometry'),resolve(attempt,'final-geometry'));
  if (door) for (const path of ['final-geometry','door-before.json','door-after.json','turn-before.json','turn-after.json','assets/utility-hardware',
    'kylie-before.json','kylie-after.json','assets/kylie','kylie.json',
    'chimney-before.json','chimney-after.json','chimney-reloaded.json','assets/chimney','chimney.json']) {
    const from = resolve(c.output,path);
    if (await exists(from)) await rename(from,resolve(attempt,path.split('/').at(-1)));
  }
  for (const name of await readdir(c.output)) {
    if (/^(visual-(import.*|baseline-witness|native-audit|authoring-validation)|dom2-reload-diff|dom2-reloaded-witness|dom_\w+-pass)\.(log|log\.json|json)$/.test(name))
      await rename(resolve(c.output,name),resolve(attempt,name));
  }
  console.log('Previous attempt preserved in',attempt);
}

export function renderConfig(name, input) {
  function one(before, after) {
    assert.equal(input.split(before).length, 2, 'Unexpected donor setting ' + before);
    const addition = after.slice(before.length).trim();
    if (input.includes(after)) {
      assert.equal(input.split(addition).length,2,'Duplicate donor setting '+addition);
      return input;
    }
    assert(!input.includes(addition),'Misplaced or duplicate donor setting '+addition);
    return input.replace(before, after);
  }
  if (name === 'DefaultEngine.ini') {
    // The highest supported shader model wins. Keep a complete M1 fallback.
    return one('+TargetedRHIs=SF_METAL_SM6\n', '+TargetedRHIs=SF_METAL_SM6\n+TargetedRHIs=SF_METAL_SM5\n');
  }
  if (name === 'DefaultGame.ini') return one('+DirectoriesToAlwaysCook=(Path="/Game/Brezi/Avatar")',
    '+DirectoriesToAlwaysCook=(Path="/Game/Brezi/Avatar")\n+DirectoriesToAlwaysCook=(Path="/Game/Brezi/VisualUpgrade/Dom2")');
  return input;
}

async function stage(c, clone) {
  assert(!(await exists(resolve(c.output, 'visual-package.json'))), 'Published candidate is immutable');
  assert.equal(clone.project, c.project);
  assert.notEqual(c.project, clone.sourceProject);
  assert.equal(clone.activeDesign, 'C/B/B');
  assert.equal(clone.streetAndRightSetbackMm, 3000);
  assert.equal(clone.packageReceiptSha256, (await read(resolve(ROOT,'unreal/current-release.json'))).packageReceiptSha256);
  await verifyDonor(c, clone);
  const old = resolve(c.output, metadata);
  const prior = await exists(old) ? await read(old) : null;
  const src = await authored(sourceRoot);
  const changes = contentChanges(clone.sourceHashes.Source, src);
  assert(changes.length && changes.every(row => sourcePolicy.test(row.file) && row.afterSha256),
    'Unexpected source changes: ' + changes.filter(row => !sourcePolicy.test(row.file) || !row.afterSha256).map(r=>r.file));
  const now = await authored(resolve(c.project,'Source'));
  for (const [file, hash] of Object.entries(now)) {
    assert([clone.sourceHashes.Source[file], src[file], prior?.sourceHashes[file]].includes(hash), 'Concurrent edit in ' + file);
  }
  for (const {file, afterSha256} of changes) if (now[file] !== afterSha256)
    await copyFile(resolve(sourceRoot, file), resolve(c.project,'Source',file));
  assert.deepEqual(await authored(resolve(c.project,'Source')), src);
  const priorConfig = await authored(resolve(c.project,'Config'));
  assert.deepEqual(priorConfig, prior?.expectedConfigHashes ?? clone.sourceHashes.Config);
  for (const file of ['DefaultGame.ini','DefaultEngine.ini']) {
    const input = await readFile(resolve(clone.sourceProject,'Config',file),'utf8');
    const target = resolve(c.project,'Config',file);
    if ((await readFile(target,'utf8')) !== renderConfig(file,input)) await writeFile(target, renderConfig(file,input));
  }
  const expectedConfigHashes = await authored(resolve(c.project,'Config'));
  const revision = (await readFile(resolve(c.project,'Source/BreziTwin/BreziRenderQualityPolicy.h'),'utf8')).match(/RecipeRevision = (\d+)/);
  assert(revision && Number(revision[1]) >= 9);
  const delta = {status:'dom2-runtime-staged', project:c.project, sourceHashes:src, expectedConfigHashes,
    cloneReceiptSha256:await hashFile(resolve(c.output,'source-clone.json')), recipeRevision:Number(revision[1]),
    onlyChangedSource:changes.map(row => 'Source/' + row.file), configPatch:{value:'automatic', targets:['SF_METAL_SM6','SF_METAL_SM5']}};
  if (prior && JSON.stringify(prior) !== JSON.stringify(delta) && await exists(resolve(c.output,proof)))
    await rename(resolve(c.output,proof),resolve(c.output,'superseded-' + Date.now() + '-' + proof));
  await write(old,delta);
  await write(resolve(c.output,'profile.json'), {gameConfiguration:'Shipping'});
  console.log('Dom 2 staged', changes.length, 'sources and two Metal formats');
}

async function run(c, command, args, label) {
  const log = resolve(c.output, label + '.log');
  const start = new Date().toISOString();
  const result = await new Promise((ok, reject) => {
    const child = spawn(command,args,{cwd:ROOT,env:{...process.env,BREZI_MODEL_OUTPUT:c.output},stdio:['ignore','pipe','pipe']});
    const chunks = [];
    for (const pipe of [child.stdout,child.stderr]) pipe.on('data', chunk=>{chunks.push(chunk); process.stdout.write(chunk);});
    child.once('error',reject); child.once('close',(code,signal)=>ok({pid:child.pid,code,signal,bytes:Buffer.concat(chunks)}));
  });
  const {bytes,...status}=result;
  await writeFile(log,bytes);
  const phase={...status, start, end:new Date().toISOString(),command,args,log,sha256:await hashFile(log)};
  await write(log+'.json',phase);
  assert(status.code===0 && !status.signal && !/\*\* BUILD FAILED \*\*/.test(String(bytes)), 'Build phase failed: '+label);
  return phase;
}
async function editor(c) {
  const delta = await hashFile(resolve(c.output,metadata));
  const phase = await run(c,resolve(c.engine,scriptDir,'Build.sh'),['BreziTwinEditor','Mac','Development',
    '-Project='+resolve(c.project,'BreziTwin.uproject'),'-NoHotReload','-NoUBTMakefiles','-NoUBA','-WaitMutex','-MaxParallelActions=8'],'dom2-editor');
  assert.equal(delta,await hashFile(resolve(c.output,metadata)));
  await write(resolve(c.output,'dom2-editor.json'),{delta,phase,module:await hashFile(resolve(c.project,'Binaries/Mac/libUnrealEditor-BreziTwin.dylib'))});
}
export async function verifyEditor(c) {
  const result = await read(resolve(c.output,'dom2-editor.json'));
  assert.equal(result.delta,await hashFile(resolve(c.output,metadata)), 'Rebuild Editor before Shipping');
  assert.equal(result.module,await hashFile(resolve(c.project,'Binaries/Mac/libUnrealEditor-BreziTwin.dylib')));
  assert.equal(result.phase.sha256,await hashFile(result.phase.log));
  assert.equal(result.phase.code,0);
}

// Only the west-wall revision reuses the donor Game and Editor.
export function verifyDoorDelta(clone, runtime) {
  const {sources} = doorRevision(clone);
  if (sources === null) {
    assert.equal(runtime,null,'West-wall equipment must preserve the R8 runtime');
    assert.equal(clone.nativeGame.configuration,'Shipping');
    return;
  }
  assert(runtime?.compiledGame?.configuration === 'Shipping', 'Complete the EAST-03 Shipping build before validation');
  const {delta, compiledGame} = runtime;
  assert.notEqual(compiledGame.linkedEntry.codeSection.sha256, clone.nativeGame.linkedEntry.codeSection.sha256,
    'EAST-03 requires the updated Game');
  assert.equal(delta.recipeRevision, clone.nativeQualityRecipeRevision);
  assert.deepEqual(delta.expectedConfigHashes, clone.sourceHashes.Config);
  const changes = contentChanges(clone.sourceHashes.Source,delta.sourceHashes);
  assert(changes.every(row=>row.beforeSha256 && row.afterSha256), 'Unexpected source addition or deletion');
  const files = sources.map(name=>'BreziTwin/Brezi'+name).sort();
  assert.deepEqual(changes.map(row=>row.file), files, 'Unexpected EAST-03 runtime changes');
}

export async function verifyDoorRuntime(c, clone, runtime) {
  verifyDoorDelta(clone, runtime);
  assert.deepEqual(await authored(sourceRoot), runtime ? runtime.delta.sourceHashes : clone.sourceHashes.Source,
    'Runtime sources changed after staging');
  if (runtime) return verifyEditor(c);
  // verifyRuntimeAuthoring has checked the original Config, Build and Shipping executable.
  const editorLibrary = 'Mac/libUnrealEditor-BreziTwin.dylib';
  assert.equal(await hashFile(resolve(c.project,'Binaries',editorLibrary)),clone.sourceHashes.Binaries[editorLibrary],
    'R8 editor module changed');
}

async function game(c,clone) {
  await verifyEditor(c);
  const staged=await validateRuntime(c,clone);
  assert(!staged.compiledGame && !await exists(resolve(c.output,'visual-package.json')));
  const desc=resolve(c.project,'BreziTwin.uproject');
  const generate = await run(c,resolve(c.engine,scriptDir,'GenerateProjectFiles.sh'),['-project='+desc,
    '-game','-platforms=Mac','-DeployOnly','-NoIntellisense','-NoDotNet','-IgnoreJunk','-IncludeTempTargets',
    '-projectfileformat=XCode','-automated','-singletarget=BreziTwin'],'dom2-project');
  const graph=await run(c,resolve(c.engine,scriptDir,'Build.sh'),['BreziTwin','Mac','Shipping',desc,
    '-WaitMutex','-NoUBA','-createstripflagfile','-WriteOutdatedActions='+resolve(c.output,'game-actions.json')],'dom2-graph');
  const build=await run(c, 'python3',['-B','scripts/unreal/model-refresh-build.py','--compile-jobs','6','--engine',c.engine,'--output',c.output],'dom2-shipping');
  const path=resolve(c.output,'model-game-build.json');
  const result=await read(path);
  const linkedEntry=inspectStartupEntry(await readFile(result.appExecutable));
  assert.notEqual(linkedEntry.codeSection.sha256,clone.nativeGame.linkedEntry.codeSection.sha256);
  await write(resolve(c.output,proof),{status:'dom2-shipping-built', sourceSha256:await hashFile(staged.deltaPath),
    reportSha256:await hashFile(path),phases:[generate,graph,build],
    compiledGame:{configuration:'Shipping',rawExecutableSha256:result.rawExecutableSha256,
      targetReceiptSha256:result.targetReceiptSha256,appExecutableSha256:result.appExecutableSha256,linkedEntry}});
  await validateRuntime(c,clone);
}
export async function validateRuntime(c,clone) {
  const deltaPath = resolve(c.output,metadata), delta=await read(deltaPath);
  assert.equal(delta.project,c.project);
  assert.equal(delta.status,'dom2-runtime-staged');
  assert.equal(delta.cloneReceiptSha256,await hashFile(resolve(c.output,'source-clone.json')));
  assert.deepEqual(await authored(resolve(c.project,'Source')),delta.sourceHashes);
  const changes = contentChanges(clone.sourceHashes.Source,delta.sourceHashes);
  assert(changes.length && changes.every(r => sourcePolicy.test(r.file) && r.afterSha256));
  assert.deepEqual(changes.map(r=>'Source/'+r.file),delta.onlyChangedSource);
  const expectedConfigHashes = delta.expectedConfigHashes;
  assert.deepEqual(await authored(resolve(c.project,'Config')),expectedConfigHashes);
  const expectedEdits = [];
  for (const name of ['DefaultEngine.ini','DefaultGame.ini']) {
    const base=await readFile(resolve(clone.sourceProject,'Config',name),'utf8');
    assert.equal(await readFile(resolve(c.project,'Config',name),'utf8'),renderConfig(name,base));
    if (renderConfig(name,base)!==base) expectedEdits.push(name);
  }
  assert.deepEqual(contentChanges(clone.sourceHashes.Config,expectedConfigHashes).map(r=>r.file),expectedEdits);
  const buildReceiptPath=resolve(c.output,proof);
  const staged={delta,deltaPath,expectedConfigHashes,compiledGame:null};
  if (!await exists(buildReceiptPath)) return staged;
  const proofData=await read(buildReceiptPath), reportPath=resolve(c.output,'model-game-build.json'), result=await read(reportPath);
  assert.equal(proofData.sourceSha256,await hashFile(deltaPath));
  assert.equal(proofData.reportSha256,await hashFile(reportPath));
  assert.equal(result.status,'model-game-build-validated');
  assert(result.allActionsExecuted && result.gameConfiguration==='Shipping' && result.project===c.project);
  for (const [dir, hashes] of Object.entries({Source:delta.sourceHashes, Config:expectedConfigHashes, Build:clone.sourceHashes.Build}))
    for (const [path, hash] of Object.entries(hashes))
      assert.equal(result.sourcePins[resolve(c.project,dir,path)],hash,'Unpinned input '+path);
  for (const p of [...proofData.phases,...result.phases]) {
    assert.equal(p.code ?? p.exitCode,0);
    assert.equal(await hashFile(p.log),p.sha256 ?? p.logSha256);
  }
  assert.equal(await hashFile(result.graph),result.graphSha256);
  const {compiledGame} = proofData;
  assert.equal(result.targetReceiptSha256,compiledGame.targetReceiptSha256);
  assert.equal(result.rawExecutableSha256,compiledGame.rawExecutableSha256);
  assert.equal(result.appExecutableSha256,compiledGame.appExecutableSha256);
  return {...staged,buildReceiptPath,buildReceiptSha256:await hashFile(buildReceiptPath),compiledGame};
}

export async function validateWeatherContent(c,clone,changes,report) {
  const views='Data/viewpoints.json', map='Brezi/Maps/Brezi.umap';
  const recipe='dom-weather-views.json', path=resolve(import.meta.dirname,recipe);
  assert.equal(report.pipelineFiles[recipe],await hashFile(path));
  assert.deepEqual(report.passes.map(p=>p.stage),['sky','precipitation','woodpile','climate']);
  assert(report.activeDesign==='C/B/B' && report.streetAndRightSetbackMm===3000);
  assert(report.verifiedOriginalActors>6000 && report.addedActors.length>0 &&
    report.verifiedReloadedActors===report.verifiedOriginalActors+report.addedActors.length);
  assert.deepEqual(changes.filter(row=>row.beforeSha256).map(row=>row.file),[map,views]);
  assert(changes.every(row=>row.afterSha256 && (row.beforeSha256 ||
    (row.file.startsWith(ns+'Weather/') && /\.(uasset|ubulk|uexp)$/.test(row.file)))));
  const prior=await read(resolve(clone.sourceProject,'Content',views));
  const extra=await read(path);
  assert.deepEqual(extra.map(v=>v.id),['night-sky','climate','wood-store']);
  assert(extra.every(v=>!v.walking && !prior.views.some(old=>old.id===v.id)));
  assert.deepEqual(await read(resolve(c.project,'Content',views)),{...prior,views:[...prior.views,...extra]});
  const file=resolve(c.project,'Content/Data/dom-fittings.json'), data=await read(file);
  assert.equal(await hashFile(file),report.bindings.dataSha256);
  assert.equal(report.bindings.dataSha256,clone.sourceHashes.Content['Data/dom-fittings.json']);
  const kinds={};
  for (const {kind} of data) kinds[kind]=(kinds[kind]??0)+1;
  verifyBindings(data,{...report.bindings,kinds,actions:data.length});
}

export async function validateHomeContent(c,changes,report) {
  assert.deepEqual(report.passes.map(x=>x.stage),['interior','fittings','exterior','atmosphere']);
  assert(report.activeDesign==='C/B/B' && report.streetAndRightSetbackMm===3000);
  assert(report.verifiedOriginalActors>6000 && report.verifiedReloadedActors>=report.verifiedOriginalActors);
  assert(changes.some(row=>row.file==='Brezi/Maps/Brezi.umap' && row.beforeSha256 && row.afterSha256));
  for (const row of changes.filter(x=>x.file!=='Brezi/Maps/Brezi.umap')) {
    assert(row.afterSha256 && !row.beforeSha256, 'Original asset changed: '+row.file);
    assert(row.file.startsWith(ns) && /\.(uasset|ubulk|uexp)$/.test(row.file)
      || /^Data\/dom-(fittings|atmosphere)\.json$/.test(row.file), 'Unowned asset '+row.file);
  }
  const file=resolve(c.project,'Content/Data/dom-fittings.json');
  const fittings=report.passes[1];
  assert.equal(await hashFile(file),fittings.dataSha256);
  verifyBindings(await read(file),fittings);
}
export function verifyBindings(data,fittings) {
  assert(Array.isArray(data) && data.length>=100 && data.length===fittings.actions);
  const ids=new Set(),tags=new Set(),kinds={};
  for (const row of data) {
    assert(row.id && !ids.has(row.id) && row.group && row.label && row.kind,'Invalid or duplicate control '+row.id);
    ids.add(row.id);
    assert(Array.isArray(row.point) && row.point.length===3 && row.point.every(Number.isFinite));
    assert(!row.id.startsWith('WIN-FRONT-07'), 'Fixed glass cannot open');
    kinds[row.kind]=(kinds[row.kind]??0)+1;
    for (const part of row.parts) {
      assert(part.tag.startsWith('BreziFitting=') && !tags.has(part.tag),'Invalid moving actor '+part.tag);
      tags.add(part.tag);
    }
  }
  assert.deepEqual(kinds,fittings.kinds);
  assert.equal(tags.size,fittings.verifiedActors);
  assert.equal(kinds.switch,fittings.verifiedSwitches);
  for(const name of ['window','curtain','blind','appliance','slide','hinged','switch']) assert(kinds[name]>0);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const c=configuration(), clone=await read(resolve(c.output,'source-clone.json'));
  const mode=process.argv[2];
  assert(['stage','editor','game','build','retry-content','retry-door'].includes(mode));
  if (mode.startsWith('retry-')) await retryContent(c,clone,mode==='retry-door');
  if (['stage','editor','build'].includes(mode)) await stage(c,clone);
  if (mode==='editor'||mode==='build') await editor(c);
  if (mode==='game'||mode==='build') await game(c,clone);
}
