import { readFile } from "node:fs/promises";
import "@babylonjs/core/Collisions/collisionCoordinator";
import { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import { Ray } from "@babylonjs/core/Culling/ray";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it, vi } from "vitest";
import { AvatarController } from "../lib/babylon-avatar";
import { buildInterior } from "../lib/babylon-interior";
import { buildReadingChair } from "../lib/babylon-office-comfort";
import { READING_CHAIR } from "../lib/babylon-reading-pose";
import { TwinSceneController } from "../lib/babylon-scene";
import { armchair, footstool } from "../lib/reading-corner.json";
import { WALK_AVATAR_IDS, walkAvatarOption } from "../lib/twin-avatar";
import { sceneXM, sceneZM } from "../lib/twin-render-frame";
import { WALK_CAMERA, WALK_COLLISION_ELLIPSOID_M } from "../lib/twin-viewport-contract";
import { WalkDestination } from "../lib/twin-walk-navigation";

async function loadAvatars(scene: Scene) {
  const local = new Map<string,string>();
  for (const id of WALK_AVATAR_IDS) {
    const {modelUrl, diffuseUrl} = walkAvatarOption(id);
    for (const url of [modelUrl, diffuseUrl]) {
      if (!url) continue;
      const bytes = await readFile(new URL("../public"+url, import.meta.url));
      const mime = url === modelUrl ? "model/gltf-binary" : "image/png";
      local.set(url, "data:"+mime+";base64,"+bytes.toString("base64"));
    }
  }
  return new AvatarController(scene, () => {}, url => local.get(url) ?? url);
}

describe("The reading chair in the office walkthrough", () => {
  it("rests the actual feet of all three rigs on the footstool and restores the moving skeleton", async () => {
    const engine = new NullEngine(), scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const avatar = await loadAvatars(scene);
    try {
      buildReadingChair(scene, 1, (mesh, material) => {
        mesh.material = material;
        mesh.computeWorldMatrix(true);
      });
      scene.activeCamera = avatar.camera;
      const top = scene.getMeshByName("OFFICE-FOOTSTOOL · sedák")!;
      // Sit before the avatar has arrived, just as on a slow first visit.
      avatar.sitInReadingChair();
      expect(avatar.eyePosition.y).toBeCloseTo(1.19);
      const seatPose = avatar.pose;
      const reach = Math.hypot(armchair.centerXmm-footstool.centerXmm, armchair.centerYmm-footstool.centerYmm)/1000;
      for (const id of [...WALK_AVATAR_IDS, "michelle"] as const) {
        await avatar.setAvatar(id, true);
        avatar.centerReadingView();
        expect(avatar.activeAvatarId).toBe(id);
        expect(scene.animationGroups.some(g=>g.isPlaying)).toBe(false);
        expect(avatar.pose).toEqual(seatPose);
        scene.render();
        const inverse = Matrix.Invert(avatar.root.computeWorldMatrix(true));
        // Test the deformed shoe vertices against the actual curved top.
        // Ankles or bounds alone can pass while the heels visibly float.
        const gaps = [Infinity, Infinity];
        for (const mesh of avatar.root.getChildMeshes().filter(m=>m.isEnabled() && m.getTotalVertices()>0)) {
          if (id === "robot" && !mesh.name.startsWith("Foot.")) continue;
          const positions = mesh.getPositionData(true,true)!;
          const matrix = mesh.computeWorldMatrix(true);
          for(let index=0; index<positions.length; index+=3) {
            const point = Vector3.TransformCoordinates(Vector3.FromArray(positions,index),matrix);
            if (point.y > .48) continue;
            const local = Vector3.TransformCoordinates(point,inverse);
            if (local.z < reach - (id === "robot" ? .2 : .02)) continue;
            const hit = new Ray(new Vector3(point.x,.55,point.z),Vector3.Down(),.35).intersectsMesh(top);
            if (!hit.pickedPoint) continue;
            const side = local.x < 0 ? 0 : 1;
            gaps[side] = Math.min(gaps[side], point.y-hit.pickedPoint.y);
          }
        }
        for (const gap of gaps) {
          expect(gap,id).toBeGreaterThan(-.012);
          expect(gap,id).toBeLessThan(.001);
        }
        avatar.setFirstPerson(true);
        expect(avatar.update(20,new Set(["forward"]),{boost:true,precision:false})).toBe(0);
        avatar.setFirstPerson(false);
        avatar.recover();
        expect(avatar.pose).toEqual(seatPose);
      }
      avatar.place(0,0,0);
      expect(avatar.inReadingChair).toBe(false);
      expect(avatar.eyePosition.y).toBeCloseTo(1.62);
      expect(avatar.camera.lowerAlphaLimit).toBeNull();
      expect(avatar.camera.upperRadiusLimit).toBe(WALK_CAMERA.maxRadiusM);
      expect(scene.animationGroups.filter(g=>g.isPlaying).map(g=>g.name).sort()).toEqual(["Idle","Run","Walk"]);
      avatar.sitInReadingChair();
      avatar.deactivate();
      expect(avatar.inReadingChair).toBe(false);
    } finally { avatar.dispose(); scene.dispose(); engine.dispose(); }
  });

  it("offers seating only in the active office and stands on clear floor in the original view", async () => {
    const engine = new NullEngine(), scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    scene.collisionsEnabled = true;
    const avatar = await loadAvatars(scene);
    const flightCamera = new UniversalCamera("eyes", Vector3.Zero(), scene);
    const identity = (m: AbstractMesh) => m;
    const wall = new PBRMaterial("wall",scene);
    try {
      buildInterior({ scene, wall, soffit:wall, glassFrame:wall, chimneyMetal:wall, timber:wall, anisotropy:1,
        register:identity, realisticOnly:identity, castShadow:identity, heatingLayout:"B-wall", livingLayout:"B" });
      for (const mesh of scene.meshes) mesh.computeWorldMatrix(true);
      await avatar.load();
      avatar.place(sceneXM(23870),sceneZM(5860),0);
      avatar.setFirstPerson(true);
      const canvas = {dataset:{} as Record<string,string>,focus:vi.fn()};
      const walkDestination = new WalkDestination();
      const controller = Object.assign(Object.create(TwinSceneController.prototype), {
        scene, engine, avatar, flightCamera, canvas, walkDestination,
        navigationMode:"walk", walkView:"first", heatingLayout:"B",
        clearFlightInput:()=>walkDestination.cancel(),
      });
      expect(controller.getReadingChairAction()).toBeNull();
      expect(controller.toggleReadingChair()).toBe(false);
      controller.heatingLayout = "B-wall";
      expect(controller.getReadingChairAction()).toBe("sit");
      vi.spyOn(avatar.camera,"attachControl").mockImplementation(()=>{});
      vi.spyOn(flightCamera,"attachControl").mockImplementation(()=>{});
      scene.activeCamera = flightCamera;
      walkDestination.start(avatar.pose, READING_CHAIR.exit);
      expect(controller.toggleReadingChair()).toBe(true);
      expect(controller.getReadingChairAction()).toBe("stand");
      expect(scene.activeCamera).toBe(avatar.camera);
      expect(controller.getWalkView()).toBe("third");
      const radius = avatar.camera.radius;
      avatar.camera.alpha = 2.48;
      avatar.camera.update();
      expect(avatar.camera.position.x).toBeGreaterThan(sceneXM(25262));
      avatar.camera.alpha = 2.95;
      avatar.camera.update();
      expect(avatar.camera.radius).toBeCloseTo(radius, 5);
      expect(walkDestination.status).toBe("idle");
      expect(canvas.dataset.readingChair).toBe("seated");
      controller.setWalkView("first");
      expect(avatar.isFirstPerson).toBe(true);
      expect(flightCamera.position.y).toBeCloseTo(avatar.eyePosition.y);
      controller.setWalkView("third");
      expect(controller.toggleReadingChair()).toBe(true);
      expect(controller.getWalkView()).toBe("first");
      expect(controller.getWalkRoom().id).toBe("ROOM-1-04");
      expect(avatar.pose).toMatchObject(READING_CHAIR.exit);
      expect(avatar.cameraState.surfaceKind).toBe("interior");
      expect(avatar.cameraState.surfaceValid).toBe(true);
      const {x,z} = avatar.pose;
      for (const mesh of scene.meshes.filter(m=>m.checkCollisions && m.isEnabled())) {
        const {minimumWorld:lo,maximumWorld:hi} = mesh.getBoundingInfo().boundingBox;
        if (hi.y<.03 || lo.y>1.65) continue;
        const clearance = Math.hypot(Math.max(0,lo.x-x,x-hi.x), Math.max(0,lo.z-z,z-hi.z));
        expect(clearance,mesh.name).toBeGreaterThan(WALK_COLLISION_ELLIPSOID_M.x);
      }
      for(let i=0;i<30;i++) avatar.update(16,new Set(["forward"]),{boost:false,precision:false});
      expect(avatar.pose.x).toBeLessThan(x-.4);
      expect(avatar.isBlocked).toBe(false);
      avatar.place(0,0,0);
      expect(controller.getReadingChairAction()).toBeNull();
    } finally { avatar.dispose(); scene.dispose(); engine.dispose(); }
  });
});
