import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { WalkAvatarId } from "./twin-avatar";
import { armchair, footstool } from "./reading-corner.json";
import { MM_TO_M, sceneXM, sceneZM } from "./twin-render-frame";

// Both furniture pieces share an axis. The walker faces the stool, local +Z.
const dx = footstool.centerXmm - armchair.centerXmm;
const dy = footstool.centerYmm - armchair.centerYmm;
const yaw = Math.atan2(dx, -dy);
const seat = armchair.seatHeightMm * MM_TO_M;
const stool = footstool.heightMm * MM_TO_M;
const reach = Math.hypot(dx, dy) * MM_TO_M;
export const READING_CHAIR = {
  x: sceneXM(armchair.centerXmm), z: sceneZM(armchair.centerYmm), yaw,
  // Midway across the free floor on the approach side of the stool.
  exit: { x: sceneXM(25140), z: sceneZM(5560) },
  eyes: seat + .74,
  target: new Vector3(sceneXM(armchair.centerXmm + dx * .48), .71, sceneZM(armchair.centerYmm + dy * .48)),
};

const pitch = (angle: number) => Quaternion.RotationAxis(Vector3.Right(), angle);

/**
 * Pose the actual imported joints in the walker's local frame. Both Mixamo
 * characters use different bind axes, mesh scales and limb lengths. Never
 * scale a limb to reach a cushion. Robo's feet are independent of his shins.
 */
export function poseReadingRig(id: WalkAvatarId, root: AbstractMesh) {
  const skeleton = root.getChildMeshes().find(m => m.skeleton)?.skeleton;
  if (!skeleton) return;
  const joints = new Map<string, TransformNode>();
  const saved: { node: TransformNode; p: Vector3; q: Quaternion; s: Vector3 }[] = [];
  for (const bone of skeleton.bones) {
    const node = bone.getTransformNode();
    if (!node?.rotationQuaternion) continue;
    saved.push({ node, p: node.position.clone(), q: node.rotationQuaternion.clone(), s: node.scaling.clone() });
    bone.getRestMatrix().decompose(node.scaling, node.rotationQuaternion, node.position);
    if (!joints.has(node.name)) joints.set(node.name, node);
  }
  const original = root.position.clone();
  const inverse = root.parent!.computeWorldMatrix(true).clone().invert();
  const local = (node: TransformNode) => node.computeWorldMatrix(true).multiply(inverse);
  const position = (node: TransformNode) => local(node).getTranslation();
  const turn = (node: TransformNode, rotation: Quaternion) => {
    const parent = local(node.parent as TransformNode);
    const q = Quaternion.FromRotationMatrix(parent.getRotationMatrix());
    const delta = q.conjugate().multiply(rotation).multiply(q);
    node.rotationQuaternion!.copyFrom(delta.multiply(node.rotationQuaternion!).normalize());
  };
  const aim = (node: TransformNode, end: TransformNode, direction: Vector3) => {
    const from = position(end).subtract(position(node)).normalize();
    turn(node, Quaternion.FromUnitVectorsToRef(from, direction.normalize(), new Quaternion()));
  };
  const arc = (rise: number, length: number, lateral = 0) =>
    new Vector3(lateral, rise, Math.sqrt(Math.max(0, length*length - rise*rise - lateral*lateral)));
  const segment = (a: TransformNode, b: TransformNode) => Vector3.Distance(position(a), position(b));

  if (id === "robot") {
    const joint = (name: string) => joints.get(name)!;
    const body = joint("Body");
    // A shorter articulated chassis sits farther forward on the seat.
    turn(body, pitch(-.19));
    turn(joint("Neck"), pitch(.29));
    root.position.addInPlace(new Vector3(0, seat + .058, reach - .505).subtract(position(body)));
    for (const side of ["L", "R"]) {
      const sign = side === "L" ? 1 : -1;
      const thigh = joint("UpperLeg."+side), shin = joint("LowerLeg."+side);
      const ankle = shin.getChildren().find(n=>n.name===shin.name) as TransformNode;
      const foot = joint("Foot."+side);
      aim(thigh, shin, new Vector3(-sign*.32, .34, 1));
      aim(shin, ankle, arc(stool + .197 - position(shin).y, segment(shin, ankle), -sign*.034));
      // Foot controls sit at the sole. Align their ankle sockets with the
      // ends of the two lower legs after pitching the toes up.
      turn(foot, pitch(-1.28));
      const socket = foot.getChildren().find(n=>n.name===foot.name) as TransformNode;
      const offset = position(ankle).subtract(position(socket));
      foot.position.addInPlace(Vector3.TransformNormal(offset, Matrix.Invert(local(foot.parent as TransformNode))));
      const shoulder = joint("UpperArm."+side);
      const elbow = joint("LowerArm."+side);
      aim(shoulder, elbow, new Vector3(sign*.10, -.065, -.21));
      aim(elbow, joint("Palm1."+side), new Vector3(sign*.09, .04, 1));
    }
  } else {
    const joint = (name: string) => joints.get("mixamorig:"+name)!;
    const large = id === "vanguard";
    const hips = joint("Hips");
    turn(hips, pitch(large ? -.10 : -.21));
    turn(joint("Neck"), pitch(.23));
    root.position.addInPlace(new Vector3(0, seat + (large ? .17 : .157), large ? .111 : .078).subtract(position(hips)));
    for (const side of ["Left","Right"]) {
      const sign = side === "Left" ? 1 : -1;
      const thigh = joint(side+"UpLeg"), shin = joint(side+"Leg");
      const ankle = joint(side+"Foot"), toe = joint(side+"ToeBase");
      aim(thigh, shin, new Vector3(sign*.09, large ? .09 : .21, 1));
      aim(shin, ankle, arc(stool + (large ? .088 : .045) - position(shin).y, segment(shin, ankle)));
      aim(ankle, toe, new Vector3(sign*.12, .95, .47));
      const arm = joint(side+"Arm"), elbow = joint(side+"ForeArm"), hand = joint(side+"Hand");
      aim(arm, elbow, new Vector3(sign*(large ? .4 : 1.02), -1, .17));
      aim(elbow, hand, arc((large ? .723 : .690)-position(elbow).y, segment(elbow, hand), sign*.018));
      if (large) turn(hand, pitch(-.40));
    }
  }
  return () => {
    root.position.copyFrom(original);
    for (const {node,p,q,s} of saved) {
      node.position.copyFrom(p);
      node.rotationQuaternion!.copyFrom(q);
      node.scaling.copyFrom(s);
    }
  };
}
