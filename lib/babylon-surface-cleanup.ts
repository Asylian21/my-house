import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Material } from '@babylonjs/core/Materials/material';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { LinesMesh } from '@babylonjs/core/Meshes/linesMesh';
import { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { planCoplanarTriangleCleanup, surfaceOwnershipPriority } from './surface-face-clipping.mjs';
import { guardFloat32SelfCoverage } from './surface-float32-self-guard.mjs';

export interface SurfaceCleanupOptions {
  readonly materialFor?: (mesh: Mesh) => Material | null;
  readonly preserveCollider?: (collider: Mesh, source: Mesh) => void;
}

/** Keep the authoritative collision buffer before a render-only repair. */
export function retainOriginalSurfaceCollider(mesh: Mesh, onCollider?: (collider: Mesh, source: Mesh) => void) {
  if (!mesh.checkCollisions) return null;
  const collider = mesh.clone(`${mesh.name} · pôvodná kolízna geometria`, mesh.parent, true)!;
  if (mesh.hasThinInstances) collider.thinInstanceSetBuffer('matrix', new Float32Array(mesh.thinInstanceGetWorldMatrices()
    .flatMap(matrix => Array.from(matrix.asArray()))), 16, true);
  collider.id = `${mesh.id}__surface_cleanup_collision`;
  collider.isVisible = false; collider.isPickable = false; collider.checkCollisions = true;
  collider.metadata = { ...mesh.metadata, surfaceCleanupCollider: true, surfaceCleanupSourceId: mesh.id,
    surfaceCleanupSourceName: mesh.name, babylonCheckCollisions: true };
  onCollider?.(collider, mesh);
  mesh.checkCollisions = false;
  return collider;
}

export function surfaceExclusionReason(mesh: AbstractMesh, material = mesh.material): string | null {
  if (!(mesh instanceof Mesh) || mesh instanceof LinesMesh) return 'non-triangle-mesh';
  if (!mesh.isEnabled() || !mesh.isVisible || mesh.visibility < .99) return 'hidden-or-translucent-mesh';
  if (mesh.skeleton || mesh.morphTargetManager) return 'skinned-or-morphing-geometry';
  const materials = material instanceof MultiMaterial ? material.subMaterials : [material];
  if (!materials.length || materials.some(item => !item || item.alpha < .999 || item.needAlphaBlending() || item.needAlphaTesting()))
    return 'transparent-masked-or-unresolved-material';
  for (let node: typeof mesh.parent = mesh; node; node = node.parent) {
    const metadata = node.metadata ?? {};
    if (node.animations?.length || metadata.doorId || metadata.furnitureDoorId || metadata.doorMotion
      || metadata.dynamicCameraOccluder || metadata.surfaceCleanupCollider) return 'animated-or-moving-geometry';
  }
  if (/sky|photodome|FIRE-GLOW|flame|ember|žerav|plameň|TV.*(?:screen|obraz)|refrakčná vodná|vodná hladina|botanická karta/i.test(mesh.name))
    return 'animated-or-displaced-appearance';
  return null;
}

/** Moving geometry must never cut either itself or a static surface behind it. */
export function isStaticOpaqueSurface(mesh: AbstractMesh, material = mesh.material): mesh is Mesh {
  return surfaceExclusionReason(mesh, material) === null;
}

/**
 * Keep one owner for each opaque static coplanar area. Later construction
 * details own their finish over earlier substrates (sill over masonry,
 * mirror over its light backing, cap over body). Geometry is clipped rather
 * than nudged; coordinates, finish height and object transforms stay fixed.
 */
export function cleanCoplanarSceneSurfaces(meshes: readonly AbstractMesh[], options: SurfaceCleanupOptions = {}) {
  const startedAt = performance.now();
  const originalMeshes = [...meshes];
  const excludedMeshes = originalMeshes.flatMap(mesh => {
    const reason = surfaceExclusionReason(mesh, options.materialFor?.(mesh as Mesh) ?? mesh.material);
    return reason ? [{ id: mesh.id, name: mesh.name, reason }] : [];
  });
  const snapshots = originalMeshes.filter(mesh => isStaticOpaqueSurface(mesh,
    options.materialFor?.(mesh as Mesh) ?? mesh.material)).flatMap((mesh, priority) => {
    if (!(mesh instanceof Mesh)) return [];
    const originalPositions = mesh.getVerticesData(VertexBuffer.PositionKind), originalIndices = mesh.getIndices();
    if (!originalPositions?.length || !originalIndices?.length || originalIndices.length % 3) return [];
    let attributes = mesh.getVerticesDataKinds().filter(kind => !mesh.getVertexBuffer(kind)!.getIsInstanced()).map(kind => ({ kind,
      values: Array.from(mesh.getVerticesData(kind) ?? []), stride: mesh.getVertexBuffer(kind)!.getSize() }));
    const instanceMatrices = mesh.hasThinInstances ? mesh.thinInstanceGetWorldMatrices().map(matrix => matrix.clone()) : null;
    let indices = Array.from(originalIndices);
    let subMeshes = mesh.subMeshes.map(sub => ({ start: sub.indexStart, end: sub.indexStart + sub.indexCount, material: sub.materialIndex }));
    if (instanceMatrices) {
      const originalVertexCount = originalPositions.length / 3;
      indices = instanceMatrices.flatMap((_, index) => Array.from(originalIndices, vertex => vertex + index * originalVertexCount));
      subMeshes = instanceMatrices.flatMap((_, index) => mesh.subMeshes.map(sub => ({
        start: sub.indexStart + index * originalIndices.length,
        end: sub.indexStart + sub.indexCount + index * originalIndices.length, material: sub.materialIndex })));
      attributes = attributes.map(attribute => ({ ...attribute, values: instanceMatrices.flatMap(matrix => {
        const normalMatrix = Matrix.Transpose(Matrix.Invert(matrix));
        const output = [];
        for (let index = 0; index < attribute.values.length; index += attribute.stride) {
          const values = attribute.values.slice(index, index + attribute.stride);
          if (attribute.kind === VertexBuffer.PositionKind) {
            const point = Vector3.TransformCoordinates(Vector3.FromArray(values), matrix); output.push(...point.asArray());
          } else if (attribute.kind === VertexBuffer.NormalKind || attribute.kind === VertexBuffer.TangentKind) {
            const normal = Vector3.TransformNormal(Vector3.FromArray(values), normalMatrix).normalize();
            output.push(...normal.asArray(), ...values.slice(3));
          } else output.push(...values);
        }
        return output;
      }) }));
    }
    const positions = attributes.find(attribute => attribute.kind === VertexBuffer.PositionKind)!.values;
    const world = mesh.computeWorldMatrix(true).clone();
    const bounds = mesh.getBoundingInfo().boundingBox;
    const size = bounds.maximumWorld.subtract(bounds.minimumWorld).scale(1000);
    const surfaceArea = 2 * (size.x * size.y + size.x * size.z + size.y * size.z);
    const rank = surfaceOwnershipPriority(mesh.metadata?.surfaceRoleName ?? mesh.name,
      [(options.materialFor?.(mesh) ?? mesh.material)?.name ?? '']);
    return [{ mesh, priority, positions, indices, attributes, world,
      surfaceArea, rank, instanceMatrices, subMeshes,
      edits: new Map<number, number[][][]>(), originalCollision: mesh.checkCollisions }];
  });
  // Assign a total ownership order shared with native repairs: finish role,
  // then smaller detail surface, then a stable name. Rank values stay exact.
  const ordered = [...snapshots].sort((a, b) => a.rank - b.rank || b.surfaceArea - a.surfaceArea || a.mesh.name.localeCompare(b.mesh.name));
  ordered.forEach((snapshot, index) => { snapshot.priority = index; });
  const triangleSources: { snapshot: typeof snapshots[number]; offset: number }[] = [];
  const triangles = snapshots.flatMap(snapshot => {
    const result = [];
    for (let offset = 0; offset < snapshot.indices.length; offset += 3) {
      const vertices = snapshot.indices.slice(offset, offset + 3).map(index => {
        const vertex = Vector3.TransformCoordinates(Vector3.FromArray(snapshot.positions, index * 3), snapshot.world);
        return [vertex.x * 1000, vertex.y * 1000, vertex.z * 1000];
      });
      const id = triangleSources.length;
      triangleSources.push({ snapshot, offset });
      result.push({ id, owner: snapshot.mesh.id, priority: snapshot.priority, vertices });
    }
    return result;
  });
  const plan = planCoplanarTriangleCleanup(triangles, { planeToleranceMm: .01, minimumAreaMm2: .01 });
  for (const [id, edit] of plan.edits) {
    const { snapshot, offset } = triangleSources[id];
    snapshot.edits.set(offset, edit.triangles);
  }
  const changedMeshes = [];
  const gpuFloat32Guards = [];
  let precisionElapsedMs = 0;
  let precisionCheckedMeshes = 0;
  for (const snapshot of snapshots) {
    if (!snapshot.edits.size) continue;
    const { mesh, attributes, indices } = snapshot;
    if (snapshot.originalCollision) {
      retainOriginalSurfaceCollider(mesh, options.preserveCollider);
    }
    mesh.makeGeometryUnique();
    if (snapshot.instanceMatrices) mesh.thinInstanceSetBuffer('matrix', null, 16);
    let buffers = new Map(attributes.map(attribute => [attribute.kind, [] as number[]]));
    let newIndices: number[] = [], newSubMeshes: { start: number; count: number; material: number }[] = [];
    for (let offset = 0; offset < indices.length; offset += 3) {
      const fragments = snapshot.edits.get(offset) ?? [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]];
      const sourceIndices = indices.slice(offset, offset + 3);
      const material = snapshot.subMeshes.find(sub => offset >= sub.start && offset < sub.end)?.material ?? 0;
      const firstIndex = newIndices.length;
      for (const fragment of fragments) for (const barycentric of fragment) {
        const vertexIndex = buffers.get(VertexBuffer.PositionKind)!.length / 3;
        for (const attribute of attributes) {
          const values = Array.from({ length: attribute.stride }, (_, component) => barycentric.reduce((sum, weight, i) =>
            sum + weight * attribute.values[sourceIndices[i] * attribute.stride + component], 0));
          if (attribute.kind === VertexBuffer.NormalKind) {
            const length = Math.hypot(...values);
            if (length > 0) for (let i = 0; i < values.length; i++) values[i] /= length;
          }
          buffers.get(attribute.kind)!.push(...values);
        }
        newIndices.push(vertexIndex);
      }
      const count = newIndices.length - firstIndex;
      if (count) {
        const last = newSubMeshes.at(-1);
        if (last?.material === material) last.count += count;
        else newSubMeshes.push({ start: firstIndex, count, material });
      }
    }
    const guardStartedAt = performance.now();
    // The independently read GPU buffers identified this one long road's
    // shared diagonals. Keep the numerical guard scoped to that semantic
    // surface, including its matched Archviz representation.
    const needsStorageGuard = mesh.metadata?.walkSurfaceId === 'front-road'
      || /^Miestna komunikácia 6012\/1 · čelná vozovka/.test(mesh.metadata?.surfaceRoleName ?? '');
    if (needsStorageGuard) precisionCheckedMeshes++;
    const guard = needsStorageGuard ? guardFloat32SelfCoverage(buffers.get(VertexBuffer.PositionKind)!, newIndices,
      Array.from(snapshot.world.asArray()), Array.from({ length: newIndices.length / 3 }, (_, index) =>
        newSubMeshes.find(sub => index * 3 >= sub.start && index * 3 < sub.start + sub.count)?.material ?? 0)) : null;
    if (guard) {
      const previousBuffers = buffers, previousIndices = newIndices;
      buffers = new Map(attributes.map(attribute => [attribute.kind, [] as number[]]));
      newIndices = []; newSubMeshes = [];
      for (const triangle of guard.triangles) {
        const sourceIndices = previousIndices.slice(triangle.sourceTriangleIndex * 3, triangle.sourceTriangleIndex * 3 + 3);
        const firstIndex = newIndices.length;
        for (let corner = 0; corner < 3; corner++) {
          const vertexIndex = buffers.get(VertexBuffer.PositionKind)!.length / 3;
          for (const attribute of attributes) {
            const source = previousBuffers.get(attribute.kind)!;
            const values = attribute.kind === VertexBuffer.PositionKind ? triangle.positions[corner]
              : Array.from({ length: attribute.stride }, (_, component) => triangle.barycentric[corner].reduce((sum, weight, i) =>
                sum + weight * source[sourceIndices[i] * attribute.stride + component], 0));
            if (attribute.kind === VertexBuffer.NormalKind) {
              const length = Math.hypot(...values);
              if (length > 0) for (let i = 0; i < values.length; i++) values[i] /= length;
            }
            buffers.get(attribute.kind)!.push(...values);
          }
          newIndices.push(vertexIndex);
        }
        const last = newSubMeshes.at(-1);
        if (last && last.material === triangle.material) last.count += 3;
        else newSubMeshes.push({ start: firstIndex, count: 3, material: triangle.material });
      }
      gpuFloat32Guards.push({ name: mesh.name, id: mesh.id, passes: guard.passes,
        sourceTriangles: guard.sourceTriangles, outputTriangles: guard.outputTriangles,
        clippedFragments: guard.clippedFragments, maximumLocalInsetMm: guard.maximumLocalInsetMm,
        conservativeAreaMm2: guard.conservativeAreaMm2, discardedInvertedTriangles: guard.discardedInvertedTriangles,
        discardedInvertedAreaMm2: guard.discardedInvertedAreaMm2, elapsedMs: performance.now() - guardStartedAt });
    }
    precisionElapsedMs += performance.now() - guardStartedAt;
    if (!newIndices.length) mesh.isVisible = false;
    else {
      for (const attribute of attributes) mesh.setVerticesData(attribute.kind, buffers.get(attribute.kind)!, false, attribute.stride);
      mesh.setIndices(newIndices);
      mesh.releaseSubMeshes();
      const vertexCount = buffers.get(VertexBuffer.PositionKind)!.length / 3;
      for (const sub of newSubMeshes) new SubMesh(sub.material, 0, vertexCount, sub.start, sub.count, mesh);
      mesh.refreshBoundingInfo({ applySkeleton: false, applyMorph: false });
      mesh.computeWorldMatrix(true);
    }
    const info = { sourceTriangleCount: indices.length / 3, outputTriangleCount: newIndices.length / 3,
      clippedTriangleCount: snapshot.edits.size, collisionPreserved: snapshot.originalCollision,
      bakedInstances: snapshot.instanceMatrices?.length ?? 0,
      ...(guard ? { gpuFloat32Guard: { passes: guard.passes, maximumLocalInsetMm: guard.maximumLocalInsetMm,
        conservativeAreaMm2: guard.conservativeAreaMm2, discardedInvertedTriangles: guard.discardedInvertedTriangles,
        discardedInvertedAreaMm2: guard.discardedInvertedAreaMm2 } } : {}) };
    mesh.metadata = { ...mesh.metadata, surfaceCleanup: { schemaVersion: 1, planeToleranceMm: .01, ...info } };
    changedMeshes.push({ name: mesh.name, id: mesh.id, ...info });
  }
  return { schemaVersion: 1, strategy: 'opaque-static-coplanar-triangle-subtraction', planeToleranceMm: .01,
    elapsedMs: performance.now() - startedAt, ...plan.statistics, changedMeshes,
    gpuFloat32Guard: { checkedMeshes: precisionCheckedMeshes, unchangedMeshes: changedMeshes.length - gpuFloat32Guards.length,
      elapsedMs: precisionElapsedMs,
      repairedMeshes: gpuFloat32Guards },
    eligibleMeshIds: snapshots.map(snapshot => snapshot.mesh.id), excludedMeshes };
}
