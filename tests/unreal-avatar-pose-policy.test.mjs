import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

test("the imported Michelle rig retains both uninterrupted IK chains", () => {
  const bytes = readFileSync(resolve(import.meta.dirname, "../public/assets/avatar/avatar.glb"));
  const gltf = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
  const index = bone => gltf.nodes.findIndex(n => n.name === "mixamorig:" + bone);
  const checkChain = chain => {
    let parent;
    for (const name of chain) {
      const joint = index(name);
      assert(joint >= 0 && gltf.skins[0].joints.includes(joint), "Missing joint " + name);
      if (parent) assert(parent.children.includes(joint), "Broken parent link to " + name);
      parent = gltf.nodes[joint];
    }
  };
  checkChain(["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head"]);
  for (const side of ["Left","Right"]) {
    checkChain(["Hips", ...["UpLeg", "Leg", "Foot","ToeBase"].map(s => side + s)]);
    checkChain(["Spine2", ...["Shoulder", "Arm", "ForeArm", "Hand", "HandMiddle1"].map(s => side + s)]);
  }
});

test("Michelle pose math matches the pool treads and preserves limb lengths", t => {
  const temp = mkdtempSync(resolve(tmpdir(), "brezi-pose-"));
  const root = resolve(import.meta.dirname, "..");
  const mac = process.platform === "darwin";
  try {
    for (const optimized of [false, true]) {
      const binary = resolve(temp, optimized ? "pose-optimized" : "pose-debug");
      execFileSync(mac ? "xcrun" : "c++", [...(mac ? ["clang++"] : []),
        "-std=c++17", "-Wall", "-Wextra", "-Werror", ...(optimized ? ["-O2", "-DNDEBUG"] : []),
        "-I",resolve(root, "unreal/BreziTwin/Source/BreziTwin"),
        resolve(root,"tests/unreal-avatar-pose-policy.cpp"),"-o",binary], { timeout: 30000 });
      t.diagnostic(execFileSync(binary, [], { encoding: "utf8", timeout: 5000 }).trim());
    }
  } finally {
    rmSync(temp, { recursive:true, force:true });
  }
});
