import test from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

test("avatar height keeps body, eye and capsule dimensions consistent for presets and custom values", {
  skip: process.platform !== "darwin" ? "Requires the macOS Unreal development toolchain" : false,
}, (t) => {
  const directory = mkdtempSync(resolve(tmpdir(), "brezi-avatar-height-policy-"));
  const root = resolve(import.meta.dirname, "..");
  try {
    for (const optimized of [false, true]) {
      const binary = resolve(directory, optimized ? "avatar-height-optimized" : "avatar-height-debug");
      execFileSync("xcrun", ["clang++", "-std=c++17", "-Wall", "-Wextra", "-Werror",
        ...(optimized ? ["-O2", "-DNDEBUG"] : []),
        "-I", resolve(root, "unreal/BreziTwin/Source/BreziTwin"),
        resolve(root, "tests/unreal-avatar-height-policy.cpp"), "-o", binary], { timeout: 30000 });
      t.diagnostic(execFileSync(binary, [], { encoding: "utf8", timeout: 5000 }).trim());
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
