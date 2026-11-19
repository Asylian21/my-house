// A separate actual-native follow-up. This deliberately does not broaden the
// static same-facing sanitizer: a reverse face is removed only when a known
// closed DOUBLESIDE solid and retained outward coverage prove it redundant.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { subtractTriangleCoverage } from '../../lib/surface-face-clipping.mjs';
import { auditTriangles } from './surface-overlap-audit.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const sub = (a, b) => a.map((value, axis) => value - b[axis]);
const dot = (a, b) => a.reduce((value, x, axis) => value + x * b[axis], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rawNormal = points => cross(sub(points[1], points[0]), sub(points[2], points[0]));
const normal = points => { const raw = rawNormal(points), length = Math.hypot(...raw); return raw.map(value => value / length); };
const area = points => Math.hypot(...rawNormal(points)) / 2;
const barycentricPoint = (points, weights) => [0, 1, 2].map(axis => dot(points.map(point => point[axis]), weights));
const IDENTITY = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
export const REVERSE_SHELL_OPTIONS = Object.freeze({ weldToleranceMm: .01, planeToleranceMm: .01,
  normalTolerance: 1e-5, minimumAreaMm2: .01, nativeOutwardVolumeSign: -1 });

// Explicitly reviewed generated closed profiles. Open driveway skirts, the
// T-junction terrace plaster, glass and intentionally thin planes are absent.
export const CLOSED_REVERSE_PROFILE_IDS = Object.freeze(['DOM_00061', 'DOM_00062', 'DOM_00063',
  'DOM_00207', 'DOM_00208', 'DOM_00478', 'DOM_00479', 'DOM_00480']);
export const OPEN_REVERSE_PROFILE_IDS = Object.freeze(['DOM_00055', 'DOM_00057', 'DOM_00059', 'DOM_00199']);
export const CONFIRMED_SELF_SEAM_IDS = Object.freeze(['DOM_01740', 'DOM_01741', 'DOM_02017']);

/** Read only requested objects without allocating the complete native mesh.
 * Our native exporter emits each object's own vertices before its faces. */
export async function selectedObjTriangles(path, wanted) {
  const selected = new Map();
  let id = null, vertexCount = 0, vertices = new Map();
  for await (const line of createInterface({ input: createReadStream(path), crlfDelay: Infinity })) {
    if (line.startsWith('o ')) { id = line.slice(2).trim(); vertices = new Map(); }
    else if (line.startsWith('v ')) {
      vertexCount++;
      if (wanted.has(id)) vertices.set(vertexCount, line.slice(2).trim().split(/\s+/).map(Number));
    } else if (line.startsWith('f ') && wanted.has(id)) {
      const indices = line.slice(2).trim().split(/\s+/).map(value => Number(value.split('/')[0]));
      assert.equal(indices.length, 3, 'Native LOD0 export must contain triangle faces');
      const points = indices.map(index => vertices.get(index < 0 ? vertexCount + index + 1 : index));
      assert(points.every(point => point?.length === 3 && point.every(Number.isFinite)), 'Native face escaped its object vertex block');
      const triangles = selected.get(id) ?? [];
      triangles.push({ objectId: id, points }); selected.set(id, triangles);
    }
  }
  for (const id of wanted) assert(selected.has(id), 'Requested native object missing: ' + id);
  return selected;
}

/** Verify exact reverse copies, weld boundary vertices, propagate consistent
 * edge orientation, then select the empirically verified native outward sign.
 * First occurrence/order alone is insufficient for concave cap triangles. */
function pairedReverseProfile(triangles, options) {
  const tolerance = options.weldToleranceMm, cells = new Map(), vertices = [], groups = new Map();
  const vertexId = point => {
    const cell = point.map(value => Math.floor(value / tolerance));
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      for (const index of cells.get([cell[0] + x, cell[1] + y, cell[2] + z].join(',')) ?? [])
        if (vertices[index].every((value, axis) => Math.abs(value - point[axis]) <= tolerance)) return index;
    }
    const index = vertices.length, key = cell.join(','), list = cells.get(key) ?? [];
    vertices.push(point); list.push(index); cells.set(key, list); return index;
  };
  triangles.forEach((triangle, index) => {
    assert(area(triangle.points) > options.minimumAreaMm2, 'Closed profile contains a degenerate face');
    const v = triangle.points.map(vertexId);
    assert.equal(new Set(v).size, 3, 'Closed profile collapses at topology tolerance');
    const key = [...v].sort((a, b) => a - b).join(','), group = groups.get(key) ?? [];
    group.push({ index, v, points: triangle.points }); groups.set(key, group);
  });
  const faces = [...groups.values()];
  for (const group of faces) {
    assert.equal(group.length, 2, 'Every generated solid face must have exactly one reverse copy');
    const [first, second] = group;
    const permutation = first.v.map(value => second.v.indexOf(value));
    assert.equal((permutation[1] - permutation[0] + 3) % 3, 2, 'Duplicate faces have equal rather than opposite winding');
    assert(dot(normal(first.points), normal(second.points)) < -1 + options.normalTolerance, 'Reverse pair normals differ');
  }
  return { faces, vertices };
}

export function canonicalClosedReverseShell(triangles, options = REVERSE_SHELL_OPTIONS) {
  const { faces, vertices } = pairedReverseProfile(triangles, options);
  const edges = new Map();
  faces.forEach((group, index) => group[0].v.forEach((a, corner, v) => {
    const b = v[(corner + 1) % 3], key = [Math.min(a, b), Math.max(a, b)].join(','), list = edges.get(key) ?? [];
    list.push({ index, direction: a < b ? 1 : -1 }); edges.set(key, list);
  }));
  assert([...edges.values()].every(entries => entries.length === 2), 'Profile is open or nonmanifold; reverse reduction is forbidden');
  const signs = new Map(), components = [];
  for (let start = 0; start < faces.length; start++) {
    if (signs.has(start)) continue;
    const queue = [start]; signs.set(start, 1);
    for (let head = 0; head < queue.length; head++) {
      const index = queue[head], v = faces[index][0].v;
      v.forEach((a, corner) => {
        const b = v[(corner + 1) % 3], entries = edges.get([Math.min(a, b), Math.max(a, b)].join(','));
        const own = entries.find(entry => entry.index === index), other = entries.find(entry => entry.index !== index);
        const needed = -own.direction * other.direction * signs.get(index);
        if (signs.has(other.index)) assert.equal(signs.get(other.index), needed, 'Profile is not orientable');
        else { signs.set(other.index, needed); queue.push(other.index); }
      });
    }
    const origin = vertices[faces[start][0].v[0]];
    let volume = queue.reduce((sum, index) => {
      const p = faces[index][0].v.map(v => sub(vertices[v], origin));
      return sum + signs.get(index) * dot(p[0], cross(p[1], p[2])) / 6;
    }, 0);
    assert(Math.abs(volume) > 1, 'Thin or zero-volume profiles cannot lose their back faces');
    if (Math.sign(volume) !== options.nativeOutwardVolumeSign) {
      for (const index of queue) signs.set(index, -signs.get(index));
      volume *= -1;
    }
    components.push({ faceCount: queue.length, signedVolumeMm3: volume });
  }
  const selected = faces.map((group, index) => group[signs.get(index) > 0 ? 0 : 1]);
  return { faces: selected.map(face => ({ ...face, normal: normal(face.points) })),
    proof: { inputTriangles: triangles.length, uniqueTriangles: faces.length, weldedVertices: vertices.length,
      reversePairs: faces.length, unpairedOrNonmanifoldEdges: 0, orientationConflicts: 0,
      closedOrientable: true, nativeOutwardVolumeSign: options.nativeOutwardVolumeSign, components,
      selectedBaselineTriangleIndices: selected.map(face => face.index) } };
}

/** The four explicitly reviewed appendFace/DOUBLESIDE open profiles are not
 * passed off as solids. Their first authored plane orientation is retained;
 * removal still requires exact current coverage of the opposite copy. */
export function canonicalOpenReverseProfile(triangles, options = REVERSE_SHELL_OPTIONS) {
  const { faces, vertices } = pairedReverseProfile(triangles, options), planes = [];
  const selected = faces.map(group => {
    const first = group[0], plane = planes.find(face => coplanar(first.points, face.points, options));
    if (!plane) { planes.push(first); return first; }
    return dot(normal(first.points), normal(plane.points)) > 0 ? first : group[1];
  });
  return { faces: selected.map(face => ({ ...face, normal: normal(face.points) })), proof: {
    inputTriangles: triangles.length, uniqueTriangles: faces.length, weldedVertices: vertices.length,
    reversePairs: faces.length, closedOrientable: false, authoringRule: 'Explicit appendFace/DOUBLESIDE same-material reverse copies; first authored orientation per plane',
    selectedBaselineTriangleIndices: selected.map(face => face.index) } };
}

const coplanar = (a, b, options) => {
  const na = normal(a), nb = normal(b);
  return Math.abs(dot(na, nb)) > 1 - options.normalTolerance
    && a.every(point => Math.abs(dot(nb, sub(point, b[0]))) <= options.planeToleranceMm)
    && b.every(point => Math.abs(dot(na, sub(point, a[0]))) <= options.planeToleranceMm);
};

function classifyOrientation(points, shell, options) {
  const n = normal(points), matches = shell.faces.filter(face => coplanar(points, face.points, options));
  // The original baseline OBJ predates the %.17g codec. Its rounded boundary
  // differs by micrometres, whose area grows along long edges. This tolerance
  // classifies orientation only; subtraction below always uses exact current
  // geometry and never the rounded baseline as a coverage mask.
  const perimeter = points.reduce((sum, point, i) => sum + Math.hypot(...sub(point, points[(i + 1) % 3])), 0);
  const boundaryAreaTolerance = perimeter * options.weldToleranceMm + options.minimumAreaMm2;
  for (const direction of [1, -1]) {
    const covers = matches.filter(face => dot(n, face.normal) * direction > 1 - options.normalTolerance);
    if (covers.length && subtractTriangleCoverage(points, covers.map(face => face.points), options).remainingAreaMm2 <= boundaryAreaTolerance)
      return direction;
  }
  assert.fail('Current native fragment is not contained in the reviewed closed baseline shell');
}

export function planClosedReverseProfile(row, baselineTriangles, attributes, options = REVERSE_SHELL_OPTIONS, mode = 'closed') {
  assert(row.enabled && !row.native.dynamic && row.native.mobility.includes('STATIC'), 'Only rendered static profiles are eligible');
  assert(row.native.materials.length && row.native.materials.every(material => material.twoSided
    && material.blend.includes('BLEND_OPAQUE') && material.depthAudit.staticDepthVerified), 'Opaque static two-sided materials required');
  assert.equal(attributes.component, row.native.component, 'Native attribute component binding changed');
  assert.equal(attributes.mesh, row.native.mesh, 'Native attribute mesh binding changed');
  assert.equal(attributes.triangles.length, row.native.triangles, 'Actual native triangle count changed');
  assert.equal(attributes.materials.length, row.native.materials.length, 'Material slot count changed');
  attributes.materials.forEach((material, slot) => {
    assert.equal(material.asset, row.native.materials[slot].asset, 'Actual material slot binding changed');
    assert(material.twoSided && !material.tangentSpaceNormal && material.normalRootConnected,
      'Reviewed world-normal material graph proof is absent');
  });
  assert(['closed', 'explicit-open'].includes(mode), 'Unreviewed reverse profile mode');
  const shell = mode === 'closed' ? canonicalClosedReverseShell(baselineTriangles, options)
    : canonicalOpenReverseProfile(baselineTriangles, options);
  const classified = attributes.triangles.map((triangle, index) => {
    assert.equal(triangle.triangleIndex, index, 'Current native triangle IDs are not compact export order');
    assert(Number.isInteger(triangle.materialId) && triangle.materialId >= 0
      && triangle.materialId < attributes.materials.length, 'Unknown native face material slot');
    return { ...triangle, orientation: area(triangle.pointsMm) <= options.minimumAreaMm2 ? 0
      : (() => { try { return classifyOrientation(triangle.pointsMm, shell, options); }
        catch (error) { throw new Error(`${row.id}, triangle ${index}: ${error.message}`, { cause: error }); } })() };
  });
  const forward = classified.filter(triangle => triangle.orientation === 1), edits = [];
  let removedAreaMm2 = 0, uncoveredReverseAreaMm2 = 0;
  for (const triangle of classified.filter(triangle => triangle.orientation === -1)) {
    const covers = forward.filter(other => other.materialId === triangle.materialId && coplanar(triangle.pointsMm, other.pointsMm, options));
    const result = subtractTriangleCoverage(triangle.pointsMm, covers.map(other => other.pointsMm), options);
    uncoveredReverseAreaMm2 += result.remainingAreaMm2;
    if (result.removedAreaMm2 <= options.minimumAreaMm2) continue;
    removedAreaMm2 += result.removedAreaMm2;
    edits.push({ triangleIndex: triangle.triangleIndex, originalTriangleMm: triangle.pointsMm,
      barycentricTriangles: result.triangles, removedAreaMm2: result.removedAreaMm2,
      retainedOutwardCoverTriangleIndices: covers.map(other => other.triangleIndex) });
  }
  const editMap = new Map(edits.map(edit => [edit.triangleIndex, edit]));
  const reconstructed = classified.flatMap(triangle => (editMap.get(triangle.triangleIndex)?.barycentricTriangles ?? [IDENTITY])
    .map(weights => ({ objectId: row.id, points: weights.map(w => barycentricPoint(triangle.pointsMm, w)) })));
  const audit = auditTriangles(reconstructed, [{ ...row, enabled: true }], { planeToleranceMm: options.planeToleranceMm,
    minimumAreaMm2: 1, normalTolerance: options.normalTolerance, includeSelfOverlaps: true, includeOppositeFaces: true });
  assert.equal(audit.findings.length, 0, 'Reverse-shell reduction left competing faces in a reviewed profile');
  return { object: { id: row.id, name: row.name, native: row.native, edits }, proof: { id: row.id,
    ...shell.proof, currentTriangleCount: classified.length, outwardTriangles: forward.length,
    reverseTriangles: classified.filter(triangle => triangle.orientation === -1).length,
    removedTriangles: edits.length, replacementTriangles: edits.reduce((sum, edit) => sum + edit.barycentricTriangles.length, 0),
    removedAreaMm2, uncoveredReverseAreaMm2, currentMaterials: attributes.materials,
    afterTriangleCount: reconstructed.length, afterCompetingPairs: audit.findings.length,
    mode, coverageRule: 'Remove only reverse fragments covered by retained canonical faces in the same material slot. Uncovered reverse fragments remain.' } };
}

/** Explicit exposure/attribute-reviewed masks only. Winner faces cannot also
 * lose coverage in this pass; that total order preserves the original union. */
export function planConfirmedSelfSeams(row, attributes, pairs, options = REVERSE_SHELL_OPTIONS) {
  assert(row.enabled && !row.native.dynamic && row.native.mobility.includes('STATIC'), 'Self seam is not static');
  assert.equal(attributes.component, row.native.component, 'Self seam native component differs');
  assert.equal(attributes.mesh, row.native.mesh, 'Self seam native mesh differs');
  assert.equal(attributes.triangles.length, row.native.triangles, 'Self seam native face count differs');
  assert(row.native.materials.every(material => material.twoSided && material.blend.includes('BLEND_OPAQUE')
    && material.depthAudit.staticDepthVerified), 'Self seam material depth is unresolved');
  const triangles = attributes.triangles, losers = new Map(), winners = new Set();
  for (const pair of pairs) {
    assert(pair.sameMaterial && pair.opaqueStatic && pair.twoSided && pair.exposedAfterComponentUnion,
      'Self seam has no positive exposure/material proof');
    const loser = triangles[pair.loserTriangleIndex], winner = triangles[pair.winnerTriangleIndex];
    assert(loser && winner && loser.triangleIndex === pair.loserTriangleIndex && winner.triangleIndex === pair.winnerTriangleIndex,
      'Self seam original triangle ID differs');
    assert.equal(loser.materialId, winner.materialId, 'Different front/back finishes cannot be merged');
    assert.equal(row.native.materials[loser.materialId].asset, pair.material.asset, 'Self seam material binding changed');
    assert(coplanar(loser.pointsMm, winner.pointsMm, options), 'Reviewed self seam is no longer coplanar');
    assert(dot(normal(loser.pointsMm), normal(winner.pointsMm)) < -1 + options.normalTolerance,
      'Reviewed self seam must have opposite geometric winding');
    const list = losers.get(loser.triangleIndex) ?? [];
    list.push(winner.triangleIndex); losers.set(loser.triangleIndex, list); winners.add(winner.triangleIndex);
  }
  assert([...losers.keys()].every(index => !winners.has(index)), 'Self seam ownership contains a cycle');
  const edits = []; let removedAreaMm2 = 0, afterTargetedPairContacts = 0;
  for (const [index, coverIndices] of losers) {
    const subject = triangles[index].pointsMm;
    const result = subtractTriangleCoverage(subject, coverIndices.map(i => triangles[i].pointsMm), options);
    assert(result.removedAreaMm2 > options.minimumAreaMm2, 'Confirmed self seam clipping made no progress');
    removedAreaMm2 += result.removedAreaMm2;
    for (const fragment of result.triangles) for (const i of coverIndices) {
      const remaining = fragment.map(weights => barycentricPoint(subject, weights));
      if (subtractTriangleCoverage(remaining, [triangles[i].pointsMm], options).removedAreaMm2 > options.minimumAreaMm2)
        afterTargetedPairContacts++;
    }
    edits.push({ triangleIndex: index, originalTriangleMm: subject, barycentricTriangles: result.triangles,
      removedAreaMm2: result.removedAreaMm2, retainedCoverTriangleIndices: [...new Set(coverIndices)] });
  }
  assert.equal(afterTargetedPairContacts, 0, 'Confirmed self seam coverage remains');
  return { object: { id: row.id, name: row.name, native: row.native, edits }, proof: { id: row.id,
    semanticId: attributes.id, mode: 'explicit-exposed-self-seam-masks', currentTriangleCount: triangles.length,
    confirmedPairs: pairs.length, removedTriangles: edits.length,
    replacementTriangles: edits.reduce((sum, edit) => sum + edit.barycentricTriangles.length, 0),
    removedAreaMm2, afterTargetedPairContacts, currentMaterials: attributes.materials,
    coverageRule: 'Keep all winner faces unchanged; subtract only confirmed same-material loser intersections. Uncovered loser regions remain.' } };
}

export async function prepareReverseShellPlan(output) {
  const outputPath = resolve(output, 'native-reverse-shell-plan.json');
  await unlink(outputPath).catch(error => { if (error.code !== 'ENOENT') throw error; });
  const root = resolve(output, '../../..'), after = resolve(output, 'native-surfaces-after');
  const scenePath = resolve(after, 'scene.json'), objPath = resolve(after, 'dom-mm.obj');
  const attributesPath = resolve(after, 'opposite-face-attributes.json'), baselinePath = resolve(output, 'native-surfaces-before/dom-mm.obj');
  const reportPath = resolve(output, 'visual-import-report.json'), mapPath = resolve(output, 'Project/BreziTwin/Content/Brezi/Maps/Brezi.umap');
  const [sceneBytes, objBytes, attributeBytes, previousBytes, mapBytes, windingBytes, seamBytes, openBytes, graphBytes] = await Promise.all([
    readFile(scenePath), readFile(objPath), readFile(attributesPath), readFile(reportPath), readFile(mapPath),
    readFile(resolve(output, 'native-winding-containment-review.json')),
    readFile(resolve(output, 'native-confirmed-self-seam-ownership.json')),
    readFile(resolve(output, 'native-open-opposite-profile-proof.json')),
    readFile(resolve(output, 'native-reverse-material-graphs.json'))]);
  const scene = JSON.parse(sceneBytes), attributes = JSON.parse(attributeBytes), previous = JSON.parse(previousBytes);
  assert.equal(scene.coordinateEncoding, '%.17g', 'Full precision actual native export required');
  assert.equal(scene.sourceMapSha256, sha(mapBytes), 'Actual native map changed');
  assert.equal(attributes.sourceMapSha256, scene.sourceMapSha256, 'Attributes and actual mesh export are from different maps');
  assert.equal(scene.objSha256, sha(objBytes), 'Actual native geometry changed');
  assert.equal(previous.status, 'visual-upgrade-import-validated', 'A validated previous native import is required');
  assert(previous.savedReloaded, 'Previous native import must have been saved and reloaded');
  const winding = JSON.parse(windingBytes);
  assert(winding.nativeSignedVolumeMm3 < 0 && winding.sourceSignedVolumeMm3 > 0 && winding.windingSignReversed,
    'Known native closed-box orientation proof changed');
  const seams = JSON.parse(seamBytes), openProof = JSON.parse(openBytes), graphs = JSON.parse(graphBytes);
  assert.equal(seams.sourceMapSha256, scene.sourceMapSha256, 'Self seam proof map changed');
  assert.equal(graphs.sourceMapSha256, scene.sourceMapSha256, 'Live material graph map changed');
  assert.equal(graphs.sourceAttributeWitnessSha256, sha(attributeBytes), 'Live graphs refer to different actual face attributes');
  assert.equal(openProof.sourceAttributeWitnessSha256, sha(attributeBytes), 'Open authoring proof refers to different attributes');
  assert.equal(openProof.sourceGraphWitnessSha256, sha(graphBytes), 'Open authoring proof refers to different live material graphs');
  const proofInputs = Object.fromEntries([
    ['native-winding-containment-review.json', windingBytes], ['native-confirmed-self-seam-ownership.json', seamBytes],
    ['native-open-opposite-profile-proof.json', openBytes], ['native-reverse-material-graphs.json', graphBytes],
    ['native-surfaces-after/opposite-face-attributes.json', attributeBytes],
    ['native-surfaces-before/dom-mm.obj', await readFile(baselinePath)]
  ].map(([name, bytes]) => [resolve(output, name), sha(bytes)]));
  const pipelineNames = ['scripts/unreal/surface-reverse-shell-plan.mjs', 'scripts/unreal/surface-overlap-audit.mjs',
    'lib/surface-face-clipping.mjs', 'scripts/unreal/realism-materials.py', 'scripts/unreal/visual-upgrade-exterior.py'];
  const pipelineFiles = Object.fromEntries(await Promise.all(pipelineNames.map(async path => [path, sha(await readFile(resolve(root, path)))])));
  const profileIds = [...CLOSED_REVERSE_PROFILE_IDS, ...OPEN_REVERSE_PROFILE_IDS];
  const rows = new Map(scene.objects.map(row => [row.id, row])), attrs = new Map(attributes.objects.map(row => [row.id, row]));
  const seamRows = new Map(CONFIRMED_SELF_SEAM_IDS.map(id => [id, scene.objects.find(row => row.native.component === attrs.get(id)?.component)]));
  assert([...seamRows.values()].every(Boolean), 'Actual native seam component missing');
  const [baseline, actual] = await Promise.all([selectedObjTriangles(baselinePath, new Set(profileIds)),
    selectedObjTriangles(objPath, new Set([...profileIds, ...[...seamRows.values()].map(row => row.id)]))]);
  const checkAttributes = (row, attribute) => assert.deepEqual(actual.get(row.id).map(triangle => triangle.points),
    attribute.triangles.map(triangle => triangle.pointsMm), 'Current native attribute corners differ from actual %.17g OBJ geometry: ' + row.id);
  const results = profileIds.map(id => {
    assert(rows.has(id) && attrs.has(id), 'Reviewed closed reverse profile is missing: ' + id);
    checkAttributes(rows.get(id), attrs.get(id));
    if (OPEN_REVERSE_PROFILE_IDS.includes(id)) {
      const proof = openProof.objects.find(object => object.id === id);
      assert(proof && proof.allSameMaterial && proof.allMatchingExportedUvs && proof.allOppositeSplitNormals
        && proof.signedNormalDependentLiveNodes.length && proof.component === rows.get(id).native.component
        && proof.mesh === rows.get(id).native.mesh, 'Open profile lacks explicit native/authoring proof: ' + id);
    }
    const materials = rows.get(id).native.materials;
    for (const material of materials) {
      const graph = graphs.materials.find(item => item.asset === material.asset);
      assert(graph?.graph.nodes.some(node => node.class === 'MaterialExpressionVertexNormalWS'), 'Live vertex-normal graph absent');
      assert(graph.graph.nodes.some(node => {
        const code = node.values?.code ?? '';
        return code.includes('sign(') || code.includes('cross(N,T)') && code.includes('NormalWS');
      }), 'Live signed-normal-dependent normal/UV basis absent');
    }
    return planClosedReverseProfile(rows.get(id), baseline.get(id), attrs.get(id), REVERSE_SHELL_OPTIONS,
      CLOSED_REVERSE_PROFILE_IDS.includes(id) ? 'closed' : 'explicit-open');
  });
  for (const [id, row] of seamRows) {
    checkAttributes(row, attrs.get(id));
    const pairs = seams.pairs.filter(pair => pair.objectId === id);
    assert.equal(pairs.length, seams.counts[id], 'Confirmed self seam mask count changed');
    assert(pairs.length, 'Confirmed self seam object has no masks');
    results.push(planConfirmedSelfSeams(row, attrs.get(id), pairs));
  }
  const proof = { schemaVersion: 1, status: 'native-scoped-reverse-coverage-plan-geometrically-validated',
    sourceMapSha256: scene.sourceMapSha256, sourceAttributesPath: attributesPath, sourceAttributesSha256: sha(attributeBytes),
    baselineObjPath: baselinePath, baselineObjSha256: proofInputs[baselinePath],
    windingProofSha256: sha(windingBytes), options: REVERSE_SHELL_OPTIONS,
    objects: results.map(result => result.proof),
    exclusions: ['All unlisted opposite contacts, differently finished front/back faces, glass, moving surfaces and intentionally thin planes'] };
  const result = { schemaVersion: 1, status: 'native-post-import-surface-plan-validated', stage: 'ReverseShellR1',
    generatedAt: new Date().toISOString(), sourceMapSha256: scene.sourceMapSha256,
    sourceScenePath: scenePath, sourceSceneSha256: sha(sceneBytes), sourceObjPath: objPath, sourceObjSha256: sha(objBytes),
    previousImportReportSha256: sha(previousBytes), pipelineFiles, proofInputs,
    objects: results.map(result => result.object).filter(object => object.edits.length),
    statistics: { objectsChanged: results.filter(result => result.object.edits.length).length,
      trianglesChanged: results.reduce((sum, result) => sum + result.object.edits.length, 0),
      replacementTriangles: results.reduce((sum, result) => sum + result.proof.replacementTriangles, 0),
      removedAreaMm2: results.reduce((sum, result) => sum + result.proof.removedAreaMm2, 0),
      afterCompetingPairsWithinReviewedProfiles: results.reduce((sum, result) => sum + (result.proof.afterCompetingPairs ?? 0), 0),
      afterTargetedSelfSeamContacts: results.reduce((sum, result) => sum + (result.proof.afterTargetedPairContacts ?? 0), 0) },
    proof,
    scope: 'Eight closed generated DOUBLESIDE profiles use manifold propagation and verified native outward negative signed volume. '
      + 'Four explicit open appendFace/DOUBLESIDE profiles use authored first-plane orientation with native same-material/live-shader proof. '
      + 'Three separately reviewed self seams use explicit exposed pair masks and retained face ownership. Only coverage of a retained '
      + 'face with the same material slot is removed. Uncovered fragments and authored retained-face attributes remain. '
      + 'The importer retains original geometry assets, collision and GI proxies and creates owned visual meshes.' };
  for (const [path, digest] of Object.entries(pipelineFiles)) assert.equal(sha(await readFile(resolve(root, path))), digest, 'Planner pipeline changed: ' + path);
  for (const [path, digest] of Object.entries(proofInputs)) assert.equal(sha(await readFile(path)), digest, 'Planner proof input changed: ' + path);
  assert.equal(sha(await readFile(mapPath)), scene.sourceMapSha256, 'Native map changed during planning');
  await writeFile(resolve(output, 'native-reverse-shell-plan-proof.json'), JSON.stringify(proof, null, 2) + '\n');
  await writeFile(outputPath, JSON.stringify(result, null, 2) + '\n');
  return result;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const result = await prepareReverseShellPlan(resolve(process.argv[2] ?? 'output/unreal/surface-repair-20261018-r1'));
  console.log(JSON.stringify({ status: result.status, ...result.statistics }, null, 2));
}
