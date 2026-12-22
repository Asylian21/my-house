import { inspectionViewFor, airViewFov, type SiteView } from './site-views';
import { inspectionCovers, siteMetalwork } from './rainwater-geometry';
import { SERVICE_CORE_REVISION, DEFAULT_HEATING_LAYOUT_ID, HEATING_MODELS, heatingModelFor, type HeatingModelId } from './technical-design';
import { DEFAULT_LIVING_LAYOUT_ID, LIVING_LAYOUTS, houseFluesForLiving, livingWalkArrival, type LivingLayoutId } from './twin-living-layouts';
import type { TwinDesignSelection } from './twin-design-selection';
import { blocksChimneyChange, chimneyMode, createChimneyStudy, type ChimneyView } from "./babylon-chimney";
import { K1 } from "./kylie-masonry";
import { roofMetalwork } from "./roof-metalwork";
import { skins, solar } from "./roof-drainage";
import showerColumn from './shower-column.json';

export interface TwinSceneOptions extends Partial<TwinDesignSelection> {
  readonly chimneyStudy?: boolean;
  readonly loadArchviz?: boolean;
  readonly archive?: boolean;
  readonly showFirewoodRack?: boolean;
}
import { archivedGableWindowProfiles, gableWindowProfiles } from "./gable-window";
import { ARCHIVED_EAST_OPENINGS, ARCHIVED_WING_END, HOUSE, SIDE_ENTRY_APPROACH, ARCHIVED_SIDE_ENTRY_APPROACH, PARCEL_LAWN_INTERIOR_CUTOUTS_MM, ARCHIVED_PARCEL_LAWN_INTERIOR_CUTOUTS_MM } from "./twin-active-house";
import { EXTERIOR_LIGHTING, EXTERIOR_LIGHTING_SOURCE_GEOMETRY } from "./twin-exterior-lighting";
import { setKitchenTaskLightingNightAlpha } from "./babylon-interior-lighting";
import { DECK_BOARD_LAYOUT, planDeckBoards } from "./deck-boards";
import { resolveWalkFloor } from "./babylon-walk-picking";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import type { FreeCameraMouseInput } from "@babylonjs/core/Cameras/Inputs/freeCameraMouseInput";
import { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Engine } from "@babylonjs/core/Engines/engine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { CascadedShadowGenerator } from "@babylonjs/core/Lights/Shadows/cascadedShadowGenerator";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { HighlightLayer } from "@babylonjs/core/Layers/highlightLayer";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration";
import type { Material } from "@babylonjs/core/Materials/material";
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { HDRCubeTexture } from "@babylonjs/core/Materials/Textures/hdrCubeTexture";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import {
  Matrix,
  Quaternion,
  Vector3,
  Vector4,
} from "@babylonjs/core/Maths/math.vector";
import { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder.pure";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder.pure";
import { ExtrudePolygon } from "@babylonjs/core/Meshes/Builders/polygonBuilder.pure";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder.pure";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder.pure";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder.pure";
import {
  CreateDashedLines,
  CreateLines,
} from "@babylonjs/core/Meshes/Builders/linesBuilder.pure";
import { CreateTube } from "@babylonjs/core/Meshes/Builders/tubeBuilder.pure";
import { LinesMesh } from "@babylonjs/core/Meshes/linesMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { Ray } from "@babylonjs/core/Culling/ray";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import { Constants } from "@babylonjs/core/Engines/constants";
import { ColorCurves } from "@babylonjs/core/Materials/colorCurves";
import { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline";
import { SSAO2RenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline";
import { SSRRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssrRenderingPipeline";
import "@babylonjs/core/Rendering/prePassRendererSceneComponent";
import "@babylonjs/core/Rendering/depthRendererSceneComponent";
import "@babylonjs/core/Rendering/geometryBufferRendererSceneComponent";
import "@babylonjs/core/Rendering/edgesRenderer";
import "@babylonjs/core/Collisions/collisionCoordinator";
import { Scene } from "@babylonjs/core/scene";
import earcut from "earcut";

import {
  CADASTRAL_PARCELS,
  FIREWOOD_RACK,
  WOODCOURT_PAVING,
  CHOPPING_BLOCK,
  GARDEN_POOL,
  LAYERS,
  POOL_SURROUND_DECK,
  POOL_TECHNOLOGY_SHAFT,
  RAINWATER_COORDINATION,
  ROAD_CONTEXT as ACTIVE_ROAD_CONTEXT,
  ARCHIVED_ROAD_CONTEXT,
  SITE_FENCE as ACTIVE_SITE_FENCE,
  ARCHIVED_SITE_FENCE,
  SITE_SURFACES,
  TERRACE_ZONES_D1,
  UTILITY_ROUTES,
  sjtskToLocalMm,
  type CadastralParcel,
  type DeckZone,
  type FoundationStrip,
  type LayerId,
  type Point2Mm,
  type ViewMode,
} from "./twin-active-site";
import {
  WALL_LAYER_LABEL,
  exteriorWallLayers,
  segmentFacadeMm,
  type FacadeOpeningMm,
  type WallLayerOptions,
} from "./twin-facade";
import { INTERIOR_WALLS } from "./twin-interior";
import {
  AXONOMETRIC_CAMERA_ALPHA,
  MM_TO_M,
  SCENE_CENTER_MM,
  TOP_CAMERA_ALPHA,
  gardenCameraForWidth,
  focusRadiusForBoundingSphere,
  sceneDeltaForPlanSegment,
  sceneXM as xM,
  sceneYawForPlanSegment,
  sceneZM as zM,
  parcelCameraForWidth,
  parcelLabelScaleForRadius,
  streetCameraForWidth,
} from "./twin-render-frame";
import {
  ACTIVE_JOINED_ROOF_PARAMETERS,
  ARCHIVE_JOINED_ROOF_PARAMETERS,
  deriveJoinedRoofGeometry,
  deriveJoinedRoofRenderPlan,
  deriveWingPorchPortalHeadProfiles,
  roofMountTransform,
  wingInnerRoofHeightMm,
  wingOuterRoofHeightMm,
  type JoinedRoofGeometry,
  type RoofPointMm,
  type RoofVertexMm,
} from "./twin-roof";
import { slatCenterDistancesMm } from "./twin-fence";
import { serviceWallOpening, buildInterior, createUpholsteredBox } from "./babylon-interior";
import { AvatarController } from "./babylon-avatar";
import { READING_CHAIR } from "./babylon-reading-pose";
import { WalkDestination, easeWalkHeading, turnWalkHeading, type WalkTurn } from "./twin-walk-navigation";
import { ArchvizPresentation } from "./babylon-archviz";
import type { WalkAvatarId } from "./twin-avatar";
import {
  buildOpening,
  resolveFacadeOpeningStyle,
  type OpeningKind,
  type OpeningInteraction,
} from "./babylon-openings";
import {
  BabylonDoorController,
  DOOR_INTERACTION,
  INTERACTIVE_DOOR_INVENTORY,
  type AnimatedDoorRegistration,
  type DoorActorState,
  type DoorInteractionSnapshot,
} from "./babylon-doors";
import { captureNativeDoorMotion } from "./babylon-door-export";
import { cleanCoplanarSceneSurfaces, retainOriginalSurfaceCollider } from "./babylon-surface-cleanup";
import { buildGarageSuperbVehicle } from "./babylon-garage-vehicle";
import { createChoppingBlock } from "./babylon-chopping-block";
import { createWoodcourtPaving } from "./babylon-woodcourt-paving";
import { createWoodcourtRack } from "./babylon-firewood-rack";
import { createSideGate } from "./babylon-side-gate";
import {
  INTERIOR_ROOMS,
  KITCHEN_ISLAND,
  OFFICE_FITOUT,
  roomAt,
  type InteriorRoom,
} from "./twin-interior";
import {
  GARAGE_SEQUENCE,
  GARAGE_VEHICLE,
  garageActionForState,
  garageAnimationFrame,
  garageCinematicRequiresSafePosition,
  garageDoorPanelPose,
  garageVehicleSurfaceElevationM,
  type GarageAnimationFrame,
  type GarageParkingState,
  type GarageVehicleAction,
} from "./twin-garage";
import {
  EXTERIOR_RENDER_STABILITY,
  INTERIOR_RENDER_QUALITY,
  ORBIT_ZOOM,
  PHOTOGRAPHIC_GRADE,
  clampOrbitRadius,
  deriveArchvizRenderQualityProfile,
  flightCommandForCode,
  flightWheelDollyDistanceM,
  initialAdaptivePostFxState,
  integrateFlightDolly,
  integrateFlightPosition,
  interiorPostFxPlan,
  isSelectionTap,
  normalizeWheelPixels,
  orbitZoomMultiplier,
  shouldEngageInteriorPostFx,
  stepAdaptivePostFx,
  stepOrbitZoom,
  wheelZoomGesture,
  type AdaptivePostFxState,
  type FlightCommand,
  type InteriorPostFxPlan,
  type NavigationMode,
  type RenderQualityProfile,
  type WalkSurfaceKind,
} from "./twin-viewport-contract";

export type CameraPreset =
  | "garden"
  | "axonometric"
  | "top"
  | "parcels"
  | "street"
  | "focus";
type OpeningVisualKind = OpeningKind;

interface PointerGestureState {
  readonly pointerId: number;
  readonly button: number;
  readonly startedAt: number;
  readonly startX: number;
  readonly startY: number;
  maximumPointers: number;
  travelPx: number;
}

export interface SceneSnapshot {
  readonly foundations: readonly FoundationStrip[];
  readonly selectionId: string | null;
  readonly visibleLayers: Readonly<Record<LayerId, boolean>>;
  readonly viewMode: ViewMode;
}

const CENTER_X_M = SCENE_CENTER_MM.x * MM_TO_M;
const GROUND_Y = -0.035;
// Authored flat background beyond the surveyed parcel; dimensions are not survey data.
const VISUALIZATION_CONTEXT = {
  outerExtentMm: 5_000_000,
  cameraFarM: 20_000,
  skyboxSizeM: 20_000,
} as const;
/** Cascade horizon for the exterior: reaches the far parcel boundary and road. */
const EXTERIOR_SHADOW_MAX_Z = 78;

function markWalkSurface<T extends AbstractMesh>(
  mesh: T,
  kind: WalkSurfaceKind,
  id = mesh.name,
  elevationOffsetM = 0,
) {
  mesh.metadata = {
    ...(mesh.metadata ?? {}),
    walkSurface: true,
    walkSurfaceKind: kind,
    walkSurfaceId: id,
    walkSurfaceElevationOffsetM: elevationOffsetM,
  };
  return mesh;
}
const EAVES_M = HOUSE.eavesElevationMm * MM_TO_M;

export const PARCEL_LABEL_RENDERING_GROUP_ID = 2;

/**
 * Parcel plaques render after the architectural scene for crisp alpha edges,
 * but they must keep the depth written by walls and roofs. Babylon clears the
 * depth buffer between rendering groups by default, which otherwise turns an
 * outdoor plaque into an x-ray overlay when the camera is inside the house.
 */
export function preserveParcelLabelOcclusion(scene: Scene) {
  scene.setRenderingAutoClearDepthStencil(
    PARCEL_LABEL_RENDERING_GROUP_ID,
    false,
  );
}

export function createTwinRenderScene(engine: AbstractEngine) {
  const scene = new Scene(engine);
  preserveParcelLabelOcclusion(scene);
  return scene;
}

export function createRenderedWoodcourtPaving(scene: Scene) {
  const paving = createWoodcourtPaving(scene);
  if (scene.useRightHandedSystem) {
    // Merged boxes keep their original winding. Recompute the lighting normals
    // of the sloped row in that same frame, just like the adjoining graded path.
    for (const mesh of paving) {
      const positions = mesh.getVerticesData("position")!;
      const normals = new Float32Array(positions.length);
      VertexData.ComputeNormals(positions, mesh.getIndices()!, normals);
      mesh.setVerticesData("normal", normals);
    }
  }
  return paving;
}

export function setSelectionHighlightForNavigation(
  highlight: Pick<HighlightLayer, "isEnabled">,
  mode: NavigationMode,
) {
  // The glow is useful while selecting the model from orbit, but an effect
  // layer has no wall-depth context and can reveal an exterior selection from
  // an interior camera. Immersive cameras therefore render only real geometry.
  highlight.isEnabled = mode === "orbit";
}

const point3 = (point: Point2Mm, elevationM = GROUND_Y) =>
  new Vector3(xM(point.x), elevationM, zM(point.y));

function surfaceMaterial(
  scene: Scene,
  name: string,
  color: string,
  roughness = 0.9,
  alpha = 1,
) {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = Color3.FromHexString(color);
  const specular = Math.max(0.035, (1 - roughness) * 0.5);
  material.specularColor = new Color3(specular, specular, specular);
  material.specularPower = roughness < 0.5 ? 96 : 32;
  material.alpha = alpha;
  material.backFaceCulling = false;
  return material;
}

function pbrMaterial(
  scene: Scene,
  name: string,
  color: string,
  roughness: number,
  metallic = 0,
  alpha = 1,
) {
  const material = new PBRMaterial(name, scene);
  material.albedoColor = Color3.FromHexString(color);
  material.metallic = metallic;
  material.roughness = roughness;
  material.alpha = alpha;
  material.backFaceCulling = true;
  material.environmentIntensity = 1;
  material.enableSpecularAntiAliasing =
    EXTERIOR_RENDER_STABILITY.pbrSpecularAntiAliasingEnabled;
  if (alpha < 1) {
    material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    material.useAlphaFromAlbedoTexture = false;
  }
  return material;
}

function createVerticalTriangle(
  scene: Scene,
  name: string,
  points: readonly [Vector3, Vector3, Vector3],
  outward: Vector3,
) {
  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  data.positions = points.flatMap((point) => [point.x, point.y, point.z]);
  const indices = [0, 2, 1];
  const normals = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  VertexData.ComputeNormals(data.positions, indices, normals);
  // Gable planes must be lit from their exterior side: flip the winding if
  // the computed normal points into the house.
  if (normals[0] * outward.x + normals[1] * outward.y + normals[2] * outward.z < 0) {
    indices.reverse();
    for (let index = 0; index < normals.length; index += 1) normals[index] *= -1;
  }
  data.indices = indices;
  data.normals = normals;
  const ys = points.map((point) => point.y);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  data.uvs = points.flatMap((point) => [
    (point.x + point.z) * 0.35,
    (point.y - minY) / Math.max(0.001, maxY - minY),
  ]);
  data.applyToMesh(mesh);
  return mesh;
}

function createFlatPolygon(
  scene: Scene,
  name: string,
  ring: readonly Point2Mm[],
  elevationM: number,
  worldUvRepeatMm?: number,
) {
  const openRing =
    ring.length > 1 &&
    ring[0].x === ring[ring.length - 1].x &&
    ring[0].y === ring[ring.length - 1].y
      ? ring.slice(0, -1)
      : ring;
  const mesh = new Mesh(name, scene);
  const planar = openRing.flatMap((point) => [xM(point.x), zM(point.y)]);
  const positions = openRing.flatMap((point) => [xM(point.x), elevationM, zM(point.y)]);
  const minX = Math.min(...openRing.map((point) => point.x));
  const maxX = Math.max(...openRing.map((point) => point.x));
  const minY = Math.min(...openRing.map((point) => point.y));
  const maxY = Math.max(...openRing.map((point) => point.y));
  const uvs = worldUvRepeatMm
    ? openRing.flatMap((point) => [
        point.x / worldUvRepeatMm,
        point.y / worldUvRepeatMm,
      ])
    : openRing.flatMap((point) => [
        (point.x - minX) / Math.max(1, maxX - minX),
        (point.y - minY) / Math.max(1, maxY - minY),
      ]);
  const triangulated = earcut(planar, undefined, 2);
  const indices: number[] = [];
  for (let index = 0; index < triangulated.length; index += 3) {
    indices.push(
      triangulated[index],
      triangulated[index + 2],
      triangulated[index + 1],
    );
  }
  const normals = openRing.flatMap(() => [0, 1, 0]);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.normals = normals;
  data.uvs = uvs;
  data.applyToMesh(mesh);
  return mesh;
}

export function createGradedPolygon(
  scene: Scene,
  name: string,
  ring: readonly Point2Mm[],
  elevationForPoint: (point: Point2Mm) => number,
) {
  const openRing =
    ring.length > 1 &&
    ring[0].x === ring[ring.length - 1].x &&
    ring[0].y === ring[ring.length - 1].y
      ? ring.slice(0, -1)
      : ring;
  const mesh = new Mesh(name, scene);
  const planar = openRing.flatMap((point) => [xM(point.x), zM(point.y)]);
  const positions = openRing.flatMap((point) => [
    xM(point.x),
    elevationForPoint(point),
    zM(point.y),
  ]);
  const minX = Math.min(...openRing.map((point) => point.x));
  const maxX = Math.max(...openRing.map((point) => point.x));
  const minY = Math.min(...openRing.map((point) => point.y));
  const maxY = Math.max(...openRing.map((point) => point.y));
  const uvs = openRing.flatMap((point) => [
    (point.x - minX) / Math.max(1, maxX - minX),
    (point.y - minY) / Math.max(1, maxY - minY),
  ]);
  const triangulated = earcut(planar, undefined, 2);
  const indices: number[] = [];
  for (let index = 0; index < triangulated.length; index += 3) {
    // zM mirrors plan Y. Preserve Earcut's ground-facing order, as in
    // createFlatPolygonWithHoles, so ComputeNormals points above the slope.
    // Reversing it also exports downward normals and back-facing ground.
    indices.push(
      triangulated[index],
      triangulated[index + 1],
      triangulated[index + 2],
    );
  }
  const normals = new Array(positions.length).fill(0);
  VertexData.ComputeNormals(positions, indices, normals);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.normals = normals;
  data.uvs = uvs;
  data.applyToMesh(mesh);
  return mesh;
}

function createGradedPolygonEdgeSkirt(
  scene: Scene,
  name: string,
  ring: readonly Point2Mm[],
  elevationForPoint: (point: Point2Mm) => number,
  baseElevationM: number,
  publicShoulder?: {
    minYmm: number;
    maxYmm: number;
    elevationForPoint: (point: Point2Mm) => number;
    transitionCurbs: readonly PlanBoxInstance[];
  },
  sideShoulder?: { boundary: readonly Point2Mm[]; elevationM: number },
) {
  const openRing =
    ring.length > 1 &&
    ring[0].x === ring[ring.length - 1].x &&
    ring[0].y === ring[ring.length - 1].y
      ? ring.slice(0, -1)
      : ring;
  const positions: number[] = [];
  const indices: number[] = [];

  const appendFace = (quad: number[]) => {
    const vertexOffset = positions.length / 3;
    // Duplicate each face with the opposite winding. The restraints are visible
    // from both the grass and paving sides without changing shared materials.
    positions.push(...quad, ...quad);
    indices.push(
      vertexOffset,
      vertexOffset + 1,
      vertexOffset + 2,
      vertexOffset,
      vertexOffset + 2,
      vertexOffset + 3,
      vertexOffset + 4,
      vertexOffset + 6,
      vertexOffset + 5,
      vertexOffset + 4,
      vertexOffset + 7,
      vertexOffset + 6,
    );
  };

  for (let index = 0; index < openRing.length; index += 1) {
    const start = openRing[index];
    const end = openRing[(index + 1) % openRing.length];
    const topStart = elevationForPoint(start);
    const topEnd = elevationForPoint(end);
    appendFace([
      xM(start.x), topStart, zM(start.y),
      xM(end.x), topEnd, zM(end.y),
      xM(end.x), baseElevationM, zM(end.y),
      xM(start.x), baseElevationM, zM(start.y),
    ]);

    // Outside the property the side access slopes down to a dropped kerb.
    // Close the vertical gap where the unpaved verge is higher than the path.
    if(sideShoulder&&start.y===end.y){
      const boundary=sideShoulder.boundary.find(point=>point.y===start.y);
      if(boundary){
        const curb=start.x>end.x?start:end;
        const top=sideShoulder.elevationM;
        appendFace([
          xM(boundary.x),top,zM(boundary.y),
          xM(curb.x),top,zM(curb.y),
          xM(curb.x),elevationForPoint(curb),zM(curb.y),
          xM(boundary.x),elevationForPoint(boundary),zM(boundary.y),
        ]);
      }
    }

    if (!publicShoulder || start.x !== end.x || start.y === end.y) continue;
    const y0 = Math.max(Math.min(start.y, end.y), publicShoulder.minYmm);
    const y1 = Math.min(Math.max(start.y, end.y), publicShoulder.maxYmm);
    if (y1 <= y0) continue;
    const curbs = publicShoulder.transitionCurbs.filter((curb) =>
      Math.abs(Math.abs(start.x - curb.centerMm.x) - curb.widthMm / 2) < 0.000001 &&
      curb.centerMm.y + curb.depthMm / 2 > y0 &&
      curb.centerMm.y - curb.depthMm / 2 < y1,
    );
    const cuts = [...new Set([y0, y1, ...curbs.flatMap((curb) => [
      Math.max(y0, curb.centerMm.y - curb.depthMm / 2),
      Math.min(y1, curb.centerMm.y + curb.depthMm / 2),
    ])])].sort((left, right) => left - right);
    // Interpolate the actual polygon edge, which has no vertex at parcel Y=0.
    // Calling elevationForPoint there would invent a different ramp profile.
    const rampAt = (y: number) => topStart +
      ((y - start.y) / (end.y - start.y)) * (topEnd - topStart);
    for (let part = 0; part + 1 < cuts.length; part += 1) {
      const a = { x: start.x, y: cuts[part] };
      const b = { x: start.x, y: cuts[part + 1] };
      const midpointY = (a.y + b.y) / 2;
      const coveredTop = Math.max(-Infinity, ...curbs
        .filter((curb) => Math.abs(midpointY - curb.centerMm.y) < curb.depthMm / 2)
        .map((curb) => (curb.baseElevationMm + curb.heightMm) * MM_TO_M));
      // Existing lower skirts and end-curb faces already cover the bottom.
      const lowerA = Math.max(rampAt(a.y), coveredTop);
      const lowerB = Math.max(rampAt(b.y), coveredTop);
      const upperA = publicShoulder.elevationForPoint(a);
      const upperB = publicShoulder.elevationForPoint(b);
      if (upperA <= lowerA || upperB <= lowerB) continue;
      appendFace([
        xM(a.x), upperA, zM(a.y),
        xM(b.x), upperB, zM(b.y),
        xM(b.x), lowerB, zM(b.y),
        xM(a.x), lowerA, zM(a.y),
      ]);
    }
  }

  const mesh = new Mesh(name, scene);
  const normals = new Array(positions.length).fill(0);
  VertexData.ComputeNormals(positions, indices, normals);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.normals = normals;
  data.applyToMesh(mesh);
  return mesh;
}

export function createFlatPolygonWithHoles(
  scene: Scene,
  name: string,
  outerRing: readonly Point2Mm[],
  holeRings: readonly (readonly Point2Mm[])[],
  elevationM: number,
) {
  const openRing = (ring: readonly Point2Mm[]) =>
    ring.length > 1 &&
    ring[0].x === ring[ring.length - 1].x &&
    ring[0].y === ring[ring.length - 1].y
      ? ring.slice(0, -1)
      : [...ring];
  const rings = [openRing(outerRing), ...holeRings.map(openRing)];
  const points = rings.flat();
  const holeIndices: number[] = [];
  let vertexOffset = rings[0].length;
  for (let index = 1; index < rings.length; index += 1) {
    holeIndices.push(vertexOffset);
    vertexOffset += rings[index].length;
  }

  const mesh = new Mesh(name, scene);
  const planar = points.flatMap((point) => [xM(point.x), zM(point.y)]);
  const positions = points.flatMap((point) => [
    xM(point.x),
    elevationM,
    zM(point.y),
  ]);
  const minX = Math.min(...points.map((point) => point.x));
  const maxX = Math.max(...points.map((point) => point.x));
  const minY = Math.min(...points.map((point) => point.y));
  const maxY = Math.max(...points.map((point) => point.y));
  const uvs = points.flatMap((point) => [
    (point.x - minX) / Math.max(1, maxX - minX),
    (point.y - minY) / Math.max(1, maxY - minY),
  ]);
  const triangulated = earcut(planar, holeIndices, 2);
  const indices: number[] = [];
  for (let index = 0; index < triangulated.length; index += 3) {
    // zM() mirrors the plan Y axis into scene Z, so Earcut already returns
    // the X/Z winding used by Babylon's CreateGround in this RHS scene.
    // Reversing it here turns every lawn/terrain triangle into a back face;
    // the technical material is two-sided, but the realistic PBR material
    // correctly culls it and makes the grass appear to disappear.
    indices.push(
      triangulated[index],
      triangulated[index + 1],
      triangulated[index + 2],
    );
  }
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.normals = points.flatMap(() => [0, 1, 0]);
  data.uvs = uvs;
  data.applyToMesh(mesh);
  return mesh;
}

export function createRoofFace(
  scene: Scene,
  name: string,
  vertices: readonly RoofVertexMm[],
) {
  const mesh = new Mesh(name, scene);
  const positions = vertices.flatMap((point) => [
    xM(point.xMm),
    point.elevationMm * MM_TO_M,
    zM(point.yMm),
  ]);
  const indices = [0, 1, 2, 0, 2, 3];
  const normals = vertices.flatMap(() => [0, 0, 0]);
  VertexData.ComputeNormals(positions, indices, normals);
  // The roof must always be lit from above: flip winding if the computed
  // plane normal points below the horizon.
  if (normals[1] < 0) {
    indices.reverse();
    for (let index = 0; index < normals.length; index += 1) normals[index] *= -1;
  }
  const minX = Math.min(...vertices.map(({ xMm }) => xMm));
  const minY = Math.min(...vertices.map(({ yMm }) => yMm));
  const uvs = vertices.flatMap(({ xMm, yMm }) => [
    (xMm - minX) / 1000 / 1.08,
    (yMm - minY) / 1000 / 1.08,
  ]);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.normals = normals;
  data.uvs = uvs;
  data.applyToMesh(mesh);
  return mesh;
}

/**
 * Depth of the rendered opaque facade shells. Porch finishes that must stand
 * proud of a facade's inner face derive their planes from this value.
 */
const FACADE_SHELL_THICKNESS_MM = 530;

function boxAtPlan(
  scene: Scene,
  name: string,
  centerMm: Point2Mm,
  widthMm: number,
  depthMm: number,
  heightM: number,
  elevationM: number,
) {
  const mesh = CreateBox(
    name,
    {
      width: widthMm * MM_TO_M,
      depth: depthMm * MM_TO_M,
      height: heightM,
    },
    scene,
  );
  mesh.position.set(xM(centerMm.x), elevationM + heightM / 2, zM(centerMm.y));
  return mesh;
}

/**
 * Solid extruded from a vertical profile. `plane === "Y"` keeps the profile in
 * a plane of constant plan-y (profile `along` = plan x), `plane === "X"` in a
 * plane of constant plan-x (profile `along` = plan y). The solid fills the
 * thickness between `fromMm` and `toMm` on the perpendicular axis.
 */
function verticalProfileSolid(
  scene: Scene,
  name: string,
  plane: "X" | "Y",
  profile: readonly { readonly alongMm: number; readonly elevationMm: number }[],
  fromMm: number,
  toMm: number,
) {
  const thicknessM = Math.abs(toMm - fromMm) * MM_TO_M;
  const shape = profile.map((point) =>
    plane === "Y"
      ? new Vector3(xM(point.alongMm), 0, point.elevationMm * MM_TO_M)
      : new Vector3(-zM(point.alongMm), 0, point.elevationMm * MM_TO_M),
  );
  const mesh = ExtrudePolygon(
    name,
    { shape, depth: thicknessM, sideOrientation: Mesh.DOUBLESIDE },
    scene,
    earcut,
  );
  // Pitch the XZ polygon upright (profile z → world y, extrusion -y → +z),
  // then yaw X-plane profiles so the extrusion runs along world x.
  const yaw = plane === "Y" ? 0 : Math.PI / 2;
  mesh.rotationQuaternion = Quaternion.RotationYawPitchRoll(yaw, -Math.PI / 2, 0);
  if (plane === "Y") {
    mesh.position.set(0, 0, zM(Math.max(fromMm, toMm)));
  } else {
    mesh.position.set(xM(Math.min(fromMm, toMm)), 0, 0);
  }
  return mesh;
}

interface PlanBoxInstance {
  readonly centerMm: Point2Mm;
  readonly widthMm: number;
  readonly depthMm: number;
  readonly heightMm: number;
  readonly baseElevationMm: number;
  readonly yawRad: number;
}

function pointAlongSegment(
  start: Point2Mm,
  end: Point2Mm,
  distanceMm: number,
): Point2Mm {
  const lengthMm = Math.hypot(end.x - start.x, end.y - start.y);
  if (lengthMm === 0) return start;
  const ratio = distanceMm / lengthMm;
  return {
    x: start.x + (end.x - start.x) * ratio,
    y: start.y + (end.y - start.y) * ratio,
  };
}

function slatInstancesForSegment(
  start: Point2Mm,
  end: Point2Mm,
  widthMm: number,
  depthMm: number,
  pitchMm: number,
  heightMm: number,
  baseElevationMm: number,
): PlanBoxInstance[] {
  const lengthMm = Math.hypot(end.x - start.x, end.y - start.y);
  const centerDistancesMm = slatCenterDistancesMm(
    lengthMm,
    widthMm,
    pitchMm,
  );
  const yawRad = sceneYawForPlanSegment(start, end);
  return centerDistancesMm.map((distanceMm) => ({
    centerMm: pointAlongSegment(start, end, distanceMm),
    widthMm,
    depthMm,
    heightMm,
    baseElevationMm,
    yawRad,
  }));
}

function segmentBox(
  start: Point2Mm,
  end: Point2Mm,
  depthMm: number,
  heightMm: number,
  baseElevationMm: number,
): PlanBoxInstance {
  return {
    centerMm: {
      x: (start.x + end.x) / 2,
      y: (start.y + end.y) / 2,
    },
    widthMm: Math.hypot(end.x - start.x, end.y - start.y),
    depthMm,
    heightMm,
    baseElevationMm,
    yawRad: sceneYawForPlanSegment(start, end),
  };
}

function longestParcelAxisYaw(localRing: readonly Point2Mm[]) {
  let longest = 0;
  let yaw = 0;
  for (let index = 1; index < localRing.length; index += 1) {
    const start = localRing[index - 1];
    const end = localRing[index];
    const length = Math.hypot(end.x - start.x, end.y - start.y);
    if (length > longest) {
      longest = length;
      yaw = sceneYawForPlanSegment(start, end);
    }
  }
  // Ground typography is easiest to read when its baseline stays within ±90°
  // of the local road axis rather than appearing upside down from above.
  if (yaw > Math.PI / 2) yaw -= Math.PI;
  if (yaw < -Math.PI / 2) yaw += Math.PI;
  return yaw;
}

function roundedLabelPath(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.quadraticCurveTo(x + width, y, x + width, y + r);
  context.lineTo(x + width, y + height - r);
  context.quadraticCurveTo(
    x + width,
    y + height,
    x + width - r,
    y + height,
  );
  context.lineTo(x + r, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

function parcelLabelMaterial(
  scene: Scene,
  parcel: CadastralParcel,
  anisotropy: number,
) {
  const subject = parcel.isSubject;
  const texture = new DynamicTexture(
    `parcel-label-${parcel.parcelNumber}`,
    { width: 768, height: 240 },
    scene,
    true,
  );
  texture.hasAlpha = true;
  texture.anisotropicFilteringLevel = anisotropy;
  const context = texture.getContext();
  context.clearRect(0, 0, 768, 240);
  context.save();
  context.shadowColor = "rgba(8, 12, 10, 0.56)";
  context.shadowBlur = 18;
  context.shadowOffsetY = 8;
  roundedLabelPath(context, 20, 20, 728, 200, 28);
  context.fillStyle = subject
    ? "rgba(38, 28, 24, 0.94)"
    : "rgba(24, 30, 27, 0.86)";
  context.fill();
  context.shadowColor = "transparent";
  context.lineWidth = subject ? 7 : 4;
  context.strokeStyle = subject
    ? "rgba(255, 103, 76, 0.98)"
    : "rgba(244, 238, 224, 0.84)";
  context.stroke();
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = subject ? "#ffb09f" : "#d7ded8";
  context.font = "700 25px Arial, sans-serif";
  context.letterSpacing = "4px";
  context.fillText(subject ? "MOJA PARCELA" : "KATASTER", 384, 70);
  context.letterSpacing = "0px";
  context.fillStyle = "#fffdf6";
  context.font = subject
    ? "700 92px Arial, sans-serif"
    : "700 84px Arial, sans-serif";
  context.fillText(parcel.parcelNumber, 384, 146);
  context.restore();
  texture.update(false);

  const material = new StandardMaterial(
    `parcel-label-material-${parcel.parcelNumber}`,
    scene,
  );
  material.diffuseTexture = texture;
  material.diffuseColor = Color3.White();
  material.emissiveColor = Color3.FromHexString("#92958e");
  material.specularColor = Color3.Black();
  material.useAlphaFromDiffuseTexture = true;
  material.backFaceCulling = false;
  material.disableLighting = true;
  material.zOffset = -2;
  return material;
}

function inwardOffsetForSegment(
  start: Point2Mm,
  end: Point2Mm,
  distanceMm: number,
): Point2Mm {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthMm = Math.hypot(dx, dy);
  if (lengthMm === 0 || distanceMm === 0) return { x: 0, y: 0 };
  return {
    x: (-dy / lengthMm) * distanceMm,
    y: (dx / lengthMm) * distanceMm,
  };
}

function translatedPoint(point: Point2Mm, offset: Point2Mm): Point2Mm {
  return { x: point.x + offset.x, y: point.y + offset.y };
}

/** Frame the room's useful interior when entering from the room picker. */
function walkLookTargetMm(room: InteriorRoom, heatingLayout: HeatingModelId): Point2Mm {
  switch (room.id) {
    case "ROOM-1-03":
      return { x: 24540, y: 21000 };
    case "ROOM-1-02":
      return { x: 22090, y: 11000 };
    case "ROOM-1-01":
      return { x: 22100, y: 6500 };
    case "ROOM-1-12":
      return { x: 8500, y: 3000 };
    case "ROOM-DRESSING":
      return { x: 12243, y: 7900 };
    case "ROOM-1-10":
      return { x: 12200, y: 9200 };
    case "ROOM-1-09":
      return { x: 15550, y: 9800 };
    case "ROOM-1-04":
      // Frame both sides of the compact room: the west-wall workstation and
      // the shortened east-wall printer cabinet.
      return OFFICE_FITOUT.cameraLookTargetMm;
    case "ROOM-1-08":
      return { x: 15550, y: 4150 };
    case "ROOM-1-11":
      return { x: room.standingPointMm.x, y: 2500 };
    case "ROOM-1-06":
      // The WC is too narrow for a useful chase view across its short axis.
      // Face the open door instead: the first W press naturally exits to the
      // corridor, rather than driving a novice straight into the east wall.
      return { x: 22000, y: 10266 };
    case "ROOM-1-05":
      return { x: 28500, y: room.standingPointMm.y };
    case "ROOM-1-07": {
      const body = HEATING_MODELS[heatingLayout].boiler.body.footprintMm;
      return { x: (body.x0 + body.x1) / 2, y: (body.y0 + body.y1) / 2 };
    }
    default:
      return { x: room.standingPointMm.x + 1000, y: room.standingPointMm.y };
  }
}

export class TwinSceneController {
  readonly surfaceCleanupReport: ReturnType<typeof cleanCoplanarSceneSurfaces>;
  private readonly heatingLayout:HeatingModelId;
  private readonly livingLayout: LivingLayoutId;
  private readonly archiveRoof: boolean;
  private readonly rainOverlay = new Map<Mesh,{normal:Material;study:Material;drop:boolean}>();
  private inspectingDrains = false;
  private readonly nativeRoofSources = new Map<string, number>();
  private readonly chimneyStudy?: ReturnType<typeof createChimneyStudy>;
  private readonly chimneyMode: ReturnType<typeof chimneyMode>;
  private readonly showFirewoodRack: boolean;
  private roofGeometry?: JoinedRoofGeometry;
  // Plan extraction reuses the prototype builders without the browser constructor.
  // Its absent archive flag intentionally resolves to the active roof.
  private get roof(): JoinedRoofGeometry {
    return this.roofGeometry??=deriveJoinedRoofGeometry(this.archiveRoof?ARCHIVE_JOINED_ROOF_PARAMETERS:ACTIVE_JOINED_ROOF_PARAMETERS);
  }
  private get wingEnd() {
    // The historical extractor passes A/B, the current shell and its K1
    // comparison pass B-wall. A bare prototype uses the current geometry.
    return this.archiveRoof || this.heatingLayout==="A" || this.heatingLayout==="B"
      ? ARCHIVED_WING_END : HOUSE.porches.wingEnd;
  }
  private readonly archviz: ArchvizPresentation | null;
  private readonly engine: Engine;
  private readonly scene: Scene;
  private readonly orbitCamera: ArcRotateCamera;
  private readonly flightCamera: UniversalCamera;
  private readonly garageCinematicCamera: UniversalCamera;
  private readonly layerMeshes = new Map<LayerId, AbstractMesh[]>();
  private readonly entityMeshes = new Map<string, AbstractMesh[]>();
  private readonly foundationMeshes = new Map<string, Mesh>();
  private visualizationBackground: Mesh | null = null;
  private readonly materials: Record<string, StandardMaterial>;
  private readonly realisticMaterials: Record<string, PBRMaterial>;
  private readonly larchClones = new Map<string, PBRMaterial>();
  private readonly appearances = new Map<
    AbstractMesh,
    { technical: Material; realistic: Material }
  >();
  private readonly realisticOnlyMeshes: AbstractMesh[] = [];
  private readonly technicalOverlayMeshes: AbstractMesh[] = [];
  private readonly parcelLabelMeshes: Mesh[] = [];
  private readonly shadowGenerator: ShadowGenerator;
  private readonly cascadedShadowGenerator: CascadedShadowGenerator | null;
  private readonly selectionHighlight: HighlightLayer;
  private readonly doors: BabylonDoorController;
  private readonly postPipeline: DefaultRenderingPipeline;
  private readonly ssaoPipeline: SSAO2RenderingPipeline | null;
  private ssrPipeline: SSRRenderingPipeline | null = null;
  private ssrUnavailable = false;
  private readonly postProcessTextureType: number;
  private interiorPostFxEngaged = false;
  private interiorPostFxCamera: Camera | null = null;
  private interiorPostFxPlanApplied: InteriorPostFxPlan | null = null;
  private adaptivePostFx: AdaptivePostFxState = initialAdaptivePostFxState();
  private readonly poolWaterNormal: Texture;
  private readonly selectedOriginals = new Map<
    AbstractMesh,
    {
      material: Material | null;
      lineColor?: Color3;
      edgeColor?: Color4;
      edgeWidth?: number;
    }
  >();
  private readonly onVisibilityChange: () => void;
  private readonly keyboardFlightCommands = new Set<FlightCommand>();
  private readonly manualFlightCommands = new Set<FlightCommand>();
  private readonly manualWalkTurns = new Set<WalkTurn>();
  private readonly keyboardWalkTurns = new Set<WalkTurn>();
  private readonly walkDestination = new WalkDestination();
  private readonly flightModifierCodes = new Set<string>();
  private readonly activePointers = new Set<number>();
  private pointerGesture: PointerGestureState | null = null;
  private navigationMode: NavigationMode = "orbit";
  private renderQuality: RenderQualityProfile;
  private flightHeading = { x: 0, z: -1 };
  private orbitFocusDistance = 18;
  private orbitZoomTargetM = ORBIT_ZOOM.upperRadiusLimitM;
  private orbitZoomActive = false;
  private resizeFrame = 0;
  private snapshot: SceneSnapshot | null = null;
  private readonly garageDoorPanels: Mesh[] = [];
  private garageVehicleRoot: TransformNode | null = null;
  private readonly garageVehicleWheelSpins: TransformNode[] = [];
  private readonly garageVehicleFrontSteering: TransformNode[] = [];
  private garageVehicleBrakeMaterial: PBRMaterial | null = null;
  private garageVehicleHeadlightMaterial: PBRMaterial | null = null;
  private garageParkingState: GarageParkingState = "away";
  private garageVehicleAction: GarageVehicleAction | null = null;
  private garageVehicleElapsedMs = 0;
  private garageDoorProgress = 0;
  private garageVehicleLastPose: GarageAnimationFrame["vehiclePose"] | null = null;
  private garageVehicleWheelAngle = 0;
  private garageVehicleSteeringAngle = 0;
  private garageCinematicActive = false;
  private garageCinematicReturnCamera:
    | ArcRotateCamera
    | UniversalCamera
    | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onSelect: (id: string) => void,
    private readonly onNavigationModeChange: (mode: NavigationMode) => void,
    private readonly onRenderQualityChange: (
      profile: RenderQualityProfile,
    ) => void,
    options: TwinSceneOptions = {},
  ) {
    this.heatingLayout=heatingModelFor(options.heatingLayout??DEFAULT_HEATING_LAYOUT_ID,options.archive);
    this.livingLayout=options.livingLayout??DEFAULT_LIVING_LAYOUT_ID;
    this.archiveRoof=options.archive??false;
    this.showFirewoodRack = !options.archive && (options.showFirewoodRack ?? true);
    canvas.dataset.livingLayout=this.livingLayout;
    canvas.dataset.heatingLayout=HEATING_MODELS[this.heatingLayout].layout;
    canvas.dataset.heatingModel=this.heatingLayout;
    canvas.dataset.planVariant='C';
    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: false,
      stencil: true,
      adaptToDeviceRatio: false,
      powerPreference: "high-performance",
    });
    this.renderQuality = this.deriveCurrentRenderQuality();
    this.engine.setHardwareScalingLevel(
      this.renderQuality.hardwareScalingLevel,
    );
    this.scene = createTwinRenderScene(this.engine);
    this.doors = new BabylonDoorController(
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0.18 : 1,
    );
    this.scene.useRightHandedSystem = true;
    this.scene.skipPointerMovePicking = true;
    this.scene.clearColor = Color4.FromHexString("#c6cfd2ff");
    this.scene.ambientColor = Color3.FromHexString("#5d6462");

    // The actual Blender physical sky supplies linear HDR illumination and
    // reflections. Its world strength is already baked into the panorama.
    const environment = new HDRCubeTexture(
      "/assets/archviz/sky.hdr",
      this.scene,
      256,
      false,
      true,
      false,
      true,
      () => {
        this.scene.environmentTexture = environment;
        this.scene.environmentIntensity = 1;
      },
      () => { sky.isVisible = false; },
    );
    environment.isBlocking = false;
    const sky = CreateBox(
      "Blender physical sky",
      { size: VISUALIZATION_CONTEXT.skyboxSizeM },
      this.scene,
    );
    sky.infiniteDistance = true;
    const skyMaterial = new StandardMaterial("Blender HDR sky", this.scene);
    skyMaterial.backFaceCulling = false;
    skyMaterial.disableLighting = true;
    // Keep the sky beyond the distant ground and out of the scene depth buffer.
    skyMaterial.disableDepthWrite = true;
    skyMaterial.diffuseColor = Color3.Black();
    skyMaterial.specularColor = Color3.Black();
    const skyTexture = environment.clone();
    skyTexture.isBlocking = false;
    skyTexture.coordinatesMode = Texture.SKYBOX_MODE;
    skyMaterial.reflectionTexture = skyTexture;
    sky.material = skyMaterial;
    sky.isPickable = false;
    sky.applyFog = false;
    this.realisticOnlyMeshes.push(sky);
    this.scene.imageProcessingConfiguration.toneMappingEnabled = true;
    this.scene.imageProcessingConfiguration.toneMappingType =
      ImageProcessingConfiguration.TONEMAPPING_ACES;
    this.scene.imageProcessingConfiguration.exposure = 1.08;
    this.scene.imageProcessingConfiguration.contrast = 1.12;
    this.scene.imageProcessingConfiguration.vignetteEnabled = false;
    this.scene.imageProcessingConfiguration.vignetteWeight = 0.72;
    this.scene.imageProcessingConfiguration.vignetteColor =
      Color4.FromHexString("#42504b32");

    const gardenCamera = gardenCameraForWidth(canvas.clientWidth);
    this.orbitCamera = new ArcRotateCamera(
      "architect-camera",
      gardenCamera.alpha,
      gardenCamera.beta,
      gardenCamera.radius,
      new Vector3(...gardenCamera.target),
      this.scene,
    );
    this.orbitCamera.lowerRadiusLimit = ORBIT_ZOOM.lowerRadiusLimitM;
    this.orbitCamera.upperRadiusLimit = ORBIT_ZOOM.upperRadiusLimitM;
    this.orbitCamera.lowerBetaLimit = 0.06;
    this.orbitCamera.upperBetaLimit = Math.PI / 2.02;
    // Wheel zoom is handled by the dedicated exponential controller below;
    // the built-in percentage model cannot keep up with Mac trackpad deltas.
    this.orbitCamera.inputs.removeByType("ArcRotateCameraMouseWheelInput");
    this.orbitCamera.panningSensibility = 95;
    this.orbitCamera.useNaturalPinchZoom = ORBIT_ZOOM.useNaturalPinchZoom;
    this.orbitCamera.inertia = 0.72;
    this.orbitCamera.minZ = EXTERIOR_RENDER_STABILITY.orbitNearClipM;
    this.orbitCamera.maxZ = VISUALIZATION_CONTEXT.cameraFarM;
    this.orbitCamera.fov = gardenCamera.fov;
    this.orbitCamera.attachControl(canvas, !ORBIT_ZOOM.preventBrowserGesture);
    this.orbitZoomTargetM = this.orbitCamera.radius;

    this.flightCamera = new UniversalCamera(
      "helicopter-camera",
      this.orbitCamera.globalPosition.clone(),
      this.scene,
    );
    this.flightCamera.inputs.removeByType("FreeCameraKeyboardMoveInput");
    this.flightCamera.inputs.removeByType("FreeCameraTouchInput");
    this.flightCamera.inputs.removeByType("FreeCameraGamepadInput");
    const flightMouseInput = this.flightCamera.inputs.attached[
      "mouse"
    ] as FreeCameraMouseInput | undefined;
    if (flightMouseInput) flightMouseInput.touchEnabled = true;
    this.flightCamera.angularSensibility = 2600;
    this.flightCamera.inertia = 0.68;
    this.flightCamera.minZ = 0.18;
    this.flightCamera.maxZ = VISUALIZATION_CONTEXT.cameraFarM;
    this.flightCamera.fov = this.orbitCamera.fov;
    this.flightCamera.setTarget(this.orbitCamera.target);
    this.flightCamera.detachControl();

    this.garageCinematicCamera = new UniversalCamera(
      "garage-street-cinematic-camera",
      new Vector3(0, 3, 28),
      this.scene,
    );
    this.garageCinematicCamera.inputs.clear();
    this.garageCinematicCamera.minZ = 0.12;
    this.garageCinematicCamera.maxZ = VISUALIZATION_CONTEXT.cameraFarM;
    this.garageCinematicCamera.detachControl();
    this.configureGarageCinematicCamera(
      garageAnimationFrame("park", 0).vehiclePose,
    );
    this.scene.activeCamera = this.orbitCamera;
    this.canvas.dataset.garageCameraView = "garage";
    // The walker's chase camera exists from the start so every post-process
    // pipeline can own it; the rigged glTF itself loads on the first walk.
    this.avatar = new AvatarController(this.scene, (mesh) => {
      this.castShadow(mesh);
      this.realisticOnly(mesh);
    });
    this.avatar.camera.maxZ = VISUALIZATION_CONTEXT.cameraFarM;

    const ambient = new HemisphericLight(
      "ambient-light",
      new Vector3(0.25, 1, -0.12),
      this.scene,
    );
    ambient.intensity = 0.12;
    ambient.diffuse = Color3.FromHexString("#eef4f6");
    ambient.groundColor = Color3.FromHexString("#6a755f");
    // Direction, colour and strength match the saved Blender physical sky.
    const sun = new DirectionalLight(
      "architectural-sun",
      new Vector3(0.7560315132, -0.4734486639, 0.4519543052),
      this.scene,
    );
    sun.position = sun.direction.scale(-60);
    sun.intensity = 3.5;
    sun.diffuse = new Color3(1, 0.93, 0.83);
    sun.specular = Color3.FromHexString("#ffffff");
    this.cascadedShadowGenerator = CascadedShadowGenerator.IsSupported
      ? new CascadedShadowGenerator(
          this.renderQuality.shadowMapSize,
          sun,
          true,
        )
      : null;
    this.shadowGenerator =
      this.cascadedShadowGenerator ??
      new ShadowGenerator(this.renderQuality.shadowMapSize, sun);
    if (this.cascadedShadowGenerator) {
      this.cascadedShadowGenerator.numCascades = 4;
      this.cascadedShadowGenerator.stabilizeCascades = true;
      this.cascadedShadowGenerator.cascadeBlendPercentage =
        EXTERIOR_RENDER_STABILITY.shadowCascadeBlendPercentage;
      this.cascadedShadowGenerator.lambda = 0.72;
      this.cascadedShadowGenerator.shadowMaxZ = EXTERIOR_SHADOW_MAX_Z;
      this.cascadedShadowGenerator.depthClamp = true;
    }
    this.shadowGenerator.usePercentageCloserFiltering = true;
    this.shadowGenerator.filteringQuality =
      this.renderQuality.tier === "ULTRA"
      ? ShadowGenerator.QUALITY_HIGH
      : ShadowGenerator.QUALITY_MEDIUM;
    this.shadowGenerator.bias = EXTERIOR_RENDER_STABILITY.shadowBias;
    this.shadowGenerator.normalBias =
      EXTERIOR_RENDER_STABILITY.shadowNormalBiasM;
    this.shadowGenerator.transparencyShadow = true;
    this.shadowGenerator.setDarkness(0.14);

    this.selectionHighlight = new HighlightLayer(
      "selection-outline",
      this.scene,
      { blurHorizontalSize: 0.55, blurVerticalSize: 0.55 },
    );
    this.selectionHighlight.innerGlow = false;
    this.selectionHighlight.outerGlow = true;
    setSelectionHighlightForNavigation(
      this.selectionHighlight,
      this.navigationMode,
    );

    this.postPipeline = new DefaultRenderingPipeline(
      "architectural-photo-pipeline",
      true,
      this.scene,
      [
        this.orbitCamera,
        this.flightCamera,
        this.garageCinematicCamera,
        this.avatar.camera,
      ],
    );
    this.postPipeline.samples = this.renderQuality.msaaSamples;
    this.postPipeline.fxaaEnabled = this.renderQuality.fxaaEnabled;
    // HDR bloom only catches true highlights (sun glints on water, metal
    // seams, glass edges); the sky stays clean below the threshold.
    this.postPipeline.bloomEnabled = false;
    this.postPipeline.bloomThreshold = 1;
    this.postPipeline.bloomWeight = 0.055;
    this.postPipeline.bloomKernel = 48;
    this.postPipeline.bloomScale = 0.5;
    this.postPipeline.imageProcessingEnabled = true;
    this.postPipeline.sharpenEnabled = true;
    this.postPipeline.sharpen.edgeAmount =
      this.renderQuality.sharpenEdgeAmount;
    this.postPipeline.sharpen.colorAmount = 1;
    // Temporal film noise reads as texture shimmer on large architectural
    // planes. Keep the pipeline configured, but gate it behind the explicit
    // stability contract so reality mode remains frame-to-frame deterministic.
    this.postPipeline.grainEnabled =
      EXTERIOR_RENDER_STABILITY.filmGrainEnabled;
    this.postPipeline.grain.intensity = 9;
    this.postPipeline.grain.animated =
      EXTERIOR_RENDER_STABILITY.filmGrainAnimated;
    // Screen-space passes run in the same HDR precision as the photo pipeline
    // so ambient occlusion and reflections multiply linear light, before ACES.
    this.postProcessTextureType = this.engine.getCaps().textureHalfFloatRender
      ? Constants.TEXTURETYPE_HALF_FLOAT
      : Constants.TEXTURETYPE_UNSIGNED_BYTE;
    let ssaoPipeline: SSAO2RenderingPipeline | null = null;
    // The exterior stability contract keeps SSAO off the orbit/flight views:
    // its kernel spans the roof's 70–105 mm eave stack and creates false,
    // camera-dependent self-occlusion tiles on the white soffit. Indoors the
    // same pass is what grounds furniture and reads wall/ceiling junctions,
    // so it is created once here and attached only to the walking camera.
    if (SSAO2RenderingPipeline.IsSupported) {
      try {
        const ao = INTERIOR_RENDER_QUALITY.ambientOcclusion;
        ssaoPipeline = new SSAO2RenderingPipeline(
          "interior-ambient-occlusion",
          this.scene,
          {
            ssaoRatio: ao.ssaoRatio[this.renderQuality.tier],
            blurRatio: ao.blurRatio,
          },
          [],
          true,
          this.postProcessTextureType,
        );
        ssaoPipeline.radius = ao.radiusM;
        ssaoPipeline.totalStrength = ao.totalStrength;
        ssaoPipeline.base = ao.base;
        ssaoPipeline.maxZ = ao.maxZ;
        ssaoPipeline.minZAspect = ao.minZAspect;
        ssaoPipeline.epsilon = ao.epsilon;
        ssaoPipeline.samples = ao.samples[this.renderQuality.tier];
        ssaoPipeline.expensiveBlur = true;
        ssaoPipeline.bilateralSamples = ao.bilateralSamples;
        ssaoPipeline.bilateralSoften = ao.bilateralSoften;
        ssaoPipeline.bilateralTolerance = ao.bilateralTolerance;
        // Whichever pass ends up first in the camera chain owns the MSAA
        // resolve of the scene render.
        ssaoPipeline.textureSamples = this.renderQuality.msaaSamples;
      } catch {
        // SSAO is a progressive enhancement; WebGL fallbacks skip it.
        ssaoPipeline = null;
      }
    }
    this.ssaoPipeline = ssaoPipeline;
    if (
      ssaoPipeline &&
      INTERIOR_RENDER_QUALITY.screenSpaceReflections.tiers.includes(
        this.renderQuality.tier,
      )
    ) {
      // Compile the reflection shaders now, not on the first indoor frame.
      this.ensureSsrPipeline();
    }
    this.doors.setActorDisplacementHandler((displacement) =>
      this.displaceWalkerForDoor(displacement),
    );
    this.onRenderQualityChange(this.renderQuality);

    this.materials = {
      terrain: surfaceMaterial(this.scene, "terrain", "#171d1b", 1),
      parcel: surfaceMaterial(this.scene, "parcel", "#27332c", 0.98, 0.88),
      parcelBoundary: surfaceMaterial(
        this.scene,
        "parcel-boundary",
        "#e8e0d3",
        0.95,
        0.9,
      ),
      parcelBoundarySubject: surfaceMaterial(
        this.scene,
        "parcel-boundary-subject",
        "#ff654b",
        0.82,
      ),
      road: surfaceMaterial(this.scene, "road", "#333a3b", 0.96),
      paving: surfaceMaterial(this.scene, "paving", "#777f7f", 0.96),
      timber: surfaceMaterial(this.scene, "timber", "#9c6235", 0.92),
      wall: surfaceMaterial(this.scene, "wall", "#ebe9e0", 0.93, 0.42),
      roof: surfaceMaterial(this.scene, "roof", "#2c3132", 0.74, 0.62),
      glass: surfaceMaterial(this.scene, "glass", "#182124", 0.36, 0.78),
      foundation: surfaceMaterial(this.scene, "foundation", "#929da0", 0.94),
      water: surfaceMaterial(this.scene, "water", "#398cff", 0.72),
      sewer: surfaceMaterial(this.scene, "sewer", "#a76b35", 0.8),
      rainwater: surfaceMaterial(this.scene, "rainwater", "#4aae7a", 0.8),
      electricity: surfaceMaterial(this.scene, "electricity", "#ec4ec6", 0.72),
      contextNetworks: surfaceMaterial(this.scene, "context-networks", "#62d8ff", 0.72),
      fence: surfaceMaterial(this.scene, "fence", "#252a2c", 0.92, 0.7),
      hedge: surfaceMaterial(this.scene, "hedge", "#315d35", 0.96),
      poolWater: surfaceMaterial(this.scene, "pool-water", "#3ebbe0", 0.28, 0.82),
      selection: surfaceMaterial(this.scene, "selection", "#ff5738", 0.55, 0.82),
    };
    this.materials.parcel.disableDepthWrite = true;
    this.materials.selection.emissiveColor = Color3.FromHexString("#58180f");

    this.realisticMaterials = {
      terrain: pbrMaterial(this.scene, "real-terrain", "#ffffff", 0.97),
      grass: pbrMaterial(this.scene, "real-grass", "#ffffff", 0.95),
      parcelBoundary: pbrMaterial(
        this.scene,
        "real-parcel-boundary",
        "#f1eadb",
        0.92,
        0,
        0.86,
      ),
      parcelBoundarySubject: pbrMaterial(
        this.scene,
        "real-parcel-boundary-subject",
        "#ff6b50",
        0.78,
        0,
        0.98,
      ),
      road: pbrMaterial(this.scene, "real-road", "#7c8283", 0.94),
      roadReserve: pbrMaterial(this.scene, "real-road-reserve", "#807e72", 0.98),
      paving: pbrMaterial(this.scene, "real-paving", "#c9cbc6", 0.88),
      pavingEntry: pbrMaterial(this.scene, "real-paving-entry", "#d6d2c8", 0.9),
      gravel: pbrMaterial(this.scene, "real-gravel", "#ffffff", 0.96),
      timber: pbrMaterial(this.scene, "real-timber", "#ffffff", 0.68),
      timberDark: pbrMaterial(this.scene, "real-timber-dark", "#8a5c30", 0.74),
      deck: pbrMaterial(this.scene, "real-deck", "#ffffff", 0.74),
      wall: pbrMaterial(this.scene, "real-wall", "#ffffff", 0.92),
      soffit: pbrMaterial(this.scene, "real-soffit", "#f4f2ec", 0.9),
      concrete: pbrMaterial(this.scene, "real-concrete", "#ffffff", 0.86),
      roof: pbrMaterial(this.scene, "real-roof", "#ffffff", 0.52, 0.18),
      roofEdge: pbrMaterial(this.scene, "real-roof-edge", "#282d31", 0.48, 0.28),
      glass: pbrMaterial(this.scene, "real-glass", "#819491", 0.045, 0, 0.34),
      glassFrame: pbrMaterial(this.scene, "real-glass-frame", "#383e42", 0.34, 0.08),
      solar: pbrMaterial(this.scene, "real-solar", "#0b1824", 0.16, 0),
      solarGrid: pbrMaterial(this.scene, "real-solar-grid", "#aeb6ba", 0.26, 0.82),
      chimney: pbrMaterial(this.scene, "real-chimney", "#b8b8b3", 0.78, 0.03),
      chimneyMetal: pbrMaterial(this.scene, "real-chimney-metal", "#b8c0c1", 0.24, 0.88),
      fenceMetal: pbrMaterial(this.scene, "real-fence-metal", "#252a2c", 0.66, 0.05),
      fenceTrack: pbrMaterial(this.scene, "real-fence-track", "#8d9496", 0.32, 0.72),
      hedgeDark: pbrMaterial(this.scene, "real-hedge-dark", "#244a2b", 0.94),
      hedgeMid: pbrMaterial(this.scene, "real-hedge-mid", "#356438", 0.92),
      hedgeLight: pbrMaterial(this.scene, "real-hedge-light", "#477746", 0.9),
      poolWater: pbrMaterial(this.scene, "real-pool-water", "#72c3ce", 0.035, 0, 0.76),
      poolBasin: pbrMaterial(this.scene, "real-pool-basin", "#d3e3e1", 0.7),
      poolTile: pbrMaterial(this.scene, "real-pool-tile", "#d8e8e6", 0.64),
      poolLed: pbrMaterial(this.scene, "real-pool-led", "#d7fbff", 0.12),
      mulch: pbrMaterial(this.scene, "real-mulch", "#2e2317", 1),
      stone: pbrMaterial(this.scene, "real-stone", "#d6d2c6", 0.9),
      fabric: pbrMaterial(this.scene, "real-fabric", "#e6e2d8", 0.95),
      upholsteryDark: pbrMaterial(this.scene, "real-upholstery-dark", "#22292a", 0.94),
      curtain: pbrMaterial(this.scene, "real-curtain", "#e2e0d8", 0.96, 0, 0.6),
      sillInterior: pbrMaterial(this.scene, "real-sill-interior", "#f4f3ef", 0.42),
      interiorDark: pbrMaterial(this.scene, "real-interior-dark", "#1a2325", 0.75),
      warmInterior: pbrMaterial(this.scene, "real-interior", "#d5a76a", 0.82),
      plantGrass: pbrMaterial(this.scene, "real-plant-grass", "#ffffff", 0.9),
      plantPerennial: pbrMaterial(this.scene, "real-plant-perennial", "#ffffff", 0.9),
    };
    // Match the powder-coated anthracite in the architectural asset pipeline.
    // PBR albedo is linear; bare-metal reflection made native frames blue-grey.
    this.realisticMaterials.glassFrame.albedoColor = Color3.FromHexString("#383e42").toLinearSpace();
    this.realisticMaterials.glassFrame.clearCoat.isEnabled = true;
    this.realisticMaterials.glassFrame.clearCoat.intensity = 0.25;
    this.realisticMaterials.glassFrame.clearCoat.roughness = 0.34;
    this.realisticMaterials.glass.indexOfRefraction = 1.5;
    // Preserve the dielectric Fresnel response. The old 0.06 factor almost
    // removed reflections, which made the glazing read as flat black panels.
    this.realisticMaterials.glass.metallicF0Factor = 1;
    this.realisticMaterials.glass.environmentIntensity = 1.55;
    this.realisticMaterials.glass.useSpecularOverAlpha = true;
    this.realisticMaterials.glass.backFaceCulling = true;
    this.realisticMaterials.glass.needDepthPrePass = true;
    // Real transmission: the glazing is alpha-blended over whatever stands
    // behind it — the fitted-out interior from the garden, the terrace and
    // garden from inside. The former IBL refraction only ever showed the
    // panorama, which read as fog from the walkthrough.
    this.realisticMaterials.glass.subSurface.isRefractionEnabled = false;
    this.realisticMaterials.glass.transparencyMode =
      PBRMaterial.PBRMATERIAL_ALPHABLEND;
    this.realisticMaterials.glass.alpha = 0.14;
    this.realisticMaterials.glass.albedoColor = Color3.FromHexString("#8fa6a3");
    this.realisticMaterials.glass.separateCullingPass = true;
    this.realisticMaterials.glass.clearCoat.isEnabled = true;
    this.realisticMaterials.glass.clearCoat.intensity = 0.9;
    this.realisticMaterials.glass.clearCoat.roughness = 0.035;
    this.realisticMaterials.warmInterior.emissiveColor =
      Color3.FromHexString("#4b3418");
    this.realisticMaterials.poolWater.indexOfRefraction = 1.333;
    this.realisticMaterials.poolWater.environmentIntensity = 1.65;
    this.realisticMaterials.poolWater.useSpecularOverAlpha = true;
    this.realisticMaterials.poolWater.needDepthPrePass = true;
    this.realisticMaterials.poolWater.subSurface.isRefractionEnabled = true;
    this.realisticMaterials.poolWater.subSurface.refractionTexture = environment;
    this.realisticMaterials.poolWater.subSurface.indexOfRefraction = 1.333;
    this.realisticMaterials.poolWater.subSurface.linkRefractionWithTransparency = true;
    this.realisticMaterials.poolWater.subSurface.minimumThickness = 0.55;
    this.realisticMaterials.poolWater.subSurface.maximumThickness = 1.4;
    this.realisticMaterials.poolWater.subSurface.useThicknessAsDepth = true;
    this.realisticMaterials.poolWater.subSurface.tintColor =
      Color3.FromHexString("#54aeb8");
    this.realisticMaterials.poolWater.subSurface.tintColorAtDistance = 2.2;
    this.realisticMaterials.poolWater.emissiveColor = Color3.Black();
    this.realisticMaterials.poolLed.emissiveColor =
      Color3.FromHexString("#21484d");

    for (const material of [
      this.realisticMaterials.glassFrame,
      this.realisticMaterials.roofEdge,
      this.realisticMaterials.fenceMetal,
      this.realisticMaterials.solar,
    ]) {
      material.clearCoat.isEnabled = true;
      material.clearCoat.intensity = 0.38;
      material.clearCoat.roughness = 0.28;
    }

    const solarCells = new DynamicTexture(
      "photovoltaic-cell-grid",
      { width: 1024, height: 640 },
      this.scene,
      true,
    );
    const solarContext = solarCells.getContext();
    solarContext.fillStyle = "#07141f";
    solarContext.fillRect(0, 0, 1024, 640);
    const cellColumns = 10;
    const cellRows = 6;
    const cellGap = 7;
    const cellWidth = 1024 / cellColumns;
    const cellHeight = 640 / cellRows;
    for (let row = 0; row < cellRows; row += 1) {
      for (let column = 0; column < cellColumns; column += 1) {
        // Authored dark-neutral cell appearance; not a measured product color.
        solarContext.fillStyle = "#121c25";
        solarContext.fillRect(
          column * cellWidth + cellGap,
          row * cellHeight + cellGap,
          cellWidth - cellGap * 2,
          cellHeight - cellGap * 2,
        );
      }
    }
    solarContext.strokeStyle = "rgba(224, 235, 238, 0.55)";
    solarContext.lineWidth = 3;
    for (const x of [1024 / 3, (1024 * 2) / 3]) {
      solarContext.beginPath();
      solarContext.moveTo(x, 0);
      solarContext.lineTo(x, 640);
      solarContext.stroke();
    }
    solarCells.update(false);
    solarCells.anisotropicFilteringLevel = this.renderQuality.anisotropy;
    this.realisticMaterials.solar.albedoColor = Color3.White();
    this.realisticMaterials.solar.albedoTexture = solarCells;
    this.realisticMaterials.solar.environmentIntensity = 1.28;
    this.realisticMaterials.solar.clearCoat.intensity = 0.9;
    this.realisticMaterials.solar.clearCoat.roughness = 0.07;

    const paverTexture = new DynamicTexture(
      "street-grey-block-paver-albedo",
      { width: 1024, height: 1024 },
      this.scene,
      true,
    );
    const paverContext = paverTexture.getContext();
    paverContext.fillStyle = "#525755";
    paverContext.fillRect(0, 0, 1024, 1024);
    const paverLengthPx = 128;
    const paverWidthPx = 64;
    const paverJointPx =
      (ACTIVE_ROAD_CONTEXT.surfaceFinish.visualJointMm /
        ACTIVE_ROAD_CONTEXT.surfaceFinish.visualModuleMm.length) *
      paverLengthPx;
    const paverJointInsetPx = paverJointPx / 2;
    for (let row = 0; row < 16; row += 1) {
      const offset = row % 2 === 0 ? 0 : -paverLengthPx / 2;
      for (let column = -1; column < 9; column += 1) {
        const x = column * paverLengthPx + offset + paverJointInsetPx;
        const y = row * paverWidthPx + paverJointInsetPx;
        const variation = ((row * 31 + column * 47 + 97) % 25) - 12;
        const base = 151 + variation;
        const gradient = paverContext.createLinearGradient(
          x,
          y,
          x,
          y + paverWidthPx,
        );
        gradient.addColorStop(0, `rgb(${base + 10}, ${base + 12}, ${base + 11})`);
        gradient.addColorStop(0.42, `rgb(${base + 3}, ${base + 5}, ${base + 4})`);
        gradient.addColorStop(1, `rgb(${base - 5}, ${base - 3}, ${base - 4})`);
        paverContext.fillStyle = gradient;
        paverContext.fillRect(
          x,
          y,
          paverLengthPx - paverJointPx,
          paverWidthPx - paverJointPx,
        );
        paverContext.strokeStyle = "rgba(229, 232, 228, 0.15)";
        paverContext.lineWidth = 1;
        paverContext.strokeRect(
          x + 1,
          y + 1,
          paverLengthPx - paverJointPx - 2,
          paverWidthPx - paverJointPx - 2,
        );
      }
    }
    // Deterministic mineral aggregate keeps the blocks from reading as a flat
    // checkerboard without introducing unstable random output between loads.
    for (let index = 0; index < 22_000; index += 1) {
      const x = (index * 73 + (index % 37) * 19) % 1024;
      const y = (index * 151 + (index % 53) * 11) % 1024;
      const tone = 84 + ((index * 29) % 72);
      paverContext.fillStyle = `rgba(${tone}, ${tone + 2}, ${tone + 1}, ${0.035 + (index % 5) * 0.012})`;
      const size = index % 13 === 0 ? 2 : 1;
      paverContext.fillRect(x, y, size, size);
    }
    paverTexture.update(false);
    paverTexture.wrapU = Texture.WRAP_ADDRESSMODE;
    paverTexture.wrapV = Texture.WRAP_ADDRESSMODE;
    paverTexture.anisotropicFilteringLevel = this.renderQuality.anisotropy;

    const paverNormal = new DynamicTexture(
      "street-grey-block-paver-normal",
      { width: 1024, height: 1024 },
      this.scene,
      true,
    );
    paverNormal.gammaSpace = false;
    const normalContext = paverNormal.getContext();
    normalContext.fillStyle = "#8080ff";
    normalContext.fillRect(0, 0, 1024, 1024);
    for (let row = 0; row < 16; row += 1) {
      const offset = row % 2 === 0 ? 0 : -paverLengthPx / 2;
      for (let column = -1; column < 9; column += 1) {
        const x = column * paverLengthPx + offset + paverJointInsetPx;
        const y = row * paverWidthPx + paverJointInsetPx;
        const width = paverLengthPx - paverJointPx;
        const height = paverWidthPx - paverJointPx;
        normalContext.fillStyle = "#8080ff";
        normalContext.fillRect(x, y, width, height);
        normalContext.fillStyle = "#8096fa";
        normalContext.fillRect(x, y, width, 3);
        normalContext.fillStyle = "#806afa";
        normalContext.fillRect(x, y + height - 3, width, 3);
        normalContext.fillStyle = "#9680fa";
        normalContext.fillRect(x, y, 3, height);
        normalContext.fillStyle = "#6a80fa";
        normalContext.fillRect(x + width - 3, y, 3, height);
      }
    }
    paverNormal.update(false);
    paverNormal.wrapU = Texture.WRAP_ADDRESSMODE;
    paverNormal.wrapV = Texture.WRAP_ADDRESSMODE;
    paverNormal.anisotropicFilteringLevel = this.renderQuality.anisotropy;
    this.realisticMaterials.road.albedoColor = Color3.White();
    this.realisticMaterials.road.albedoTexture = paverTexture;
    this.realisticMaterials.road.bumpTexture = paverNormal;
    this.realisticMaterials.road.environmentIntensity = 0.56;
    // These triangulated ground rings use a flipped plan-to-world Z axis. Keep
    // both faces visible so the realistic PBR pass cannot cull the carriageway
    // and reveal the broad green terrain below it.
    this.realisticMaterials.road.backFaceCulling = false;
    this.realisticMaterials.roadReserve.backFaceCulling = false;

    this.poolWaterNormal = new Texture(
      "/assets/textures/pool-water-normal.png",
      this.scene,
      false,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
    );
    this.poolWaterNormal.gammaSpace = false;
    this.poolWaterNormal.uScale = 2.35;
    this.poolWaterNormal.vScale = 1.65;
    this.poolWaterNormal.level = 0.42;
    this.poolWaterNormal.anisotropicFilteringLevel =
      this.renderQuality.anisotropy;
    this.realisticMaterials.poolWater.bumpTexture = this.poolWaterNormal;

    this.applyTexture(this.realisticMaterials.grass, "lawn-albedo", 12, 10, "lawn-normal", 0.4);
    this.applyTexture(
      this.realisticMaterials.terrain,
      "lawn-albedo",
      78,
      66,
      "lawn-normal",
      0.3,
    );
    this.applyTexture(this.realisticMaterials.wall, "plaster-white-albedo", 3.2, 1.4, "plaster-white-normal", 0.55);
    this.applyTexture(this.realisticMaterials.timber, "larch-albedo", 1.15, 1, "larch-normal", 0.85);
    this.applyTexture(this.realisticMaterials.deck, "deck-plank-albedo", 2.4, 1, "deck-plank-normal", 0.35);
    this.applyTexture(this.realisticMaterials.roof, "metal-anthracite-albedo", 7, 5, "metal-anthracite-normal", 0.3);
    this.realisticMaterials.roof.environmentIntensity = 0.35;
    this.realisticMaterials.roofEdge.environmentIntensity = 0.4;
    this.realisticMaterials.fenceMetal.environmentIntensity = 0.55;
    // Material tints keep the procedural source textures plausible under the
    // neutral HDRI: warm beige plaster, natural larch and a maintained lawn
    // without the synthetic pure-white texture multiplier.
    this.realisticMaterials.wall.albedoColor = Color3.FromHexString("#f3efe5");
    this.realisticMaterials.timber.albedoColor = Color3.FromHexString("#e2c39f");
    this.realisticMaterials.deck.albedoColor = Color3.FromHexString("#d7c4aa");
    this.realisticMaterials.grass.albedoColor = Color3.FromHexString("#c6d2bc");
    this.realisticMaterials.terrain.albedoColor = Color3.FromHexString("#aebca5");
    this.realisticMaterials.roadReserve.albedoColor =
      Color3.FromHexString("#d6c9ae");
    this.realisticMaterials.roadReserve.environmentIntensity = 0.72;
    this.applyTexture(
      this.realisticMaterials.fenceMetal,
      "metal-anthracite-albedo",
      9,
      6,
      "metal-anthracite-normal",
      0.22,
    );
    this.applyTexture(this.realisticMaterials.gravel, "gravel-albedo", 6, 1.1, "gravel-normal", 0.9);
    this.applyTexture(this.realisticMaterials.concrete, "concrete-albedo", 2.2, 2.2, "concrete-normal", 0.5);
    this.applyTexture(this.realisticMaterials.chimney, "concrete-albedo", 1.2, 3, "concrete-normal", 0.24);
    this.applyTexture(this.realisticMaterials.paving, "concrete-albedo", 5, 2.5, "concrete-normal", 0.45);
    this.applyTexture(this.realisticMaterials.pavingEntry, "concrete-albedo", 3.2, 5.8, "concrete-normal", 0.34);
    this.applyTexture(this.realisticMaterials.roadReserve, "gravel-albedo", 12, 3.4, "gravel-normal", 0.72);
    for (const [index, material] of [
      this.realisticMaterials.hedgeDark,
      this.realisticMaterials.hedgeMid,
      this.realisticMaterials.hedgeLight,
    ].entries()) {
      const foliage = new Texture(
        "/assets/textures/hedge-privet-albedo.png",
        this.scene,
        false,
        false,
        Texture.TRILINEAR_SAMPLINGMODE,
      );
      foliage.uScale = 1.7 + index * 0.13;
      foliage.vScale = 1.35 + index * 0.11;
      foliage.uOffset = index * 0.217;
      foliage.vOffset = index * 0.137;
      foliage.anisotropicFilteringLevel = this.renderQuality.anisotropy;
      material.albedoColor = Color3.FromHexString(
        ["#b9cab7", "#d1ddca", "#e0e8d8"][index],
      );
      material.albedoTexture = foliage;
      material.environmentIntensity = 0.68;
      material.subSurface.isTranslucencyEnabled = true;
      material.subSurface.translucencyIntensity = 0.16;
      material.subSurface.useAlbedoToTintTranslucency = true;
    }
    this.configurePlantCardMaterial(
      this.realisticMaterials.plantGrass,
      "/assets/vegetation/ornamental-grass-card.png",
    );
    this.configurePlantCardMaterial(
      this.realisticMaterials.plantPerennial,
      "/assets/vegetation/perennial-cluster-card.png",
    );

    for (const layer of LAYERS) this.layerMeshes.set(layer.id, []);
    this.buildTerrainAndGrid();
    this.buildCadastre();
    this.buildStreetAndSite();
    this.buildHouse();
    this.buildFence();
    this.buildLandscape();
    if(this.archiveRoof)this.doors.assertInventory(INTERACTIVE_DOOR_INVENTORY);
    else this.doors.assertInventory([...INTERACTIVE_DOOR_INVENTORY,{id:ACTIVE_SITE_FENCE.sidePedestrianGate.id,kind:"HINGED"}]);
    this.avatar.setPassages(this.doors.passages());
    this.buildUtilities();
    this.surfaceCleanupReport = cleanCoplanarSceneSurfaces(this.scene.meshes, {
      materialFor: mesh => this.appearances.get(mesh)?.realistic ?? mesh.material,
      preserveCollider: (collider, source) => {
        for (const [layer, members] of this.layerMeshes) {
          if (members.includes(source)) this.register(collider, layer, source.metadata?.entityId);
        }
      },
    });
    this.chimneyMode=chimneyMode(options);
    if (this.chimneyMode) {
      this.chimneyStudy=createChimneyStudy(this.scene, mesh=>{
        this.castShadow(mesh);
        this.register(mesh,"building",LIVING_LAYOUTS.B.stove.flue.id);
        if(mesh.metadata.chimneyPart==="Chase")this.appearance(mesh,this.materials.wall,this.realisticMaterials.wall);
      },this.realisticMaterials.wall);
    }
    // Capture the original rest matrices before any user can move a door.
    // The Blender layer replaces appearance; these meshes retain navigation,
    // collision, floor heights and every existing animated mechanism.
    this.archviz = options.loadArchviz === false ? null : new ArchvizPresentation({
      nativeRoofSources:this.nativeRoofSources,
      scene: this.scene,
      layers: this.layerMeshes,
      // Archviz grass is streamed after the paving. Exclude its roots on the
      // private side of the solid fences, including the gravel maintenance strip.
      excludeGrass: this.showFirewoodRack ? (x,z) =>
        x >= xM(HOUSE.facades.east.faceXmm) && x <= xM(ACTIVE_SITE_FENCE.sidePedestrianGate.physicalStartMm.x) &&
        z >= zM(WOODCOURT_PAVING.y1) && z <= zM(ACTIVE_SITE_FENCE.houseClosure.endMm.y) : undefined,
      compact: window.matchMedia("(pointer: coarse)").matches,
      technicalVisibility: (mesh) => this.realisticOnlyMeshes.includes(mesh) ? 0 : mesh.visibility,
      realisticMaterial: (mesh) => this.appearances.get(mesh)?.realistic ?? mesh.material,
      castsShadow: (mesh) => this.shadowGenerator.getShadowMap()?.renderList?.includes(mesh) ?? false,
      setShadow: (mesh, enabled) => {
        if (enabled) this.shadowGenerator.addShadowCaster(mesh, false);
        else this.shadowGenerator.removeShadowCaster(mesh, false);
      },
      register: (mesh, layer, entityId) => this.register(mesh, layer, entityId),
      unregister: (mesh) => {
        for (const meshes of [...this.layerMeshes.values(), ...this.entityMeshes.values()]) {
          const index = meshes.indexOf(mesh);
          if (index !== -1) meshes.splice(index, 1);
        }
      },
      onStatus: (status) => {
        this.canvas.dataset.archviz = status;
        if (status === "ready") {
          for (const mesh of this.scene.meshes) {
            if (mesh.metadata?.archviz && mesh.metadata.sourceName?.includes("refrakčná vodná plocha")) {
              mesh.material = this.realisticMaterials.poolWater;
            }
          }
        }
        if (status !== "loading" && this.snapshot) this.update(this.snapshot);
      },
    });
    if (this.cascadedShadowGenerator) {
      this.cascadedShadowGenerator.freezeShadowCastersBoundingInfo =
        EXTERIOR_RENDER_STABILITY.freezeDynamicShadowCasterBounds;
    }

    this.scene.onPointerDown = (event) => {
      if (this.garageCinematicActive) return;
      if (this.navigationMode === "walk") this.stopWalking();
      if (this.navigationMode === "orbit") this.cancelOrbitZoomGlide();
      if (
        this.navigationMode === "walk" &&
        this.scene.activeCamera === this.avatar.camera
      ) {
        this.avatar.noteCameraInput();
      }
      this.activePointers.add(event.pointerId);
      if (this.pointerGesture) {
        this.pointerGesture.maximumPointers = Math.max(
          this.pointerGesture.maximumPointers,
          this.activePointers.size,
        );
        return;
      }
      this.pointerGesture = {
        pointerId: event.pointerId,
        button: event.button,
        startedAt: performance.now(),
        startX: event.clientX,
        startY: event.clientY,
        maximumPointers: this.activePointers.size,
        travelPx: 0,
      };
    };
    this.scene.onPointerMove = (event) => {
      if (this.garageCinematicActive) return;
      const gesture = this.pointerGesture;
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      if (
        this.navigationMode === "walk" &&
        this.scene.activeCamera === this.avatar.camera
      ) {
        this.avatar.noteCameraInput();
      }
      gesture.travelPx = Math.max(
        gesture.travelPx,
        Math.hypot(
          event.clientX - gesture.startX,
          event.clientY - gesture.startY,
        ),
      );
      gesture.maximumPointers = Math.max(
        gesture.maximumPointers,
        this.activePointers.size,
      );
    };
    this.scene.onPointerUp = (event, pick) => {
      if (this.garageCinematicActive) return;
      const gesture = this.pointerGesture;
      this.activePointers.delete(event.pointerId);
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      gesture.travelPx = Math.max(
        gesture.travelPx,
        Math.hypot(
          event.clientX - gesture.startX,
          event.clientY - gesture.startY,
        ),
      );
      if (
        this.navigationMode === "orbit" &&
        isSelectionTap({
          travelPx: gesture.travelPx,
          durationMs: performance.now() - gesture.startedAt,
          maximumPointers: gesture.maximumPointers,
          button: gesture.button,
        })
      ) {
        const id = pick?.pickedMesh?.metadata?.entityId;
        if (typeof id === "string") this.onSelect(id);
      } else if (
        this.navigationMode === "walk" &&
        isSelectionTap({
          travelPx: gesture.travelPx,
          durationMs: performance.now() - gesture.startedAt,
          maximumPointers: gesture.maximumPointers,
          button: gesture.button,
        })
      ) {
        const doorId = pick?.pickedMesh?.metadata?.doorId;
        if (
          typeof doorId === "string" &&
          this.doors.getInteraction(doorId)?.id === doorId
        ) {
          this.toggleDoorInteraction(true, doorId);
        } else {
          this.walkToScreenPoint();
        }
      }
      this.pointerGesture = null;
    };

    this.canvas.addEventListener("keydown", this.handleFlightKeyDown);
    this.canvas.addEventListener("keyup", this.handleFlightKeyUp);
    this.canvas.addEventListener("blur", this.clearFlightInput);
    this.canvas.addEventListener("pointercancel", this.cancelPointerGesture);
    this.canvas.addEventListener("wheel", this.handleCanvasWheel, {
      passive: false,
    });
    this.scene.onBeforeRenderObservable.add(() => {
      this.updateGarageParkingAnimation();
      this.updateDoorMotion();
      this.updateFlightMotion();
      this.syncInteriorPostFx();
      this.updateOrbitZoomGlide();
      this.updateParcelLabelScale();
      this.animateWaterSurface();
      if (this.canvas.dataset.navigationMode !== this.navigationMode) {
        this.canvas.dataset.navigationMode = this.navigationMode;
      }
      const cameraRadius = this.orbitCamera.radius.toFixed(3);
      if (this.canvas.dataset.cameraRadius !== cameraRadius) {
        this.canvas.dataset.cameraRadius = cameraRadius;
      }
    });

    const render = () => this.scene.render();
    if (this.archviz) {
      void this.archviz.ready.then(() => {
        if (!this.scene.isDisposed && !document.hidden) this.engine.runRenderLoop(render);
      });
    } else this.engine.runRenderLoop(render);
    this.onVisibilityChange = () => {
      if (document.hidden) {
        this.clearFlightInput();
        this.engine.stopRenderLoop(render);
      }
      else if (this.archviz?.status !== "loading") this.engine.runRenderLoop(render);
    };
    document.addEventListener("visibilitychange", this.onVisibilityChange);
  }

  private deriveCurrentRenderQuality() {
    return deriveArchvizRenderQualityProfile({
      widthPx: this.canvas.clientWidth,
      heightPx: this.canvas.clientHeight,
      devicePixelRatio: window.devicePixelRatio,
      maxMsaaSamples: this.engine.getCaps().maxMSAASamples,
      isCoarsePointer: window.matchMedia("(pointer: coarse)").matches,
      deviceMemoryGb: (
        navigator as Navigator & { readonly deviceMemory?: number }
      ).deviceMemory,
    });
  }

  private updateParcelLabelScale() {
    const scale =
      this.navigationMode === "orbit"
        ? parcelLabelScaleForRadius(this.orbitCamera.radius)
        : 1;
    for (const label of this.parcelLabelMeshes) {
      if (!label.isDisposed() && label.scaling.x !== scale) {
        label.scaling.set(scale, 1, scale);
      }
    }
  }

  private readonly handleFlightKeyDown = (event: KeyboardEvent) => {
    if (this.garageCinematicActive) {
      if (
        event.code === "KeyE" ||
        event.code.startsWith("Shift") ||
        event.code.startsWith("Alt") ||
        flightCommandForCode(event.code)
      ) {
        event.preventDefault();
      }
      return;
    }
    if (
      (this.navigationMode !== "flight" && this.navigationMode !== "walk") ||
      event.metaKey ||
      event.ctrlKey
    ) {
      return;
    }
    if (this.navigationMode === "walk" && event.code === "KeyE") {
      if (!event.repeat) {
        if (!this.getDoorInteraction() && this.chimneyApproach()==="terrace") this.compareChimney(true,!this.cleanoutOpen);
        else this.toggleDoorInteraction();
      }
      event.preventDefault();
      return;
    }
    if (event.code === "KeyC" && this.getReadingChairAction()) {
      if (!event.repeat) this.toggleReadingChair();
      event.preventDefault();
      return;
    }
    if (this.navigationMode === "walk" && (event.code === "ArrowLeft" || event.code === "ArrowRight")) {
      this.stopWalking();
      this.keyboardWalkTurns.add(event.code === "ArrowLeft" ? "left" : "right");
      event.preventDefault();
      return;
    }
    if (this.navigationMode === "walk" && event.code === "Space") {
      this.clearFlightInput();
      event.preventDefault();
      return;
    }
    if (event.code.startsWith("Shift") || event.code.startsWith("Alt")) {
      this.flightModifierCodes.add(event.code);
      event.preventDefault();
      return;
    }
    const command = flightCommandForCode(event.code);
    if (!command) return;
    this.stopWalking();
    this.keyboardFlightCommands.add(command);
    event.preventDefault();
  };

  private readonly handleFlightKeyUp = (event: KeyboardEvent) => {
    if (event.code === "ArrowLeft" || event.code === "ArrowRight") {
      this.keyboardWalkTurns.delete(event.code === "ArrowLeft" ? "left" : "right");
    }
    if (this.garageCinematicActive) {
      this.clearFlightInput();
      return;
    }
    if (this.navigationMode === "walk" && event.code === "KeyE") {
      event.preventDefault();
      return;
    }
    if (event.code.startsWith("Shift") || event.code.startsWith("Alt")) {
      this.flightModifierCodes.delete(event.code);
      return;
    }
    const command = flightCommandForCode(event.code);
    if (command) this.keyboardFlightCommands.delete(command);
  };

  private readonly clearFlightInput = () => {
    this.stopWalking();
    this.manualWalkTurns.clear();
    this.keyboardWalkTurns.clear();
    this.keyboardFlightCommands.clear();
    this.manualFlightCommands.clear();
    this.flightModifierCodes.clear();
    this.flightCamera.cameraDirection.setAll(0);
    this.flightCamera.cameraRotation.setAll(0);
  };

  private readonly cancelPointerGesture = (event: PointerEvent) => {
    this.activePointers.delete(event.pointerId);
    if (this.pointerGesture?.pointerId === event.pointerId) {
      this.pointerGesture = null;
    }
  };

  /**
   * Exponential orbit zoom and flight dolly driven straight from the DOM
   * wheel stream. Trackpad scroll, momentum, physical notches and the
   * ctrl-key pinch all normalize into pixels and compose multiplicatively,
   * which keeps the response identical at every radius.
   */
  private readonly handleCanvasWheel = (event: WheelEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (this.garageCinematicActive) return;
    const pixels = normalizeWheelPixels(event);
    if (!pixels) return;
    if (this.navigationMode === "walk") {
      if (this.scene.activeCamera === this.avatar.camera) this.avatar.zoom(pixels);
      return;
    }
    if (this.navigationMode === "flight") {
      const distanceM = flightWheelDollyDistanceM(pixels);
      if (!distanceM) return;
      const forward = this.flightCamera.getForwardRay(1).direction;
      const next = integrateFlightDolly(
        this.flightCamera.position,
        { x: forward.x, y: forward.y, z: forward.z },
        distanceM,
      );
      this.flightCamera.position.set(next.x, next.y, next.z);
      return;
    }
    const gesture = wheelZoomGesture(event);
    const multiplier = orbitZoomMultiplier(pixels, gesture);
    const pending = this.orbitZoomActive
      ? this.orbitZoomTargetM
      : this.orbitCamera.radius;
    this.orbitZoomTargetM = clampOrbitRadius(pending * multiplier, this.orbitCamera.lowerRadiusLimit ?? undefined);
    this.orbitZoomActive =
      Math.abs(this.orbitZoomTargetM - this.orbitCamera.radius) >
      ORBIT_ZOOM.settleEpsilonM;
  };

  /** Framerate-independent exponential glide toward the zoom target. */
  private updateOrbitZoomGlide() {
    if (this.navigationMode !== "orbit") return;
    if (!this.orbitZoomActive) {
      // Follow native touch pinch and any external/programmatic camera move.
      this.orbitZoomTargetM = this.orbitCamera.radius;
      return;
    }
    const step = stepOrbitZoom(
      this.orbitCamera.radius,
      this.orbitZoomTargetM,
      this.engine.getDeltaTime(),
      this.orbitCamera.lowerRadiusLimit ?? undefined,
    );
    this.orbitCamera.radius = step.radiusM;
    this.orbitZoomActive = !step.settled;
  }

  private cancelOrbitZoomGlide() {
    this.orbitZoomActive = false;
    this.orbitZoomTargetM = this.orbitCamera.radius;
  }

  /** Fixed eye on the street with a pan that keeps the moving car in frame. */
  private configureGarageCinematicCamera(
    pose: GarageAnimationFrame["vehiclePose"],
  ) {
    const mobile = this.canvas.clientWidth < 600;
    this.garageCinematicCamera.position.set(
      xM(GARAGE_VEHICLE.route.queueMm.x) + (mobile ? 2.2 : 3.4),
      mobile ? 3.25 : 2.85,
      zM(GARAGE_VEHICLE.route.streetStartMm.y) + (mobile ? 11.2 : 7.2),
    );
    this.garageCinematicCamera.fov = mobile ? 0.72 : 0.58;
    this.garageCinematicCamera.setTarget(
      new Vector3(
        xM(pose.centerMm.x),
        garageVehicleSurfaceElevationM(pose.centerMm) + 0.82,
        zM(pose.centerMm.y),
      ),
    );
  }

  private ensureGarageCinematicAvatarClearance() {
    const pose = this.avatar.pose;
    const pointMm = {
      x: Math.round(pose.x * 1_000 + SCENE_CENTER_MM.x),
      y: Math.round(SCENE_CENTER_MM.y - pose.z * 1_000),
    };
    if (!garageCinematicRequiresSafePosition(pointMm)) {
      this.canvas.dataset.garageAvatarRelocated = "false";
      return;
    }
    const garage = INTERIOR_ROOMS.find(
      (room) => room.id === GARAGE_VEHICLE.roomId,
    );
    if (!garage) return;
    const standing = garage.standingPointMm;
    const look = walkLookTargetMm(garage);
    const yaw = Math.atan2(
      xM(look.x) - xM(standing.x),
      zM(look.y) - zM(standing.y),
    );
    this.avatar.place(xM(standing.x), zM(standing.y), yaw);
    this.flightHeading = { x: Math.sin(yaw), z: Math.cos(yaw) };
    this.applyWalkView();
    this.canvas.dataset.garageAvatarRelocated = "true";
  }

  private beginGarageCinematic() {
    if (
      this.garageCinematicActive ||
      this.navigationMode !== "walk" ||
      this.getWalkRoom()?.id !== GARAGE_VEHICLE.roomId
    ) {
      return false;
    }
    this.ensureGarageCinematicAvatarClearance();
    const active = this.scene.activeCamera;
    if (active !== this.avatar.camera && active !== this.flightCamera) {
      return false;
    }
    this.clearFlightInput();
    this.activePointers.clear();
    this.pointerGesture = null;
    active.detachControl();
    this.garageCinematicReturnCamera = active;
    this.garageCinematicActive = true;
    this.configureGarageCinematicCamera(
      garageAnimationFrame(
        garageActionForState(this.garageParkingState) ?? "park",
        0,
      ).vehiclePose,
    );
    this.scene.activeCamera = this.garageCinematicCamera;
    this.canvas.dataset.garageCameraView = "street";
    return true;
  }

  private endGarageCinematic(restoreControl = true) {
    if (!this.garageCinematicActive) return;
    const returnCamera = this.garageCinematicReturnCamera;
    this.garageCinematicActive = false;
    this.garageCinematicReturnCamera = null;
    this.garageCinematicCamera.detachControl();
    this.clearFlightInput();
    this.activePointers.clear();
    this.pointerGesture = null;
    this.canvas.dataset.garageCameraView = "garage";
    if (!restoreControl || !returnCamera) return;
    if (returnCamera === this.avatar.camera) {
      this.flightCamera.detachControl();
      this.avatar.setFirstPerson(false);
      this.scene.activeCamera = returnCamera;
      returnCamera.attachControl(this.canvas, true);
    } else {
      this.avatar.camera.detachControl();
      this.avatar.setFirstPerson(true);
      this.scene.activeCamera = returnCamera;
      returnCamera.attachControl(false);
    }
    this.canvas.focus({ preventScroll: true });
  }

  private applyGarageAnimationFrame(frame: GarageAnimationFrame) {
    const previousState = this.garageParkingState;
    const stateChanged = frame.state !== previousState;
    if (
      stateChanged &&
      (frame.state === "opening-to-park" ||
        frame.state === "opening-to-leave")
    ) {
      this.doors.setOpen(GARAGE_VEHICLE.garageDoorId, true);
    }
    if (
      stateChanged &&
      (frame.state === "closing-after-park" ||
        frame.state === "closing-after-leave")
    ) {
      this.doors.setOpen(GARAGE_VEHICLE.garageDoorId, false);
    }

    const root = this.garageVehicleRoot;
    if (root) {
      root.setEnabled(frame.vehicleVisible);
      if (frame.vehicleVisible) {
        const current = frame.vehiclePose;
        const previous = this.garageVehicleLastPose;
        if (previous) {
          const distanceM =
            Math.hypot(
              current.centerMm.x - previous.centerMm.x,
              current.centerMm.y - previous.centerMm.y,
            ) * MM_TO_M;
          const direction = current.motion === "reverse" ? -1 : 1;
          this.garageVehicleWheelAngle +=
            (distanceM / 0.345) * direction;
          if (distanceM > 0.005 && current.motion !== "still") {
            let headingDelta = current.headingRad - previous.headingRad;
            while (headingDelta > Math.PI) headingDelta -= Math.PI * 2;
            while (headingDelta < -Math.PI) headingDelta += Math.PI * 2;
            const wheelbaseM = GARAGE_VEHICLE.dimensionsMm.wheelbase * MM_TO_M;
            this.garageVehicleSteeringAngle = Math.max(
              -0.48,
              Math.min(
                0.48,
                Math.atan((wheelbaseM * headingDelta) / (distanceM * direction)),
              ),
            );
          }
        } else {
          this.garageVehicleSteeringAngle = 0;
        }
        root.position.set(
          xM(current.centerMm.x),
          garageVehicleSurfaceElevationM(current.centerMm) -
            GARAGE_VEHICLE.wheelGroundOffsetM,
          zM(current.centerMm.y),
        );
        root.rotation.y = current.headingRad;
        for (const steering of this.garageVehicleFrontSteering) {
          steering.rotation.y = this.garageVehicleSteeringAngle;
        }
        for (const wheel of this.garageVehicleWheelSpins) {
          wheel.rotation.z = this.garageVehicleWheelAngle;
        }
        this.avatar.invalidateDynamicCameraOccluders();
      }
    }
    if (this.garageVehicleBrakeMaterial) {
      const sequenceRunning = Boolean(this.garageVehicleAction) && !frame.complete;
      const intensity = !frame.vehicleVisible
        ? 0
        : sequenceRunning && frame.vehiclePose.motion === "still"
          ? 0.94
          : sequenceRunning
            ? 0.28
            : frame.state === "parked"
              ? 0.08
              : 0;
      this.garageVehicleBrakeMaterial.emissiveColor =
        Color3.FromHexString("#d3121c").scale(intensity);
    }
    if (this.garageVehicleHeadlightMaterial) {
      const intensity =
        frame.vehicleVisible && this.garageVehicleAction && !frame.complete
          ? 0.72
          : frame.state === "parked"
            ? 0.06
            : 0;
      this.garageVehicleHeadlightMaterial.emissiveColor =
        Color3.FromHexString("#bddfff").scale(intensity);
    }
    this.garageVehicleLastPose = frame.vehicleVisible
      ? frame.vehiclePose
      : null;
    this.garageParkingState = frame.state;
    this.garageDoorProgress = frame.doorProgress;
    this.canvas.dataset.garageParkingState = frame.state;
    this.canvas.dataset.garageVehicleVisible = frame.vehicleVisible
      ? "true"
      : "false";
    if (this.garageCinematicActive) {
      this.configureGarageCinematicCamera(frame.vehiclePose);
    }
  }

  /** Render-loop sequence; capped frame deltas prevent jumps after tab sleep. */
  private updateGarageParkingAnimation() {
    const action = this.garageVehicleAction;
    if (!action) {
      this.canvas.dataset.garageParkingState = this.garageParkingState;
      return;
    }
    this.garageVehicleElapsedMs += Math.min(
      50,
      Math.max(0, this.engine.getDeltaTime()),
    );
    const frame = garageAnimationFrame(action, this.garageVehicleElapsedMs);
    this.applyGarageAnimationFrame(frame);
    if (!frame.complete) return;

    const door = this.doors
      .debugState()
      .find(({ id }) => id === GARAGE_VEHICLE.garageDoorId);
    if (door && door.progress > 0.0001) {
      // If a person stood in the closing plane, preserve the safety stop and
      // retry only after the doorway becomes clear. Never restart an active
      // close animation on every frame.
      this.garageParkingState =
        action === "park" ? "closing-after-park" : "closing-after-leave";
      this.canvas.dataset.garageParkingState = this.garageParkingState;
      if (door.phase === "OPEN") {
        this.doors.setOpen(GARAGE_VEHICLE.garageDoorId, false);
      }
      return;
    }
    this.garageVehicleAction = null;
    this.endGarageCinematic();
  }

  /** The walker as the door controller sees it: feet position, eye height, gaze. */
  private currentDoorActorState(): DoorActorState {
    const pose = this.avatar.pose;
    const fallback = new Vector3(
      Math.sin(pose.yaw),
      0,
      Math.cos(pose.yaw),
    );
    const cameraForward = this.garageCinematicActive
      ? fallback
      : (this.scene.activeCamera?.getForwardRay(1).direction ?? fallback);
    const facingLength = Math.hypot(
      cameraForward.x,
      cameraForward.y,
      cameraForward.z,
    );
    return {
      position: { x: pose.x, y: this.avatar.eyePosition.y, z: pose.z },
      facing:
        facingLength > 1e-6
          ? {
              x: cameraForward.x / facingLength,
              y: cameraForward.y / facingLength,
              z: cameraForward.z / facingLength,
            }
          : { x: fallback.x, y: 0, z: fallback.z },
    };
  }

  /**
   * A moving leaf pushes the walker through the same ellipsoid collision as
   * walking. Returns the new actor state, or null when a wall or furniture
   * behind the walker absorbed the push and the door has to wait.
   */
  private displaceWalkerForDoor(displacement: {
    readonly x: number;
    readonly z: number;
  }): DoorActorState | null {
    if (this.navigationMode !== "walk" || this.garageCinematicActive) {
      return null;
    }
    const honoured = this.avatar.nudge(displacement.x, displacement.z);
    if (honoured < DOOR_INTERACTION.yieldMinimumProgress) return null;
    // Being moved by a door is expected contact, never a stuck walker.
    this.avatar.clearBlockedIndicator();
    if (this.scene.activeCamera === this.flightCamera) {
      this.flightCamera.position.copyFrom(this.avatar.eyePosition);
    }
    return this.currentDoorActorState();
  }

  /** Door transforms and collision matrices settle before walker movement. */
  private updateDoorMotion() {
    if (this.navigationMode === "walk") {
      this.doors.setActor(this.currentDoorActorState());
    } else {
      this.doors.setActor(null);
    }
    if (this.doors.update(this.engine.getDeltaTime())) {
      this.avatar.invalidateDynamicCameraOccluders();
    }
    const interaction = this.doors.getInteraction();
    this.canvas.dataset.doorCount = this.doors.count.toString();
    this.canvas.dataset.doorTarget = interaction?.id ?? "";
    this.canvas.dataset.doorPhase = interaction?.phase ?? "";
  }

  /** Lazily builds the reflection pass; pre-warmed on ultra so no first-use hitch. */
  private ensureSsrPipeline(): SSRRenderingPipeline | null {
    if (this.ssrPipeline || this.ssrUnavailable) return this.ssrPipeline;
    try {
      const ssr = new SSRRenderingPipeline(
        "interior-reflections",
        this.scene,
        [],
        true,
        this.postProcessTextureType,
      );
      if (!ssr.isSupported) {
        ssr.dispose();
        this.ssrUnavailable = true;
        return null;
      }
      const contract = INTERIOR_RENDER_QUALITY.screenSpaceReflections;
      ssr.strength = contract.strength;
      ssr.reflectionSpecularFalloffExponent =
        contract.reflectionSpecularFalloffExponent;
      ssr.thickness = contract.thicknessM;
      ssr.step = contract.step;
      ssr.maxSteps = contract.maxSteps;
      ssr.maxDistance = contract.maxDistanceM;
      ssr.roughnessFactor = contract.roughnessFactor;
      ssr.reflectivityThreshold = contract.reflectivityThreshold;
      ssr.blurDispersionStrength = contract.blurDispersionStrength;
      ssr.ssrDownsample = contract.ssrDownsample;
      ssr.blurDownsample = contract.blurDownsample;
      ssr.selfCollisionNumSkip = contract.selfCollisionNumSkip;
      ssr.enableSmoothReflections = true;
      ssr.useFresnel = true;
      ssr.attenuateScreenBorders = true;
      ssr.attenuateIntersectionDistance = true;
      ssr.attenuateIntersectionIterations = true;
      ssr.attenuateFacingCamera = true;
      ssr.attenuateBackfaceReflection = true;
      ssr.clipToFrustum = true;
      // The pass sits before ACES in the chain and therefore reads and writes
      // linear light; the photo pipeline performs the single gamma encode.
      ssr.inputTextureColorIsInGammaSpace = false;
      ssr.generateOutputInGammaSpace = false;
      ssr.samples = this.renderQuality.msaaSamples;
      this.ssrPipeline = ssr;
      return ssr;
    } catch {
      this.ssrUnavailable = true;
      return null;
    }
  }

  /**
   * Interior stack lifecycle: engages with hysteresis while the walker is
   * indoors, follows the active walking camera (chase or eyes), sheds cost
   * under sustained load and always leaves the photo pipeline last so
   * sharpen, bloom and ACES see the occluded, reflected linear image.
   */
  private syncInteriorPostFx() {
    const walking =
      this.navigationMode === "walk" && !this.garageCinematicActive;
    const activeCamera = this.scene.activeCamera;
    const walkCamera =
      walking &&
      (activeCamera === this.avatar.camera || activeCamera === this.flightCamera)
        ? activeCamera
        : null;
    const engaged =
      walkCamera !== null &&
      this.ssaoPipeline !== null &&
      shouldEngageInteriorPostFx({
        navigationMode: this.navigationMode,
        indoorBlend: this.avatar.cameraState.indoorBlend,
        wasEngaged: this.interiorPostFxEngaged,
      });
    if (engaged) {
      this.adaptivePostFx = stepAdaptivePostFx(
        this.adaptivePostFx,
        this.engine.getDeltaTime(),
      );
    }
    const plan = interiorPostFxPlan({
      engaged,
      tier: this.renderQuality.tier,
      shedLevel: this.adaptivePostFx.shedLevel,
    });
    const camera = engaged ? walkCamera : null;
    const applied = this.interiorPostFxPlanApplied;
    if (
      applied &&
      camera === this.interiorPostFxCamera &&
      applied.ambientOcclusion === plan.ambientOcclusion &&
      applied.ambientOcclusionSamples === plan.ambientOcclusionSamples &&
      applied.screenSpaceReflections === plan.screenSpaceReflections
    ) {
      this.interiorPostFxEngaged = engaged;
      return;
    }
    this.applyInteriorPostFx(plan, camera);
    this.interiorPostFxEngaged = engaged;
  }

  private applyInteriorPostFx(plan: InteriorPostFxPlan, camera: Camera | null) {
    const manager = this.scene.postProcessRenderPipelineManager;
    const previous = this.interiorPostFxPlanApplied;
    const previousCamera = this.interiorPostFxCamera;
    if (previousCamera) {
      if (this.ssaoPipeline && previous?.ambientOcclusion) {
        manager.detachCamerasFromRenderPipeline(this.ssaoPipeline.name, [
          previousCamera,
        ]);
      }
      if (this.ssrPipeline && previous?.screenSpaceReflections) {
        this.ssrPipeline.removeCamera(previousCamera);
      }
    }
    let attachedAny = false;
    if (camera && plan.ambientOcclusion && this.ssaoPipeline) {
      this.ssaoPipeline.samples = plan.ambientOcclusionSamples;
      manager.attachCamerasToRenderPipeline(
        this.ssaoPipeline.name,
        [camera],
        true,
      );
      attachedAny = true;
    }
    if (camera && plan.screenSpaceReflections) {
      const ssr = this.ensureSsrPipeline();
      if (ssr) {
        ssr.addCamera(camera);
        attachedAny = true;
      }
    }
    if (camera && attachedAny) {
      // Re-attaching moves the photo pipeline behind the screen-space passes.
      manager.detachCamerasFromRenderPipeline(this.postPipeline.name, [camera]);
      manager.attachCamerasToRenderPipeline(
        this.postPipeline.name,
        [camera],
        true,
      );
    }
    if (this.cascadedShadowGenerator) {
      this.cascadedShadowGenerator.shadowMaxZ = attachedAny
        ? INTERIOR_RENDER_QUALITY.walkShadowMaxZ
        : EXTERIOR_SHADOW_MAX_Z;
    }
    this.interiorPostFxCamera = attachedAny ? camera : null;
    this.interiorPostFxPlanApplied = plan;
    this.canvas.dataset.interiorPostFxShed = String(this.adaptivePostFx.shedLevel);
    this.canvas.dataset.interiorPostFxSsr = this.ssrUnavailable
      ? "unsupported"
      : this.ssrPipeline
        ? "ready"
        : "idle";
    this.canvas.dataset.interiorPostFx = attachedAny
      ? [
          plan.ambientOcclusion ? "ao" : null,
          plan.screenSpaceReflections ? "ssr" : null,
        ]
          .filter(Boolean)
          .join("+")
      : "";
  }

  private updateFlightMotion() {
    if (this.garageCinematicActive) return;
    if (this.navigationMode === "walk") {
      this.updateWalkMotion();
      return;
    }
    if (this.navigationMode !== "flight") return;
    const forward = this.flightCamera.getForwardRay(1).direction;
    const horizontalLength = Math.hypot(forward.x, forward.z);
    if (horizontalLength > 0.04) {
      this.flightHeading = {
        x: forward.x / horizontalLength,
        z: forward.z / horizontalLength,
      };
    }
    const commands = new Set<FlightCommand>([
      ...this.keyboardFlightCommands,
      ...this.manualFlightCommands,
    ]);
    const next = integrateFlightPosition({
      position: this.flightCamera.position,
      heading: this.flightHeading,
      commands,
      deltaMs: this.engine.getDeltaTime(),
      boost: [...this.flightModifierCodes].some((code) =>
        code.startsWith("Shift"),
      ),
      precision: [...this.flightModifierCodes].some((code) =>
        code.startsWith("Alt"),
      ),
    });
    this.flightCamera.position.set(next.x, next.y, next.z);
    this.flightCamera.rotation.x = Math.max(
      -Math.PI * 0.444,
      Math.min(Math.PI * 0.444, this.flightCamera.rotation.x),
    );
    this.flightCamera.rotation.z = 0;
  }

  private updateWalkMotion() {
    const avatar = this.avatar;
    if (avatar.inReadingChair) {
      this.canvas.dataset.walkView = this.walkView;
      return;
    }
    const deltaMs = this.engine.getDeltaTime();
    const turn = Number(this.manualWalkTurns.has("right") || this.keyboardWalkTurns.has("right"))
      - Number(this.manualWalkTurns.has("left") || this.keyboardWalkTurns.has("left"));
    const third = this.scene.activeCamera === avatar.camera;
    const currentForward = third
      ? {x:-Math.cos(avatar.camera.alpha),z:-Math.sin(avatar.camera.alpha)}
      : this.flightCamera.getForwardRay(1).direction;
    let yaw = Math.atan2(currentForward.x, currentForward.z);
    const travel = this.walkDestination.step(avatar.pose, deltaMs);
    if (turn) yaw = turnWalkHeading(yaw, turn, deltaMs);
    if (travel) yaw = easeWalkHeading(yaw, Math.atan2(travel.heading.x, travel.heading.z), deltaMs);
    if (turn || travel) {
      if (third) {
        avatar.noteCameraInput();
        avatar.camera.alpha = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
        avatar.camera.inertialAlphaOffset = 0;
      } else {
        const eye = avatar.eyePosition;
        const pitch = this.flightCamera.rotation.x;
        this.flightCamera.setTarget(eye.add(new Vector3(Math.sin(yaw), 0, Math.cos(yaw))));
        this.flightCamera.rotation.x = pitch;
        this.flightCamera.cameraRotation.setAll(0);
      }
    }
    const commands = new Set<FlightCommand>([
      ...this.keyboardFlightCommands,
      ...this.manualFlightCommands,
    ]);
    if (travel) commands.add("forward");
    const modifiers = {
      boost: [...this.flightModifierCodes].some((code) => code.startsWith("Shift")),
      precision: travel?.precision || [...this.flightModifierCodes].some((code) => code.startsWith("Alt")),
    };
    if (third) {
      avatar.update(deltaMs, commands, modifiers, travel?.heading);
    } else {
      // First person: the walker follows the eyes; mouse look stays on the
      // free camera, the body (and its collider) walks underneath it.
      const forward = this.flightCamera.getForwardRay(1).direction;
      const horizontalLength = Math.hypot(forward.x, forward.z);
      if (horizontalLength > 0.04) {
        this.flightHeading = {
          x: forward.x / horizontalLength,
          z: forward.z / horizontalLength,
        };
      }
      avatar.update(deltaMs, commands, modifiers, travel?.heading ?? this.flightHeading);
      this.flightCamera.position.copyFrom(avatar.eyePosition);
      this.flightCamera.rotation.x = Math.max(
        -Math.PI * 0.4,
        Math.min(Math.PI * 0.4, this.flightCamera.rotation.x),
      );
      this.flightCamera.rotation.z = 0;
    }
    const room = this.getWalkRoom();
    const roomId = room?.id ?? null;
    if (roomId !== this.walkRoomId) {
      this.walkRoomId = roomId;
      this.canvas.dataset.walkRoom = room?.number ?? "";
    }
    this.canvas.dataset.walkTravel = this.walkDestination.status;
    this.canvas.dataset.walkView = this.walkView;
  }

  /** Only the nearest visible surface is selectable; walls/doors/furniture occlude it. */
  private walkToScreenPoint() {
    const hit = this.scene.pick(this.scene.pointerX, this.scene.pointerY, mesh =>
      mesh.isEnabled() && !mesh.isDisposed() &&
      mesh.metadata?.walkCollisionOnly !== true && !mesh.isDescendantOf(this.avatar.root) &&
      (mesh.metadata?.walkSurface === true || mesh.checkCollisions || mesh.metadata?.cameraOccluder === true || (mesh.isVisible && mesh.visibility > 0)),
    );
    if (this.avatar.inReadingChair) return;
    const name = hit?.pickedMesh?.name ?? "";
    if (name.startsWith("OFFICE-CHAIR · ") || name.startsWith("OFFICE-FOOTSTOOL · ")) {
      this.toggleReadingChair();
      return;
    }
    const destination = resolveWalkFloor(this.scene, hit, this.avatar.pose.y);
    if (!destination) return;
    this.walkDestination.start(this.avatar.pose, destination);
    this.canvas.focus({preventScroll:true});
  }

  stopWalking() { this.walkDestination.cancel(); }
  stopWalkMotion() { this.clearFlightInput(); }
  getWalkTravelStatus() { return this.walkDestination.status; }

  setWalkTurn(turn: WalkTurn, active: boolean) {
    if (this.navigationMode !== "walk" || this.garageCinematicActive) return;
    if (active) { this.stopWalking(); this.manualWalkTurns.add(turn); }
    else this.manualWalkTurns.delete(turn);
  }

  nudgeWalkTurn(turn: WalkTurn) {
    this.setWalkTurn(turn, true);
    window.setTimeout(() => this.setWalkTurn(turn, false), 240);
  }

  private animateWaterSurface() {
    const deltaSeconds = Math.min(0.05, this.engine.getDeltaTime() / 1000);
    this.poolWaterNormal.uOffset =
      (this.poolWaterNormal.uOffset + deltaSeconds * 0.0065) % 1;
    this.poolWaterNormal.vOffset =
      (this.poolWaterNormal.vOffset - deltaSeconds * 0.0042 + 1) % 1;
  }

  private applyTexture(
    material: PBRMaterial,
    albedoName: string,
    uScale: number,
    vScale: number,
    normalName?: string,
    bumpLevel = 0.6,
  ) {
    const albedo = new Texture(
      `/assets/textures/${albedoName}.jpg`,
      this.scene,
      false,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
    );
    albedo.uScale = uScale;
    albedo.vScale = vScale;
    albedo.anisotropicFilteringLevel = this.renderQuality.anisotropy;
    material.albedoTexture = albedo;
    if (normalName) {
      const bump = new Texture(
        `/assets/textures/${normalName}.jpg`,
        this.scene,
        false,
        false,
        Texture.TRILINEAR_SAMPLINGMODE,
      );
      bump.uScale = uScale;
      bump.vScale = vScale;
      bump.level = bumpLevel;
      bump.gammaSpace = false;
      bump.anisotropicFilteringLevel = this.renderQuality.anisotropy;
      material.bumpTexture = bump;
      material.forceIrradianceInFragment = true;
    }
    return albedo;
  }

  /** Larch cladding whose 50 mm boards keep true scale on any element. */
  private larchFor(widthM: number, heightM: number, tag: string) {
    const key = `${tag}:${widthM.toFixed(2)}x${heightM.toFixed(2)}`;
    const existing = this.larchClones.get(key);
    if (existing) return existing;
    const clone = this.realisticMaterials.timber.clone(`real-larch-${key}`) as PBRMaterial;
    const baseAlbedo = this.realisticMaterials.timber.albedoTexture as Texture | null;
    const baseBump = this.realisticMaterials.timber.bumpTexture as Texture | null;
    if (baseAlbedo) {
      const albedo = baseAlbedo.clone() as Texture;
      albedo.uScale = Math.max(0.35, widthM);
      albedo.vScale = Math.max(0.5, heightM / 2.75);
      albedo.uOffset = (this.larchClones.size * 0.23) % 1;
      clone.albedoTexture = albedo;
      if (baseBump) {
        const bump = baseBump.clone() as Texture;
        bump.uScale = albedo.uScale;
        bump.vScale = albedo.vScale;
        bump.uOffset = albedo.uOffset;
        clone.bumpTexture = bump;
      }
    }
    this.larchClones.set(key, clone);
    return clone;
  }

  private configurePlantCardMaterial(material: PBRMaterial, url: string) {
    const texture = new Texture(
      url,
      this.scene,
      false,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
    );
    texture.hasAlpha = true;
    texture.anisotropicFilteringLevel = this.renderQuality.anisotropy;
    material.albedoTexture = texture;
    material.opacityTexture = null;
    material.useAlphaFromAlbedoTexture = true;
    material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
    material.alphaCutOff = 0.28;
    material.backFaceCulling = false;
    material.twoSidedLighting = true;
    material.unlit = false;
    material.needDepthPrePass = true;
    material.forceDepthWrite = true;
    material.environmentIntensity = 0.72;
    material.subSurface.isTranslucencyEnabled = true;
    material.subSurface.translucencyIntensity = 0.2;
    material.subSurface.useAlbedoToTintTranslucency = true;
  }

  private register(mesh: AbstractMesh, layer: LayerId, entityId?: string) {
    this.layerMeshes.get(layer)?.push(mesh);
    if (entityId) {
      mesh.metadata = { ...(mesh.metadata ?? {}), entityId };
      const registered = this.entityMeshes.get(entityId) ?? [];
      registered.push(mesh);
      this.entityMeshes.set(entityId, registered);
    }
    return mesh;
  }

  private appearance(
    mesh: AbstractMesh,
    technical: Material,
    realistic: Material,
  ) {
    mesh.material = technical;
    this.appearances.set(mesh, { technical, realistic });
    return mesh;
  }

  private realisticOnly(mesh: AbstractMesh) {
    this.realisticOnlyMeshes.push(mesh);
    return mesh;
  }

  private technicalOverlay(mesh: AbstractMesh) {
    this.technicalOverlayMeshes.push(mesh);
    return mesh;
  }

  private castShadow(mesh: AbstractMesh) {
    this.shadowGenerator.addShadowCaster(mesh);
    return mesh;
  }

  private buildThinBoxes(
    name: string,
    instances: readonly PlanBoxInstance[],
    technical: Material,
    realistic: Material,
    layer: LayerId,
    entityId?: string,
    castsShadow = true,
  ) {
    if (instances.length === 0) return null;
    const mesh = CreateBox(name, { size: 1 }, this.scene);
    const matrices = new Float32Array(instances.length * 16);
    for (const [index, instance] of instances.entries()) {
      const matrix = Matrix.Compose(
        new Vector3(
          instance.widthMm * MM_TO_M,
          instance.heightMm * MM_TO_M,
          instance.depthMm * MM_TO_M,
        ),
        Quaternion.RotationYawPitchRoll(instance.yawRad, 0, 0),
        new Vector3(
          xM(instance.centerMm.x),
          (instance.baseElevationMm + instance.heightMm / 2) * MM_TO_M,
          zM(instance.centerMm.y),
        ),
      );
      matrix.copyToArray(matrices, index * 16);
    }
    mesh.thinInstanceSetBuffer("matrix", matrices, 16, true);
    mesh.thinInstanceRefreshBoundingInfo(true);
    mesh.thinInstanceEnablePicking = true;
    mesh.receiveShadows = true;
    this.appearance(mesh, technical, realistic);
    if (castsShadow) this.castShadow(mesh);
    return this.register(mesh, layer, entityId);
  }

  private buildThinEllipsoids(
    name: string,
    instances: readonly PlanBoxInstance[],
    technical: Material,
    realistic: Material,
    layer: LayerId,
    entityId: string,
  ) {
    if (instances.length === 0) return null;
    const mesh = CreateSphere(
      name,
      { diameter: 1, segments: 10 },
      this.scene,
    );
    const matrices = new Float32Array(instances.length * 16);
    for (const [index, instance] of instances.entries()) {
      const matrix = Matrix.Compose(
        new Vector3(
          instance.widthMm * MM_TO_M,
          instance.heightMm * MM_TO_M,
          instance.depthMm * MM_TO_M,
        ),
        Quaternion.RotationYawPitchRoll(instance.yawRad, 0, 0),
        new Vector3(
          xM(instance.centerMm.x),
          (instance.baseElevationMm + instance.heightMm / 2) * MM_TO_M,
          zM(instance.centerMm.y),
        ),
      );
      matrix.copyToArray(matrices, index * 16);
    }
    mesh.thinInstanceSetBuffer("matrix", matrices, 16, true);
    mesh.thinInstanceRefreshBoundingInfo(true);
    mesh.thinInstanceEnablePicking = true;
    mesh.receiveShadows = true;
    this.appearance(mesh, technical, realistic);
    this.castShadow(mesh);
    return this.register(mesh, layer, entityId);
  }

  private buildTerrainAndGrid() {
    const subjectParcel = CADASTRAL_PARCELS.find((parcel) => parcel.isSubject);
    const terrain = createFlatPolygonWithHoles(
      this.scene,
      "Terén · DMR 5G kontext",
      [
        { x: SCENE_CENTER_MM.x - 120_000, y: SCENE_CENTER_MM.y - 100_000 },
        { x: SCENE_CENTER_MM.x + 120_000, y: SCENE_CENTER_MM.y - 100_000 },
        { x: SCENE_CENTER_MM.x + 120_000, y: SCENE_CENTER_MM.y + 100_000 },
        { x: SCENE_CENTER_MM.x - 120_000, y: SCENE_CENTER_MM.y + 100_000 },
        { x: SCENE_CENTER_MM.x - 120_000, y: SCENE_CENTER_MM.y - 100_000 },
      ],
      subjectParcel
        ? [subjectParcel.sjtskRingMm.map(sjtskToLocalMm)]
        : [],
      EXTERIOR_RENDER_STABILITY.contextTerrainElevationM,
    );
    this.appearance(
      terrain,
      this.materials.terrain,
      this.realisticMaterials.terrain,
    );
    terrain.receiveShadows = true;
    terrain.isPickable = false;
    markWalkSurface(terrain, "terrain", "terrain-context");

    const minor = Color3.FromHexString("#313a37");
    const major = Color3.FromHexString("#55605c");
    // The original house-only grid stopped before 6012/28 and the opposite
    // row. Extend the technical drafting field to match the parcel overview.
    for (let coordinate = -70; coordinate <= 85; coordinate += 1) {
      const color = coordinate % 5 === 0 ? major : minor;
      const alpha = coordinate % 5 === 0 ? 0.42 : 0.14;
      const xLine = CreateLines(
        `grid-x-${coordinate}`,
        {
          points: [
            new Vector3(coordinate - CENTER_X_M, -0.112, -75),
            new Vector3(coordinate - CENTER_X_M, -0.112, 85),
          ],
        },
        this.scene,
      );
      xLine.color = color;
      xLine.alpha = alpha;
      xLine.isPickable = false;
      this.technicalOverlay(xLine);
      const zLine = CreateLines(
        `grid-z-${coordinate}`,
        {
          points: [
            new Vector3(-90, -0.111, zM(coordinate * 1000)),
            new Vector3(85, -0.111, zM(coordinate * 1000)),
          ],
        },
        this.scene,
      );
      zLine.color = color;
      zLine.alpha = alpha;
      zLine.isPickable = false;
      this.technicalOverlay(zLine);
    }
  }

  private buildCadastre() {
    for (const parcel of CADASTRAL_PARCELS) {
      const localRing = parcel.sjtskRingMm.map(sjtskToLocalMm);
      if (parcel.isSubject) {
        const fill = createFlatPolygonWithHoles(
          this.scene,
          "Parcela 6012/26 · 753 m²",
          localRing,
          this.archiveRoof ? ARCHIVED_PARCEL_LAWN_INTERIOR_CUTOUTS_MM : PARCEL_LAWN_INTERIOR_CUTOUTS_MM,
          EXTERIOR_RENDER_STABILITY.parcelGrassElevationM,
        );
        this.appearance(
          fill,
          this.materials.parcel,
          this.realisticMaterials.grass,
        );
        fill.receiveShadows = true;
        markWalkSurface(fill, "exterior", "parcel-6012-26");
        this.register(fill, "cadastre");
      }

      if (parcel.orientationRole) {
        const subject = parcel.isSubject;
        this.buildThinBoxes(
          `Pozemné katastrálne čiary ${parcel.parcelNumber}`,
          localRing.slice(1).map((end, index) =>
            segmentBox(
              localRing[index],
              end,
              subject ? 120 : 72,
              subject ? 22 : 14,
              -24,
            ),
          ),
          subject
            ? this.materials.parcelBoundarySubject
            : this.materials.parcelBoundary,
          subject
            ? this.realisticMaterials.parcelBoundarySubject
            : this.realisticMaterials.parcelBoundary,
          "cadastre",
          subject ? parcel.id : undefined,
          false,
        );
      }

      const outline = CreateLines(
        `Katastrálna hranica ${parcel.nationalReference}`,
        { points: localRing.map((point) => point3(point, -0.006)) },
        this.scene,
      );
      outline.color = Color3.FromHexString(
        parcel.isSubject
          ? "#ff5d42"
          : parcel.orientationRole
            ? "#f1eadb"
            : "#715443",
      );
      outline.alpha = parcel.isSubject
        ? 1
        : parcel.orientationRole
          ? 0.84
          : 0.46;
      outline.isPickable = parcel.isSubject;
      if (!parcel.orientationRole) this.technicalOverlay(outline);
      this.register(outline, "cadastre", parcel.isSubject ? parcel.id : undefined);

      if (parcel.labelPointSjtskMm && !parcel.isSubject) {
        const anchor = sjtskToLocalMm(parcel.labelPointSjtskMm);
        const label = CreateGround(
          `Orientačný popis parcely ${parcel.parcelNumber}`,
          {
            width: 3.7,
            height: 1.18,
            subdivisions: 1,
          },
          this.scene,
        );
        label.position.set(xM(anchor.x), 0.012, zM(anchor.y));
        label.rotation.y = longestParcelAxisYaw(localRing);
        label.isPickable = false;
        label.receiveShadows = false;
        label.renderingGroupId = PARCEL_LABEL_RENDERING_GROUP_ID;
        label.material = parcelLabelMaterial(
          this.scene,
          parcel,
          this.renderQuality.anisotropy,
        );
        this.parcelLabelMeshes.push(label);
        this.register(label, "cadastre");
      }
    }
  }

  private buildStreetAndSite() {
    const ROAD_CONTEXT = this.archiveRoof ? ARCHIVED_ROAD_CONTEXT : ACTIVE_ROAD_CONTEXT;
    const sideEntry = this.archiveRoof ? ARCHIVED_SIDE_ENTRY_APPROACH : SIDE_ENTRY_APPROACH;
    const sideVergeElevationM = -0.02;
    const paverRepeatMm =
      ROAD_CONTEXT.surfaceFinish.visualModuleMm.length * 8;
    const frontShoulderElevationForPoint = (point: Point2Mm) =>
      -0.02 -
      ((point.y - ROAD_CONTEXT.frontAsphaltEdgeYmm) /
        Math.abs(ROAD_CONTEXT.frontAsphaltEdgeYmm)) *
        0.015;
    for (const [index, ring] of ROAD_CONTEXT.frontReserveSurfacePolygonsMm.entries()) {
      const roadReserve = createGradedPolygon(
        this.scene,
        `Cestná rezerva 6012/1 · hlinená krajnica ${index + 1} s otvormi pre vstupy`,
        ring,
        frontShoulderElevationForPoint,
      );
      this.appearance(
        roadReserve,
        this.materials.road,
        this.realisticMaterials.roadReserve,
      );
      roadReserve.receiveShadows = true;
      markWalkSurface(
        roadReserve,
        "exterior",
        `front-road-reserve-${index + 1}`,
      );
      this.register(roadReserve, "street", ROAD_CONTEXT.id);
    }

    const frontage = createFlatPolygon(
      this.scene,
      "Miestna komunikácia 6012/1 · čelná vozovka po hranu odvodenú z C3",
      ROAD_CONTEXT.frontagePolygonMm,
      EXTERIOR_RENDER_STABILITY.roadContextSurfaceElevationM,
      paverRepeatMm,
    );
    this.appearance(frontage, this.materials.road, this.realisticMaterials.road);
    frontage.receiveShadows = true;
    markWalkSurface(frontage, "exterior", "front-road");
    this.register(frontage, "street", ROAD_CONTEXT.id);

    const corner = createFlatPolygon(
      this.scene,
      "Miestna komunikácia 6012/1 · rohová vetva v katastrálnom koridore",
      ROAD_CONTEXT.cornerCarriagewayPolygonMm,
      EXTERIOR_RENDER_STABILITY.roadContextSurfaceElevationM,
      paverRepeatMm,
    );
    this.appearance(corner, this.materials.road, this.realisticMaterials.road);
    corner.receiveShadows = true;
    markWalkSurface(corner, "exterior", "corner-road");
    this.register(corner, "street", ROAD_CONTEXT.id);

    for (const [index, ring] of ROAD_CONTEXT.cornerReserveSurfacePolygonsMm.entries()) {
      const sideReserve = createFlatPolygon(
        this.scene,
        `Bočná cestná rezerva 6012/1 · hlinená krajnica ${index + 1} s otvorom EAST-03`,
        ring,
        sideVergeElevationM,
      );
      this.appearance(
        sideReserve,
        this.materials.road,
        this.realisticMaterials.roadReserve,
      );
      sideReserve.receiveShadows = true;
      markWalkSurface(
        sideReserve,
        "exterior",
        `side-road-reserve-${index + 1}`,
      );
      this.register(sideReserve, "street", ROAD_CONTEXT.id);
    }

    for (const [index, cluster] of ROAD_CONTEXT.visualReference.vergeClustersMm.entries()) {
      this.buildPlantCard(
        `Riedka náletová vegetácia krajnice ${index + 1} · fotografia stavebníka`,
        cluster.x,
        cluster.y,
        0.46 * cluster.scale,
        0.68 * cluster.scale,
        this.realisticMaterials.plantGrass,
        index * 0.73,
      );
    }

    for (const [index, pole] of ROAD_CONTEXT.streetLighting.polesMm.entries()) {
      const lighting = ROAD_CONTEXT.streetLighting;
      const poleHeightM = lighting.poleHeightMm * MM_TO_M;
      const poleMesh = CreateCylinder(
        `Stožiar verejného osvetlenia ${index + 1} · fotografia stavebníka`,
        {
          height: poleHeightM,
          diameter: lighting.poleDiameterMm * MM_TO_M,
          tessellation: 24,
        },
        this.scene,
      );
      poleMesh.position.set(
        xM(pole.x),
        -0.11 + poleHeightM / 2,
        zM(pole.y),
      );
      poleMesh.isPickable = false;
      this.appearance(
        poleMesh,
        this.materials.paving,
        this.realisticMaterials.fenceTrack,
      );
      this.castShadow(poleMesh);
      this.register(poleMesh, "street", ROAD_CONTEXT.id);

      const arm = boxAtPlan(
        this.scene,
        `Rameno verejného osvetlenia ${index + 1}`,
        { x: pole.x, y: pole.y + lighting.armLengthMm / 2 },
        lighting.poleDiameterMm,
        lighting.armLengthMm,
        0.075,
        -0.11 + poleHeightM - 0.04,
      );
      arm.isPickable = false;
      this.appearance(
        arm,
        this.materials.paving,
        this.realisticMaterials.fenceTrack,
      );
      this.castShadow(arm);
      this.register(arm, "street", ROAD_CONTEXT.id);

      const luminaire = boxAtPlan(
        this.scene,
        `LED hlavica verejného osvetlenia ${index + 1}`,
        {
          x: pole.x,
          y:
            pole.y +
            lighting.armLengthMm +
            lighting.luminaireLengthMm / 2 -
            90,
        },
        165,
        lighting.luminaireLengthMm,
        0.085,
        -0.11 + poleHeightM - 0.065,
      );
      luminaire.rotation.x = -0.035;
      luminaire.isPickable = false;
      this.appearance(
        luminaire,
        this.materials.fence,
        this.realisticMaterials.fenceMetal,
      );
      this.castShadow(luminaire);
      this.register(luminaire, "street", ROAD_CONTEXT.id);
    }

    const frontOpenings = [
      { id: "GARAGE-DOOR", x0: 6_490, x1: 10_690 },
      { id: "FRONT-ENTRY", x0: 21_415, x1: 22_915 },
    ] as const;
    const curbTransitionLengthMm = 500;
    const frontCurbSegments = [
      {
        x0: ROAD_CONTEXT.frontParcelEdgeMm[0].x,
        x1: frontOpenings[0].x0 - curbTransitionLengthMm,
      },
      {
        x0: frontOpenings[0].x1 + curbTransitionLengthMm,
        x1: frontOpenings[1].x0 - curbTransitionLengthMm,
      },
      {
        x0: frontOpenings[1].x1 + curbTransitionLengthMm,
        x1: ROAD_CONTEXT.frontParcelEdgeMm.at(-1)!.x,
      },
    ];
    this.buildThinBoxes(
      "Obrubník pri čelnej vozovke · prerušený pre garáž a hlavný vstup",
      frontCurbSegments.map(({ x0, x1 }) =>
        segmentBox(
          { x: x0, y: ROAD_CONTEXT.frontAsphaltEdgeYmm },
          { x: x1, y: ROAD_CONTEXT.frontAsphaltEdgeYmm },
          120,
          100,
          -115,
        ),
      ),
      this.materials.paving,
      this.realisticMaterials.concrete,
      "street",
      ROAD_CONTEXT.id,
      false,
    );
    const frontTransitionCurbs = frontOpenings.flatMap(({ x0, x1 }) => [
      ...Array.from({ length: 5 }, (_, index) => {
        const startX = x0 - curbTransitionLengthMm + index * 100;
        return segmentBox(
          { x: startX, y: ROAD_CONTEXT.frontAsphaltEdgeYmm },
          { x: startX + 100, y: ROAD_CONTEXT.frontAsphaltEdgeYmm },
          150,
          100 - (index + 0.5) * 19,
          -115,
        );
      }),
      ...Array.from({ length: 5 }, (_, index) => {
        const startX = x1 + index * 100;
        return segmentBox(
          { x: startX, y: ROAD_CONTEXT.frontAsphaltEdgeYmm },
          { x: startX + 100, y: ROAD_CONTEXT.frontAsphaltEdgeYmm },
          150,
          5 + (index + 0.5) * 19,
          -115,
        );
      }),
    ]);
    this.buildThinBoxes(
      "Päťstupňové nábehové obrubníky pri čelných vstupoch",
      frontTransitionCurbs,
      this.materials.paving,
      this.realisticMaterials.concrete,
      "street",
      ROAD_CONTEXT.id,
      false,
    );
    this.buildThinBoxes(
      "Znížené obrubníky · vjazd do garáže a chodník k dverám",
      frontOpenings.map(({ x0, x1 }) =>
        segmentBox(
          { x: x0, y: ROAD_CONTEXT.frontAsphaltEdgeYmm },
          { x: x1, y: ROAD_CONTEXT.frontAsphaltEdgeYmm },
          180,
          5,
          -115,
        ),
      ),
      this.materials.paving,
      this.realisticMaterials.concrete,
      "street",
      ROAD_CONTEXT.id,
      false,
    );

    const { transitionStart: sideTransitionStart, gateStart: sideGateStart,
      gateEnd: sideGateEnd, transitionEnd: sideTransitionEnd } = ROAD_CONTEXT.sideCurbAccessMm;
    const innerCornerRuns = [
      [...ROAD_CONTEXT.cornerAsphaltEdgeMm.slice(0, 6), sideTransitionStart],
      [sideTransitionEnd, ROAD_CONTEXT.cornerAsphaltEdgeMm.at(-1)!],
    ];
    const innerCornerCurbs = innerCornerRuns.flatMap((run) =>
      run
        .slice(1)
        .map((end, index) => segmentBox(run[index], end, 120, 99, -114)),
    );
    this.buildThinBoxes(
      "Obrubník rohovej vetvy · prerušený pri bočnej bránke",
      innerCornerCurbs,
      this.materials.paving,
      this.realisticMaterials.concrete,
      "street",
      ROAD_CONTEXT.id,
      false,
    );
    const sideTransitionCurbs = [
      ...Array.from({ length: 5 }, (_, index) =>
        segmentBox(
          pointAlongSegment(sideTransitionStart, sideGateStart, index * 100),
          pointAlongSegment(
            sideTransitionStart,
            sideGateStart,
            (index + 1) * 100,
          ),
          150,
          99 - (index + 0.5) * 19,
          -114,
        ),
      ),
      ...Array.from({ length: 5 }, (_, index) =>
        segmentBox(
          pointAlongSegment(sideGateEnd, sideTransitionEnd, index * 100),
          pointAlongSegment(
            sideGateEnd,
            sideTransitionEnd,
            (index + 1) * 100,
          ),
          150,
          4 + (index + 0.5) * 19,
          -114,
        ),
      ),
    ];
    this.buildThinBoxes(
      "Päťstupňové nábehové obrubníky pri EAST-03",
      sideTransitionCurbs,
      this.materials.paving,
      this.realisticMaterials.concrete,
      "street",
      ROAD_CONTEXT.id,
      false,
    );
    this.buildThinBoxes(
      "Znížený obrubník pri bočnom vstupe EAST-03",
      [segmentBox(sideGateStart, sideGateEnd, 180, 4, -114)],
      this.materials.paving,
      this.realisticMaterials.concrete,
      "street",
      ROAD_CONTEXT.id,
      false,
    );

    const outerCadastralEdges = [
      ROAD_CONTEXT.frontOppositeParcelEdgeMm,
      ROAD_CONTEXT.cornerPolygonMm.slice(7, 15),
    ];
    for (const [index, edge] of outerCadastralEdges.entries()) {
      const boundary = CreateLines(
        `Vonkajšia hranica cestnej parcely 6012/1 podľa KN ${index + 1} · nie fyzický obrubník`,
        { points: edge.map((point) => point3(point, -0.11)) },
        this.scene,
      );
      boundary.color = Color3.FromHexString("#8f7f71");
      boundary.alpha = 0.62;
      boundary.isPickable = false;
      this.technicalOverlay(boundary);
      this.register(boundary, "street", ROAD_CONTEXT.id);
    }

    const deck = createFlatPolygon(
      this.scene,
      "Navrhnutá drevená terasa · 53 m² · staršia C3 revízia",
      SITE_SURFACES.timberTerrace.polygonMm,
      0.035,
    );
    this.appearance(deck, this.materials.timber, this.realisticMaterials.timber);
    deck.receiveShadows = true;
    this.technicalOverlay(deck);
    this.register(deck, "street", SITE_SURFACES.timberTerrace.id);

    for (const surface of [
      SITE_SURFACES.driveway,
      SITE_SURFACES.entry,
      sideEntry,
    ]) {
      const isStreetRamp =
        surface.id === SITE_SURFACES.driveway.id ||
        surface.id === SITE_SURFACES.entry.id;
      const isSideStreetRamp =
        surface.id === sideEntry.id;
      const yValues = surface.polygonMm.map((point) => point.y);
      const xValues = surface.polygonMm.map((point) => point.x);
      const minY = Math.min(...yValues);
      const maxY = Math.max(...yValues);
      const minX = Math.min(...xValues);
      const maxX = Math.max(...xValues);
      const elevationForPoint = (point: Point2Mm) =>
        isSideStreetRamp
          ? -0.11 +
            ((maxX - point.x) / Math.max(1, maxX - minX)) * 0.095
          : point.y <= 0
            ? -0.11 +
              ((point.y - minY) / Math.max(1, -minY)) * 0.08
            : -0.03 + (point.y / Math.max(1, maxY)) * 0.015;
      const paving = isStreetRamp || isSideStreetRamp
        ? createGradedPolygon(
            this.scene,
            `Spádované samostatné napojenie ${surface.accessOpeningId} · ${surface.areaM2} m²`,
            surface.polygonMm,
            elevationForPoint,
          )
        : createFlatPolygon(
            this.scene,
            `Navrhnutá betónová dlažba · ${surface.areaM2} m²`,
            surface.polygonMm,
            0.025,
          );
      this.appearance(
        paving,
        this.materials.paving,
        surface.id === SITE_SURFACES.driveway.id
          ? this.realisticMaterials.paving
          : this.realisticMaterials.pavingEntry,
      );
      paving.receiveShadows = true;
      markWalkSurface(paving, "exterior", `site-surface-${surface.id}`);
      this.register(paving, "street", surface.id);

      if (isStreetRamp || isSideStreetRamp) {
        const edgeRestraint = createGradedPolygonEdgeSkirt(
          this.scene,
          `Bočné výškové uzavretie napojenia ${surface.accessOpeningId}`,
          surface.polygonMm,
          elevationForPoint,
          -0.12,
          isStreetRamp ? {
            minYmm: ROAD_CONTEXT.frontAsphaltEdgeYmm,
            maxYmm: 0,
            elevationForPoint: frontShoulderElevationForPoint,
            transitionCurbs: frontTransitionCurbs,
          } : undefined,
          isSideStreetRamp&&!this.archiveRoof ? {
            boundary:sideEntry.privatePolygonMm.filter(point=>point.x>HOUSE.facades.east.faceXmm),
            elevationM:sideVergeElevationM,
          } : undefined,
        );
        this.appearance(
          edgeRestraint,
          this.materials.paving,
          this.realisticMaterials.concrete,
        );
        edgeRestraint.receiveShadows = true;
        this.register(edgeRestraint, "street", surface.id);
      }
    }
  }

  private buildFence() {
    const SITE_FENCE = this.archiveRoof ? ARCHIVED_SITE_FENCE : ACTIVE_SITE_FENCE;
    const style = SITE_FENCE.visualProposal;
    const fenceGradeMm = GROUND_Y / MM_TO_M;
    const fixedSlatBottomMm = Math.max(
      style.curbHeightMm + 50,
      style.groundClearanceMm,
    );
    const fixedSlatHeightMm = style.proposedHeightMm - fixedSlatBottomMm;
    const gateSlatBottomMm = style.groundClearanceMm;
    const gateSlatHeightMm = style.proposedHeightMm - gateSlatBottomMm;
    const fixedSlats: PlanBoxInstance[] = [];
    const fixedSolidPanels: PlanBoxInstance[] = [];
    const fixedRails: PlanBoxInstance[] = [];
    const fixedCaps: PlanBoxInstance[] = [];
    const fixedCurbs: PlanBoxInstance[] = [];
    const fixedPosts = new Map<string, PlanBoxInstance>();
    const unsupportedEndpointKeys = new Set(
      [
        SITE_FENCE.vehicleGate.startMm,
        SITE_FENCE.vehicleGate.endMm,
        SITE_FENCE.sidePedestrianGate.physicalStartMm,
        SITE_FENCE.sidePedestrianGate.physicalEndMm,
        SITE_FENCE.houseClosure.startMm,
        SITE_FENCE.houseClosure.endMm,
      ].map(({ x, y }) => `${Math.round(x)}:${Math.round(y)}`),
    );

    for (const run of SITE_FENCE.physicalFixedRuns) {
      for (let index = 1; index < run.pointsMm.length; index += 1) {
        const start = run.pointsMm[index - 1];
        const end = run.pointsMm[index];
        const lengthMm = Math.hypot(end.x - start.x, end.y - start.y);
        const yawRad = sceneYawForPlanSegment(start, end);
        // Invisible collider so the walker cannot pass the fence or hedge.
        const fenceCollider = CreateBox(
          `${run.id} · kolízny pás ${index}`,
          {
            width: lengthMm * MM_TO_M,
            depth: run.treatment === "LIVING_HEDGE" ? 0.6 : 0.12,
            height: 1.6,
          },
          this.scene,
        );
        fenceCollider.position.set(
          xM((start.x + end.x) / 2),
          0.8,
          zM((start.y + end.y) / 2),
        );
        fenceCollider.rotation.y = yawRad;
        fenceCollider.isVisible = false;
        fenceCollider.isPickable = false;
        fenceCollider.checkCollisions = true;
        if (run.treatment === "LIVING_HEDGE") continue;
        if (run.treatment === "SLATTED_ALUMINIUM") {
          fixedSlats.push(
            ...slatInstancesForSegment(
              start,
              end,
              style.slatWidthMm,
              style.slatDepthMm,
              style.slatPitchMm,
              fixedSlatHeightMm,
              fenceGradeMm + fixedSlatBottomMm,
            ),
          );
          for (const railBaseElevationMm of [420, 1320]) {
            fixedRails.push(
              segmentBox(
                start,
                end,
                style.railDepthMm,
                style.railWidthMm,
                fenceGradeMm + railBaseElevationMm,
              ),
            );
          }
        } else {
          const panelCount = Math.max(
            1,
            Math.ceil(lengthMm / style.maximumPostSpacingMm),
          );
          const panelSpanMm = lengthMm / panelCount;
          for (let panel = 0; panel < panelCount; panel += 1) {
            const panelStart = pointAlongSegment(
              start,
              end,
              panel === 0 && run.id.endsWith("FRONT-RIGHT") ? 0 : panel * panelSpanMm + style.solidPanelJointMm / 2,
            );
            const panelEnd = pointAlongSegment(
              start,
              end,
              (panel + 1) * panelSpanMm - style.solidPanelJointMm / 2,
            );
            fixedSolidPanels.push(
              segmentBox(
                panelStart,
                panelEnd,
                style.solidPanelDepthMm,
                style.proposedHeightMm - style.curbHeightMm,
                fenceGradeMm + style.curbHeightMm,
              ),
            );
          }
          fixedCaps.push(
            segmentBox(
              start,
              end,
              style.solidPanelDepthMm + 24,
              28,
              fenceGradeMm + style.proposedHeightMm - 14,
            ),
          );
        }
        fixedCurbs.push(
          segmentBox(
            start,
            end,
            style.curbDepthMm,
            style.curbHeightMm + 20,
            fenceGradeMm - 20,
          ),
        );

        const bayCount = Math.max(
          1,
          Math.ceil(lengthMm / style.maximumPostSpacingMm),
        );
        for (let bay = 0; bay <= bayCount; bay += 1) {
          const centerMm = pointAlongSegment(
            start,
            end,
            (lengthMm * bay) / bayCount,
          );
          const key = `${Math.round(centerMm.x)}:${Math.round(centerMm.y)}`;
          if (unsupportedEndpointKeys.has(key) || fixedPosts.has(key)) continue;
          fixedPosts.set(key, {
            centerMm,
            widthMm: style.postSizeMm,
            depthMm: style.postSizeMm,
            heightMm: style.proposedHeightMm + 50,
            baseElevationMm: fenceGradeMm - 50,
            yawRad,
          });
        }
      }
    }

    this.buildThinBoxes(
      "Plot · zvislé hliníkové lamely RAL 7016",
      fixedSlats,
      this.materials.fence,
      this.realisticMaterials.fenceMetal,
      "building",
      SITE_FENCE.id,
    );
    this.buildThinBoxes(
      "Bočný plot · plné veľkoformátové polia RAL 7016",
      fixedSolidPanels,
      this.materials.fence,
      this.realisticMaterials.fenceMetal,
      "building",
      SITE_FENCE.id,
    );
    this.buildThinBoxes(
      "Plot · skryté nosné priečniky",
      fixedRails,
      this.materials.fence,
      this.realisticMaterials.fenceMetal,
      "building",
      SITE_FENCE.id,
    );
    this.buildThinBoxes(
      "Bočný plot · presné horné krytky",
      fixedCaps,
      this.materials.fence,
      this.realisticMaterials.fenceMetal,
      "building",
      SITE_FENCE.id,
    );
    this.buildThinBoxes(
      "Plot · subtílne stĺpiky",
      [...fixedPosts.values()],
      this.materials.fence,
      this.realisticMaterials.fenceMetal,
      "building",
      SITE_FENCE.id,
    );
    this.buildThinBoxes(
      "Plot · nízky pohľadový sokel",
      fixedCurbs,
      this.materials.paving,
      this.realisticMaterials.concrete,
      "building",
      SITE_FENCE.id,
      false,
    );

    const hedgeVariants: PlanBoxInstance[][] = [[], [], []];
    const hedgeCores: PlanBoxInstance[] = [];
    const hedgeBeds: PlanBoxInstance[] = [];
    for (const run of SITE_FENCE.physicalFixedRuns) {
      if (run.treatment !== "LIVING_HEDGE") continue;
      for (let index = 1; index < run.pointsMm.length; index += 1) {
        const start = run.pointsMm[index - 1];
        const end = run.pointsMm[index];
        const lengthMm = Math.hypot(end.x - start.x, end.y - start.y);
        const yawRad = sceneYawForPlanSegment(start, end);
        const hedgeCenter = inwardOffsetForSegment(
          start,
          end,
          style.rearHedgeCenterlineOffsetMm,
        );
        hedgeCores.push(
          segmentBox(
            translatedPoint(start, hedgeCenter),
            translatedPoint(end, hedgeCenter),
            style.rearHedgeDepthMm * 0.68,
            style.rearHedgeHeightMm * 0.86,
            fenceGradeMm - 45,
          ),
        );
        hedgeBeds.push(
          segmentBox(
            translatedPoint(start, hedgeCenter),
            translatedPoint(end, hedgeCenter),
            style.rearHedgeDepthMm + 240,
            55,
            fenceGradeMm - 22,
          ),
        );
        const rowOffsetsMm = [
          style.rearHedgeCenterlineOffsetMm - style.rearHedgeDepthMm / 4,
          style.rearHedgeCenterlineOffsetMm,
          style.rearHedgeCenterlineOffsetMm + style.rearHedgeDepthMm / 4,
        ];
        for (const [row, inwardMm] of rowOffsetsMm.entries()) {
          const inward = inwardOffsetForSegment(start, end, inwardMm);
          const rowStartMm = 160 + row * 190;
          for (
            let distanceMm = rowStartMm;
            distanceMm <= lengthMm - 150;
            distanceMm += style.rearHedgeClusterSpacingMm
          ) {
            const seed = Math.round(distanceMm / 10) + row * 17;
            const heightFactor = 0.9 + ((seed * 37) % 19) / 100;
            const widthFactor = 1.14 + ((seed * 23) % 18) / 100;
            const depthFactor = 0.59 + ((seed * 11) % 8) / 100;
            const centerMm = translatedPoint(
              pointAlongSegment(start, end, distanceMm),
              inward,
            );
            hedgeVariants[(seed + row) % hedgeVariants.length].push({
              centerMm,
              widthMm: style.rearHedgeClusterSpacingMm * widthFactor,
              depthMm: style.rearHedgeDepthMm * depthFactor,
              heightMm: style.rearHedgeHeightMm * heightFactor,
              baseElevationMm: fenceGradeMm - 55,
              yawRad,
            });
          }
        }
      }
    }
    this.buildThinBoxes(
      "Zadná hranica · súvislé tmavé jadro živého plota",
      hedgeCores,
      this.materials.hedge,
      this.realisticMaterials.hedgeDark,
      "building",
      SITE_FENCE.id,
    );
    this.buildThinBoxes(
      "Zadná hranica · zapustený mulčovací pás",
      hedgeBeds,
      this.materials.hedge,
      this.realisticMaterials.mulch,
      "building",
      SITE_FENCE.id,
      false,
    );
    for (const [index, instances] of hedgeVariants.entries()) {
      const material = [
        this.realisticMaterials.hedgeDark,
        this.realisticMaterials.hedgeMid,
        this.realisticMaterials.hedgeLight,
      ][index];
      this.buildThinEllipsoids(
        `Zadná hranica · hustý živý plot · tón ${index + 1}`,
        instances,
        this.materials.hedge,
        material,
        "building",
        SITE_FENCE.id,
      );
    }

    const buildGate = (
      id: string,
      label: string,
      start: Point2Mm,
      closureEnd: Point2Mm,
      panelCount: number,
      infillTreatment: "SLATTED_ALUMINIUM" | "SOLID_ALUMINIUM",
      terminalFrameCenterMm: Point2Mm,
      supportPostCentersMm: readonly Point2Mm[],
    ) => {
      const gateYaw = sceneYawForPlanSegment(start, closureEnd);
      const lengthMm = Math.hypot(
        closureEnd.x - start.x,
        closureEnd.y - start.y,
      );
      const panelOverlapMm =
        panelCount > 1 ? style.telescopicPanelOverlapMm : 0;
      const panelPlaneOffsetMm =
        panelCount > 1 ? style.telescopicPanelPlaneOffsetMm : 0;
      const panelSpanMm =
        (lengthMm + (panelCount - 1) * panelOverlapMm) / panelCount;
      const panelAdvanceMm = panelSpanMm - panelOverlapMm;
      const infill: PlanBoxInstance[] = [];
      const frame: PlanBoxInstance[] = [];
      for (let panel = 0; panel < panelCount; panel += 1) {
        const panelStartDistanceMm = panel * panelAdvanceMm;
        const panelEndDistanceMm = Math.min(
          lengthMm,
          panelStartDistanceMm + panelSpanMm,
        );
        const planeOffsetMm =
          (panelCount - 1 - panel) * panelPlaneOffsetMm;
        const planeOffset = inwardOffsetForSegment(
          start,
          closureEnd,
          planeOffsetMm,
        );
        const panelStart = translatedPoint(
          pointAlongSegment(start, closureEnd, panelStartDistanceMm),
          planeOffset,
        );
        const panelEnd = translatedPoint(
          pointAlongSegment(start, closureEnd, panelEndDistanceMm),
          planeOffset,
        );
        if (infillTreatment === "SLATTED_ALUMINIUM") {
          infill.push(
            ...slatInstancesForSegment(
              panelStart,
              panelEnd,
              style.slatWidthMm,
              style.slatDepthMm,
              style.slatPitchMm,
              gateSlatHeightMm,
              fenceGradeMm + gateSlatBottomMm,
            ),
          );
        } else {
          infill.push(
            segmentBox(
              panelStart,
              panelEnd,
              style.solidPanelDepthMm,
              gateSlatHeightMm,
              fenceGradeMm + gateSlatBottomMm,
            ),
          );
        }
        frame.push(
          segmentBox(
            panelStart,
            panelEnd,
            44,
            80,
            fenceGradeMm + gateSlatBottomMm,
          ),
          segmentBox(
            panelStart,
            panelEnd,
            44,
            80,
            fenceGradeMm + style.proposedHeightMm - 80,
          ),
        );
        const frameEnd =
          panel === panelCount - 1 ? terminalFrameCenterMm : panelEnd;
        for (const centerMm of [panelStart, frameEnd]) {
          frame.push({
            centerMm,
            widthMm: 70,
            depthMm: 44,
            heightMm: gateSlatHeightMm,
            baseElevationMm: fenceGradeMm + gateSlatBottomMm,
            yawRad: gateYaw,
          });
        }
      }
      const gatePosts: PlanBoxInstance[] = supportPostCentersMm.map(
        (centerMm) => ({
          centerMm,
          widthMm: style.gatePostSizeMm,
          depthMm: style.gatePostSizeMm,
          heightMm: style.proposedHeightMm + 50,
          baseElevationMm: fenceGradeMm - 50,
          yawRad: gateYaw,
        }),
      );
      this.buildThinBoxes(
        `${label} · ${infillTreatment === "SLATTED_ALUMINIUM" ? "lamely" : "plná výplň"}`,
        infill,
        this.materials.fence,
        this.realisticMaterials.fenceMetal,
        "building",
        id,
      );
      this.buildThinBoxes(
        `${label} · rám`,
        frame,
        this.materials.fence,
        this.realisticMaterials.fenceMetal,
        "building",
        id,
      );
      this.buildThinBoxes(
        `${label} · zosilnené stĺpiky`,
        gatePosts,
        this.materials.fence,
        this.realisticMaterials.fenceMetal,
        "building",
        id,
      );
    };

    buildGate(
      SITE_FENCE.vehicleGate.id,
      SITE_FENCE.vehicleGate.label,
      SITE_FENCE.vehicleGate.startMm,
      SITE_FENCE.vehicleGate.leafClosureEndMm,
      SITE_FENCE.vehicleGate.panelCount,
      SITE_FENCE.vehicleGate.infillTreatment,
      SITE_FENCE.vehicleGate.terminalFrameCenterMm,
      SITE_FENCE.vehicleGate.supportPostCentersMm,
    );
    if (!this.archiveRoof) {
      const {id,supportPostCentersMm,physicalStartMm,physicalEndMm}=SITE_FENCE.sidePedestrianGate;
      const postSizeMm=style.gatePostSizeMm;
      const yawRad=sceneYawForPlanSegment(physicalStartMm,physicalEndMm);
      this.buildThinBoxes("Bočná bránka · nosné stĺpiky",supportPostCentersMm.map(centerMm=>({
        centerMm,widthMm:postSizeMm,depthMm:postSizeMm,heightMm:style.proposedHeightMm+50,
        baseElevationMm:fenceGradeMm-50,yawRad,
      })),this.materials.fence,this.realisticMaterials.fenceMetal,"building",id);
      const {body,handles,door}=createSideGate(this.scene);
      for(const mesh of [...body,...handles]){
        this.appearance(mesh,this.materials.fence,handles.includes(mesh)?this.realisticMaterials.chimneyMetal:this.realisticMaterials.fenceMetal);
        this.castShadow(mesh);
        this.register(mesh,"building",id);
      }
      this.doors.register(door);
    } else {
      buildGate(
        SITE_FENCE.sidePedestrianGate.id,
        SITE_FENCE.sidePedestrianGate.label,
        SITE_FENCE.sidePedestrianGate.physicalStartMm,
        SITE_FENCE.sidePedestrianGate.physicalEndMm,
        SITE_FENCE.sidePedestrianGate.panelCount,
        SITE_FENCE.sidePedestrianGate.infillTreatment,
        SITE_FENCE.sidePedestrianGate.terminalFrameCenterMm,
        SITE_FENCE.sidePedestrianGate.supportPostCentersMm,
      );

      const wicketLengthMm = Math.hypot(
        SITE_FENCE.sidePedestrianGate.physicalEndMm.x -
          SITE_FENCE.sidePedestrianGate.physicalStartMm.x,
        SITE_FENCE.sidePedestrianGate.physicalEndMm.y -
          SITE_FENCE.sidePedestrianGate.physicalStartMm.y,
      );
      const wicketHandlePoint = pointAlongSegment(
        SITE_FENCE.sidePedestrianGate.physicalStartMm,
        SITE_FENCE.sidePedestrianGate.physicalEndMm,
        Math.max(180, wicketLengthMm - 220),
      );
      const wicketHandle = CreateCylinder(
        "Bočná bránka · nerezové zvislé madlo",
        { height: 0.3, diameter: 0.026, tessellation: 20 },
        this.scene,
      );
      wicketHandle.position.set(
        xM(wicketHandlePoint.x - 55),
        1.02,
        zM(wicketHandlePoint.y),
      );
      wicketHandle.material = this.realisticMaterials.chimneyMetal;
      wicketHandle.isPickable = false;
      this.realisticOnly(wicketHandle);
      this.castShadow(wicketHandle);
      this.register(
        wicketHandle,
        "building",
        SITE_FENCE.sidePedestrianGate.id,
      );
    }

    const facadeReceiver = boxAtPlan(
      this.scene,
      "Teleskopická brána · subtílna prijímacia konzola na fasáde",
      SITE_FENCE.vehicleGate.facadeReceiver.centerMm,
      SITE_FENCE.vehicleGate.facadeReceiver.widthMm,
      SITE_FENCE.vehicleGate.facadeReceiver.depthMm,
      SITE_FENCE.vehicleGate.facadeReceiver.heightMm * MM_TO_M,
      SITE_FENCE.vehicleGate.facadeReceiver.baseElevationMm * MM_TO_M,
    );
    this.appearance(
      facadeReceiver,
      this.materials.fence,
      this.realisticMaterials.fenceMetal,
    );
    this.castShadow(facadeReceiver);
    this.register(
      facadeReceiver,
      "building",
      SITE_FENCE.vehicleGate.id,
    );

    const trackStart = SITE_FENCE.vehicleGate.stackPocketStartMm;
    const trackEnd = SITE_FENCE.vehicleGate.leafClosureEndMm;
    const trackCenter = {
      x: (trackStart.x + trackEnd.x) / 2,
      y:
        trackStart.y +
        ((SITE_FENCE.vehicleGate.panelCount - 1) *
          style.telescopicPanelPlaneOffsetMm) /
          2,
    };
    const threshold = boxAtPlan(
      this.scene,
      "Teleskopická brána · zapustený betónový prah",
      trackCenter,
      trackEnd.x - trackStart.x,
      style.gateThresholdDepthMm,
      0.05,
      GROUND_Y - 0.015,
    );
    this.appearance(
      threshold,
      this.materials.paving,
      this.realisticMaterials.concrete,
    );
    threshold.receiveShadows = true;
    this.register(threshold, "building", SITE_FENCE.vehicleGate.id);

    const gateTracks = Array.from(
      { length: SITE_FENCE.vehicleGate.panelCount },
      (_, panel) => {
        const offset = inwardOffsetForSegment(
          trackStart,
          trackEnd,
          panel * style.telescopicPanelPlaneOffsetMm,
        );
        return segmentBox(
          translatedPoint(trackStart, offset),
          translatedPoint(trackEnd, offset),
          28,
          14,
          fenceGradeMm + 18,
        );
      },
    );
    this.buildThinBoxes(
      "Teleskopická brána · tri zapustené koľajnice",
      gateTracks,
      this.materials.fence,
      this.realisticMaterials.fenceTrack,
      "building",
      SITE_FENCE.vehicleGate.id,
      false,
    );

    for (const run of SITE_FENCE.annotatedCenterlineRuns) {
      const centerline = CreateLines(
        `${run.label} · referenčná os náčrtu`,
        {
          points: run.pointsMm.map((point) => point3(point, 1.64)),
        },
        this.scene,
      );
      centerline.color = Color3.FromHexString("#aebbb8");
      centerline.alpha = 0.72;
      centerline.isPickable = false;
      this.technicalOverlay(centerline);
      this.register(centerline, "building", SITE_FENCE.id);
    }

    const clearOpeningLine = CreateLines(
      "Brána do záhrady · čistý otvor 4,2 m",
      {
        points: [
          point3(SITE_FENCE.vehicleGate.startMm, 1.7),
          point3(SITE_FENCE.vehicleGate.endMm, 1.7),
        ],
      },
      this.scene,
    );
    clearOpeningLine.color = Color3.FromHexString("#4aae7a");
    clearOpeningLine.isPickable = false;
    this.technicalOverlay(clearOpeningLine);
    this.register(clearOpeningLine, "building", SITE_FENCE.vehicleGate.id);

    const stackEnvelope = CreateDashedLines(
      "Brána do záhrady · teleskopická skladacia kapsa",
      {
        points: [
          point3(SITE_FENCE.vehicleGate.startMm, 1.74),
          point3(SITE_FENCE.vehicleGate.stackPocketStartMm, 1.74),
        ],
        dashSize: 0.22,
        gapSize: 0.12,
      },
      this.scene,
    );
    stackEnvelope.color = Color3.FromHexString("#aebbb8");
    stackEnvelope.isPickable = false;
    this.technicalOverlay(stackEnvelope);
    this.register(stackEnvelope, "building", SITE_FENCE.vehicleGate.id);
  }

  private buildHouse() {
    const lowerCenter = {
      x: HOUSE.originMm.x + HOUSE.lowerBar.widthMm / 2,
      y: HOUSE.originMm.y + HOUSE.lowerBar.depthMm / 2,
    };
    const wingCenter = {
      x: HOUSE.originMm.x + HOUSE.wing.xMm + HOUSE.wing.widthMm / 2,
      y: HOUSE.originMm.y + HOUSE.wing.yMm + HOUSE.wing.depthMm / 2,
    };
    const bodies = [
      boxAtPlan(
        this.scene,
        "Dom · hlavný trakt",
        lowerCenter,
        HOUSE.lowerBar.widthMm,
        HOUSE.lowerBar.depthMm,
        3.125,
        0,
      ),
      boxAtPlan(
        this.scene,
        "Dom · severné krídlo",
        wingCenter,
        HOUSE.wing.widthMm,
        HOUSE.wing.depthMm,
        3.125,
        0,
      ),
    ];
    for (const body of bodies) {
      body.material = this.materials.wall;
      body.receiveShadows = false;
      this.technicalOverlay(body);
      body.enableEdgesRendering();
      body.edgesColor = Color4.FromHexString("#f5f2e95a");
      body.edgesWidth = 0.8;
      this.register(body, "building", HOUSE.id);
    }

    this.buildGables();
    this.buildRealisticHouseShell();
    this.buildInteriorFitOut();
    this.buildJoinedRoof();
    // Every plastered shell wall stops the walkthrough collider.
    for (const mesh of this.layerMeshes.get("building") ?? []) {
      if (
        mesh instanceof Mesh &&
        mesh.material === this.realisticMaterials.wall &&
        mesh.getTotalVertices() > 0
      ) {
        mesh.checkCollisions = true;
      }
    }

    this.buildInteractiveGarageDoor();
    this.buildGarageVehicle();

    for (const [index, flueSpec] of houseFluesForLiving(this.livingLayout).entries()) {
      const center = flueSpec.centerMm;
      const roofMount = roofMountTransform(
        flueSpec.roofFace,
        center.x,
        center.y,
        this.roof.parameters,
      );
      const pipeDiameterM = flueSpec.outerDiameterMm * MM_TO_M;
      const flashing = CreateCylinder(
        `Kruhové oplechovanie zvislého dymovodu ${index + 1}`,
        {
          height: 0.035,
          diameter: flueSpec.flashingDiameterMm * MM_TO_M,
          tessellation: 64,
        },
        this.scene,
      );
      flashing.position.set(
        xM(center.x),
        roofMount.elevationMm * MM_TO_M + 0.028,
        zM(center.y),
      );
      flashing.rotation.x = roofMount.rotationXRad;
      flashing.rotation.z = roofMount.rotationZRad;
      flashing.material = this.realisticMaterials.roofEdge;
      flashing.isPickable = false;
      this.realisticOnly(flashing);
      this.castShadow(flashing);
      this.register(flashing, "building", flueSpec.id);

      // One coaxial matte-black pipe replaces the former 347 × 500 masonry
      // column. It runs from the top connection (including the straight
      // reducer on Kylie) through the vaulted ceiling and roof.
      const pipeHeightM =
        (flueSpec.terminationElevationMm - flueSpec.baseElevationMm) * MM_TO_M;
      const flue = CreateCylinder(
        `Zvislý dymovod ${index + 1} · ${flueSpec.id} · Ø${flueSpec.outerDiameterMm}`,
        { height: pipeHeightM, diameter: pipeDiameterM, tessellation: 48 },
        this.scene,
      );
      flue.position.set(
        xM(center.x),
        (flueSpec.baseElevationMm + flueSpec.terminationElevationMm) * MM_TO_M / 2,
        zM(center.y),
      );
      flue.checkCollisions = false;
      this.appearance(
        flue,
        this.materials.roof,
        this.realisticMaterials.roofEdge,
      );
      this.castShadow(flue);
      flue.isPickable = false;
      flue.metadata = {
        ...(flue.metadata ?? {}),
        flueShape: flueSpec.shape,
        finish: flueSpec.finish,
      };
      this.register(flue, "building", flueSpec.id);

      const roofCollar = CreateCylinder(
        `Tesniaca manžeta dymovodu ${index + 1}`,
        {
          height: 0.12,
          diameter: pipeDiameterM + 0.07,
          tessellation: 48,
        },
        this.scene,
      );
      roofCollar.position.set(
        xM(center.x),
        roofMount.elevationMm * MM_TO_M + 0.045,
        zM(center.y),
      );
      roofCollar.material = this.realisticMaterials.roofEdge;
      roofCollar.isPickable = false;
      this.realisticOnly(roofCollar);
      this.castShadow(roofCollar);
      this.register(roofCollar, "building", flueSpec.id);

      const rainCap = CreateCylinder(
        `Matne čierna dažďová hlavica dymovodu ${index + 1}`,
        {
          height: 0.035,
          diameter: flueSpec.rainCapDiameterMm * MM_TO_M,
          tessellation: 48,
        },
        this.scene,
      );
      rainCap.position.set(
        xM(center.x),
        flueSpec.terminationElevationMm * MM_TO_M + 0.02,
        zM(center.y),
      );
      rainCap.material = this.realisticMaterials.roofEdge;
      rainCap.isPickable = false;
      this.realisticOnly(rainCap);
      this.castShadow(rainCap);
      this.register(rainCap, "building", flueSpec.id);
    }

    // IO01 previously had two exposed drops. Preserve them in the archived house.
    if (!this.archiveRoof) return;
    for (const downpipe of HOUSE.rainwaterDownpipes) {
      const heightM = HOUSE.eavesElevationMm * MM_TO_M - 0.03;
      const porch = this.wingEnd;
      const loggia = HOUSE.porches.gardenLoggia;
      let pipeXmm: number;
      let pipeYmm: number;
      if ("faceYmm" in downpipe) {
        // The IO01 route stays authoritative; only the visual pipe steps
        // aside when it would cross the OPEN porch front (the glazing
        // stretch) or the open loggia bay. Over a solid wall the pipe simply
        // runs down the facade like any real downpipe.
        const insidePorchFront =
          downpipe.faceYmm === porch.frontYmm &&
          downpipe.xMm > porch.glazing.startXmm &&
          downpipe.xMm < porch.glazing.startXmm + porch.glazing.widthMm;
        const insideLoggiaFront =
          downpipe.faceYmm === loggia.faceYmm &&
          downpipe.xMm > loggia.openingStartXmm &&
          downpipe.xMm < loggia.openingEndXmm;
        pipeXmm = insidePorchFront
          ? porch.eastWallInnerXmm + 380
          : insideLoggiaFront
            ? loggia.cornerPier.startXmm + 650
            : downpipe.xMm;
        pipeYmm = downpipe.faceYmm + 65;
        if (pipeXmm !== downpipe.xMm) {
          const offsetLink = CreateTube(
            `${downpipe.id} · viditeľné pododkvapové odsadenie`,
            {
              path: [downpipe.xMm, pipeXmm].map(
                (xMm) =>
                  new Vector3(
                    xM(xMm),
                    HOUSE.eavesElevationMm * MM_TO_M - 0.04,
                    zM(pipeYmm),
                  ),
              ),
              radius: 0.05,
              tessellation: 16,
              cap: Mesh.CAP_ALL,
            },
            this.scene,
          );
          offsetLink.material = this.realisticMaterials.roofEdge;
          offsetLink.isPickable = false;
          this.realisticOnly(offsetLink);
          this.castShadow(offsetLink);
          this.register(offsetLink, "building");
        }
      } else {
        // Pipe on an X facade (east eave of the wing): hangs 65 mm off the
        // plaster, directly under the covered gutter profile.
        pipeXmm = downpipe.faceXmm + 65;
        pipeYmm = downpipe.yMm;
      }
      const pipe = CreateCylinder(
        `${downpipe.id} · dažďový zvod · vizualizačný detail IO01`,
        { height: heightM, diameter: 0.1, tessellation: 16 },
        this.scene,
      );
      pipe.position.set(xM(pipeXmm), 0.03 + heightM / 2, zM(pipeYmm));
      pipe.material = this.realisticMaterials.roofEdge;
      pipe.isPickable = false;
      this.realisticOnly(pipe);
      this.castShadow(pipe);
      this.register(pipe, "building");

      // Gutter outlet elbow tying the pipe to the eave profile.
      const elbow = CreateTube(
        `${downpipe.id} · odbočka zo žľabu`,
        {
          path: [
            new Vector3(xM(pipeXmm), HOUSE.eavesElevationMm * MM_TO_M - 0.04, zM(pipeYmm)),
            new Vector3(
              xM("faceYmm" in downpipe ? pipeXmm : downpipe.faceXmm + 10),
              HOUSE.eavesElevationMm * MM_TO_M - 0.04,
              zM("faceYmm" in downpipe ? downpipe.faceYmm + 10 : pipeYmm),
            ),
          ],
          radius: 0.05,
          tessellation: 16,
          cap: Mesh.CAP_ALL,
        },
        this.scene,
      );
      elbow.material = this.realisticMaterials.roofEdge;
      elbow.isPickable = false;
      this.realisticOnly(elbow);
      this.register(elbow, "building");
    }
  }

  /** Sectional door follows vertical tracks, a curved rail and the garage ceiling. */
  private buildInteractiveGarageDoor() {
    const spec = HOUSE.facades.front.garageDoor;
    const door = GARAGE_VEHICLE.door;
    const panelCount = door.panelCount;
    const panelPitchM = door.panelHeightM;
    const closedWorldZ = zM(door.faceYmm);

    for (let index = 0; index < panelCount; index += 1) {
      const panel = boxAtPlan(
        this.scene,
        `GARAGE-DOOR · sekcia ${index + 1} z ${panelCount}`,
        {
          x: spec.startXmm + spec.widthMm / 2,
          y: HOUSE.facades.front.faceYmm - 36,
        },
        spec.widthMm,
        76,
        panelPitchM - 0.009,
        index * panelPitchM + 0.0045,
      );
      this.appearance(
        panel,
        this.materials.glass,
        this.realisticMaterials.roofEdge,
      );
      panel.receiveShadows = true;
      panel.isPickable = true;
      panel.checkCollisions = true;
      panel.metadata = {
        ...(panel.metadata ?? {}),
        entityId: spec.id,
        doorId: spec.id,
        doorMotion: "OVERHEAD",
        cameraOccluder: true,
        dynamicCameraOccluder: true,
      };
      this.castShadow(panel);
      this.register(panel, "building", spec.id);
      this.garageDoorPanels.push(panel);
    }

    const apply = (progress: number) => {
      for (const [index, panel] of this.garageDoorPanels.entries()) {
        const pose = garageDoorPanelPose(index, progress);
        panel.position.y = pose.elevationM;
        panel.position.z = closedWorldZ - pose.inwardOffsetM;
        panel.rotation.x = -pose.pitchRad;
        panel.computeWorldMatrix(true);
      }
    };

    this.doors.register({
      id: spec.id,
      label: "Sekčná garážová brána",
      kind: "OVERHEAD",
      interactionPoint: {
        x: xM(spec.startXmm + spec.widthMm / 2),
        z: closedWorldZ,
      },
      apply,
      canClose: (actor) => {
        const halfWidthM = spec.widthMm * MM_TO_M / 2 + 0.38;
        const centerX = xM(spec.startXmm + spec.widthMm / 2);
        // A sectional leaf travels above head height once it leaves the
        // threshold. Only the descending facade plane can sweep through the
        // walker; standing safely inside the garage must not block closing.
        const insideTrack =
          actor.position.z <= closedWorldZ + 0.42 &&
          actor.position.z >= closedWorldZ - 0.62;
        return !(
          Math.abs(actor.position.x - centerX) < halfWidthM && insideTrack
        );
      },
    });
  }

  /** Detailed procedural 2024+ Superb Combi visual on the parking root. */
  private buildGarageVehicle() {
    const visual = buildGarageSuperbVehicle(this.scene, {
      realisticOnly: (mesh) => this.realisticOnly(mesh),
      castShadow: (mesh) => this.castShadow(mesh),
      register: (mesh) =>
        this.register(mesh, "building", GARAGE_VEHICLE.id),
    });
    visual.root.position.set(
      xM(GARAGE_VEHICLE.route.streetStartMm.x),
      garageVehicleSurfaceElevationM(GARAGE_VEHICLE.route.streetStartMm) -
        GARAGE_VEHICLE.wheelGroundOffsetM,
      zM(GARAGE_VEHICLE.route.streetStartMm.y),
    );
    this.garageVehicleRoot = visual.root;
    this.garageVehicleWheelSpins.push(...visual.wheelSpins);
    this.garageVehicleFrontSteering.push(...visual.frontSteering);
    this.garageVehicleHeadlightMaterial = visual.headlightMaterial;
    this.garageVehicleBrakeMaterial = visual.brakeMaterial;
  }

  private buildJoinedRoof() {
    const roof = this.roof;
    const renderPlan = deriveJoinedRoofRenderPlan(roof);

    const weatherSkin = this.archiveRoof ? renderPlan.topFaces
      : skins.map(({face,vertices})=>({faceId:face,vertices}));
    for (const face of weatherSkin) {
      const panel = createRoofFace(
        this.scene,
        `Spojená strešná rovina · ${face.faceId}`,
        face.vertices,
      );
      this.appearance(panel, this.materials.roof, this.realisticMaterials.roof);
      panel.metadata = { ...(panel.metadata ?? {}), cameraOccluder: true };
      panel.receiveShadows = true;
      this.castShadow(panel);
      panel.enableEdgesRendering();
      panel.edgesColor = Color4.FromHexString("#aeb8bb66");
      panel.edgesWidth = 0.65;
      this.register(panel, "building", HOUSE.id);
    }

    for (const face of renderPlan.genericUndersideFaces) {
      const underside = createRoofFace(
        this.scene,
        `Súvislý podhľad strešnej roviny · ${face.faceId}`,
        face.vertices.map((vertex) => ({
          ...vertex,
          elevationMm: vertex.elevationMm - 70,
        })),
      );
      underside.flipFaces(true);
      underside.material = this.realisticMaterials.soffit;
      underside.metadata = {
        ...(underside.metadata ?? {}),
        cameraOccluder: true,
      };
      underside.receiveShadows = true;
      underside.isPickable = false;
      this.realisticOnly(underside);
      this.register(underside, "building", HOUSE.id);
    }

    if (!this.archiveRoof) this.buildRainwater();
    else for (const seamSegment of renderPlan.seamSegments) {
      const seam = this.createRoofLine(
        `Orezaný falc · ${seamSegment.id}`,
        seamSegment.start,
        seamSegment.end,
        0.008,
        0.016,
      );
      seam.material = this.realisticMaterials.roofEdge;
      seam.isPickable = false;
      seam.addLODLevel(
        EXTERIOR_RENDER_STABILITY.roofSeamVisibilityDistanceM,
        null,
      );
      this.realisticOnly(seam);
      this.register(seam, "building");
    }

    this.buildRoofEdges(roof);
    const solarStart = this.scene.meshes.length;
    this.buildSolarArray();
    // The pre-built web asset has separate seam and PV nodes. Keep an exact
    // inventory of their live replacements without drawing either set twice.
    if (!this.archiveRoof) {
      for (const seam of renderPlan.seamSegments) this.nativeRoofSources.set(`Orezaný falc · ${seam.id}`, 1);
      for (const face of weatherSkin) this.nativeRoofSources.set(`Spojená strešná rovina · ${face.faceId}`, 1);
      for (const mesh of this.scene.meshes.slice(solarStart)) {
        this.nativeRoofSources.set(mesh.name, (this.nativeRoofSources.get(mesh.name) ?? 0) + 1);
      }
    }
  }

  private createRoofLine(
    name: string,
    start: RoofPointMm,
    end: RoofPointMm,
    radiusM: number,
    elevationOffsetM = 0,
  ) {
    return CreateTube(
      name,
      {
        path: [start, end].map(
          (point) =>
            new Vector3(
              xM(point.xMm),
              point.elevationMm * MM_TO_M + elevationOffsetM,
              zM(point.yMm),
            ),
        ),
        radius: radiusM,
        tessellation: 6,
        cap: Mesh.CAP_ALL,
      },
      this.scene,
    );
  }

  private buildGables() {
    const eave = HOUSE.eavesElevationMm * MM_TO_M;
    const ridge = HOUSE.ridgeElevationMm * MM_TO_M;
    const mainMidY = HOUSE.originMm.y + HOUSE.lowerBar.depthMm / 2;
    const garageGableX = HOUSE.originMm.x - 8;
    const garageGable = createVerticalTriangle(
      this.scene,
      "Garážový štít",
      [
        new Vector3(xM(garageGableX), eave, zM(HOUSE.originMm.y)),
        new Vector3(
          xM(garageGableX),
          eave,
          zM(HOUSE.originMm.y + HOUSE.lowerBar.depthMm),
        ),
        new Vector3(xM(garageGableX), ridge, zM(mainMidY)),
      ],
      new Vector3(-1, 0, 0),
    );
    this.appearance(
      garageGable,
      this.materials.wall,
      this.realisticMaterials.wall,
    );
    garageGable.receiveShadows = true;
    this.register(garageGable, "building", HOUSE.id);

    const wingLeftX = HOUSE.originMm.x + HOUSE.wing.xMm;
    const gableYmm = this.wingEnd.gablePlaneYmm + 20;
    const profiles = this.wingEnd===ARCHIVED_WING_END ? archivedGableWindowProfiles : gableWindowProfiles;
    const larchPieces = [profiles.larchWest, profiles.larchWedge, profiles.larchEast]
      .map(profile => profile.map(([alongMm,elevationMm]) => ({alongMm,elevationMm})));
    const larchGable = this.larchFor(2.86, 2.44, "wing-gable");
    for (const [index, profile] of larchPieces.entries()) {
      if (index === 0) continue;
      const piece = verticalProfileSolid(
        this.scene,
        `Modřínový štít krytej terasy · diel ${index + 1}`,
        "Y",
        profile,
        gableYmm - 20,
        gableYmm + 36,
      );
      this.appearance(piece, this.materials.wall, larchGable);
      piece.receiveShadows = true;
      piece.checkCollisions = true;
      this.castShadow(piece);
      this.register(piece, "building", HOUSE.id);
    }
    const wingGable = verticalProfileSolid(
      this.scene,
      "Modřínový štít krytej terasy · diel 1",
      "Y",
      larchPieces[0],
      gableYmm - 20,
      gableYmm + 36,
    );
    this.appearance(wingGable, this.materials.wall, larchGable);
    wingGable.receiveShadows = true;
    wingGable.checkCollisions = true;
    this.castShadow(wingGable);
    this.register(wingGable, "building", HOUSE.id);

    const gableRise = ridge - eave;
    const terraceLamp = EXTERIOR_LIGHTING_SOURCE_GEOMETRY.terrace;
    for (const [index, x] of terraceLamp.xPositionsMm.entries()) {
      const lamp = { x, elevationM: terraceLamp.baseElevationMm * MM_TO_M };
      const design = EXTERIOR_LIGHTING.fixtures[index];
      const fixture = CreateCylinder(
        design.geometry.sourceName,
        { height: terraceLamp.lengthMm * MM_TO_M, diameter: terraceLamp.diameterMm * MM_TO_M, tessellation: terraceLamp.tessellation },
        this.scene,
      );
      fixture.position.set(xM(lamp.x), lamp.elevationM + terraceLamp.lengthMm * MM_TO_M / 2,
        zM(gableYmm + terraceLamp.bodyOffsetFromGableMm));
      fixture.metadata = { ...(fixture.metadata ?? {}), exteriorLightId: design.id };
      fixture.material = this.realisticMaterials.fenceTrack;
      fixture.isPickable = false;
      this.realisticOnly(fixture);
      this.castShadow(fixture);
      this.register(fixture, "building");
      const bracket = boxAtPlan(
        this.scene,
        `Nástenné svietidlo štítu ${index + 1} · konzola`,
        { x: lamp.x, y: gableYmm + terraceLamp.bracket.offsetFromGableMm },
        terraceLamp.bracket.widthMm,
        terraceLamp.bracket.depthMm,
        terraceLamp.bracket.heightMm * MM_TO_M,
        lamp.elevationM + terraceLamp.bracket.baseOffsetMm * MM_TO_M,
      );
      bracket.material = this.realisticMaterials.fenceTrack;
      bracket.isPickable = false;
      this.realisticOnly(bracket);
      this.register(bracket, "building");
    }

    // White rake boards of the P04 portal. Their underside runs exactly
    // through the crown corner of each white support (x = 21 040 / 28 040 at
    // +3,125) and their back face is flush with the support front, so the
    // gable frame reads as one continuous white outline standing on the two
    // supports — the defect of a rake floating 80 mm in front of the pillar
    // is gone.
    const portal = HOUSE.porches.wingEnd.portalFrame;
    const halfSpanM = (HOUSE.wing.widthMm * MM_TO_M) / 2;
    const edgeAngle = Math.atan2(gableRise, halfSpanM);
    const rakeHeightM = portal.rakeHeightMm * MM_TO_M;
    const rakeDepthM = (portal.rakeFrontFaceYmm - portal.rakeBackFaceYmm) * MM_TO_M;
    const rakeZ = zM((portal.rakeBackFaceYmm + portal.rakeFrontFaceYmm) / 2);
    // Extend each board past the apex so the two meet in a clean mitre.
    const apexExtensionM = (rakeHeightM / 2) * Math.tan(edgeAngle);
    const gableEdgeLength = Math.hypot(halfSpanM, gableRise) + apexExtensionM;
    const liftM = rakeHeightM / 2 / Math.cos(edgeAngle);
    for (const side of [-1, 1]) {
      const edge = CreateBox(
        `Biely rám záhradného štítu ${side}`,
        { width: gableEdgeLength, depth: rakeDepthM, height: rakeHeightM },
        this.scene,
      );
      const startX = xM(wingLeftX + (side < 0 ? 0 : HOUSE.wing.widthMm));
      const direction = -side;
      const centerAlong = gableEdgeLength / 2;
      edge.position.set(
        startX + direction * Math.cos(edgeAngle) * centerAlong,
        eave + Math.sin(edgeAngle) * centerAlong + liftM,
        rakeZ,
      );
      edge.rotation.z = -side * edgeAngle;
      edge.material = this.realisticMaterials.wall;
      edge.isPickable = false;
      this.realisticOnly(edge);
      this.castShadow(edge);
      this.register(edge, "building");
    }
    // Apex cover plate hiding the mitre joint of the two rakes.
    const apexPlate = CreateBox(
      "Biely rám záhradného štítu · vrcholový spoj",
      { width: 0.2, depth: rakeDepthM + 0.004, height: rakeHeightM * 0.6 },
      this.scene,
    );
    apexPlate.position.set(
      xM(wingLeftX + HOUSE.wing.widthMm / 2),
      ridge + liftM + rakeHeightM * 0.1,
      rakeZ,
    );
    apexPlate.material = this.realisticMaterials.wall;
    apexPlate.isPickable = false;
    this.realisticOnly(apexPlate);
    this.register(apexPlate, "building");
  }

  private buildRainwater() {
    const metal = pbrMaterial(this.scene, "roof-zinc", "#414851", .42, .45);
    const shadow = pbrMaterial(this.scene, "roof-liner", "#12161b", .57, .15);
    const finishes = {roof:this.realisticMaterials.roof, fold:this.realisticMaterials.roofEdge, metal, shadow};
    const natural:Record<string,Material> = {
      GardenGrass:surfaceMaterial(this.scene, "dažďová tráva", "#778449"),
      GardenHeads:surfaceMaterial(this.scene, "klasy", "#ccbc95"),
      GardenStone:surfaceMaterial(this.scene, "kameň pri výuste", "#928f87"),
      DeckCovers:pbrMaterial(this.scene,"terasa · servis","#b59774",.84),
      Covers:pbrMaterial(this.scene,"poklopy · olivový lak","#495b4c",.62,.16),
    };
    const colours:Record<string,string> = {
      Network:"#32b7da", Storage:"#1c97cb", Retention:"#9480dc", Bypass:"#d88c42", Pump:"#65bd74", Pipes:"#32b7da",
    };
    const roofKit = roofMetalwork();
    for (const [part, sheet] of Object.entries({...roofKit,...siteMetalwork({separateGrate:true})})) {
      if (part === "Skin") continue;
      const mesh = new Mesh((part in roofKit ? "Strecha · " : "Záhrada · ") + sheet.label, this.scene);
      const data = new VertexData();
      const positions = sheet.vertices.flatMap(([x,y,z])=>[xM(x),z*MM_TO_M,zM(y)]);
      const indices = sheet.indices.slice().reverse();
      const normals:number[]=[];
      VertexData.ComputeNormals(positions, indices, normals);
      data.positions=positions;
      data.indices=indices;
      data.normals=normals;
      data.uvs=sheet.uvs.flat();
      data.applyToMesh(mesh);
      const normal = natural[part] ?? finishes[sheet.finish];
      mesh.material=normal;
      mesh.metadata={cameraOccluder:part in roofKit,roofPart:part};
      mesh.receiveShadows=true;
      mesh.isPickable=false;
      if (inspectionCovers.has(part)) {
        mesh.setEnabled(false);
        this.rainOverlay.set(mesh,{normal,study:normal,drop:false});
      } else if (colours[part]) {
        const study=surfaceMaterial(this.scene, "IO 01 · "+part, colours[part]);
        study.emissiveColor=study.diffuseColor.scale(.5);
        this.rainOverlay.set(mesh,{normal,study,drop:part==="Pipes"});
      }
      if (part in roofKit) {
        this.realisticOnly(mesh);
        if (part!=="Pipes") this.castShadow(mesh);
        this.register(mesh, "building");
      } else if (colours[part] || inspectionCovers.has(part)) {
        const id=part==="Storage"?"OBJ-RAIN-TANK":part==="Retention"?"OBJ-INFILTRATION":undefined;
        this.register(mesh, "rainwater", id);
      } else {
        this.register(mesh, "street");
      }
    }
  }

  /** Render the actual buried assembly through the lawn only for the study.
   * Keep site layers and normal walks independent of the inspection camera. */
  private renderDrainage(inspect:boolean) {
    this.inspectingDrains=inspect;
    const visible=inspect || (this.snapshot?.viewMode==="technical" && this.snapshot.visibleLayers.rainwater);
    for(const [mesh,part] of this.rainOverlay){
      mesh.renderingGroupId=visible?3:0;
      mesh.material=visible?part.study:part.normal;
      mesh.setEnabled(visible || (part.drop && this.snapshot?.visibleLayers.building!==false));
      mesh.visibility=1;
      mesh.isPickable=visible && Boolean(mesh.metadata?.entityId);
    }
    this.canvas.dataset.rainStudy=inspect?"on":"off";
  }

  private buildArchiveGutters(parameters: JoinedRoofGeometry["parameters"]) {
    const rakeFrontYmm = HOUSE.porches.wingEnd.portalFrame.rakeFrontFaceYmm;
    const specs = [
      {
        name: "Predný krytý žľab · vizualizačný profil",
        center: {
          x: (parameters.minXmm + parameters.maxXmm) / 2,
          y: parameters.frontEaveYmm - 60,
        },
        widthMm: parameters.maxXmm - parameters.minXmm + 120,
        depthMm: 105,
      },
      {
        name: "Záhradný krytý žľab · vizualizačný profil",
        center: {
          x: (parameters.minXmm + parameters.wingInnerEaveXmm) / 2,
          y: parameters.gardenEaveYmm + 60,
        },
        widthMm: parameters.wingInnerEaveXmm - parameters.minXmm + 120,
        depthMm: 105,
      },
      // Both wing gutters stop flush with the front face of the white rake
      // boards so nothing pokes past the P04 portal frame.
      {
        name: "Vnútorná okapová hrana krídla · vizualizačný profil",
        center: {
          x: parameters.wingInnerEaveXmm - 60,
          y: (parameters.gardenEaveYmm - 60 + rakeFrontYmm) / 2,
        },
        widthMm: 105,
        depthMm: rakeFrontYmm - parameters.gardenEaveYmm + 60,
      },
      {
        name: "Vonkajšia okapová hrana krídla · vizualizačný profil",
        center: {
          x: parameters.maxXmm + 60,
          y: (parameters.frontEaveYmm - 60 + rakeFrontYmm) / 2,
        },
        widthMm: 105,
        depthMm: rakeFrontYmm - parameters.frontEaveYmm + 60,
      },
    ];
    for (const spec of specs) {
      const edge = boxAtPlan(
        this.scene,
        spec.name,
        spec.center,
        spec.widthMm,
        spec.depthMm,
        0.105,
        3.02,
      );
      edge.material = this.realisticMaterials.roofEdge;
      edge.isPickable = false;
      this.realisticOnly(edge);
      this.castShadow(edge);
      this.register(edge, "building");
    }

  }

  private buildRoofEdges(roof: JoinedRoofGeometry) {
    const {parameters}=roof;
    if (this.archiveRoof) this.buildArchiveGutters(parameters);
    const ridgeJointClearanceMm = 90;
    for (const ridge of [
      {
        name: "Hrebeňový profil hlavného traktu",
        center: {
          x:
            (parameters.minXmm +
              parameters.wingRidgeXmm -
              ridgeJointClearanceMm) /
            2,
          y: parameters.mainRidgeYmm,
        },
        widthMm:
          parameters.wingRidgeXmm -
          ridgeJointClearanceMm -
          parameters.minXmm,
        depthMm: 125,
      },
      {
        name: "Hrebeňový profil krídla",
        center: {
          x: parameters.wingRidgeXmm,
          y:
            (parameters.mainRidgeYmm +
              ridgeJointClearanceMm +
              parameters.wingEndYmm) /
            2,
        },
        widthMm: 125,
        depthMm:
          parameters.wingEndYmm -
          parameters.mainRidgeYmm -
          ridgeJointClearanceMm,
      },
    ]) {
      const cap = boxAtPlan(
        this.scene,
        ridge.name,
        ridge.center,
        ridge.widthMm,
        ridge.depthMm,
        0.06,
        HOUSE.ridgeElevationMm * MM_TO_M - 0.015,
      );
      cap.material = this.realisticMaterials.roofEdge;
      cap.isPickable = false;
      this.realisticOnly(cap);
      this.castShadow(cap);
      this.register(cap, "building");
    }

    const ridgeJunction = boxAtPlan(
      this.scene,
      "Tvarovaný spoj krížových hrebeňov",
      { x: parameters.wingRidgeXmm, y: parameters.mainRidgeYmm },
      245,
      245,
      0.075,
      HOUSE.ridgeElevationMm * MM_TO_M - 0.005,
    );
    ridgeJunction.material = this.realisticMaterials.roofEdge;
    ridgeJunction.isPickable = false;
    this.realisticOnly(ridgeJunction);
    this.castShadow(ridgeJunction);
    this.register(ridgeJunction, "building");

    if (!this.archiveRoof) return;
    for (const feature of [roof.valley, roof.hip]) {
      const profile = this.createRoofLine(
        feature.kind === "VALLEY"
          ? "Úžľabný lem · D1.1.004"
          : "Nárožný lem · D1.1.004",
        roof.vertices[feature.startVertexIndex],
        roof.vertices[feature.endVertexIndex],
        feature.kind === "VALLEY" ? 0.024 : 0.046,
        feature.kind === "VALLEY" ? 0.008 : 0.024,
      );
      profile.material = this.realisticMaterials.roofEdge;
      profile.isPickable = false;
      this.realisticOnly(profile);
      this.castShadow(profile);
      this.register(profile, "building");
    }

    for (const gable of roof.gables) {
      // The wing-end roof edge belongs to the white P04 rake boards. The
      // metal tubes used to sit buried inside that rake volume and their
      // 38 mm radius poked through its front face as dark flickering arcs,
      // so only the west gable keeps the metal trim.
      if (gable.id === "WING_END_GABLE") continue;
      const [leftIndex, ridgeIndex, rightIndex] = gable.vertexIndices;
      for (const [segmentIndex, [startIndex, endIndex]] of [
        [0, [leftIndex, ridgeIndex]],
        [1, [ridgeIndex, rightIndex]],
      ] as const) {
        const rake = this.createRoofLine(
          `${gable.id} · strešná hrana ${segmentIndex + 1}`,
          roof.vertices[startIndex],
          roof.vertices[endIndex],
          0.038,
          0.008,
        );
        rake.material = this.realisticMaterials.roofEdge;
        rake.isPickable = false;
        this.realisticOnly(rake);
        this.castShadow(rake);
        this.register(rake, "building");
      }
    }
  }

  private buildSolarArray() {
    const roof = this.roof;
    const { parameters } = roof;
    const photovoltaics = this.archiveRoof ? HOUSE.photovoltaics : solar;
    if (
      photovoltaics.rows * photovoltaics.columns !==
      photovoltaics.moduleCount
    ) {
      throw new Error("FV rozloženie nezodpovedá počtu modulov.");
    }
    if (photovoltaics.roofFace !== "WING_INNER") {
      throw new Error("FV pole posunuté do záhrady musí zostať na dvorovej rovine krídla.");
    }
    for (let column = 0; column < photovoltaics.columns; column += 1) {
      for (let row = 0; row < photovoltaics.rows; row += 1) {
        const centerXmm =
          photovoltaics.firstModuleCenterMm.x +
          row * photovoltaics.rowStepMm.x +
          column * photovoltaics.columnStepMm.x;
        const centerYmm =
          photovoltaics.firstModuleCenterMm.y +
          row * photovoltaics.rowStepMm.y +
          column * photovoltaics.columnStepMm.y;
        const mount = roofMountTransform(
          photovoltaics.roofFace,
          centerXmm,
          centerYmm,
          parameters,
        );
        const surfaceElevationM = mount.elevationMm * MM_TO_M;
        const panel = CreateBox(
          `Fotovoltický panel ${column + 1}.${row + 1} · dvorová rovina posunutá do záhrady`,
          {
            width: photovoltaics.moduleSlopeLengthMm * MM_TO_M,
            depth: photovoltaics.moduleRidgeWidthMm * MM_TO_M,
            height: 0.035,
          },
          this.scene,
        );
        panel.position.set(
          xM(centerXmm),
          surfaceElevationM + 0.05,
          zM(centerYmm),
        );
        panel.rotation.x = mount.rotationXRad;
        panel.rotation.z = mount.rotationZRad;
        panel.material = this.realisticMaterials.solar;
        panel.isPickable = false;
        this.realisticOnly(panel);
        this.castShadow(panel);
        this.register(panel, "building");

        const panelWidthM = photovoltaics.moduleSlopeLengthMm * MM_TO_M;
        const panelDepthM = photovoltaics.moduleRidgeWidthMm * MM_TO_M;
        const frameProfiles = [
          {
            name: "horný",
            width: panelWidthM + 0.038,
            depth: 0.032,
            x: 0,
            z: panelDepthM / 2 + 0.003,
          },
          {
            name: "dolný",
            width: panelWidthM + 0.038,
            depth: 0.032,
            x: 0,
            z: -panelDepthM / 2 - 0.003,
          },
          {
            name: "ľavý",
            width: 0.032,
            depth: panelDepthM,
            x: -panelWidthM / 2 - 0.003,
            z: 0,
          },
          {
            name: "pravý",
            width: 0.032,
            depth: panelDepthM,
            x: panelWidthM / 2 + 0.003,
            z: 0,
          },
        ];
        for (const profile of frameProfiles) {
          const frame = CreateBox(
            `Rám FV ${column + 1}.${row + 1} · ${profile.name}`,
            { width: profile.width, depth: profile.depth, height: 0.026 },
            this.scene,
          );
          frame.parent = panel;
          frame.position.set(profile.x, 0.031, profile.z);
          frame.material = this.realisticMaterials.solarGrid;
          frame.isPickable = false;
          this.realisticOnly(frame);
          this.castShadow(frame);
          this.register(frame, "building");
        }

        for (const [railIndex, localX] of [
          -panelWidthM * 0.28,
          panelWidthM * 0.28,
        ].entries()) {
          const rail = CreateBox(
            `Montážna lišta FV ${column + 1}.${row + 1}.${railIndex + 1}`,
            { width: 0.055, depth: panelDepthM * 0.9, height: 0.035 },
            this.scene,
          );
          rail.parent = panel;
          rail.position.set(localX, -0.038, 0);
          rail.material = this.realisticMaterials.solarGrid;
          rail.isPickable = false;
          this.realisticOnly(rail);
          this.castShadow(rail);
          this.register(rail, "building");

          for (const localZ of [-panelDepthM * 0.36, panelDepthM * 0.36]) {
            const clamp = CreateBox(
              `Príchytka FV ${column + 1}.${row + 1}`,
              { width: 0.09, depth: 0.045, height: 0.025 },
              this.scene,
            );
            clamp.parent = panel;
            clamp.position.set(localX, 0.028, localZ);
            clamp.material = this.realisticMaterials.solarGrid;
            clamp.isPickable = false;
            this.realisticOnly(clamp);
            this.register(clamp, "building");
          }
        }
      }
    }
  }

  private buildRealisticHouseShell() {
    const heightMm = HOUSE.eavesElevationMm;
    const porch = this.wingEnd;
    const loggia = HOUSE.porches.gardenLoggia;

    const frontOpenings: readonly FacadeOpeningMm[] = [
      {
        id: HOUSE.facades.front.garageDoor.id,
        startMm: HOUSE.facades.front.garageDoor.startXmm,
        widthMm: HOUSE.facades.front.garageDoor.widthMm,
        heightMm: HOUSE.facades.front.garageDoor.heightMm,
        sillMm: HOUSE.facades.front.garageDoor.sillMm,
      },
      ...HOUSE.facades.front.openings.map((opening) => ({
        id: opening.id,
        startMm: opening.startXmm,
        widthMm: opening.widthMm,
        heightMm: opening.heightMm,
        sillMm: opening.sillMm,
      })),
    ];
    const eastOpenings: readonly FacadeOpeningMm[] =
      (this.heatingLayout === 'B-wall' ? HOUSE.facades.east.openings : ARCHIVED_EAST_OPENINGS).map((opening) => ({
        id: opening.id,
        startMm: opening.startYmm,
        widthMm: opening.widthMm,
        heightMm: opening.heightMm,
        sillMm: opening.sillMm,
      }));
    // Garden facade: two flush glazed openings and the loggia bay beside the
    // client's L-shaped corner support (12 Sep 2026).
    const gardenOpenings: readonly FacadeOpeningMm[] = [
      {
        id: loggia.id,
        startMm: loggia.openingStartXmm,
        widthMm: loggia.openingEndXmm - loggia.openingStartXmm,
        heightMm: 2400,
        sillMm: 0,
      },
      ...HOUSE.facades.garden.openings
        .filter((opening) => opening.id !== "GARDEN-01")
        .map((opening) => ({
          id: opening.id,
          startMm: opening.startXmm,
          widthMm: opening.widthMm,
          heightMm: opening.heightMm,
          sillMm: opening.sillMm,
        })),
    ];
    const westOpenings: readonly FacadeOpeningMm[] = [
      {
        id: HOUSE.facades.west.garageWindow.id,
        startMm: HOUSE.facades.west.garageWindow.startYmm,
        widthMm: HOUSE.facades.west.garageWindow.widthMm,
        heightMm: HOUSE.facades.west.garageWindow.heightMm,
        sillMm: HOUSE.facades.west.garageWindow.sillMm,
      },
      {
        id: HOUSE.facades.west.loggiaOpening.id,
        startMm: HOUSE.facades.west.loggiaOpening.startYmm,
        widthMm: HOUSE.facades.west.loggiaOpening.widthMm,
        heightMm: HOUSE.facades.west.loggiaOpening.heightMm,
        sillMm: HOUSE.facades.west.loggiaOpening.sillMm,
      },
    ];
    // Wing west wall ends at 19 535; beyond it the porch is open with the
    // 500 × 500 corner pillar carrying the P03 beam.
    const wingWestOpenings: readonly FacadeOpeningMm[] = [
      {
        id: HOUSE.facades.wingWest.opening.id,
        startMm: HOUSE.facades.wingWest.opening.startYmm,
        widthMm: HOUSE.facades.wingWest.opening.widthMm,
        heightMm: HOUSE.facades.wingWest.opening.heightMm,
        sillMm: HOUSE.facades.wingWest.opening.sillMm,
      },
      {
        id: "PORCH-WEST-OPEN",
        startMm: porch.westOpening.startYmm,
        widthMm: porch.westOpening.endYmm - porch.westOpening.startYmm,
        heightMm: porch.westOpening.heightMm,
        sillMm: 0,
      },
    ];

    // Wall build-up 300 + 200: the insulation wraps every outer corner, so the
    // masonry of one facade stops where the perpendicular facade's insulation
    // begins. Free-standing pieces on the terraces stay solid 500 mm masonry.
    const insulationMm = HOUSE.exteriorWall.insulationMm;
    const west = HOUSE.facades.west.faceXmm;
    const east = HOUSE.facades.east.faceXmm;
    const front = HOUSE.facades.front.faceYmm;
    const garden = HOUSE.facades.garden.faceYmm;
    const loggiaCheekEastXmm = this.loggiaCheekEastXmm();
    this.buildRealisticZFacade(
      "Južná fasáda",
      front,
      HOUSE.originMm.x,
      east,
      -1,
      heightMm,
      frontOpenings,
      this.realisticMaterials.wall,
      { masonryInsetMm: { [west]: west + insulationMm, [east]: east - insulationMm } },
    );
    this.buildRealisticZFacade(
      "Záhradná fasáda",
      garden,
      HOUSE.originMm.x,
      HOUSE.originMm.x + HOUSE.wing.xMm,
      1,
      heightMm,
      gardenOpenings,
      this.realisticMaterials.wall,
      {
        // Long arm of the L-shaped loggia support: exterior on both sides.
        solidMm: [[loggia.cornerPier.startXmm, loggia.cornerPier.endXmm]],
        // Outer corner with the insulated loggia cheek (room 1.10 west wall).
        masonryInsetMm: { [loggia.eastInnerXmm]: loggiaCheekEastXmm },
      },
    );
    this.buildRealisticXFacade(
      "Východná fasáda",
      east,
      HOUSE.originMm.y,
      HOUSE.originMm.y + HOUSE.maximumDepthMm,
      1,
      heightMm,
      eastOpenings,
      this.realisticMaterials.wall,
      {
        // East wall end along the covered porch (P04 east support).
        solidMm: [[porch.glazingFaceYmm, HOUSE.originMm.y + HOUSE.maximumDepthMm]],
        masonryInsetMm: { [front]: front + insulationMm },
      },
    );
    this.buildRealisticXFacade(
      "Garážový štít",
      west,
      HOUSE.originMm.y,
      HOUSE.originMm.y + HOUSE.lowerBar.depthMm,
      -1,
      heightMm,
      westOpenings,
      this.realisticMaterials.wall,
      {
        // Short west arm; the side opening starts flush at the garage wall.
        solidMm: [[loggia.cornerPier.returnStartYmm, loggia.cornerPier.endYmm]],
        masonryInsetMm: {
          [front]: front + insulationMm,
          [loggia.backFaceYmm]: loggia.backFaceYmm - insulationMm,
        },
      },
    );
    this.buildRealisticXFacade(
      "Západná stena krídla",
      HOUSE.facades.wingWest.faceXmm,
      // Carry the vertical insulation into the horizontal garden band at
      // the reentrant corner beside the boys' room.
      HOUSE.facades.wingWest.wallStartYmm - insulationMm,
      porch.frontYmm,
      -1,
      heightMm,
      wingWestOpenings,
      this.realisticMaterials.wall,
      {
        thicknessMm: 500,
        // 500 × 500 corner pillar of the porch portal.
        solidMm: [[porch.westOpening.endYmm, porch.frontYmm]],
        // Outer corner with the insulated porch pier at the glazing line.
        masonryInsetMm: { [porch.glazingFaceYmm]: porch.glazingFaceYmm - insulationMm },
      },
    );

    this.buildGardenLoggia();
    this.buildWingPorch();

    // Larch cladding fields between the flush garden windows (reference look).
    const gardenPortal=HOUSE.facades.garden.openings.find(opening=>opening.id==='GARDEN-02')!;
    for (const [index, span] of [
      { startXmm: 10640, endXmm: gardenPortal.startXmm },
      { startXmm: gardenPortal.startXmm+gardenPortal.widthMm, endXmm: 15840 },
    ].entries()) {
      const widthM = (span.endXmm - span.startXmm) * MM_TO_M;
      const field = boxAtPlan(
        this.scene,
        `Modřínové pole záhradnej fasády ${index + 1}`,
        {
          x: (span.startXmm + span.endXmm) / 2,
          y: HOUSE.facades.garden.faceYmm + 20,
        },
        span.endXmm - span.startXmm,
        40,
        2.75,
        0,
      );
      field.material = this.larchFor(widthM, 2.75, `garden-field-${index}`);
      field.receiveShadows = true;
      field.isPickable = false;
      this.realisticOnly(field);
      this.castShadow(field);
      this.register(field, "building", HOUSE.id);
    }

    for (const opening of HOUSE.facades.front.openings) {
      const style = resolveFacadeOpeningStyle(opening, "FRONT-ENTRY");
      this.buildWindowOnZFace(
        `Výplň otvoru ${opening.id} · D1.1.002`,
        opening.startXmm + opening.widthMm / 2,
        HOUSE.facades.front.faceYmm,
        opening.widthMm,
        opening.heightMm,
        opening.sillMm,
        -1,
        this.realisticMaterials.wall,
        this.realisticMaterials.glassFrame,
        style.kind,
        530,
        style.frameWidthMm,
        opening.id === "FRONT-ENTRY"
          ? { id: opening.id, label: "Hlavné vstupné dvere" }
          : undefined,
      );
    }
    for (const opening of HOUSE.facades.garden.openings) {
      if (opening.id === "GARDEN-01") continue;
      const style = resolveFacadeOpeningStyle(opening, "", "sliding");
      this.buildWindowOnZFace(
        opening.sillMm === 0 ? `Terasové presklenie ${opening.widthMm} · D1.1.002` : `Výplň otvoru ${opening.id} · návrh C`,
        opening.startXmm + opening.widthMm / 2,
        HOUSE.facades.garden.faceYmm,
        opening.widthMm,
        opening.heightMm,
        opening.sillMm,
        1,
        this.realisticMaterials.wall,
        this.realisticMaterials.glassFrame,
        style.kind,
        530,
        style.frameWidthMm,
        style.kind === "sliding" ? { id: opening.id, label: `Terasové posuvné dvere ${opening.id}` } : undefined,
      );
    }
    for (const opening of eastOpenings) {
      this.buildWindowOnXFace(
        `Bočná výplň otvoru ${opening.id} · D1.1.002`,
        HOUSE.facades.east.faceXmm,
        opening.startMm + opening.widthMm / 2,
        opening.widthMm,
        opening.heightMm,
        opening.sillMm,
        1,
        this.realisticMaterials.wall,
        this.realisticMaterials.glassFrame,
        opening.id === "EAST-03" ? "door" : "window",
        530,
        opening.id === "EAST-03"
          ? { id: opening.id, label: "Bočné dvere technickej miestnosti", layout:'SINGLE_LEAF_OUTWARD',
              hinge:this.archiveRoof?'SOUTH_JAMB':SERVICE_CORE_REVISION.exteriorDoorRevision.hinge }
          : undefined,
        undefined,
        opening.id === "EAST-04" ? KITCHEN_ISLAND.eastReturnWorktopRectMm.x1 + 2 : undefined,
      );
    }
    const garageSideWindow = HOUSE.facades.west.garageWindow;
    this.buildWindowOnXFace(
      `Bočné garážové okno ${garageSideWindow.id} · podľa FRONT-02`,
      HOUSE.facades.west.faceXmm,
      garageSideWindow.startYmm + garageSideWindow.widthMm / 2,
      garageSideWindow.widthMm,
      garageSideWindow.heightMm,
      garageSideWindow.sillMm,
      -1,
      this.realisticMaterials.wall,
      this.realisticMaterials.glassFrame,
      "window",
    );
    // Wing west sliding glazing onto the terrace walkway.
    this.buildWindowOnXFace(
      "Terasové posuvné presklenie 2 250 · D1.1.002",
      HOUSE.facades.wingWest.faceXmm,
      HOUSE.facades.wingWest.opening.startYmm + HOUSE.facades.wingWest.opening.widthMm / 2,
      HOUSE.facades.wingWest.opening.widthMm,
      HOUSE.facades.wingWest.opening.heightMm,
      HOUSE.facades.wingWest.opening.sillMm,
      -1,
      this.realisticMaterials.wall,
      this.realisticMaterials.glassFrame,
      "sliding",
      500,
      {
        id: HOUSE.facades.wingWest.opening.id,
        label: "Posuvné dvere z obývacej izby na terasu",
      },
      HOUSE.facades.wingWest.opening.frameWidthMm,
    );
  }

  /** Interior fit-out of 1.NP traced from D1.1.002 (see twin-interior.ts). */
  private buildInteriorFitOut() {
    buildInterior({
      heatingLayout:this.heatingLayout,
      livingLayout:this.livingLayout,
      archivedLiving:this.wingEnd===ARCHIVED_WING_END,
      scene: this.scene,
      anisotropy: this.renderQuality.anisotropy,
      wall: this.realisticMaterials.wall,
      soffit: this.realisticMaterials.soffit,
      glassFrame: this.realisticMaterials.glassFrame,
      chimneyMetal: this.realisticMaterials.chimneyMetal,
      timber: this.realisticMaterials.timber,
      register: (mesh, layer, entityId) => this.register(mesh, layer, entityId),
      realisticOnly: (mesh) => this.realisticOnly(mesh),
      castShadow: (mesh) => this.castShadow(mesh),
      registerAnimatedDoor: (door: AnimatedDoorRegistration) =>
        this.doors.register(door),
    });
    // Kitchen work lighting is switched on in the inhabited preview. Keeping
    // allocation here leaves the headless plan builder network-free.
    this.setInteriorLightingNightAlpha(1);
  }

  /**
   * West face of the garage spine wall that carries on as the masonry of the
   * loggia's east cheek (room 1.10 west wall). The insulation on the loggia
   * side fills the distance to the documented loggia face.
   */
  private loggiaCheekEastXmm() {
    const loggia = HOUSE.porches.gardenLoggia;
    const spine = INTERIOR_WALLS.find(
      (wall) =>
        wall.rectMm.x0 > loggia.eastInnerXmm &&
        wall.rectMm.x0 < loggia.eastInnerXmm + HOUSE.exteriorWall.masonryMm &&
        wall.rectMm.y0 < loggia.backFaceYmm &&
        wall.rectMm.y1 > loggia.backFaceYmm,
    );
    return spine?.rectMm.x0 ?? loggia.eastInnerXmm + HOUSE.exteriorWall.insulationMm;
  }

  /** Active garden loggia, shortened to 1 953 mm by the garage-depth revision. */
  private buildGardenLoggia() {
    const loggia = HOUSE.porches.gardenLoggia;
    const soffitM = loggia.soffitElevationMm * MM_TO_M;
    const cheekEastXmm = this.loggiaCheekEastXmm();

    // Wrap the exposed north end of the garage gable. Its masonry stops
    // behind this 200 mm cap; the back-wall insulation continues flush to
    // the east. The cap follows the full gable height above the loggia soffit.
    const west = HOUSE.facades.west.faceXmm;
    const insulationMm = HOUSE.exteriorWall.insulationMm;
    const gableCap = boxAtPlan(
      this.scene,
      "Lodžia · západné nárožie · izolácia",
      {
        x: west + (insulationMm + FACADE_SHELL_THICKNESS_MM) / 2,
        y: loggia.backFaceYmm - insulationMm / 2,
      },
      FACADE_SHELL_THICKNESS_MM - insulationMm,
      insulationMm,
      EAVES_M,
      0,
    );
    gableCap.material = this.realisticMaterials.wall;
    gableCap.receiveShadows = true;
    this.realisticOnly(gableCap);
    this.castShadow(gableCap);
    this.register(gableCap, "building", HOUSE.id);

    const backOpenings: readonly FacadeOpeningMm[] = [
      {
        id: loggia.backDoor.id,
        startMm: loggia.backDoor.startXmm,
        widthMm: loggia.backDoor.widthMm,
        heightMm: loggia.backDoor.heightMm,
        sillMm: loggia.backDoor.sillMm,
      },
    ];
    // Back wall of the garage towards the loggia: 300 mm masonry on the garage
    // side, 200 mm insulation on the loggia side. The masonry overlaps the
    // gable shell by 30 mm like every facade; the insulation starts at the
    // gable's inner face, flush with the insulated cap of its exposed end.
    const backWallOptions = this.facadeLayerOptions(HOUSE.exteriorWall.totalMm, {
      insulationInsetMm: { [loggia.cornerPier.startXmm + 500]: loggia.cornerPier.startXmm + FACADE_SHELL_THICKNESS_MM },
    });
    for (const [index, segment] of segmentFacadeMm(
      loggia.cornerPier.startXmm + 500,
      loggia.eastInnerXmm,
      loggia.soffitElevationMm,
      backOpenings,
    ).entries()) {
      for (const layer of exteriorWallLayers(segment, backWallOptions)) {
        const mesh = boxAtPlan(
          this.scene,
          `Lodžia · zadná stena ${index + 1} · ${WALL_LAYER_LABEL[layer.kind]}`,
          {
            x: (layer.startMm + layer.endMm) / 2,
            y: loggia.backFaceYmm - layer.offsetMm - layer.depthMm / 2,
          },
          layer.endMm - layer.startMm,
          layer.depthMm,
          (layer.topMm - layer.bottomMm) * MM_TO_M,
          layer.bottomMm * MM_TO_M,
        );
        mesh.material = this.realisticMaterials.wall;
        mesh.receiveShadows = true;
        this.realisticOnly(mesh);
        this.register(mesh, "building", HOUSE.id);
      }
    }
    // Close the gap to the garage spine with masonry behind the insulation.
    // The cheek wraps the last 200 mm of this junction, continuously meeting
    // the back-wall insulation instead of touching it at a single point.
    const cornerMasonryDepthMm = HOUSE.exteriorWall.totalMm - insulationMm;
    const corner = boxAtPlan(
      this.scene,
      "Lodžia · zadná stena · roh pri stene spálne",
      {
        x: (loggia.eastInnerXmm + cheekEastXmm) / 2,
        y: loggia.backFaceYmm - insulationMm - cornerMasonryDepthMm / 2,
      },
      cheekEastXmm - loggia.eastInnerXmm,
      cornerMasonryDepthMm,
      soffitM,
      0,
    );
    corner.material = this.realisticMaterials.wall;
    corner.receiveShadows = true;
    this.realisticOnly(corner);
    this.register(corner, "building", HOUSE.id);
    // Larch cladding band on the back wall (7 236 – 9 086 per plan).
    const larchWidthM = (loggia.backLarch.endXmm - loggia.backLarch.startXmm) * MM_TO_M;
    const backLarch = boxAtPlan(
      this.scene,
      "Lodžia · modřínový obklad zadnej steny",
      {
        x: (loggia.backLarch.startXmm + loggia.backLarch.endXmm) / 2,
        y: loggia.backFaceYmm + 18,
      },
      loggia.backLarch.endXmm - loggia.backLarch.startXmm,
      36,
      soffitM,
      0,
    );
    backLarch.material = this.larchFor(larchWidthM, soffitM, "loggia-back");
    backLarch.receiveShadows = true;
    backLarch.isPickable = false;
    this.realisticOnly(backLarch);
    this.register(backLarch, "building", HOUSE.id);

    this.buildWindowOnZFace(
      "Lodžia · presklené dvere 1 250 · D1.1.002",
      loggia.backDoor.startXmm + loggia.backDoor.widthMm / 2,
      loggia.backFaceYmm,
      loggia.backDoor.widthMm,
      loggia.backDoor.heightMm,
      loggia.backDoor.sillMm,
      1,
      this.realisticMaterials.wall,
      this.realisticMaterials.glassFrame,
      "door",
      530,
      undefined,
      { id: loggia.backDoor.id, label: "Dvere zo záhradnej lodžie" },
    );

    // East inner cheek of the loggia (room 1.10 west wall): the garage spine
    // wall is its masonry, this is the insulation on the loggia side, flush
    // with the spine, wrapping into the back-wall band and reaching the garden facade line.
    const cheekStartYmm = loggia.backFaceYmm - insulationMm;
    const cheek = boxAtPlan(
      this.scene,
      "Lodžia · východná bočná stena · izolácia",
      { x: (loggia.eastInnerXmm + cheekEastXmm) / 2, y: (cheekStartYmm + loggia.faceYmm) / 2 },
      cheekEastXmm - loggia.eastInnerXmm,
      loggia.faceYmm - cheekStartYmm,
      EAVES_M,
      0,
    );
    cheek.material = this.realisticMaterials.wall;
    cheek.receiveShadows = true;
    this.realisticOnly(cheek);
    this.castShadow(cheek);
    this.register(cheek, "building", HOUSE.id);

    // Flat white soffit over the loggia.
    const soffit = boxAtPlan(
      this.scene,
      "Lodžia · podhľad +2,750",
      {
        x: (loggia.cornerPier.startXmm + loggia.eastInnerXmm) / 2,
        y: (loggia.backFaceYmm + loggia.faceYmm) / 2,
      },
      loggia.eastInnerXmm - loggia.cornerPier.startXmm,
      loggia.faceYmm - loggia.backFaceYmm,
      0.06,
      soffitM,
    );
    soffit.material = this.realisticMaterials.soffit;
    soffit.isPickable = false;
    this.realisticOnly(soffit);
    this.register(soffit, "building", HOUSE.id);
  }

  /** O11, including the plaster return between the sloping frame and ceiling. */
  private buildFlushGableWindow() {
    const face = this.wingEnd.glazingFaceYmm;
    const plane = face - 150;
    const solid = (name:string, profile:[number,number][], from:number, to:number) => {
      const mesh = verticalProfileSolid(this.scene, name, "Y",
        profile.map(([alongMm,elevationMm])=>({alongMm,elevationMm})), from, to);
      mesh.checkCollisions = true;
      return mesh;
    };
    const profiles = gableWindowProfiles;
    // The previous solid has identical outer bounds but a different cutout.
    // Its cached ArchViz mesh must not replace the new reveal.
    const closure = solid("Krytá terasa · štít nad vencom · interiérová omietka · O11 rovnobežne s podhľadom",
      profiles.plaster, face-HOUSE.exteriorWall.totalMm, face);
    closure.material = this.realisticMaterials.wall;
    closure.receiveShadows = true;
    this.realisticOnly(closure);
    this.register(closure, "building", HOUSE.id);
    const name="Štítový trojuholníkový svetlík · ";
    const pane = solid(name+"zasklenie", profiles.pane, plane-12, plane+12);
    this.appearance(pane, this.materials.glass, this.realisticMaterials.glass);
    pane.isPickable = false;
    this.register(pane, "building");
    for (const [label, profile] of [
      ["spodný priečnik",profiles.bottom],
      ["zvislý stĺpik",profiles.upright],
      ["šikmý rám",profiles.diagonal],
    ] as const) {
      const bar = solid(name+label+" · O11",profile,plane-50,plane+50);
      bar.material = this.realisticMaterials.glassFrame;
      bar.isPickable = false;
      this.realisticOnly(bar);
      this.castShadow(bar);
      this.register(bar, "building");
    }
  }

  /** The fixed pane O8 and the triangular light O11 share both jambs. */
  private buildPorchCurtainWall() {
    const porch = this.wingEnd;
    const glazing = porch.glazing;
    const gable = porch.gableWindow;
    const beam = porch.ringBeam;
    const faceYmm = porch.glazingFaceYmm;
    const frame = this.realisticMaterials.glassFrame;
    const vaultWallMm = 2750;
    const vaultRidgeMm = 4850;
    const ridgeXmm = HOUSE.originMm.x + HOUSE.wing.xMm + HOUSE.roof.wingHalfSpanMm;
    const westXmm = 21543;
    const vaultAt = (xMm: number) =>
      vaultRidgeMm -
      (vaultRidgeMm - vaultWallMm) *
        Math.min(1, Math.abs(xMm - ridgeXmm) / (ridgeXmm - westXmm));
    const planeYmm = faceYmm - 150;
    const barDepthMm = 100;
    const barWidthMm = 70;

    // ---- fixed pane 0 → +2,750 (real joinery, no sash, no door)
    this.buildWindowOnZFace(
      porch===ARCHIVED_WING_END ? "Krytá terasa · pevné presklenie 2 000 · revízia 22. 8. 2026"
        : `Krytá terasa · pevné presklenie ${glazing.widthMm.toLocaleString("sk-SK").replaceAll("\u00a0"," ")} · R25`,
      glazing.startXmm + glazing.widthMm / 2,
      faceYmm,
      glazing.widthMm,
      glazing.heightMm,
      glazing.sillMm,
      1,
      this.realisticMaterials.wall,
      frame,
      "fixed",
      500,
    );

    // ---- masonry below the ring beam: west pier and the back wall, both in
    // the real build-up (300 mm masonry to the room, 200 mm insulation to the
    // porch). The insulation wraps the outer corner onto the wing west wall
    // and runs to the east facade's insulation; the ring beam stays one band.
    const wall = HOUSE.exteriorWall;
    const masonry = (
      label: string,
      startXmm: number,
      endXmm: number,
      bottomMm: number,
      topMm: number,
      insulationSpan?: readonly [number, number],
    ) => {
      const layers = insulationSpan
        ? [
            { suffix: ` · ${WALL_LAYER_LABEL.masonry}`, x0: startXmm, x1: endXmm, offsetMm: wall.insulationMm, depthMm: wall.totalMm - wall.insulationMm },
            { suffix: ` · ${WALL_LAYER_LABEL.insulation}`, x0: insulationSpan[0], x1: insulationSpan[1], offsetMm: 0, depthMm: wall.insulationMm },
          ]
        : [{ suffix: "", x0: startXmm, x1: endXmm, offsetMm: 0, depthMm: wall.totalMm }];
      for (const layer of layers) {
        const block = boxAtPlan(
          this.scene,
          `${label}${layer.suffix}`,
          { x: (layer.x0 + layer.x1) / 2, y: faceYmm - layer.offsetMm - layer.depthMm / 2 },
          layer.x1 - layer.x0,
          layer.depthMm,
          (topMm - bottomMm) * MM_TO_M,
          bottomMm * MM_TO_M,
        );
        block.material = this.realisticMaterials.wall;
        block.receiveShadows = true;
        block.checkCollisions = true;
        this.castShadow(block);
        this.realisticOnly(block);
        this.register(block, "building", HOUSE.id);
      }
      const widthM = (endXmm - startXmm) * MM_TO_M;
      const heightM = (topMm - bottomMm) * MM_TO_M;
      const larch = boxAtPlan(
        this.scene,
        `${label} · modřínový obklad`,
        { x: (startXmm + endXmm) / 2, y: faceYmm + 18 },
        endXmm - startXmm,
        36,
        heightM,
        bottomMm * MM_TO_M,
      );
      larch.material = this.larchFor(widthM, heightM, `porch-${startXmm}-${bottomMm}`);
      larch.receiveShadows = true;
      larch.isPickable = false;
      this.realisticOnly(larch);
      this.register(larch, "building", HOUSE.id);
    };
    masonry("Krytá terasa · murovaný pilier pri rohu", porch.westPier.startXmm, porch.westPier.endXmm, 0, beam.bottomMm, [HOUSE.facades.wingWest.faceXmm, porch.westPier.endXmm]);
    masonry("Krytá terasa · plná zadná stena", porch.backWall.startXmm, porch.backWall.endXmm, 0, porch.backWall.topMm, [porch.backWall.startXmm, HOUSE.facades.east.faceXmm - wall.insulationMm]);
    // Ring beam band across the whole end wall, closed above the pane.
    masonry("Krytá terasa · pás venca +2,750 → +3,050", beam.spanStartXmm, beam.spanEndXmm, beam.bottomMm, beam.topMm);

    if (porch!==ARCHIVED_WING_END) return this.buildFlushGableWindow();

    // Historical gable with its original plaster and frame profiles.
    const closure = verticalProfileSolid(
      this.scene,
      "Krytá terasa · štít nad vencom · interiérová omietka",
      "Y",
      [
        { alongMm: westXmm, elevationMm: beam.topMm },
        { alongMm: porch.backWall.endXmm + 1, elevationMm: beam.topMm },
        { alongMm: ridgeXmm, elevationMm: vaultAt(ridgeXmm) },
        { alongMm: gable.endXmm, elevationMm: vaultAt(gable.endXmm) },
        { alongMm: gable.endXmm, elevationMm: gable.bottomMm },
        { alongMm: gable.startXmm, elevationMm: gable.bottomMm },
        { alongMm: gable.startXmm, elevationMm: vaultAt(gable.startXmm) },
      ],
      faceYmm - 500,
      faceYmm,
    );
    closure.material = this.realisticMaterials.wall;
    closure.receiveShadows = true;
    closure.checkCollisions = true;
    this.realisticOnly(closure);
    this.register(closure, "building", HOUSE.id);

    // ---- triangular light above the band: base = pane width, apex on the
    // east edge at the vault line, hypotenuse along the ceiling slope.
    const apexMm = vaultAt(gable.apexXmm) - 30;
    const x0 = gable.startXmm;
    const x1 = gable.endXmm;
    const baseMm = gable.bottomMm;
    const pane = verticalProfileSolid(
      this.scene,
      "Štítový trojuholníkový svetlík · zasklenie",
      "Y",
      [
        { alongMm: x0 + barWidthMm, elevationMm: baseMm + barWidthMm },
        { alongMm: x1 - barWidthMm, elevationMm: baseMm + barWidthMm },
        { alongMm: x1 - barWidthMm, elevationMm: apexMm - barWidthMm },
      ],
      planeYmm - 12,
      planeYmm + 12,
    );
    this.appearance(pane, this.materials.glass, this.realisticMaterials.glass);
    pane.isPickable = false;
    pane.checkCollisions = true;
    retainOriginalSurfaceCollider(pane, collider => this.register(collider, 'building', HOUSE.id));
    // Two millimetres of glazing joint separate the glass edge from its
    // bottom rail and vertical mullion; their exposed end caps cannot fight.
    const panePositions = pane.getVerticesData(VertexBuffer.PositionKind)!;
    const paneBounds = pane.getBoundingInfo().boundingBox;
    const paneCenter = paneBounds.center;
    const paneSize = paneBounds.maximum.subtract(paneBounds.minimum);
    const paneScaleX = (paneSize.x - .004) / paneSize.x;
    // verticalProfileSolid pitches its local XZ profile upright; local Y
    // is the extrusion thickness, so only X and Z receive the glazing joint.
    const paneScaleZ = (paneSize.z - .004) / paneSize.z;
    const insetPanePositions = Array.from(panePositions);
    for (let i = 0; i < insetPanePositions.length; i += 3) {
      insetPanePositions[i] = paneCenter.x + (insetPanePositions[i] - paneCenter.x) * paneScaleX;
      insetPanePositions[i + 2] = paneCenter.z + (insetPanePositions[i + 2] - paneCenter.z) * paneScaleZ;
    }
    pane.makeGeometryUnique();
    pane.setVerticesData(VertexBuffer.PositionKind, insetPanePositions);
    const paneNormals = Array.from(pane.getVerticesData(VertexBuffer.NormalKind)!);
    for (let i = 0; i < paneNormals.length; i += 3) {
      const normal = new Vector3(paneNormals[i] / paneScaleX, paneNormals[i + 1], paneNormals[i + 2] / paneScaleZ).normalize();
      paneNormals.splice(i, 3, normal.x, normal.y, normal.z);
    }
    pane.setVerticesData(VertexBuffer.NormalKind, paneNormals);
    pane.refreshBoundingInfo({ applySkeleton: false, applyMorph: false });
    pane.metadata = { ...pane.metadata, surfaceConstructiveRepair: 'gable-glazing-2mm-joint' };
    this.register(pane, "building");
    const bottomRail = boxAtPlan(
      this.scene,
      "Štítový trojuholníkový svetlík · spodný priečnik",
      { x: (x0 + x1) / 2, y: planeYmm },
      x1 - x0,
      barDepthMm,
      barWidthMm * MM_TO_M,
      baseMm * MM_TO_M,
    );
    const post = boxAtPlan(
      this.scene,
      "Štítový trojuholníkový svetlík · zvislý stĺpik",
      { x: x1 - barWidthMm / 2, y: planeYmm },
      barWidthMm,
      barDepthMm,
      (apexMm - baseMm) * MM_TO_M,
      baseMm * MM_TO_M,
    );
    const runM = (x1 - x0) * MM_TO_M;
    const riseM = (apexMm - baseMm) * MM_TO_M;
    const rail = boxAtPlan(
      this.scene,
      "Štítový trojuholníkový svetlík · šikmý rám",
      { x: (x0 + x1) / 2, y: planeYmm },
      Math.round(Math.hypot(runM, riseM) * 1000) + barWidthMm,
      barDepthMm,
      barWidthMm * MM_TO_M,
      ((baseMm + apexMm) / 2) * MM_TO_M - (barWidthMm / 2) * MM_TO_M,
    );
    rail.rotation.z = Math.atan2(riseM, runM);
    for (const bar of [bottomRail, post, rail]) {
      bar.material = frame;
      bar.isPickable = false;
      bar.checkCollisions = true;
      this.realisticOnly(bar);
      this.castShadow(bar);
      this.register(bar, "building", HOUSE.id);
    }
  }

  /** Covered gable porch of the wing — glazing recessed 2.5 m (D1.1.002). */
  private buildWingPorch() {
    const porch = this.wingEnd;
    const roof = this.roof;
    const roofParameters = roof.parameters;
    const roofRenderPlan = deriveJoinedRoofRenderPlan(roof);
    const clearanceMm = porch.ceilingClearanceMm;

    this.buildPorchCurtainWall();

    // Shared geometry of the boarded roof soffit ("podbitka"): a 45 mm slab
    // whose centreline runs one ceiling clearance under the roof planes.
    const soffitThicknessMm = 45;
    const wingRunMm = HOUSE.roof.wingHalfSpanMm;
    const wingRiseMm = HOUSE.ridgeElevationMm - HOUSE.eavesElevationMm;
    const wingSlopeMm = Math.hypot(wingRunMm, wingRiseMm);
    // Vertical drop from the metal sheet down to the slab underside.
    const soffitUndersideDropMm =
      clearanceMm + (soffitThicknessMm / 2) * (wingSlopeMm / wingRunMm);

    // Larch lining on the east porch cheek (inner face of the east wall).
    // The rendered facade shell is 530 mm deep, so its inner face stands
    // 30 mm proud of the documented 500 mm wall — the previous 36 mm board
    // was completely buried inside it. The board now stands proud of the
    // rendered face and reaches 36 mm past the documented inner plane, which
    // also swallows the P04 head's west face that used to be coplanar with
    // the lining and z-fight it. Front/back edges tuck behind neighbouring
    // finishes instead of sharing their planes, and the top hides inside the
    // boarded soffit slab.
    const liningBoardMm = 36;
    const liningWestXmm =
      HOUSE.facades.east.faceXmm - FACADE_SHELL_THICKNESS_MM - liningBoardMm;
    const liningEastXmm = porch.eastWallInnerXmm + liningBoardMm;
    const liningStartYmm = porch.glazingFaceYmm + 25;
    const liningEndYmm = roofRenderPlan.wingPorch.larchSoffitEndYmm;
    const liningTopM =
      (wingOuterRoofHeightMm(liningWestXmm, roofParameters) -
        soffitUndersideDropMm +
        5) *
      MM_TO_M;
    const eastLining = boxAtPlan(
      this.scene,
      "Krytá terasa · modřínový obklad východnej steny",
      {
        x: (liningWestXmm + liningEastXmm) / 2,
        y: (liningStartYmm + liningEndYmm) / 2,
      },
      liningEastXmm - liningWestXmm,
      liningEndYmm - liningStartYmm,
      liningTopM,
      0,
    );
    eastLining.material = this.larchFor(
      (liningEndYmm - liningStartYmm) * MM_TO_M,
      liningTopM,
      "porch-cheek",
    );
    eastLining.receiveShadows = true;
    eastLining.isPickable = false;
    this.realisticOnly(eastLining);
    this.register(eastLining, "building", HOUSE.id);

    // The porch is open to the roof: instead of a flat ceiling, two boarded
    // panels follow the wing roof planes up to the ridge, so the space reads
    // as tall and uncovered from the garden.
    const porchDepthMm =
      roofRenderPlan.wingPorch.larchSoffitEndYmm -
      roofRenderPlan.wingPorch.larchSoffitStartYmm;
    const porchCenterYmm =
      (roofRenderPlan.wingPorch.larchSoffitStartYmm +
        roofRenderPlan.wingPorch.larchSoffitEndYmm) /
      2;
    // Tilting the slab to the roof pitch swings its section corners ±13 mm
    // past the plan ends. Insetting the eave ends keeps the rotated box flush
    // with the west eave line and inside the east facade instead of poking
    // out of both; at the ridge the two panels simply overlap under the cap.
    const slabCornerPokeMm = Math.ceil(
      (soffitThicknessMm / 2) * (wingRiseMm / wingSlopeMm),
    );
    for (const [index, slope] of [
      {
        name: "západná",
        startXmm: roofParameters.wingInnerEaveXmm + slabCornerPokeMm,
        endXmm: roofParameters.wingRidgeXmm,
        heightAt: wingInnerRoofHeightMm,
      },
      {
        name: "východná",
        startXmm: roofParameters.wingRidgeXmm,
        endXmm: roofParameters.maxXmm - slabCornerPokeMm,
        heightAt: wingOuterRoofHeightMm,
      },
    ].entries()) {
      const startM =
        (slope.heightAt(slope.startXmm, roofParameters) - clearanceMm) * MM_TO_M;
      const endM =
        (slope.heightAt(slope.endXmm, roofParameters) - clearanceMm) * MM_TO_M;
      const runM = (slope.endXmm - slope.startXmm) * MM_TO_M;
      const riseM = endM - startM;
      const lengthM = Math.hypot(runM, riseM);
      const thicknessM = soffitThicknessMm * MM_TO_M;
      const panel = boxAtPlan(
        this.scene,
        `Krytá terasa · ${slope.name} strešná podbitka`,
        { x: (slope.startXmm + slope.endXmm) / 2, y: porchCenterYmm },
        Math.round(lengthM * 1000),
        porchDepthMm,
        thicknessM,
        (startM + endM) / 2 - thicknessM / 2,
      );
      panel.rotation.z = Math.atan2(riseM, runM);
      panel.material = this.larchFor(lengthM, porchDepthMm * MM_TO_M, `porch-ceiling-${index}`);
      panel.receiveShadows = true;
      panel.isPickable = false;
      this.realisticOnly(panel);
      this.register(panel, "building", HOUSE.id);
    }

    // P04 portal supports: continue both white supports above the +3,125
    // wall crown with a sloped head parallel to the roof plane. The head
    // stops one ceiling clearance under the metal sheet — its top lands
    // inside the boarded soffit slab instead of z-fighting the roof, which
    // used to flicker as white patches in the anthracite sheet.
    for (const headProfile of deriveWingPorchPortalHeadProfiles(roofParameters)) {
      const head = verticalProfileSolid(
        this.scene,
        `${headProfile.id} · hlava podpory portálu P04`,
        "Y",
        headProfile.profile,
        headProfile.startYmm,
        headProfile.endYmm,
      );
      head.material = this.realisticMaterials.wall;
      head.receiveShadows = true;
      head.isPickable = false;
      head.checkCollisions = true;
      this.realisticOnly(head);
      this.castShadow(head);
      this.register(head, "building", HOUSE.id);
    }

    // Two concrete entry steps down to the lawn (reference photograph).
    for (const [index, step] of [
      { y0: porch.frontYmm, y1: porch.frontYmm + 380, top: 0.015 },
      {
        y0: porch.frontYmm + 380,
        y1: porch.frontYmm + 760,
        top: GROUND_Y + 0.01,
      },
    ].entries()) {
      const stepMesh = boxAtPlan(
        this.scene,
        `Krytá terasa · betónový stupeň ${index + 1}`,
        { x: 24540, y: (step.y0 + step.y1) / 2 },
        2400,
        step.y1 - step.y0,
        0.07,
        step.top - 0.07,
      );
      stepMesh.material = this.realisticMaterials.concrete;
      stepMesh.receiveShadows = true;
      stepMesh.isPickable = false;
      markWalkSurface(
        stepMesh,
        "exterior",
        `porch-step-${index + 1}`,
      );
      this.realisticOnly(stepMesh);
      this.register(stepMesh, "building");
    }
  }

  /**
   * Facade segments are built in their real build-up (client, 11. 9. 2026):
   * masonry on the room side and 200 mm contact insulation on the outer face,
   * or one solid block where the wall stands free on a terrace. Both layers
   * share the render finish; the split exists for the documentation, which
   * reads the shell straight from these meshes.
   */
  private facadeLayerOptions(
    thicknessMm: number,
    shell?: Pick<WallLayerOptions, "solidMm" | "masonryInsetMm" | "insulationInsetMm">,
  ): WallLayerOptions {
    return { thicknessMm, insulationMm: HOUSE.exteriorWall.insulationMm, ...shell };
  }

  private buildRealisticZFacade(
    name: string,
    faceYmm: number,
    startXmm: number,
    endXmm: number,
    outwardY: -1 | 1,
    heightMm: number,
    openings: readonly FacadeOpeningMm[],
    finish: PBRMaterial,
    shell?: Pick<WallLayerOptions, "solidMm" | "masonryInsetMm" | "insulationInsetMm"> & { thicknessMm?: number },
  ) {
    const options = this.facadeLayerOptions(shell?.thicknessMm ?? FACADE_SHELL_THICKNESS_MM, shell);
    for (const [index, segment] of segmentFacadeMm(startXmm, endXmm, heightMm, openings).entries()) {
      for (const layer of exteriorWallLayers(segment, options)) {
        const mesh = boxAtPlan(
          this.scene,
          `${name} · úsek ${index + 1} · ${WALL_LAYER_LABEL[layer.kind]}`,
          {
            x: (layer.startMm + layer.endMm) / 2,
            y: faceYmm - outwardY * (layer.offsetMm + layer.depthMm / 2),
          },
          layer.endMm - layer.startMm,
          layer.depthMm,
          (layer.topMm - layer.bottomMm) * MM_TO_M,
          layer.bottomMm * MM_TO_M,
        );
        mesh.material = finish;
        mesh.receiveShadows = true;
        this.castShadow(mesh);
        this.realisticOnly(mesh);
        this.register(mesh, "building", HOUSE.id);
      }
    }
  }

  private buildRealisticXFacade(
    name: string,
    faceXmm: number,
    startYmm: number,
    endYmm: number,
    outwardX: -1 | 1,
    heightMm: number,
    openings: readonly FacadeOpeningMm[],
    finish: PBRMaterial,
    shell?: Pick<WallLayerOptions, "solidMm" | "masonryInsetMm" | "insulationInsetMm"> & { thicknessMm?: number },
  ) {
    const options = this.facadeLayerOptions(shell?.thicknessMm ?? FACADE_SHELL_THICKNESS_MM, shell);
    for (const [index, segment] of segmentFacadeMm(startYmm, endYmm, heightMm, openings).entries()) {
      for (const layer of exteriorWallLayers(segment, options)) {
        const label = `${name} · úsek ${index + 1} · ${WALL_LAYER_LABEL[layer.kind]}`;
        let opening = null;
        if (this.heatingLayout === 'B-wall' && faceXmm === HEATING_MODELS['B-wall'].flue.stack.facadeXmm) {
          const x1 = faceXmm - layer.offsetMm;
          const r = { x0:x1-layer.depthMm, x1, y0:layer.startMm, y1:layer.endMm };
          opening = serviceWallOpening(this.scene, label, r, layer.bottomMm, layer.topMm);
        }
        const mesh = opening ?? boxAtPlan(
          this.scene, label,
          {
            x: faceXmm - outwardX * (layer.offsetMm + layer.depthMm / 2),
            y: (layer.startMm + layer.endMm) / 2,
          },
          layer.depthMm,
          layer.endMm - layer.startMm,
          (layer.topMm - layer.bottomMm) * MM_TO_M,
          layer.bottomMm * MM_TO_M,
        );
        mesh.material = finish;
        mesh.receiveShadows = true;
        this.castShadow(mesh);
        this.realisticOnly(mesh);
        this.register(mesh, "building", HOUSE.id);
      }
    }
  }

  private openingContext() {
    return {
      scene: this.scene,
      materials: {
        glass: this.realisticMaterials.glass,
        technicalGlass: this.materials.glass,
        sillInterior: this.realisticMaterials.sillInterior,
        sillExterior: this.realisticMaterials.fenceMetal,
        handle: this.realisticMaterials.chimneyMetal,
        doorLeaf: this.realisticMaterials.roofEdge,
        curtain: this.realisticMaterials.curtain,
        track: this.realisticMaterials.glassFrame,
      },
      register: (mesh: AbstractMesh, layer: LayerId, entityId?: string) =>
        this.register(mesh, layer, entityId),
      realisticOnly: (mesh: AbstractMesh) => this.realisticOnly(mesh),
      castShadow: (mesh: AbstractMesh) => this.castShadow(mesh),
      appearance: (mesh: AbstractMesh, technical: Material, realistic: Material) =>
        this.appearance(mesh, technical, realistic),
      registerAnimatedDoor: (door: AnimatedDoorRegistration) =>
        this.doors.register(door),
    };
  }

  private buildWindowOnZFace(
    name: string,
    centerXmm: number,
    faceYmm: number,
    widthMm: number,
    heightMm: number,
    sillMm: number,
    outwardY: -1 | 1,
    _revealMaterial: PBRMaterial,
    frameMaterial?: PBRMaterial,
    kind: OpeningVisualKind = sillMm === 0 ? "sliding" : "window",
    wallThicknessMm = 530,
    frameWidthMm?: number,
    interaction?: OpeningInteraction,
  ) {
    buildOpening(this.openingContext(), {
      name,
      axis: "Z",
      faceMm: faceYmm,
      centerMm: centerXmm,
      widthMm,
      heightMm,
      sillMm,
      outward: outwardY,
      wallThicknessMm,
      kind,
      frameMaterial: frameMaterial ?? this.realisticMaterials.glassFrame,
      frameWidthMm,
      entityId: interaction?.id ?? HOUSE.id,
      interaction,
    });
  }

  private buildWindowOnXFace(
    name: string,
    faceXmm: number,
    centerYmm: number,
    widthMm: number,
    heightMm: number,
    sillMm: number,
    outwardX: -1 | 1,
    _revealMaterial: PBRMaterial,
    frameMaterial?: PBRMaterial,
    kind: OpeningVisualKind = sillMm === 0 ? "sliding" : "window",
    wallThicknessMm = 530,
    interaction?: OpeningInteraction,
    frameWidthMm?: number,
    interiorSillFrontMm?: number,
  ) {
    buildOpening(this.openingContext(), {
      name,
      axis: "X",
      faceMm: faceXmm,
      centerMm: centerYmm,
      widthMm,
      heightMm,
      sillMm,
      outward: outwardX,
      wallThicknessMm,
      kind,
      frameWidthMm,
      interiorSillFrontMm,
      frameMaterial: frameMaterial ?? this.realisticMaterials.glassFrame,
      entityId: interaction?.id ?? HOUSE.id,
      interaction,
    });
  }

  private buildDeckZone(zone: DeckZone) {
    const thicknessM = DECK_BOARD_LAYOUT.thicknessMm * MM_TO_M;
    const topM = DECK_BOARD_LAYOUT.topMm * MM_TO_M;
    const material = this.realisticMaterials.deck.clone(
      `${zone.id} · PBR materiál`,
    ) as PBRMaterial;
    const baseAlbedo = this.realisticMaterials.deck.albedoTexture as Texture | null;
    if (baseAlbedo) {
      const albedo = baseAlbedo.clone() as Texture;
      albedo.uScale = 1;
      albedo.vScale = 1;
      material.albedoTexture = albedo;
    }
    const baseBump = this.realisticMaterials.deck.bumpTexture as Texture | null;
    if (baseBump) {
      const bump = baseBump.clone() as Texture;
      bump.uScale = 1;
      bump.vScale = 1;
      material.bumpTexture = bump;
    }

    for (const [rectIndex, rect] of zone.rectsMm.entries()) {
      const underlay = boxAtPlan(
        this.scene,
        `${zone.label} · podkladový rošt`,
        { x: (rect.x0 + rect.x1) / 2, y: (rect.y0 + rect.y1) / 2 },
        rect.x1 - rect.x0,
        rect.y1 - rect.y0,
        0.02,
        topM - thicknessM - 0.021,
      );
      underlay.material = this.realisticMaterials.interiorDark;
      underlay.isPickable = false;
      // The continuous underlay closes plank gaps for the height probe; its
      // metadata offset resolves the visible board top exactly at +20 mm.
      markWalkSurface(
        underlay,
        "exterior",
        `deck-${zone.id}-${rectIndex + 1}`,
        0.029,
      );
      this.realisticOnly(underlay);
      this.register(underlay, "street", zone.id);
    }

    const planks: Mesh[] = [];
    for (const board of planDeckBoards(zone)) {
      const { row: rowIndex, segment } = board;
      const lengthM = (board.x1 - board.x0) * MM_TO_M;
      const u0 = (rowIndex * 0.317 + segment * 0.19) % 0.72;
      const uSpan = Math.min(0.98 - u0, Math.max(0.22, lengthM / 4.1));
      const v0 = (rowIndex % 4) * 0.25;
      const faceUV: Vector4[] = [];
      for (let face = 0; face < 6; face += 1) {
        faceUV.push(new Vector4(u0, v0, u0 + uSpan, v0 + 0.24));
      }
      const plank = CreateBox(
        `${zone.label} · doska ${rowIndex + 1}.${segment + 1}`,
        {
          width: lengthM,
          depth: (board.y1 - board.y0) * MM_TO_M,
          height: thicknessM,
          faceUV,
          wrap: true,
        },
        this.scene,
      );
      plank.position.set(
        xM((board.x0 + board.x1) / 2),
        topM - thicknessM / 2,
        zM((board.y0 + board.y1) / 2),
      );
      planks.push(plank);
    }
    if (planks.length === 0) return;
    const merged = Mesh.MergeMeshes(planks, true, true, undefined, false, false);
    if (!merged) return;
    merged.name = zone.label;
    merged.material = material;
    merged.receiveShadows = true;
    merged.isPickable = false;
    this.realisticOnly(merged);
    this.castShadow(merged);
    this.register(merged, "street", zone.id);
  }

  private buildGardenPool() {
    const pool = GARDEN_POOL;
    const poolLamp = EXTERIOR_LIGHTING_SOURCE_GEOMETRY.pool;
    const waterSurfaceM = poolLamp.waterSurfaceElevationMm * MM_TO_M;
    const sharedTerraceTopM =
      pool.terraceConnection.sharedTopElevationMm * MM_TO_M;
    const floorTopM = waterSurfaceM - pool.proposedWaterDepthMm * MM_TO_M;
    const wallThicknessMm = 120;

    const floor = boxAtPlan(
      this.scene,
      `${pool.label} · konštrukčné dno v hĺbke ${pool.proposedWaterDepthMm} mm`,
      pool.centerMm,
      pool.waterLengthMm,
      pool.waterWidthMm,
      0.12,
      floorTopM - 0.12,
    );
    this.appearance(
      floor,
      this.materials.poolWater,
      this.realisticMaterials.poolTile,
    );
    floor.receiveShadows = true;
    this.register(floor, "street", pool.id);

    const poolWalls = [
      {
        centerMm: {
          x: pool.centerMm.x,
          y: pool.centerMm.y - pool.waterWidthMm / 2 - wallThicknessMm / 2,
        },
        widthMm: pool.waterLengthMm + wallThicknessMm * 2,
        depthMm: wallThicknessMm,
      },
      {
        centerMm: {
          x: pool.centerMm.x,
          y: pool.centerMm.y + pool.waterWidthMm / 2 + wallThicknessMm / 2,
        },
        widthMm: pool.waterLengthMm + wallThicknessMm * 2,
        depthMm: wallThicknessMm,
      },
      {
        centerMm: {
          x: pool.centerMm.x - pool.waterLengthMm / 2 - wallThicknessMm / 2,
          y: pool.centerMm.y,
        },
        widthMm: wallThicknessMm,
        depthMm: pool.waterWidthMm,
      },
      {
        centerMm: {
          x: pool.centerMm.x + pool.waterLengthMm / 2 + wallThicknessMm / 2,
          y: pool.centerMm.y,
        },
        widthMm: wallThicknessMm,
        depthMm: pool.waterWidthMm,
      },
    ];
    for (const [index, wall] of poolWalls.entries()) {
      const mesh = boxAtPlan(
        this.scene,
        `${pool.label} · svetlá vnútorná stena ${index + 1}`,
        wall.centerMm,
        wall.widthMm,
        wall.depthMm,
        pool.proposedWaterDepthMm * MM_TO_M,
        floorTopM,
      );
      this.appearance(
        mesh,
        this.materials.poolWater,
        this.realisticMaterials.poolBasin,
      );
      mesh.receiveShadows = true;
      this.register(mesh, "street", pool.id);
    }

    // Invisible collider over the basin: the walker stops at the coping.
    const poolCollider = boxAtPlan(
      this.scene,
      `${pool.label} · kolízny blok vodnej plochy`,
      pool.centerMm,
      pool.waterLengthMm + 2 * wallThicknessMm,
      pool.waterWidthMm + 2 * wallThicknessMm,
      0.9,
      -0.4,
    );
    poolCollider.isVisible = false;
    poolCollider.isPickable = false;
    poolCollider.checkCollisions = true;

    const water = CreateGround(
      `${pool.label} · refrakčná vodná plocha presne ${pool.waterLengthMm.toLocaleString("sk-SK")} × ${pool.waterWidthMm.toLocaleString("sk-SK")} mm`,
      {
        width: pool.waterLengthMm * MM_TO_M,
        height: pool.waterWidthMm * MM_TO_M,
        subdivisions: 48,
      },
      this.scene,
    );
    water.position.set(xM(pool.centerMm.x), waterSurfaceM, zM(pool.centerMm.y));
    this.appearance(
      water,
      this.materials.poolWater,
      this.realisticMaterials.poolWater,
    );
    water.receiveShadows = false;
    this.register(water, "street", pool.id);

    const coping = pool.copingWidthMm;
    const outerLengthMm = pool.waterLengthMm + 2 * coping;
    const copingSegments: Array<{
      centerMm: Point2Mm;
      widthMm: number;
      depthMm: number;
    }> = [];
    const jointMm = 8;
    const terraceDrainGapMm = 26;
    const longSlabs = 9;
    const longSlabMm =
      (outerLengthMm - jointMm * (longSlabs - 1)) / longSlabs;
    for (const side of [-1, 1]) {
      for (let index = 0; index < longSlabs; index += 1) {
        const slabDepthMm =
          side === -1 ? coping - terraceDrainGapMm : coping;
        copingSegments.push({
          centerMm: {
            x:
              pool.centerMm.x -
              outerLengthMm / 2 +
              longSlabMm / 2 +
              index * (longSlabMm + jointMm),
            y:
              pool.centerMm.y +
              side * (pool.waterWidthMm / 2 + slabDepthMm / 2),
          },
          widthMm: longSlabMm,
          depthMm: slabDepthMm,
        });
      }
    }
    const shortSlabs = 5;
    const shortSlabMm =
      (pool.waterWidthMm - jointMm * (shortSlabs - 1)) / shortSlabs;
    for (const side of [-1, 1]) {
      for (let index = 0; index < shortSlabs; index += 1) {
        copingSegments.push({
          centerMm: {
            x: pool.centerMm.x + side * (pool.waterLengthMm / 2 + coping / 2),
            y:
              pool.centerMm.y -
              pool.waterWidthMm / 2 +
              shortSlabMm / 2 +
              index * (shortSlabMm + jointMm),
          },
          widthMm: coping,
          depthMm: shortSlabMm,
        });
      }
    }
    for (const [index, segment] of copingSegments.entries()) {
      const copingMesh = boxAtPlan(
        this.scene,
        `${pool.label} · porcelánová platňa lemu ${index + 1}`,
        segment.centerMm,
        segment.widthMm,
        segment.depthMm,
        0.055,
        sharedTerraceTopM - 0.055,
      );
      this.appearance(
        copingMesh,
        this.materials.paving,
        this.realisticMaterials.stone,
      );
      copingMesh.receiveShadows = true;
      this.castShadow(copingMesh);
      this.register(copingMesh, "street", pool.id);
    }

    const drainSlot = boxAtPlan(
      this.scene,
      `${pool.label} · tienistá lineárna odvodňovacia škára`,
      {
        x: pool.centerMm.x,
        y:
          pool.centerMm.y -
          pool.waterWidthMm / 2 -
          coping +
          terraceDrainGapMm / 2,
      },
      outerLengthMm - 140,
      18,
      0.008,
      sharedTerraceTopM - 0.008,
    );
    drainSlot.material = this.realisticMaterials.fenceTrack;
    drainSlot.isPickable = false;
    this.realisticOnly(drainSlot);
    this.register(drainSlot, "street", pool.id);

    const stepWidthMm = 275;
    for (const [index, dropM] of [0.24, 0.51, 0.78, 1.05].entries()) {
      const topM = waterSurfaceM - dropM;
      const stair = boxAtPlan(
        this.scene,
        `${pool.label} · plný ponorený stupeň ${index + 1}`,
        {
          x:
            pool.centerMm.x -
            pool.waterLengthMm / 2 +
            stepWidthMm / 2 +
            index * stepWidthMm,
          y: pool.centerMm.y,
        },
        stepWidthMm,
        1_250,
        topM - floorTopM,
        floorTopM,
      );
      this.appearance(
        stair,
        this.materials.paving,
        this.realisticMaterials.poolTile,
      );
      stair.receiveShadows = true;
      this.register(stair, "street", pool.id);
    }

    for (const [index, offsetMm] of poolLamp.offsetsFromCenterXmm.entries()) {
      const design = EXTERIOR_LIGHTING.fixtures[index + 2];
      const light = CreateCylinder(
        design.geometry.sourceName,
        { height: poolLamp.lengthMm * MM_TO_M, diameter: poolLamp.diameterMm * MM_TO_M, tessellation: poolLamp.tessellation },
        this.scene,
      );
      light.position.set(
        xM(pool.centerMm.x + offsetMm),
        waterSurfaceM - poolLamp.centerBelowWaterMm * MM_TO_M,
        zM(pool.centerMm.y + pool.waterWidthMm / 2 - poolLamp.insetFromInnerWallMm),
      );
      light.metadata = { ...(light.metadata ?? {}), exteriorLightId: design.id };
      light.rotation.x = Math.PI / 2;
      light.material = this.realisticMaterials.poolLed;
      light.isPickable = false;
      this.realisticOnly(light);
      this.register(light, "street", pool.id);
    }

    const skimmer = boxAtPlan(
      this.scene,
      `${pool.label} · skimmer v krátkej stene`,
      {
        x: pool.centerMm.x + pool.waterLengthMm / 2 - 10,
        y: pool.centerMm.y,
      },
      28,
      320,
      0.16,
      waterSurfaceM - 0.28,
    );
    skimmer.material = this.realisticMaterials.glassFrame;
    skimmer.isPickable = false;
    this.realisticOnly(skimmer);
    this.register(skimmer, "street", pool.id);

    for (const [index, offsetMm] of [-520, 520].entries()) {
      const returnJet = CreateCylinder(
        `${pool.label} · vratná tryska ${index + 1}`,
        { height: 0.018, diameter: 0.075, tessellation: 24 },
        this.scene,
      );
      returnJet.position.set(
        xM(pool.centerMm.x - pool.waterLengthMm / 2 + 7),
        waterSurfaceM - 0.72,
        zM(pool.centerMm.y + offsetMm),
      );
      returnJet.rotation.z = Math.PI / 2;
      returnJet.material = this.realisticMaterials.fenceTrack;
      returnJet.isPickable = false;
      this.realisticOnly(returnJet);
      this.register(returnJet, "street", pool.id);
    }

    const floorDrain = CreateCylinder(
      `${pool.label} · kruhový dnový odtok`,
      { height: 0.018, diameter: 0.22, tessellation: 32 },
      this.scene,
    );
    floorDrain.position.set(
      xM(pool.centerMm.x + 520),
      floorTopM + 0.01,
      zM(pool.centerMm.y),
    );
    floorDrain.material = this.realisticMaterials.fenceTrack;
    floorDrain.isPickable = false;
    this.realisticOnly(floorDrain);
    this.register(floorDrain, "street", pool.id);

    const outline = CreateLines(
      `${pool.label} · koordinačný obrys lemu`,
      {
        points: pool.copingFootprintMm.map((point) =>
          point3(point, sharedTerraceTopM + 0.002),
        ),
      },
      this.scene,
    );
    outline.color = Color3.FromHexString("#5ed9f1");
    outline.alpha = 0.88;
    outline.isPickable = false;
    this.technicalOverlay(outline);
    this.register(outline, "street", pool.id);
  }

  /**
   * Client-requested pool plant room below the new deck. The hatch uses the
   * same E/touch target selection as doors, while the ladder performs a
   * controlled level transition because ordinary walk movement intentionally
   * cannot drop more than a human-sized step.
   */
  private buildPoolTechnologyShaft() {
    const shaft = POOL_TECHNOLOGY_SHAFT;
    const footprint = shaft.outerFootprintMm;
    const hatch = shaft.hatch;
    const floorTopM = shaft.floorElevationMm * MM_TO_M;
    const wallTopM = -0.12;
    const wallHeightM = wallTopM - floorTopM;
    const wall = shaft.wallThicknessMm;

    const concretePart = (
      name: string,
      rect: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number },
      heightM: number,
      baseM: number,
      colliding = false,
    ) => {
      const mesh = boxAtPlan(
        this.scene,
        name,
        { x: (rect.x0 + rect.x1) / 2, y: (rect.y0 + rect.y1) / 2 },
        rect.x1 - rect.x0,
        rect.y1 - rect.y0,
        heightM,
        baseM,
      );
      this.appearance(
        mesh,
        this.materials.foundation,
        this.realisticMaterials.concrete,
      );
      mesh.receiveShadows = true;
      mesh.checkCollisions = colliding;
      this.register(mesh, "street", shaft.id);
      return mesh;
    };

    const floor = concretePart(
      `${shaft.label} · železobetónová podlaha`,
      footprint,
      shaft.reinforcedConcreteFloorMm * MM_TO_M,
      floorTopM - shaft.reinforcedConcreteFloorMm * MM_TO_M,
    );
    markWalkSurface(floor, "interior", `${shaft.id}-floor`);

    for (const [name, rect] of [
      ["západná stena", { x0: footprint.x0, y0: footprint.y0, x1: footprint.x0 + wall, y1: footprint.y1 }],
      ["východná stena", { x0: footprint.x1 - wall, y0: footprint.y0, x1: footprint.x1, y1: footprint.y1 }],
      ["severná stena", { x0: footprint.x0 + wall, y0: footprint.y0, x1: footprint.x1 - wall, y1: footprint.y0 + wall }],
      ["južná stena", { x0: footprint.x0 + wall, y0: footprint.y1 - wall, x1: footprint.x1 - wall, y1: footprint.y1 }],
    ] as const) {
      concretePart(
        `${shaft.label} · ${name}`,
        rect,
        wallHeightM,
        floorTopM,
        true,
      );
    }

    // Reinforced roof slab split around the clear hatch opening. This keeps
    // both the deck underlay and the terrain out of the shaft void.
    for (const [index, rect] of [
      { x0: footprint.x0, y0: footprint.y0, x1: footprint.x1, y1: hatch.footprintMm.y0 },
      { x0: footprint.x0, y0: hatch.footprintMm.y1, x1: footprint.x1, y1: footprint.y1 },
      { x0: footprint.x0, y0: hatch.footprintMm.y0, x1: hatch.footprintMm.x0, y1: hatch.footprintMm.y1 },
      { x0: hatch.footprintMm.x1, y0: hatch.footprintMm.y0, x1: footprint.x1, y1: hatch.footprintMm.y1 },
    ].entries()) {
      concretePart(
        `${shaft.label} · stropná doska ${index + 1}`,
        rect,
        0.1,
        wallTopM,
        true,
      );
    }

    const hatchTopM = hatch.topElevationMm * MM_TO_M;
    const frameWidthMm = 58;
    for (const [index, rect] of [
      { x0: hatch.footprintMm.x0 - frameWidthMm, y0: hatch.footprintMm.y0 - frameWidthMm, x1: hatch.footprintMm.x1 + frameWidthMm, y1: hatch.footprintMm.y0 },
      { x0: hatch.footprintMm.x0 - frameWidthMm, y0: hatch.footprintMm.y1, x1: hatch.footprintMm.x1 + frameWidthMm, y1: hatch.footprintMm.y1 + frameWidthMm },
      { x0: hatch.footprintMm.x0 - frameWidthMm, y0: hatch.footprintMm.y0, x1: hatch.footprintMm.x0, y1: hatch.footprintMm.y1 },
      { x0: hatch.footprintMm.x1, y0: hatch.footprintMm.y0, x1: hatch.footprintMm.x1 + frameWidthMm, y1: hatch.footprintMm.y1 },
    ].entries()) {
      const frame = boxAtPlan(
        this.scene,
        `${hatch.label} · nerezový rám ${index + 1}`,
        { x: (rect.x0 + rect.x1) / 2, y: (rect.y0 + rect.y1) / 2 },
        rect.x1 - rect.x0,
        rect.y1 - rect.y0,
        0.058,
        hatchTopM - 0.058,
      );
      this.appearance(
        frame,
        this.materials.fence,
        this.realisticMaterials.chimneyMetal,
      );
      frame.receiveShadows = true;
      frame.checkCollisions = true;
      this.register(frame, "street", shaft.id);
    }

    let hatchProgress = 0;
    let ladderProgress = 0;
    let ladderInside = false;

    const hatchRoot = new TransformNode(`${hatch.label} · severný pánt`, this.scene);
    hatchRoot.position.set(
      xM((hatch.footprintMm.x0 + hatch.footprintMm.x1) / 2),
      hatchTopM,
      zM(hatch.footprintMm.y0),
    );
    const hatchLid = CreateBox(
      `${hatch.label} · zateplený pochôdzny poklop`,
      {
        width: hatch.clearWidthMm * MM_TO_M,
        depth: hatch.clearLengthMm * MM_TO_M,
        height: hatch.lidThicknessMm * MM_TO_M,
      },
      this.scene,
    );
    hatchLid.parent = hatchRoot;
    hatchLid.position.set(
      0,
      -(hatch.lidThicknessMm * MM_TO_M) / 2,
      -(hatch.clearLengthMm * MM_TO_M) / 2,
    );
    hatchLid.metadata = {
      doorId: hatch.id,
      dynamicCameraOccluder: true,
      cameraOccluder: true,
    };
    this.appearance(
      hatchLid,
      this.materials.timber,
      this.realisticMaterials.deck,
    );
    hatchLid.receiveShadows = true;
    hatchLid.checkCollisions = true;
    markWalkSurface(hatchLid, "exterior", `${shaft.id}-closed-hatch`);
    this.castShadow(hatchLid);
    this.register(hatchLid, "street", shaft.id);

    // Four narrow bars make the flush deck hatch read as a robust framed lid.
    for (const [index, piece] of [
      { x: 0, z: -0.027, width: 0.9, depth: 0.054 },
      { x: 0, z: -1.073, width: 0.9, depth: 0.054 },
      { x: -0.423, z: -0.55, width: 0.054, depth: 0.992 },
      { x: 0.423, z: -0.55, width: 0.054, depth: 0.992 },
    ].entries()) {
      const bar = CreateBox(
        `${hatch.label} · obvodový profil ${index + 1}`,
        { width: piece.width, depth: piece.depth, height: 0.014 },
        this.scene,
      );
      bar.parent = hatchRoot;
      bar.position.set(piece.x, 0.007, piece.z);
      bar.material = this.realisticMaterials.fenceMetal;
      bar.isPickable = false;
      this.realisticOnly(bar);
      this.castShadow(bar);
      this.register(bar, "street", shaft.id);
    }

    const hatchCenterWorld = {
      x: xM((hatch.footprintMm.x0 + hatch.footprintMm.x1) / 2),
      z: zM((hatch.footprintMm.y0 + hatch.footprintMm.y1) / 2),
    };
    this.doors.register({
      id: hatch.id,
      label: hatch.label,
      kind: "HINGED",
      subject: "ACCESS_HATCH",
      interactionPoint: { x: hatchCenterWorld.x, y: hatchTopM + 0.08, z: hatchCenterWorld.z },
      isInteractionEnabled: () => !ladderInside && ladderProgress <= 0.001,
      apply: (progress) => {
        hatchProgress = progress;
        hatchRoot.rotation.x =
          progress * (hatch.openingAngleDeg * Math.PI) / 180;
        hatchRoot.computeWorldMatrix(true);
      },
      canClose: ({ position }) =>
        !ladderInside &&
        ladderProgress <= 0.001 &&
        Math.hypot(
          position.x - hatchCenterWorld.x,
          position.z - hatchCenterWorld.z,
        ) >= 0.74,
    });

    const ladder = shaft.ladder;
    const railHeightM =
      (ladder.topElevationMm - ladder.bottomElevationMm) * MM_TO_M;
    const railCenterElevationM =
      ((ladder.topElevationMm + ladder.bottomElevationMm) / 2) * MM_TO_M;
    for (const side of [-1, 1]) {
      const rail = CreateCylinder(
        `${ladder.label} · zvislé madlo ${side === -1 ? "ľavé" : "pravé"}`,
        {
          height: railHeightM,
          diameter: ladder.railDiameterMm * MM_TO_M,
          tessellation: 20,
        },
        this.scene,
      );
      rail.position.set(
        xM(ladder.centerXmm + side * ladder.railSpacingMm / 2),
        railCenterElevationM,
        zM(ladder.wallYmm),
      );
      rail.material = this.realisticMaterials.chimneyMetal;
      rail.metadata = { doorId: ladder.id };
      this.castShadow(rail);
      this.register(rail, "street", shaft.id);
    }
    for (let index = 0; index < ladder.rungCount; index += 1) {
      const elevationMm =
        ladder.bottomElevationMm +
        ((ladder.topElevationMm - ladder.bottomElevationMm) * index) /
          (ladder.rungCount - 1);
      const rung = CreateCylinder(
        `${ladder.label} · priečka ${index + 1}`,
        {
          height: ladder.railSpacingMm * MM_TO_M,
          diameter: ladder.rungDiameterMm * MM_TO_M,
          tessellation: 18,
        },
        this.scene,
      );
      rung.rotation.z = Math.PI / 2;
      rung.position.set(
        xM(ladder.centerXmm),
        elevationMm * MM_TO_M,
        zM(ladder.wallYmm - 18),
      );
      rung.material = this.realisticMaterials.chimneyMetal;
      rung.metadata = { doorId: ladder.id };
      this.castShadow(rung);
      this.register(rung, "street", shaft.id);
    }

    const topLadderPoint = {
      x: xM(ladder.centerXmm),
      y: hatchTopM + 0.08,
      z: zM((hatch.footprintMm.y0 + hatch.footprintMm.y1) / 2),
    };
    const bottomLadderPoint = {
      x: xM(ladder.centerXmm),
      y: floorTopM + 0.96,
      z: zM(ladder.wallYmm + 120),
    };
    this.doors.register({
      id: ladder.id,
      label: ladder.label,
      kind: "TRAVERSAL",
      subject: "LADDER",
      interactionPoint: topLadderPoint,
      interactionPointAt: (progress) =>
        progress < 0.5 ? topLadderPoint : bottomLadderPoint,
      isInteractionEnabled: () =>
        hatchProgress >= 0.999 &&
        (ladderProgress <= 0.001 || ladderProgress >= 0.999),
      apply: (progress) => {
        ladderProgress = progress;
        if (!ladderInside && progress >= 0.999) {
          ladderInside = true;
          this.clearFlightInput();
          this.avatar.place(
            xM(ladder.bottomStandingPointMm.x),
            zM(ladder.bottomStandingPointMm.y),
            0,
            floorTopM,
          );
          this.walkRoomId = null;
          this.flightHeading = { x: 0, z: 1 };
          this.canvas.dataset.poolShaftLevel = "inside";
          this.applyWalkView();
        } else if (ladderInside && progress <= 0.001) {
          ladderInside = false;
          this.clearFlightInput();
          this.avatar.place(
            xM(ladder.topStandingPointMm.x),
            zM(ladder.topStandingPointMm.y),
            0,
            hatchTopM,
          );
          this.walkRoomId = null;
          this.flightHeading = { x: 0, z: 1 };
          this.canvas.dataset.poolShaftLevel = "terrace";
          this.applyWalkView();
        }
      },
    });
    this.canvas.dataset.poolShaftLevel = "terrace";

    const filter = shaft.sandFilter;
    const filterBaseM = floorTopM + 0.09;
    const filterVessel = CreateCylinder(
      `${shaft.label} · piesková filtrácia Ø ${filter.vesselDiameterMm} mm`,
      {
        height: filter.vesselHeightMm * MM_TO_M,
        diameter: filter.vesselDiameterMm * MM_TO_M,
        tessellation: 36,
      },
      this.scene,
    );
    filterVessel.position.set(
      xM(filter.centerMm.x),
      filterBaseM + filter.vesselHeightMm * MM_TO_M / 2,
      zM(filter.centerMm.y),
    );
    this.appearance(
      filterVessel,
      this.materials.water,
      this.realisticMaterials.poolBasin,
    );
    filterVessel.receiveShadows = true;
    this.castShadow(filterVessel);
    this.register(filterVessel, "street", shaft.id);
    const filterDome = CreateSphere(
      `${shaft.label} · horná kupola filtra`,
      { diameter: filter.vesselDiameterMm * MM_TO_M * 0.92, segments: 24 },
      this.scene,
    );
    filterDome.scaling.y = 0.34;
    filterDome.position.set(
      xM(filter.centerMm.x),
      filterBaseM + filter.vesselHeightMm * MM_TO_M,
      zM(filter.centerMm.y),
    );
    filterDome.material = this.realisticMaterials.poolBasin;
    this.castShadow(filterDome);
    this.register(filterDome, "street", shaft.id);
    const multiport = CreateCylinder(
      `${shaft.label} · šesťcestný ventil filtrácie`,
      { height: 0.16, diameter: 0.25, tessellation: 24 },
      this.scene,
    );
    multiport.position.set(
      xM(filter.centerMm.x),
      filterBaseM + filter.vesselHeightMm * MM_TO_M + 0.16,
      zM(filter.centerMm.y),
    );
    multiport.material = this.realisticMaterials.fenceMetal;
    this.castShadow(multiport);
    this.register(multiport, "street", shaft.id);
    const valveHandle = CreateBox(
      `${shaft.label} · páka šesťcestného ventilu`,
      { width: 0.3, depth: 0.055, height: 0.045 },
      this.scene,
    );
    valveHandle.position.set(
      xM(filter.centerMm.x),
      multiport.position.y + 0.1,
      zM(filter.centerMm.y),
    );
    valveHandle.rotation.y = -0.35;
    valveHandle.material = this.realisticMaterials.chimneyMetal;
    this.castShadow(valveHandle);
    this.register(valveHandle, "street", shaft.id);

    const pump = shaft.circulationPump.footprintMm;
    const pumpCenter = {
      x: (pump.x0 + pump.x1) / 2,
      y: (pump.y0 + pump.y1) / 2,
    };
    const pumpBase = boxAtPlan(
      this.scene,
      `${shaft.label} · antivibračný podstavec čerpadla`,
      pumpCenter,
      pump.x1 - pump.x0,
      pump.y1 - pump.y0,
      0.12,
      floorTopM,
    );
    pumpBase.material = this.realisticMaterials.interiorDark;
    this.castShadow(pumpBase);
    this.register(pumpBase, "street", shaft.id);
    const pumpMotor = CreateCylinder(
      `${shaft.label} · obehové čerpadlo ${shaft.circulationPump.motorPowerKw.toLocaleString("sk-SK")} kW`,
      { height: 0.56, diameter: 0.36, tessellation: 28 },
      this.scene,
    );
    pumpMotor.rotation.z = Math.PI / 2;
    pumpMotor.position.set(
      xM(pumpCenter.x + 80),
      floorTopM + 0.34,
      zM(pumpCenter.y),
    );
    pumpMotor.material = this.realisticMaterials.glassFrame;
    this.castShadow(pumpMotor);
    this.register(pumpMotor, "street", shaft.id);
    const strainer = CreateCylinder(
      `${shaft.label} · predfilter čerpadla`,
      { height: 0.3, diameter: 0.32, tessellation: 28 },
      this.scene,
    );
    strainer.position.set(
      xM(pumpCenter.x - 250),
      floorTopM + 0.32,
      zM(pumpCenter.y),
    );
    this.appearance(
      strainer,
      this.materials.water,
      this.realisticMaterials.poolTile,
    );
    this.castShadow(strainer);
    this.register(strainer, "street", shaft.id);

    const pipeMaterial = this.realisticMaterials.chimneyMetal;
    const serviceBackYmm = footprint.y1 - wall - 170;
    const poolConnectionYmm =
      Math.max(...GARDEN_POOL.copingFootprintMm.map(({ y }) => y)) - 80;
    const poolWestConnectionXmm =
      Math.min(...GARDEN_POOL.copingFootprintMm.map(({ x }) => x)) + 80;
    const filterPoolConnectionXmm = Math.max(
      filter.centerMm.x,
      poolWestConnectionXmm,
    );
    const pumpPoolConnectionXmm = Math.max(
      pumpCenter.x + 330,
      poolWestConnectionXmm,
    );
    for (const [index, points] of [
      [
        new Vector3(xM(pumpCenter.x - 250), floorTopM + 0.48, zM(pumpCenter.y)),
        new Vector3(xM(pumpCenter.x - 250), floorTopM + 0.48, zM(serviceBackYmm)),
        new Vector3(xM(filter.centerMm.x + 310), floorTopM + 0.48, zM(serviceBackYmm)),
        new Vector3(xM(filter.centerMm.x + 310), floorTopM + 0.72, zM(filter.centerMm.y)),
      ],
      [
        new Vector3(xM(filter.centerMm.x), floorTopM + 1.36, zM(filter.centerMm.y)),
        new Vector3(xM(filter.centerMm.x), floorTopM + 1.36, zM(poolConnectionYmm)),
        new Vector3(xM(filterPoolConnectionXmm), floorTopM + 1.36, zM(poolConnectionYmm)),
        new Vector3(xM(filterPoolConnectionXmm), -0.7, zM(poolConnectionYmm)),
      ],
      [
        new Vector3(xM(pumpCenter.x + 330), floorTopM + 0.34, zM(pumpCenter.y)),
        new Vector3(xM(pumpPoolConnectionXmm), floorTopM + 0.34, zM(poolConnectionYmm)),
        new Vector3(xM(pumpPoolConnectionXmm), -0.92, zM(poolConnectionYmm)),
      ],
    ].entries()) {
      const pipe = CreateTube(
        `${shaft.label} · tlakové PVC potrubie ${index + 1}`,
        {
          path: points,
          radius: index === 1 ? 0.032 : 0.025,
          tessellation: 18,
          cap: Mesh.CAP_ALL,
        },
        this.scene,
      );
      pipe.material = pipeMaterial;
      this.castShadow(pipe);
      this.register(pipe, "street", shaft.id);
    }

    const panel = shaft.electricalPanel;
    const panelRect = panel.footprintMm;
    const panelBox = boxAtPlan(
      this.scene,
      `${shaft.label} · elektrický rozvádzač IP65`,
      { x: (panelRect.x0 + panelRect.x1) / 2, y: (panelRect.y0 + panelRect.y1) / 2 },
      panelRect.x1 - panelRect.x0,
      panelRect.y1 - panelRect.y0,
      (panel.topElevationMm - panel.bottomElevationMm) * MM_TO_M,
      panel.bottomElevationMm * MM_TO_M,
    );
    this.appearance(
      panelBox,
      this.materials.electricity,
      this.realisticMaterials.glassFrame,
    );
    panelBox.receiveShadows = true;
    this.castShadow(panelBox);
    this.register(panelBox, "street", shaft.id);
    for (let index = 0; index < panel.breakerCount; index += 1) {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const breaker = CreateBox(
        `${shaft.label} · istič ${index + 1}`,
        { width: 0.042, depth: 0.092, height: 0.12 },
        this.scene,
      );
      breaker.position.set(
        xM(panelRect.x1 + 24),
        panel.bottomElevationMm * MM_TO_M + 0.19 + row * 0.18,
        zM(panelRect.y0 + 170 + column * 280),
      );
      breaker.material =
        index === 0
          ? this.realisticMaterials.poolLed
          : this.realisticMaterials.sillInterior;
      this.register(breaker, "street", shaft.id);
    }

    const floorDrain = CreateCylinder(
      `${shaft.label} · podlahová vpusť`,
      { height: 0.018, diameter: 0.18, tessellation: 28 },
      this.scene,
    );
    floorDrain.position.set(
      xM(shaft.serviceAisleMm.x1 - 180),
      floorTopM + 0.012,
      zM(shaft.serviceAisleMm.y1 - 180),
    );
    floorDrain.material = this.realisticMaterials.fenceTrack;
    this.register(floorDrain, "street", shaft.id);
    const light = CreateCylinder(
      `${shaft.label} · hermetické servisné svietidlo`,
      { height: 0.035, diameter: 0.24, tessellation: 28 },
      this.scene,
    );
    light.position.set(
      xM(shaft.placementCenterMm.x),
      wallTopM - 0.035,
      zM(shaft.placementCenterMm.y),
    );
    light.material = this.realisticMaterials.poolLed;
    this.register(light, "street", shaft.id);

    // Coarse invisible guards keep the avatar out of the detailed equipment
    // while preserving the central service aisle and ladder landing.
    for (const [index, guard] of [
      {
        x0: filter.centerMm.x - 360,
        y0: filter.centerMm.y - 410,
        x1: filter.centerMm.x + 330,
        y1: filter.centerMm.y + 410,
        height: 1.5,
      },
      {
        x0: pump.x0 - 80,
        y0: pump.y0 - 70,
        x1: pump.x1 + 80,
        y1: pump.y1 + 70,
        height: 0.9,
      },
    ].entries()) {
      const collision = boxAtPlan(
        this.scene,
        `${shaft.label} · neviditeľná servisná kolízia ${index + 1}`,
        { x: (guard.x0 + guard.x1) / 2, y: (guard.y0 + guard.y1) / 2 },
        guard.x1 - guard.x0,
        guard.y1 - guard.y0,
        guard.height,
        floorTopM,
      );
      collision.isVisible = false;
      collision.isPickable = false;
      collision.checkCollisions = true;
    }
  }

  private buildLandscape() {
    for (const zone of TERRACE_ZONES_D1) {
      this.buildDeckZone(zone);
    }
    this.buildDeckZone(POOL_SURROUND_DECK);
    this.buildGardenPool();
    this.buildPoolTechnologyShaft();

    // Gravel maintenance strip along the plastered facades.
    for (const [index, strip] of [
      { name: "Kačírek · južná fasáda", x0: 6440, x1: 21040, y0: 2550, y1: 3000 },
      { name: "Kačírek · východná fasáda", x0: 28040, x1: WOODCOURT_PAVING.x0, y0: 3000, y1: 22035 },
      { name: "Kačírek · severný štít", x0: 21040, x1: 28040, y0: 22035, y1: 22485 },
    ].entries()) {
      const gravel = boxAtPlan(
        this.scene,
        strip.name,
        { x: (strip.x0 + strip.x1) / 2, y: (strip.y0 + strip.y1) / 2 },
        strip.x1 - strip.x0,
        strip.y1 - strip.y0,
        0.03,
        -0.075,
      );
      const gravelMaterial = this.realisticMaterials.gravel.clone(
        `${strip.name} · PBR`,
      ) as PBRMaterial;
      const baseGravel = this.realisticMaterials.gravel.albedoTexture as Texture | null;
      if (baseGravel) {
        const gravelAlbedo = baseGravel.clone() as Texture;
        gravelAlbedo.uScale = Math.max(1, ((strip.x1 - strip.x0) * MM_TO_M) / 0.9);
        gravelAlbedo.vScale = Math.max(0.5, ((strip.y1 - strip.y0) * MM_TO_M) / 0.9);
        gravelMaterial.albedoTexture = gravelAlbedo;
      }
      gravel.material = gravelMaterial;
      gravel.receiveShadows = true;
      gravel.isPickable = false;
      markWalkSurface(gravel, "exterior", `gravel-strip-${index + 1}`);
      this.realisticOnly(gravel);
      this.register(gravel, "street");
    }

    for (const [index, stone] of [
      { x: 4100, y: 12250, w: 900, d: 520, r: -0.08 },
      { x: 4750, y: 13050, w: 840, d: 500, r: 0.12 },
      { x: 5450, y: 13820, w: 980, d: 540, r: -0.04 },
      { x: 6100, y: 14620, w: 900, d: 510, r: 0.1 },
    ].entries()) {
      const step = boxAtPlan(
        this.scene,
        "Záhradný nášľap · ilustračný koncept",
        stone,
        stone.w,
        stone.d,
        0.06,
        GROUND_Y - 0.03,
      );
      step.rotation.y = stone.r;
      step.material = this.realisticMaterials.stone;
      step.receiveShadows = true;
      step.isPickable = false;
      markWalkSurface(step, "exterior", `garden-step-${index + 1}`);
      this.realisticOnly(step);
      this.register(step, "street");
    }

    const plantingBeds = [
      [
        { x: 3600, y: 14200 },
        { x: 6900, y: 14650 },
        { x: 8350, y: 15100 },
        { x: 8350, y: 16400 },
        { x: 7600, y: 16900 },
        { x: 5400, y: 16000 },
        { x: 3600, y: 15000 },
        { x: 3600, y: 14200 },
      ],
      [
        { x: 28700, y: 15100 },
        { x: 30500, y: 15800 },
        { x: 30600, y: 22500 },
        { x: 28800, y: 22900 },
        { x: 29000, y: 19600 },
        { x: 28700, y: 15100 },
      ],
    ] as const;
    for (const [index, ring] of plantingBeds.entries()) {
      const bed = createFlatPolygon(
        this.scene,
        `Mulčovaný trvalkový záhon ${index + 1} · ilustračný koncept`,
        ring,
        GROUND_Y + 0.006,
      );
      bed.material = this.realisticMaterials.mulch;
      bed.receiveShadows = true;
      bed.isPickable = false;
      markWalkSurface(bed, "terrain", `mulch-bed-${index + 1}`);
      this.realisticOnly(bed);
      this.register(bed, "street");
    }

    const shrubs = [
      { x: 5200, y: 15400, s: 1.2 },
      { x: 6900, y: 16000, s: 1.0 },
      { x: 7700, y: 16550, s: 1.18 },
      { x: 29200, y: 18800, s: 1.25 },
      { x: 29800, y: 20500, s: 0.94 },
      { x: 4200, y: 7100, s: 1.1 },
    ] as const;
    for (const [index, shrub] of shrubs.entries()) {
      this.buildShrub(
        `Trvalkový záhon ${index + 1} · ilustračný koncept`,
        shrub.x,
        shrub.y,
        shrub.s,
        index,
      );
    }

    for (const [index, grass] of [
      { x: 4700, y: 15100, s: 1.05 },
      { x: 7600, y: 16800, s: 1.18 },
      { x: 22300, y: 23300, s: 1.24 },
      { x: 27400, y: 23050, s: 1.02 },
      { x: 29100, y: 17100, s: 1.08 },
      { x: 29900, y: 22100, s: 1.16 },
    ].entries()) {
      this.buildGrassCluster(
        `Okrasná tráva ${index + 1} · ilustračný koncept`,
        grass.x,
        grass.y,
        grass.s,
      );
    }

    this.buildGardenFurniture();
  }

  private buildGrassCluster(
    name: string,
    xMm: number,
    yMm: number,
    scale: number,
  ) {
    this.buildPlantCard(
      name,
      xMm,
      yMm,
      1.22 * scale,
      1.28 * scale,
      this.realisticMaterials.plantGrass,
      (xMm + yMm) * 0.00037,
    );
  }

  private buildShrub(
    name: string,
    xMm: number,
    yMm: number,
    scale: number,
    variant: number,
  ) {
    this.buildPlantCard(
      name,
      xMm,
      yMm,
      1.52 * scale,
      1.06 * scale,
      this.realisticMaterials.plantPerennial,
      variant * 0.47,
    );
  }

  private buildPlantCard(
    name: string,
    xMm: number,
    yMm: number,
    widthM: number,
    heightM: number,
    material: PBRMaterial,
    rotation: number,
  ) {
    for (let card = 0; card < 3; card += 1) {
      const plane = CreatePlane(
        `${name} · krížená botanická karta ${card + 1}`,
        {
          width: widthM * (card === 2 ? 0.88 : 1),
          height: heightM * (card === 1 ? 0.94 : 1),
        },
        this.scene,
      );
      const angle = rotation + (card * Math.PI) / 3;
      const radialOffset = card === 0 ? 0 : 0.055;
      plane.position.set(
        xM(xMm) + Math.cos(angle) * radialOffset,
        heightM * 0.48 + (card === 2 ? 0.025 : 0) + GROUND_Y,
        zM(yMm) + Math.sin(angle) * radialOffset,
      );
      plane.rotation.y = angle;
      plane.material = material;
      plane.receiveShadows = true;
      plane.isPickable = false;
      this.realisticOnly(plane);
      this.castShadow(plane);
      this.register(plane, "street");
    }
  }

  private buildGardenFurniture() {
    // Keep the four existing cushion envelopes; only ease their hard box edges.
    const cushionAtPlan = (
      name: string, center: Point2Mm, widthMm: number, depthMm: number,
      heightM: number, baseM: number,
    ) => createUpholsteredBox(
      this.scene, name,
      { x0: center.x-widthMm/2, x1: center.x+widthMm/2,
        y0: center.y-depthMm/2, y1: center.y+depthMm/2 },
      heightM, baseM,
      0.20 * Math.min(widthMm*MM_TO_M, depthMm*MM_TO_M, heightM),
    );
    // Two light garden chairs on the loggia deck (reference photograph).
    for (const [index, center] of [
      { x: 8300, y: 12150, r: -0.12 },
      { x: 9500, y: 12250, r: 0.16 },
    ].entries()) {
      const seat = cushionAtPlan(
        `Záhradné kreslo ${index + 1} · ilustračný koncept`,
        center,
        620,
        700,
        0.1,
        0.32,
      );
      seat.rotation.y = center.r;
      seat.material = this.realisticMaterials.fabric;
      seat.isPickable = false;
      this.realisticOnly(seat);
      this.castShadow(seat);
      this.register(seat, "street");
      const back = cushionAtPlan(
        `Operadlo záhradného kresla ${index + 1}`,
        { x: center.x, y: center.y + 300 },
        620,
        90,
        0.52,
        0.3,
      );
      back.rotation.y = center.r;
      back.rotation.x = -0.32;
      back.material = this.realisticMaterials.fabric;
      back.isPickable = false;
      this.realisticOnly(back);
      this.castShadow(back);
      this.register(back, "street");
      for (const legOffset of [
        { dx: -250, dy: -280 },
        { dx: 250, dy: -280 },
        { dx: -250, dy: 280 },
        { dx: 250, dy: 280 },
      ]) {
        const leg = boxAtPlan(
          this.scene,
          `Noha kresla ${index + 1}`,
          { x: center.x + legOffset.dx, y: center.y + legOffset.dy },
          40,
          40,
          0.3,
          0.02,
        );
        leg.material = this.realisticMaterials.glassFrame;
        leg.isPickable = false;
        this.realisticOnly(leg);
        this.register(leg, "street");
      }
    }

    // Graphite lounge set inside the covered porch (reference photograph).
    const sofaSeat = boxAtPlan(
      this.scene,
      "Lounge pohovka · sedák · ilustračný koncept",
      { x: 26550, y: 20500 },
      1800,
      850,
      0.24,
      0.2,
    );
    sofaSeat.material = this.realisticMaterials.upholsteryDark;
    sofaSeat.isPickable = false;
    this.realisticOnly(sofaSeat);
    this.castShadow(sofaSeat);
    this.register(sofaSeat, "street");
    const sofaBase = boxAtPlan(
      this.scene,
      "Lounge pohovka · podnož",
      { x: 26550, y: 20500 },
      1780,
      870,
      0.05,
      0.13,
    );
    sofaBase.material = this.realisticMaterials.fabric;
    sofaBase.isPickable = false;
    this.realisticOnly(sofaBase);
    this.register(sofaBase, "street");
    const sofaBack = boxAtPlan(
      this.scene,
      "Lounge pohovka · operadlo",
      { x: 26550, y: 20870 },
      1800,
      160,
      0.4,
      0.36,
    );
    sofaBack.material = this.realisticMaterials.upholsteryDark;
    sofaBack.isPickable = false;
    this.realisticOnly(sofaBack);
    this.castShadow(sofaBack);
    this.register(sofaBack, "street");

    const chaise = boxAtPlan(
      this.scene,
      "Lounge ležadlo · ilustračný koncept",
      { x: 22750, y: 20500 },
      750,
      1650,
      0.22,
      0.16,
    );
    chaise.rotation.y = 0.08;
    chaise.material = this.realisticMaterials.upholsteryDark;
    chaise.isPickable = false;
    this.realisticOnly(chaise);
    this.castShadow(chaise);
    this.register(chaise, "street");
    const chaiseBack = boxAtPlan(
      this.scene,
      "Lounge ležadlo · opierka",
      { x: 22750, y: 19980 },
      750,
      420,
      0.1,
      0.36,
    );
    chaiseBack.rotation.y = 0.08;
    chaiseBack.rotation.x = 0.62;
    chaiseBack.material = this.realisticMaterials.upholsteryDark;
    chaiseBack.isPickable = false;
    this.realisticOnly(chaiseBack);
    this.register(chaiseBack, "street");

    const loungeTable = boxAtPlan(
      this.scene,
      "Nízky stolík · doska · ilustračný koncept",
      { x: 24800, y: 20650 },
      900,
      520,
      0.05,
      0.3,
    );
    loungeTable.material = this.larchFor(0.9, 0.55, "table");
    loungeTable.isPickable = false;
    this.realisticOnly(loungeTable);
    this.castShadow(loungeTable);
    this.register(loungeTable, "street");
    const loungeTableBase = boxAtPlan(
      this.scene,
      "Nízky stolík · podnož",
      { x: 24800, y: 20650 },
      820,
      440,
      0.28,
      0.02,
    );
    loungeTableBase.material = this.realisticMaterials.fabric;
    loungeTableBase.isPickable = false;
    this.realisticOnly(loungeTableBase);
    this.register(loungeTableBase, "street");
  }

  private utilityMaterial(routeId: string, layer: LayerId) {
    if (layer !== "contextNetworks") return this.materials[layer];
    if (routeId.includes("WATER")) return this.materials.water;
    if (routeId.includes("SEWER")) return this.materials.sewer;
    if (routeId.includes("POWER")) return this.materials.electricity;
    return this.materials.contextNetworks;
  }

  private buildUtilities() {
    for (const route of UTILITY_ROUTES) {
      if (!this.archiveRoof && route.layer==="rainwater") continue;
      const path = route.pointsMm.map((point) => point3(point, 0.105));
      let mesh: AbstractMesh;
      if (
        route.status === "FUTURE_OPTION" ||
        route.revisionStatus === "REVISION_CONFLICT"
      ) {
        const dashed = CreateDashedLines(
          route.label,
          { points: path, dashSize: 0.22, gapSize: 0.16, dashNb: 22 },
          this.scene,
        );
        dashed.color = Color3.FromHexString(
          route.revisionStatus === "REVISION_CONFLICT" ? "#ec4ec6" : "#d49a58",
        );
        mesh = dashed;
      } else {
        const tube = CreateTube(
          route.label,
          {
            path,
            radius: route.radiusMm * MM_TO_M,
            tessellation: 8,
            cap: Mesh.CAP_ALL,
          },
          this.scene,
        );
        tube.material = this.utilityMaterial(route.id, route.layer);
        mesh = tube;
      }
      this.technicalOverlay(mesh);
      this.register(mesh, route.layer, route.id);
    }

    const meter = boxAtPlan(
      this.scene,
      "Vodomerná šachta · 1,20 × 0,90 × 1,50 m",
      { x: 13181, y: 937 },
      900,
      1200,
      0.28,
      0,
    );
    meter.material = this.materials.water;
    this.technicalOverlay(meter);
    this.register(meter, "water", "OBJ-WATER-METER");

    if (this.archiveRoof) {
      const rainTank = CreateCylinder(
        `Akumulačná nádrž dažďovej vody · ${RAINWATER_COORDINATION.tank.volumeM3.toLocaleString("sk-SK")} m³`,
        {
          diameter: RAINWATER_COORDINATION.tank.diameterMm * MM_TO_M,
          height: 0.34,
          tessellation: 28,
        },
        this.scene,
      );
      // The tank and infiltration field move only far enough south to keep the
      // corner technology shaft and all rain routes physically clear.
      rainTank.position.set(
        xM(RAINWATER_COORDINATION.tank.centerMm.x),
        0.12,
        zM(RAINWATER_COORDINATION.tank.centerMm.y),
      );
      rainTank.material = this.materials.rainwater;
      this.technicalOverlay(rainTank);
      this.register(rainTank, "rainwater", "OBJ-RAIN-TANK");

      const infiltration = boxAtPlan(
        this.scene,
        `Podzemný vsakovací objekt · ${RAINWATER_COORDINATION.infiltration.volumeM3.toLocaleString("sk-SK")} m³`,
        RAINWATER_COORDINATION.infiltration.centerMm,
        RAINWATER_COORDINATION.infiltration.widthMm,
        RAINWATER_COORDINATION.infiltration.lengthMm,
        0.2,
        -0.02,
      );
      infiltration.material = this.materials.rainwater;
      this.technicalOverlay(infiltration);
      this.register(infiltration, "rainwater", "OBJ-INFILTRATION");
    }

    const sewerTank = boxAtPlan(
      this.scene,
      "Dočasná žumpa · 11,0 m³",
      { x: 18294, y: 1483 },
      3160,
      2000,
      0.34,
      -0.05,
    );
    sewerTank.material = this.materials.sewer;
    this.technicalOverlay(sewerTank);
    this.register(sewerTank, "sewer", "OBJ-SEWER-TANK");
  }

  private buildVisualizationBackground() {
    if (this.visualizationBackground) return;
    // Keep the existing finite terrain and parcel cutout unchanged. These
    // four outer strips are visualization context, not surveyed DMR terrain.
    const extent = VISUALIZATION_CONTEXT.outerExtentMm;
    const strips = [
      [-extent, -extent, -120_000, extent],
      [120_000, -extent, extent, extent],
      [-120_000, -extent, 120_000, -100_000],
      [-120_000, 100_000, 120_000, extent],
    ] as const;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (const [minX, minY, maxX, maxY] of strips) {
      const base = positions.length / 3;
      for (const [dx, dy] of [
        [minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY],
      ]) {
        positions.push(
          xM(SCENE_CENTER_MM.x + dx),
          EXTERIOR_RENDER_STABILITY.contextTerrainElevationM,
          zM(SCENE_CENTER_MM.y + dy),
        );
        normals.push(0, 1, 0);
        // Extrapolate DOM_00000's original UV frame. Reusing 0..1 on each
        // strip would stretch the existing 78 x 66 lawn repetitions.
        uvs.push((dx + 120_000) / 240_000, (dy + 100_000) / 200_000);
      }
      // Babylon clockwise front faces with explicit upward surface normals.
      indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
    const mesh = new Mesh("Trávnaté vizualizačné pozadie · plochý kontext 10 km", this.scene);
    const data = new VertexData();
    data.positions = positions;
    data.normals = normals;
    data.uvs = uvs;
    data.indices = indices;
    data.applyToMesh(mesh);
    mesh.checkCollisions = false;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    mesh.metadata = {
      visualizationBackground: true,
      sourceSurfaceId: "VISUALIZATION-CONTEXT-OUTER-01",
      provenance: "AUTHORED_FLAT_VISUALIZATION_BACKGROUND_NOT_SURVEYED_TERRAIN",
    };
    this.appearance(mesh, this.materials.terrain, this.realisticMaterials.terrain);
    this.realisticOnly(mesh);
    // Deliberately no walk-surface tag, collision proxy, or cadastral entity.
    this.visualizationBackground = mesh;
  }

  private updateFoundations(foundations: readonly FoundationStrip[]) {
    const incoming = new Set(foundations.map((item) => item.id));
    for (const [id, mesh] of this.foundationMeshes) {
      if (!incoming.has(id)) {
        mesh.dispose();
        this.foundationMeshes.delete(id);
        this.entityMeshes.delete(id);
      }
    }
    for (const item of foundations) {
      const { dx, dz } = sceneDeltaForPlanSegment(item.startMm, item.endMm);
      const length = Math.hypot(dx, dz);
      let mesh = this.foundationMeshes.get(item.id);
      if (!mesh) {
        mesh = CreateBox(item.label, { size: 1 }, this.scene);
        mesh.material = this.materials.foundation;
        mesh.enableEdgesRendering();
        mesh.edgesColor = Color4.FromHexString("#e8ece9db");
        mesh.edgesWidth = 0.82;
        this.foundationMeshes.set(item.id, mesh);
        this.technicalOverlay(mesh);
        this.register(mesh, "foundations", item.id);
      }
      mesh.scaling.set(length, item.heightMm * MM_TO_M, item.widthMm * MM_TO_M);
      mesh.position.set(
        xM((item.startMm.x + item.endMm.x) / 2),
        (item.baseElevationMm + item.heightMm / 2) * MM_TO_M,
        zM((item.startMm.y + item.endMm.y) / 2),
      );
      mesh.rotation.y = sceneYawForPlanSegment(item.startMm, item.endMm);
    }
  }

  update(snapshot: SceneSnapshot) {
    this.clearSelection();
    this.snapshot = snapshot;
    this.updateFoundations(snapshot.foundations);
    // Append after the first foundation update so existing export IDs stay in order.
    this.buildVisualizationBackground();
    if (this.showFirewoodRack && !this.entityMeshes.has(FIREWOOD_RACK.id)) {
      const {long, short, roof} = createWoodcourtRack(this.scene);
      const pavement = createRenderedWoodcourtPaving(this.scene);
      markWalkSurface(pavement[0], "exterior", "woodcourt");
      for (const mesh of pavement) this.register(mesh, "street", FIREWOOD_RACK.id);
      const block = createChoppingBlock(this.scene);
      for (const mesh of [roof, long.frame, ...long.firewood, short.frame, ...short.firewood, ...block.parts]) {
        this.castShadow(mesh);
        this.register(mesh, "street", FIREWOOD_RACK.id);
      }
      for (const collider of [long.collider, short.collider, block.collider, block.handleCollider]) {
        this.register(collider, "street", FIREWOOD_RACK.id);
      }
    }
    for (const [layer, meshes] of this.layerMeshes) {
      const visible =
        snapshot.visibleLayers[layer] ||
        (this.navigationMode === "walk" && layer === "building");
      for (const mesh of meshes) mesh.setEnabled(visible);
    }
    this.applyViewMode(snapshot.viewMode);
    this.chimneyStudy?.sync(snapshot.visibleLayers.building || this.navigationMode === "walk");
    if (snapshot.selectionId) {
      for (const mesh of this.entityMeshes.get(snapshot.selectionId) ?? []) {
        if (mesh.isEnabled() && mesh.visibility > 0.01) {
          this.selectedOriginals.set(mesh, {
            material: mesh.material,
            lineColor: mesh instanceof LinesMesh ? mesh.color.clone() : undefined,
          });
          if (mesh instanceof LinesMesh) {
            mesh.color = Color3.FromHexString("#ff5738");
          } else if (mesh instanceof Mesh) {
            // Preserve glass, water, foliage and every other PBR material.
            // Selection is a restrained outline, never an opaque replacement.
            this.selectionHighlight.addMesh(
              mesh,
              Color3.FromHexString("#ff765e"),
            );
          }
        }
      }
    }
  }

  private clearSelection() {
    this.selectionHighlight.removeAllMeshes();
    for (const [mesh, original] of this.selectedOriginals) {
      if (mesh.isDisposed()) continue;
      mesh.material = original.material;
      if (original.lineColor && mesh instanceof LinesMesh) {
        mesh.color = original.lineColor;
      }
    }
    this.selectedOriginals.clear();
  }

  private applyViewMode(mode: ViewMode) {
    const realistic = mode === "realistic";
    this.scene.clearColor = Color4.FromHexString(
      realistic ? "#c6cfd2ff" : "#101313ff",
    );
    const imageProcessing = this.scene.imageProcessingConfiguration;
    imageProcessing.exposure = realistic ? PHOTOGRAPHIC_GRADE.exposure : 1;
    imageProcessing.contrast = realistic ? PHOTOGRAPHIC_GRADE.contrast : 1.04;
    imageProcessing.vignetteEnabled = realistic;
    imageProcessing.vignetteWeight = PHOTOGRAPHIC_GRADE.vignetteWeight;
    // Restrained film-style curves: warm shadows, neutral midtones, a hint
    // of cool in the highlights. The technical document stays uncoloured.
    if (realistic && !imageProcessing.colorCurves) {
      const grade = PHOTOGRAPHIC_GRADE.colorCurves;
      const curves = new ColorCurves();
      curves.globalSaturation = grade.globalSaturation;
      curves.globalHue = grade.globalHue;
      curves.globalDensity = grade.globalDensity;
      curves.shadowsHue = grade.shadowsHue;
      curves.shadowsDensity = grade.shadowsDensity;
      curves.shadowsSaturation = grade.shadowsSaturation;
      curves.midtonesHue = grade.midtonesHue;
      curves.midtonesDensity = grade.midtonesDensity;
      curves.midtonesSaturation = grade.midtonesSaturation;
      curves.highlightsHue = grade.highlightsHue;
      curves.highlightsDensity = grade.highlightsDensity;
      curves.highlightsSaturation = grade.highlightsSaturation;
      imageProcessing.colorCurves = curves;
    }
    imageProcessing.colorCurvesEnabled = realistic;
    // Photographic finish belongs to the reality view; the technical model
    // stays a clean, grain-free linework document.
    this.postPipeline.bloomEnabled = realistic;
    this.postPipeline.grainEnabled =
      realistic && EXTERIOR_RENDER_STABILITY.filmGrainEnabled;
    this.postPipeline.grain.intensity = 9;
    this.postPipeline.grain.animated =
      EXTERIOR_RENDER_STABILITY.filmGrainAnimated;
    this.scene.fogMode = realistic ? Scene.FOGMODE_EXP2 : Scene.FOGMODE_NONE;
    this.scene.fogDensity = 0.0026;
    this.scene.fogColor = Color3.FromHexString("#c2cccc");

    for (const [mesh, appearance] of this.appearances) {
      if (!mesh.isDisposed()) {
        mesh.material = realistic ? appearance.realistic : appearance.technical;
        if (mesh instanceof Mesh) {
          mesh.edgesColor = realistic
            ? Color4.FromHexString("#11171900")
            : Color4.FromHexString("#f5f2e95a");
        }
      }
    }
    for (const mesh of this.realisticOnlyMeshes) {
      if (!mesh.isDisposed()) mesh.visibility = realistic ? 1 : 0;
    }
    for (const mesh of this.technicalOverlayMeshes) {
      if (!mesh.isDisposed()) mesh.visibility = realistic ? 0 : 1;
    }

    this.materials.parcel.alpha = 0.16;
    this.materials.wall.alpha = 0.24;
    this.materials.roof.alpha = 0.34;
    this.scene.getMeshByName("Terén · DMR 5G kontext")?.setEnabled(realistic);
    this.archviz?.applyViewMode(realistic);
    if (!this.archiveRoof) this.renderDrainage(this.inspectingDrains);
  }

  get cleanoutOpen() { return this.chimneyStudy?.cleanoutOpen ?? false; }

  compareChimney(masonry:boolean,open:boolean) {
    if (!this.chimneyStudy || (!masonry && this.chimneyMode!=="comparison")) return false;
    if (this.navigationMode==="walk" && masonry!==this.chimneyStudy.masonry) {
      const {x,z}=this.avatar.eyePosition;
      if (blocksChimneyChange(x,z,masonry)) return false;
    }
    this.chimneyStudy.select(masonry,open);
    this.chimneyStudy.sync(this.snapshot?.visibleLayers.building !== false || this.navigationMode === "walk");
    this.avatar.invalidateDynamicCameraOccluders();
    return true;
  }

  inspectChimney(view:ChimneyView) {
    if (!this.chimneyStudy || this.garageCinematicActive) return;
    this.setCameraPreset("kylie");
    if (view==="stove") return;
    const camera=this.orbitCamera;
    const portrait=this.canvas.clientWidth<this.canvas.clientHeight;
    // Keep the stove and the door in the area above the bottom toolbar.
    const shortScreen = portrait ? Math.max(0, Math.min(1, (780-this.canvas.clientHeight)/220)) : 0;
    if (view==="terrace") {
      camera.target.set(6.56,portrait ? .64 - .37 * shortScreen : .76,-8.81);
      camera.alpha=-1.38;
      camera.beta=1.36;
      camera.radius=portrait?1.66:1.55;
      camera.fov=portrait?1.28:.97;
    } else {
      camera.target.set(6.54,4.78,-8.32);
      camera.alpha=-2.22;
      camera.beta=1.09;
      camera.radius=portrait?7.4:6.14;
      camera.fov=portrait?1.03:.78;
    }
  }

  chimneyApproach() {
    if (!this.chimneyStudy || this.navigationMode!=="walk") return null;
    const {x,z}=this.avatar.eyePosition;
    const {shaft,finish,terrace,stove,hatch}=K1;
    const stoveZ=(stove.y-(this.chimneyStudy.masonry ? 0 : K1.stoveTravel))*MM_TO_M;
    if (this.chimneyMode==="comparison" && x>=(terrace.window-finish.width)*MM_TO_M &&
        z>=(shaft.y-shaft.width/2)*MM_TO_M && Math.hypot(x-stove.x*MM_TO_M-.202,z-stoveZ-.202)<=2.05) return "stove";
    if (this.chimneyStudy.masonry && z<=terrace.face*MM_TO_M &&
        Math.hypot(x-hatch.x*MM_TO_M,z-hatch.pivot[1]*MM_TO_M)<=1.9) return "terrace";
    return null;
  }

  /** Fixture dimming for inspection; does not imply a night sky or solar model. */
  setInteriorLightingNightAlpha(alpha: number) {
    setKitchenTaskLightingNightAlpha(this.scene, alpha);
  }

  setCameraPreset(preset: CameraPreset | SiteView) {
    if (this.garageCinematicActive) return;
    this.setNavigationMode("orbit");
    this.resetOrbitInertia();
    this.applyCameraPreset(preset);
    // A preset jumps the radius programmatically; drop any pending wheel
    // glide so it cannot fight the new framing.
    this.cancelOrbitZoomGlide();
  }

  private applyCameraPreset(preset: CameraPreset | SiteView) {
    // Interior inspection uses a shorter lens distance than a site overview.
    const inspection = inspectionViewFor(preset);
    this.orbitCamera.lowerRadiusLimit = inspection || preset === "kylie" || preset === "roof-edge" ? 0.85 : ORBIT_ZOOM.lowerRadiusLimitM;
    this.orbitCamera.upperBetaLimit = inspection ? 2.7 : Math.PI / 2.02;
    if (!this.archiveRoof) this.renderDrainage(preset === "rain-tank");
    const aspect = Math.max(.25, this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight));
    if (inspection) {
      const {eye, target, fov} = inspection;
      const dx = eye[0]-target[0], dy = target[1]-eye[1], dz = eye[2]-target[2];
      this.orbitCamera.target.set(xM(target[0]), target[2]*MM_TO_M, zM(target[1]));
      this.orbitCamera.alpha = Math.atan2(dy,dx);
      this.orbitCamera.beta = Math.atan2(Math.hypot(dx,dy),dz);
      this.orbitCamera.radius = Math.hypot(dx,dy,dz)*MM_TO_M;
      this.orbitCamera.fov = airViewFov(fov, aspect);
      return;
    }
    // Match the horizontal span even on tall screens. The cameras look from
    // the garden towards the street, leaving the tank clear of the legend.
    if (preset === "rain-tank" || preset === "rain-garden") {
      const wide = preset === "rain-tank";
      this.orbitCamera.alpha = wide ? -Math.PI / 2 : -2.15;
      this.orbitCamera.beta = wide ? .29 : .73;
      this.orbitCamera.radius = wide ? Math.max(33, 33 / aspect) : Math.max(16, 17 / aspect);
      this.orbitCamera.fov = wide ? 1 : .86;
      this.orbitCamera.target.set(xM(wide ? 15150 : 13400), wide ? 1 : 0, zM(wide ? 12100 : 20450));
      return;
    }
    if (preset === "roof-edge" || preset === "roof-rain") {
      const detail = preset === "roof-edge";
      this.orbitCamera.alpha = detail ? 2.59 : -2.22;
      this.orbitCamera.beta = detail ? .84 : .68;
      this.orbitCamera.radius = detail ? Math.max(3.05, 1.8 / aspect) : Math.max(28, 31 / aspect);
      this.orbitCamera.fov = detail ? .62 : 1.04;
      if (detail) this.orbitCamera.target.set(xM(14900), 3.22, zM(3075));
      else this.orbitCamera.target.set(1.95, 3.04, -.76);
      return;
    }
    if (preset === "kylie") {
      const portrait = this.canvas.clientWidth < this.canvas.clientHeight;
      const { centerMm } = LIVING_LAYOUTS.B.stove;
      this.orbitCamera.alpha = portrait ? .76 : .74;
      this.orbitCamera.beta = 1.45;
      this.orbitCamera.radius = 2.03;
      this.orbitCamera.fov = portrait ? 1.12 : 1.01;
      this.orbitCamera.target.set(xM(centerMm.x + (portrait ? 181 : 310)), .89, zM(centerMm.y - 115));
      if (this.chimneyStudy) {
        // Frame both positions, with extra space for the archive's bottom panel.
        const shortScreen = Math.max(0, Math.min(1, (780-this.canvas.clientHeight)/220));
        this.orbitCamera.alpha=portrait ? .54 : .59;
        this.orbitCamera.radius=portrait ? 2.45 : 2.66;
        this.orbitCamera.fov=portrait ? 1.24 + .13 * shortScreen : 1.04;
        this.orbitCamera.target.y=portrait && this.chimneyMode==="comparison" ? .66 - .29 * shortScreen : 1.01;
        if (portrait) this.orbitCamera.target.z+=.044;
      }
      return;
    }
    if (preset === "firewood") {
      const aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
      const { centerMm } = CHOPPING_BLOCK;
      const portrait = aspect < 1;
      this.orbitCamera.alpha = portrait ? -1.7 : -1.69;
      this.orbitCamera.beta = portrait ? 0.53 : 0.74;
      this.orbitCamera.radius = Math.max(5.65, 2.82 / Math.max(.32, aspect));
      this.orbitCamera.fov = portrait ? 1.04 : .71;
      // Frame the block between the return rack and the ground-mounted office unit.
      this.orbitCamera.target.set(xM(centerMm.x + (portrait ? 255 : 395)), .68, zM(centerMm.y + 275));
      return;
    }
    if (preset === "side-entry") {
      // Look down the path from above the lowered kerb. Keep the rack in
      // frame, including on a phone where the horizontal field is narrower.
      const aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
      const gate = ACTIVE_SITE_FENCE.sidePedestrianGate;
      const centerY = (gate.physicalStartMm.y + gate.physicalEndMm.y) / 2;
      const streetEnd = Math.min(...FIREWOOD_RACK.footprintMm.map(p => p.y));
      const portrait = aspect < 1;
      this.orbitCamera.alpha = portrait ? -1.36 : -0.87;
      this.orbitCamera.beta = portrait ? 0.64 : 0.55;
      this.orbitCamera.radius = Math.max(11.25, (portrait ? 8.65 : 10.5) / Math.max(0.32, aspect));
      this.orbitCamera.fov = 0.86;
      this.orbitCamera.target.set(xM(gate.physicalStartMm.x - 330), 0.5, zM((centerY + streetEnd) / 2 + 1390));
      return;
    }
    if (preset === "garden") {
      const garden = gardenCameraForWidth(this.canvas.clientWidth);
      this.orbitCamera.alpha = garden.alpha;
      this.orbitCamera.beta = garden.beta;
      this.orbitCamera.radius = garden.radius;
      this.orbitCamera.fov = garden.fov;
      this.orbitCamera.target.set(...garden.target);
      return;
    }
    if (preset === "top") {
      this.orbitCamera.alpha = TOP_CAMERA_ALPHA;
      this.orbitCamera.beta = 0.065;
      this.orbitCamera.radius = this.canvas.clientWidth < 600 ? 56 : 44;
      this.orbitCamera.fov = 0.72;
      this.orbitCamera.target.set(0, 0, 0.5);
      return;
    }
    if (preset === "parcels") {
      const parcels = parcelCameraForWidth(this.canvas.clientWidth);
      this.orbitCamera.alpha = parcels.alpha;
      this.orbitCamera.beta = parcels.beta;
      this.orbitCamera.radius = parcels.radius;
      this.orbitCamera.fov = parcels.fov;
      this.orbitCamera.target.set(...parcels.target);
      return;
    }
    if (preset === "street") {
      const street = streetCameraForWidth(this.canvas.clientWidth);
      this.orbitCamera.alpha = street.alpha;
      this.orbitCamera.beta = street.beta;
      this.orbitCamera.radius = street.radius;
      this.orbitCamera.fov = street.fov;
      this.orbitCamera.target.set(...street.target);
      return;
    }
    if (preset === "focus") {
      const meshes = this.snapshot?.selectionId
        ? this.entityMeshes.get(this.snapshot.selectionId)
        : undefined;
      const visibleMeshes = (meshes ?? []).filter(
        (mesh) =>
          mesh.isEnabled() &&
          mesh.isVisible &&
          mesh.visibility > 0.01 &&
          mesh.getTotalVertices() > 0,
      );
      if (visibleMeshes.length > 0) {
        const minimum = new Vector3(
          Number.POSITIVE_INFINITY,
          Number.POSITIVE_INFINITY,
          Number.POSITIVE_INFINITY,
        );
        const maximum = new Vector3(
          Number.NEGATIVE_INFINITY,
          Number.NEGATIVE_INFINITY,
          Number.NEGATIVE_INFINITY,
        );
        for (const mesh of visibleMeshes) {
          const bounds = mesh.getBoundingInfo().boundingBox;
          minimum.minimizeInPlace(bounds.minimumWorld);
          maximum.maximizeInPlace(bounds.maximumWorld);
        }
        const center = minimum.add(maximum).scale(0.5);
        const sphereRadius = maximum.subtract(minimum).scale(0.5).length();
        const verticalFov = 0.68;
        const aspect = Math.max(
          0.2,
          this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight),
        );
        this.orbitCamera.target.copyFrom(center);
        this.orbitCamera.alpha = gardenCameraForWidth(
          this.canvas.clientWidth,
        ).alpha;
        this.orbitCamera.beta = 1.34;
        this.orbitCamera.fov = verticalFov;
        this.orbitCamera.radius = focusRadiusForBoundingSphere(
          sphereRadius,
          verticalFov,
          aspect,
        );
      }
      return;
    }
    this.orbitCamera.alpha = AXONOMETRIC_CAMERA_ALPHA;
    this.orbitCamera.beta = Math.PI * 0.34;
    this.orbitCamera.radius = this.canvas.clientWidth < 600 ? 58 : 42;
    this.orbitCamera.fov = 0.72;
    this.orbitCamera.target.set(0, 1.25, 0.5);
  }

  private resetOrbitInertia() {
    this.orbitCamera.inertialAlphaOffset = 0;
    this.orbitCamera.inertialBetaOffset = 0;
    this.orbitCamera.inertialRadiusOffset = 0;
    this.orbitCamera.inertialPanningX = 0;
    this.orbitCamera.inertialPanningY = 0;
  }

  setNavigationMode(mode: NavigationMode) {
    if(this.inspectingDrains && mode!=="orbit")this.renderDrainage(false);
    if (this.garageCinematicActive) return;
    if (mode === this.navigationMode) return;
    this.restoreReadingView();
    this.clearFlightInput();
    if (mode === "walk") {
      this.enterWalkthrough();
      return;
    }
    if (mode === "flight") {
      const fromWalk = this.navigationMode === "walk";
      if (fromWalk && this.scene.activeCamera === this.avatar.camera) {
        this.flightCamera.position.copyFrom(this.avatar.camera.position);
        this.flightCamera.rotationQuaternion = null;
        this.flightCamera.setTarget(this.avatar.camera.target.clone());
      }
      const orbitPosition = fromWalk
        ? this.flightCamera.position.clone()
        : this.orbitCamera.globalPosition.clone();
      if (!fromWalk) {
        this.orbitFocusDistance = Math.max(
          8,
          Math.min(32, Vector3.Distance(orbitPosition, this.orbitCamera.target)),
        );
      }
      const boundedEntry = integrateFlightPosition({
        position: orbitPosition,
        heading: { x: 0, z: -1 },
        commands: new Set(),
        deltaMs: 0,
      });
      this.leaveWalkCollisions();
      this.flightCamera.position.set(
        boundedEntry.x,
        boundedEntry.y,
        boundedEntry.z,
      );
      this.flightCamera.rotationQuaternion = null;
      if (!fromWalk) {
        this.flightCamera.fov = this.orbitCamera.fov;
        this.flightCamera.setTarget(this.orbitCamera.target);
      }
      const forward = this.flightCamera.getForwardRay(1).direction;
      const horizontalLength = Math.hypot(forward.x, forward.z);
      if (horizontalLength > 0.04) {
        this.flightHeading = {
          x: forward.x / horizontalLength,
          z: forward.z / horizontalLength,
        };
      }
      if (!fromWalk) this.orbitCamera.detachControl();
      if (this.scene.activeCamera !== this.flightCamera) {
        this.scene.activeCamera = this.flightCamera;
        this.flightCamera.attachControl(false);
      }
      this.navigationMode = "flight";
      setSelectionHighlightForNavigation(
        this.selectionHighlight,
        this.navigationMode,
      );
      this.canvas.focus({ preventScroll: true });
    } else {
      if (this.scene.activeCamera === this.avatar.camera) {
        // Leave the chase view from the chase camera's own pose.
        this.flightCamera.position.copyFrom(this.avatar.camera.position);
        this.flightCamera.rotationQuaternion = null;
        this.flightCamera.setTarget(this.avatar.camera.target.clone());
      }
      const forward = this.flightCamera.getForwardRay(1).direction.normalize();
      const target = this.flightCamera.position.add(
        forward.scale(this.orbitFocusDistance),
      );
      this.leaveWalkCollisions();
      this.flightCamera.detachControl();
      this.clearFlightInput();
      this.orbitCamera.target.copyFrom(target);
      this.orbitCamera.setPosition(this.flightCamera.position.clone());
      this.orbitCamera.fov = this.flightCamera.fov;
      this.resetOrbitInertia();
      this.cancelOrbitZoomGlide();
      this.scene.activeCamera = this.orbitCamera;
      this.orbitCamera.attachControl(
        this.canvas,
        !ORBIT_ZOOM.preventBrowserGesture,
      );
      this.navigationMode = "orbit";
      setSelectionHighlightForNavigation(
        this.selectionHighlight,
        this.navigationMode,
      );
    }
    this.onNavigationModeChange(this.navigationMode);
  }

  /**
   * Walkthrough: stand at eye level inside a room of the D1.1.002 plan. With
   * no room given the walker enters the main living space looking toward the
   * covered porch; the collider keeps the walker out of walls while open
   * doors and the glazed terrace doors stay passable.
   */
  enterWalkthrough(roomId?: string) {
    if(this.inspectingDrains)this.renderDrainage(false);
    if (this.garageCinematicActive) return;
    this.restoreReadingView();
    const room =
      INTERIOR_ROOMS.find((candidate) => candidate.id === roomId) ??
      INTERIOR_ROOMS.find((candidate) => candidate.id === "ROOM-1-03") ??
      INTERIOR_ROOMS[0];
    // On a portrait screen, frame the chair and split together above the
    // walking controls. The wider view also takes in the street window.
    const office = room.id === 'ROOM-1-04' && this.heatingLayout === 'B-wall';
    const portrait = this.canvas.clientWidth < this.canvas.clientHeight;
    const portraitOffice = office && portrait;
    const utility = room.id === 'ROOM-1-07' && this.heatingLayout === 'B-wall';
    const shower = room.id === 'ROOM-1-05' && this.heatingLayout === 'B-wall';
    const arrival = room.id === 'ROOM-1-03' ? livingWalkArrival(this.livingLayout)
      // On the dry side of the glass, looking towards the utility-room wall.
      : shower ? {standing:{x:25520,y:6900},look:{x:showerColumn.centerXmm,y:showerColumn.headYmm}}
      : office ? {standing:{x:23870,y:5860},look:{x:26760,y:portraitOffice ? 5510 : 5010}}
      // Stand between the heater and buffer ports to see the front of the boiler,
      // its hopper and the door to the yard together.
      : utility ? {standing:{x:25560,y:9120},look:{x:26900,y:8710}} : null;
    // The revised bath is viewed from its clear central aisle. The old arrival
    // framed only the window above the newly moved tub.
    const standing = arrival?.standing ?? (room.id === 'ROOM-1-11' ? {x:13900,y:5250} : room.standingPointMm);
    const look = arrival?.look ?? walkLookTargetMm(room, this.heatingLayout);
    if (this.navigationMode === "orbit") {
      this.orbitFocusDistance = 6;
      this.orbitCamera.detachControl();
    }
    this.clearFlightInput();
    const avatar = this.ensureAvatar();
    // Keyboard entry (G) can bypass the toolbar's React layer update. Make
    // the authoritative shell/collision geometry live before the first walk
    // frame; the parent callback synchronises the visible-layer UI next.
    for (const mesh of this.layerMeshes.get("building") ?? []) {
      mesh.setEnabled(true);
    }
    this.chimneyStudy?.sync(true);
    const yaw = Math.atan2(xM(look.x) - xM(standing.x), zM(look.y) - zM(standing.y));
    avatar.place(xM(standing.x), zM(standing.y), yaw);
    this.flightHeading = { x: Math.sin(yaw), z: Math.cos(yaw) };
    // Keep about 68° of horizontal view on narrow phones without stretching tablet views.
    const utilityFov = Math.max(1.4, Math.min(1.94, 2 * Math.atan2(.68 * this.canvas.clientHeight, this.canvas.clientWidth)));
    this.flightCamera.fov = utility ? utilityFov : portraitOffice ? 1.38 : office ? 1.2 : 1.05;
    this.scene.collisionsEnabled = true;
    this.navigationMode = "walk";
    setSelectionHighlightForNavigation(
      this.selectionHighlight,
      this.navigationMode,
    );
    this.walkRoomId = room.id;
    const downwardSlope = room.id === 'ROOM-1-11' ? -.72 : utility ? (portrait ? -.8 : -.65) : room.id === 'ROOM-1-07' ? -.38
      : shower ? -.12 : portraitOffice ? -.33 : office ? -.26 : -.20;
    this.applyWalkView(new Vector3(Math.sin(yaw), downwardSlope, Math.cos(yaw)));
    // Once the glTF arrives, hand over to the chase camera.
    void avatar.load().then(() => {
      this.canvas.dataset.walkAvatar = avatar.avatarId;
      if (this.navigationMode === "walk" && this.walkView === "third" && this.scene.activeCamera !== avatar.camera && !this.garageCinematicActive) {
        this.applyWalkView(this.scene.activeCamera?.getForwardRay(1).direction.clone());
      }
    }).catch(() => undefined);
    this.canvas.focus({ preventScroll: true });
    this.onNavigationModeChange(this.navigationMode);
  }

  /** Room the walker currently stands in, or null outside the house. */
  getWalkRoom(): InteriorRoom | null {
    if (this.navigationMode !== "walk") return null;
    const position = this.avatar.pose;
    return roomAt({
      x: Math.round(position.x * 1000 + SCENE_CENTER_MM.x),
      y: Math.round(SCENE_CENTER_MM.y - position.z * 1000),
    });
  }

  private walkRoomId: string | null = null;
  private readonly avatar: AvatarController;
  private walkView: "third" | "first" = "first";
  private priorReadingView: "third" | "first" | null = null;

  getReadingChairAction() {
    if (this.navigationMode !== "walk" || this.heatingLayout !== "B-wall" || this.garageCinematicActive) return null;
    if (this.avatar.inReadingChair) return "stand";
    return this.getWalkRoom()?.id === "ROOM-1-04" ? "sit" : null;
  }

  private restoreReadingView() {
    if (!this.priorReadingView) return;
    this.walkView = this.priorReadingView;
    this.priorReadingView = null;
    delete this.canvas.dataset.readingChair;
  }

  toggleReadingChair() {
    const action = this.getReadingChairAction();
    if (!action) return false;
    this.clearFlightInput();
    if (action === "sit") {
      this.priorReadingView = this.walkView;
      this.walkView = "third";
      this.avatar.sitInReadingChair();
      this.canvas.dataset.readingChair = "seated";
      this.canvas.dataset.walkTravel = this.walkDestination.status;
    } else {
      this.restoreReadingView();
      const { exit, yaw } = READING_CHAIR;
      this.avatar.place(exit.x, exit.z, yaw);
    }
    this.applyWalkView();
    this.canvas.focus({ preventScroll: true });
    return true;
  }

  private leaveWalkCollisions() {
    this.flightCamera.checkCollisions = false;
    this.flightCamera.minZ = 0.18;
    this.avatar.camera.detachControl();
    this.avatar.deactivate();
  }

  private ensureAvatar() {
    if (!this.avatar.isLoaded) {
      void this.avatar.load().catch(() => {
        // Without the glTF the walkthrough silently stays first-person.
        if (this.walkView === "first" || this.navigationMode !== "walk") return;
        this.walkView = "first";
        if (!this.garageCinematicActive) this.applyWalkView();
      });
    }
    return this.avatar;
  }

  /** Switches between the chase camera and the walker's own eyes. */
  setWalkView(view: "third" | "first") {
    if (this.garageCinematicActive) return;
    if (view === this.walkView) return;
    const gaze = this.scene.activeCamera?.getForwardRay(1).direction.clone();
    this.clearFlightInput();
    this.walkView = view;
    if (this.navigationMode === "walk") this.applyWalkView(gaze);
  }

  getWalkView() {
    return this.walkView;
  }

  private applyWalkView(gaze?: Vector3) {
    if (this.garageCinematicActive) return;
    const avatar = this.ensureAvatar();
    if (avatar.inReadingChair) {
      gaze = undefined;
      avatar.centerReadingView();
    }
    const third = this.walkView === "third" && avatar.isLoaded;
    if (third) {
      if (gaze) {
        avatar.camera.alpha = Math.atan2(-gaze.z, -gaze.x);
        avatar.camera.inertialAlphaOffset = 0;
        avatar.camera.inertialBetaOffset = 0;
      }
      this.flightCamera.detachControl();
      this.flightCamera.checkCollisions = false;
      this.flightCamera.minZ = 0.18;
      avatar.setFirstPerson(false);
      this.scene.activeCamera = avatar.camera;
      avatar.camera.attachControl(this.canvas, true);
    } else {
      avatar.camera.detachControl();
      avatar.setFirstPerson(true);
      const eye = avatar.eyePosition;
      const { yaw } = avatar.pose;
      this.flightCamera.position.copyFrom(eye);
      this.flightCamera.rotationQuaternion = null;
      this.flightCamera.setTarget(eye.add(gaze ?? new Vector3(Math.sin(yaw), -0.20, Math.cos(yaw))));
      this.flightCamera.angularSensibility = 650;
      this.flightCamera.inertia = 0.35;
      this.flightCamera.checkCollisions = false;
      this.flightCamera.minZ = 0.04;
      if (this.scene.activeCamera !== this.flightCamera) {
        this.scene.activeCamera = this.flightCamera;
        this.flightCamera.attachControl(false);
      }
    }
  }

  setFlightCommand(command: FlightCommand, active: boolean) {
    if (this.garageCinematicActive) {
      this.manualFlightCommands.delete(command);
      return;
    }
    if (active) { this.stopWalking(); this.manualFlightCommands.add(command); }
    else this.manualFlightCommands.delete(command);
  }

  nudgeFlight(command: FlightCommand) {
    if (this.garageCinematicActive) return;
    if (this.navigationMode === "walk") {
      // A tap is a short step: hold the command for a few frames.
      this.stopWalking();
      this.manualFlightCommands.add(command);
      window.setTimeout(() => this.manualFlightCommands.delete(command), 220);
      return;
    }
    if (this.navigationMode !== "flight") return;
    const next = integrateFlightPosition({
      position: this.flightCamera.position,
      heading: this.flightHeading,
      commands: new Set([command]),
      deltaMs: 220,
    });
    this.flightCamera.position.set(next.x, next.y, next.z);
  }

  getDoorInteraction(id?: string): DoorInteractionSnapshot | null {
    if (this.navigationMode !== "walk" || this.avatar.inReadingChair) return null;
    const interaction = this.doors.getInteraction(id);
    if (interaction && !this.doorInteractionHasLineOfSight(interaction)) {
      return null;
    }
    if (
      interaction &&
      this.garageVehicleAction &&
      interaction.id === GARAGE_VEHICLE.garageDoorId
    ) {
      return { ...interaction, action: null };
    }
    return interaction;
  }

  /** A nearby leaf behind an unrelated wall must never steal the E prompt. */
  private doorInteractionHasLineOfSight(
    interaction: DoorInteractionSnapshot,
  ) {
    const pose = this.avatar.pose;
    const origin = new Vector3(pose.x, 1.22, pose.z);
    const target = new Vector3(
      interaction.interactionPoint.x,
      interaction.interactionPoint.y ?? 1.22,
      interaction.interactionPoint.z,
    );
    const direction = target.subtract(origin);
    const distance = direction.length();
    if (distance < 0.02) return true;
    direction.scaleInPlace(1 / distance);
    const pick = this.scene.pickWithRay(
      new Ray(origin, direction, distance + 0.08),
      (mesh) =>
        mesh.isEnabled() &&
        mesh.isVisible &&
        mesh.visibility > 0.02 &&
        mesh.isPickable,
    );
    if (!pick?.hit || !pick.pickedMesh) return true;
    const metadata = pick.pickedMesh.metadata as {
      readonly doorId?: string;
      readonly entityId?: string;
    } | null;
    return (
      metadata?.doorId === interaction.id ||
      metadata?.entityId === interaction.id
    );
  }

  /** Shared action for E, a nearby leaf tap and the accessible touch button. */
  toggleDoorInteraction(restoreCanvasFocus = true, id?: string) {
    if (this.navigationMode !== "walk" || this.garageCinematicActive) {
      return false;
    }
    const interaction = this.getDoorInteraction(id);
    if (!interaction?.action) return false;
    if (
      this.garageVehicleAction &&
      interaction.id === GARAGE_VEHICLE.garageDoorId
    ) {
      return false;
    }
    const changed = this.doors.toggle(interaction.id);
    if (changed && interaction.action === "OPEN") {
      this.avatar.clearBlockedIndicator();
    }
    if (restoreCanvasFocus) this.canvas.focus({ preventScroll: true });
    return changed;
  }

  setDoorOpen(id: string, open: boolean, immediate = false) {
    const changed = this.doors.setOpen(id, open, immediate);
    if (changed && immediate) this.avatar.invalidateDynamicCameraOccluders();
    return changed;
  }

  getDoorDebugState() {
    return this.doors.debugState();
  }

  /** Local export captures real door transforms; regular web navigation never calls this. */
  captureNativeDoorMotion() {
    return captureNativeDoorMotion(this.scene, this.doors);
  }

  getGarageParkingState(): GarageParkingState {
    return this.garageParkingState;
  }

  requestGarageVehicleAction(action: GarageVehicleAction) {
    if (
      this.navigationMode !== "walk" ||
      this.getWalkRoom()?.id !== GARAGE_VEHICLE.roomId ||
      this.garageVehicleAction ||
      garageActionForState(this.garageParkingState) !== action
    ) {
      return false;
    }

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reducedMotion) {
      this.ensureGarageCinematicAvatarClearance();
      const totalMs =
        action === "park"
          ? GARAGE_SEQUENCE.park.totalMs
          : GARAGE_SEQUENCE.unpark.totalMs;
      // Reduced motion resolves atomically to the safe closed-door state.
      if (!this.doors.setOpen(GARAGE_VEHICLE.garageDoorId, false, true)) {
        return false;
      }
      this.applyGarageAnimationFrame(
        garageAnimationFrame(action, totalMs),
      );
      this.garageVehicleAction = null;
      this.canvas.dataset.garageReducedMotion = "true";
      return true;
    }

    if (!this.beginGarageCinematic()) return false;
    this.garageVehicleAction = action;
    this.garageVehicleElapsedMs = 0;
    this.garageVehicleLastPose = null;
    this.canvas.dataset.garageReducedMotion = "false";
    this.applyGarageAnimationFrame(garageAnimationFrame(action, 0));
    return true;
  }

  getGarageParkingDebugState() {
    const door = this.doors
      .debugState()
      .find(({ id }) => id === GARAGE_VEHICLE.garageDoorId);
    return {
      state: this.garageParkingState,
      action: this.garageVehicleAction,
      elapsedMs: this.garageVehicleElapsedMs,
      vehicleVisible: this.garageVehicleRoot?.isEnabled() ?? false,
      vehiclePose: this.garageVehicleLastPose,
      wheelAngle: this.garageVehicleWheelAngle,
      steeringAngle: this.garageVehicleSteeringAngle,
      commandedDoorProgress: this.garageDoorProgress,
      actualDoorProgress: door?.progress ?? 0,
      actualDoorPhase: door?.phase ?? "CLOSED",
      cinematicActive: this.garageCinematicActive,
      cameraView: this.canvas.dataset.garageCameraView ?? "garage",
      activeCameraName: this.scene.activeCamera?.name ?? null,
      returnCameraName: this.garageCinematicReturnCamera?.name ?? null,
      navigationMode: this.navigationMode,
      avatarPose: this.avatar.pose,
    } as const;
  }

  isGarageCinematicActive() {
    return this.garageCinematicActive;
  }

  getNavigationMode() {
    return this.navigationMode;
  }

  /** Changes only the walker's visual rig; pose, camera and collider persist. */
  async setWalkAvatar(id: WalkAvatarId) {
    this.canvas.dataset.walkAvatar = id;
    try {
      await this.avatar.setAvatar(id, this.navigationMode === "walk");
      if (this.navigationMode === "walk" && !this.garageCinematicActive) {
        this.applyWalkView();
      }
    } catch (error) {
      this.canvas.dataset.walkAvatar =
        this.avatar.activeAvatarId ?? this.avatar.avatarId;
      throw error;
    }
  }

  getWalkAvatar() {
    return this.avatar.avatarId;
  }

  recoverWalkthrough() {
    if (this.navigationMode !== "walk" || this.garageCinematicActive) return;
    const gaze = this.scene.activeCamera!.getForwardRay(1).direction.clone();
    gaze.y = -0.04;
    this.clearFlightInput();
    this.avatar.recover();
    this.applyWalkView(gaze);
    this.canvas.focus({ preventScroll: true });
  }

  isWalkBlocked() {
    return this.navigationMode === "walk" && this.avatar.isBlocked;
  }

  getWalkDebugState() {
    return {
      mode: this.navigationMode,
      view: this.walkView,
      roomId: this.getWalkRoom()?.id ?? null,
      avatarId: this.avatar.avatarId,
      activeAvatarId: this.avatar.activeAvatarId,
      inReadingChair: this.avatar.inReadingChair,
      pose: this.avatar.pose,
      camera: this.avatar.cameraState,
      blocked: this.avatar.isBlocked,
      recovery: this.avatar.recoveryState,
    } as const;
  }

  getRenderQuality() {
    return this.renderQuality;
  }

  async whenReady() {
    await this.archviz?.ready;
    if (!this.scene.isDisposed) await this.scene.whenReadyAsync();
  }

  getArchvizStatus() {
    return this.archviz?.statistics ?? { status: "fallback", visuals: 0, replaced: 0 };
  }

  resize() {
    if (this.resizeFrame) return;
    this.resizeFrame = window.requestAnimationFrame(() => {
      this.resizeFrame = 0;
      const next = this.deriveCurrentRenderQuality();
      const previous = this.renderQuality;
      const scalingChanged =
        previous.hardwareScalingLevel !== next.hardwareScalingLevel;
      if (scalingChanged) {
        // Babylon resizes internally when the hardware scaling level changes.
        this.engine.setHardwareScalingLevel(next.hardwareScalingLevel);
      }
      if (previous.msaaSamples !== next.msaaSamples) {
        this.postPipeline.samples = next.msaaSamples;
      }
      if (previous.fxaaEnabled !== next.fxaaEnabled) {
        this.postPipeline.fxaaEnabled = next.fxaaEnabled;
      }
      if (previous.sharpenEdgeAmount !== next.sharpenEdgeAmount) {
        this.postPipeline.sharpen.edgeAmount = next.sharpenEdgeAmount;
      }
      if (previous.shadowMapSize !== next.shadowMapSize) {
        this.shadowGenerator.mapSize = next.shadowMapSize;
      }
      if (previous.tier !== next.tier) {
        this.shadowGenerator.filteringQuality =
          next.tier === "ULTRA"
            ? ShadowGenerator.QUALITY_HIGH
            : ShadowGenerator.QUALITY_MEDIUM;
      }
      if (previous.msaaSamples !== next.msaaSamples) {
        if (this.ssaoPipeline) {
          this.ssaoPipeline.textureSamples = next.msaaSamples;
        }
        if (this.ssrPipeline) this.ssrPipeline.samples = next.msaaSamples;
      }
      if (previous.tier !== next.tier) {
        // The interior plan depends on the tier; force a re-apply next frame.
        this.interiorPostFxPlanApplied = null;
      }
      if (!scalingChanged) this.engine.resize();
      if (this.avatar.inReadingChair) this.avatar.centerReadingView();
      if (this.garageCinematicActive && this.garageVehicleLastPose) {
        this.configureGarageCinematicCamera(this.garageVehicleLastPose);
      }
      this.renderQuality = next;
      this.onRenderQualityChange(next);
    });
  }

  dispose() {
    if (this.resizeFrame) window.cancelAnimationFrame(this.resizeFrame);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.canvas.removeEventListener("keydown", this.handleFlightKeyDown);
    this.canvas.removeEventListener("keyup", this.handleFlightKeyUp);
    this.canvas.removeEventListener("blur", this.clearFlightInput);
    this.canvas.removeEventListener("pointercancel", this.cancelPointerGesture);
    this.canvas.removeEventListener("wheel", this.handleCanvasWheel);
    this.clearFlightInput();
    this.endGarageCinematic(false);
    this.clearSelection();
    this.archviz?.dispose();
    this.avatar.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}

export function createTwinScene(
  canvas: HTMLCanvasElement,
  onSelect: (id: string) => void,
  onNavigationModeChange: (mode: NavigationMode) => void,
  onRenderQualityChange: (profile: RenderQualityProfile) => void,
  options: TwinSceneOptions = {},
) {
  return new TwinSceneController(
    canvas,
    onSelect,
    onNavigationModeChange,
    onRenderQualityChange,
    options,
  );
}
