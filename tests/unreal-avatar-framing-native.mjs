// Usage: node tests/unreal-avatar-framing-native.mjs <interactive-startup/native/runtime.json>
// Check the actual default walking camera, independently of its collision code.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const runtime = JSON.parse(readFileSync(process.argv[2], "utf8"));
const { avatar, presentationCamera: view, cameraMode } = runtime.walking;
assert.equal(runtime.status, "capture-complete");
assert.equal(cameraMode, "walking");
assert.ok(avatar.visible && avatar.thirdPersonRequested && !view.firstPersonFallback);
assert.equal(avatar.heightCm, 198, "This witness is for the default avatar height");
const { eyeCm: lens, physicalEyeCm: eye, forward } = view;
const dot = (a, b) => a.reduce((total, x, i) => total + x * b[i], 0);
const side = Math.hypot(forward[0], forward[1]);
const right = [-forward[1] / side, forward[0] / side, 0];
const tanHalfFov = Math.tan(view.authoredHorizontalFovDegrees * Math.PI / 360);
function horizontal(point) {
  const delta = point.map((x, i) => x - lens[i]);
  const depth = dot(delta, forward);
  if (depth <= 0) return null;
  return .5 + .5 * dot(delta, right) / (depth * tanHalfFov);
}

// Each 48 cm shade is bounded by the two circular rims of its cylinder.
// Check the diffuser below it too. Hardware invisible to a sphere sweep
// must not crowd the avatar from either side of the frame.
for (const y of [-506.3, -606.3]) {
  const projected = [];
  for (const [radius, z] of [[24, 197], [24, 219], [10, 188.5]]) {
    for (let degree = 0; degree < 360; ++degree) {
      const a = degree * Math.PI / 180;
      const x = horizontal([775 + radius * Math.cos(a), y + radius * Math.sin(a), z]);
      if (x != null) projected.push(x);
    }
  }
  assert.ok(Math.max(...projected) < 0 || Math.min(...projected) > 1, `Dining shade at y=${y} entered the frame`);
}

const headX = horizontal(eye);
assert.ok(headX > .25 && headX < .45, "Avatar outside left-third composition");
// Original centre ray at the kitchen frontage, measured from the default
// C/B/B walking arrival. Moving the lens should not move the aim point.
const depth = (-96.55 - lens[1]) / forward[1];
const hit = lens.map((x, i) => x + depth * forward[i]);
assert.ok(depth > 0 && Math.hypot(hit[0] - 932.80, hit[2] - 121.05) < 5, "Kitchen aim changed");
console.log(JSON.stringify({ avatarFrameFraction: headX, kitchenAimCm: hit, boomCm: view.effectiveBoomCm }));
