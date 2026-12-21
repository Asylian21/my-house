import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { Camera } from "@babylonjs/core/Cameras/camera";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { LoadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader";
import "@babylonjs/loaders/glTF";
import { base, hasBookcase, keys, seats, tops, type Seat, type Top, type Shot } from "./choices";

// Eye and point of interest in the same frame as the Cycles cameras.
// Convert Blender (X,Y,Z) to right-handed glTF (X,Z,-Y), in metres.
const shots = {
  celok: [2.48, 1.61, 5.65, 2.92, 1.75, 25],
  stit: [2.997, 1.9, 6.7, 2.997, 2.48, 29],
  pohovka: [4.325, 1.15, 3.19, 2.4, 1.64, 18.6],
  detail: [2.5, 1.13, 1.59, 1.465, 0.995, 22.5],
  bok: [1.1, 1.1, 0.895, 2.025, 0.953, 23],
} as const;
const bound = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export interface Room {
  setParts: (top: Top, seat: Seat, tv: boolean) => void;
  reset: (view: Shot) => void;
  zoom: (direction: number) => void;
  dispose: () => void;
}

export async function roomBytes(signal: AbortSignal) {
  const res = await fetch(base + "/izba.bin?v=4", { signal });
  if (!res.ok) throw new Error("Missing study geometry");
  const buffer = new Uint8Array(await res.arrayBuffer());
  if (buffer[0] !== 31) return buffer;
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function createRoom(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  fail: () => void,
): Promise<Room> {
  const bytes = await roomBytes(signal);
  signal.throwIfAborted();
  const engine = new Engine(canvas, true, {
    stencil: false,
    adaptToDeviceRatio: false,
    preserveDrawingBuffer: true,
  });
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = new Color4(0.82, 0.88, 0.92, 1);
  scene.skipPointerMovePicking = true;
  const camera = new FreeCamera("Obývačka", new Vector3(3, 1.6, 5.5), scene);
  camera.minZ = 0.025;
  camera.maxZ = 55;
  camera.fovMode = Camera.FOVMODE_HORIZONTAL_FIXED;
  scene.activeCamera = camera;
  const inputs = new AbortController();
  const events = { signal: inputs.signal };
  let frame = 0;
  let observer: ResizeObserver | undefined;
  const dispose = () => {
    if (inputs.signal.aborted) return;
    inputs.abort();
    observer?.disconnect();
    cancelAnimationFrame(frame);
    scene.dispose();
    engine.dispose();
  };
  try {
    const data = await LoadAssetContainerAsync(bytes, scene, {
      pluginExtension: ".glb",
      name: "obyvacka.glb",
    });
    signal.throwIfAborted();
    data.addAllToScene();
    const art = scene.getNodeByName("art");
    const cassette = scene.getNodeByName("cassette");
    const bookcase = scene.getNodeByName("reading-tower");
    if (!bookcase) throw new Error("Missing reading bookcase");
    if (!art || !cassette) throw new Error("Missing roller artwork");
    const groups = [...keys(tops).map((t) => "top-" + t), ...keys(seats).map((s) => "seat-" + s)].map(
      (name) => {
        const node = scene.getNodeByName(name);
        if (!node) throw new Error("Missing part " + name);
        return node;
      },
    );
    for (const mesh of data.meshes) mesh.isPickable = false;
    await scene.whenReadyAsync();
    signal.throwIfAborted();
    const draw = () => {
      if (frame || signal.aborted || inputs.signal.aborted) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        try {
          scene.render();
          if (!scene.isReady()) draw();
        } catch {
          fail();
        }
      });
    };
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      const scale = Math.min(2, window.devicePixelRatio || 1, 2304 / r.width);
      engine.setSize(Math.round(r.width * scale), Math.round(r.height * scale));
      draw();
    };
    observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    const setParts = (top: Top, seat: Seat, tv: boolean) => {
      bookcase.setEnabled(hasBookcase(top));
      art.setEnabled(!tv);
      cassette.setEnabled(top !== "platno" && !tv);
      for (const node of groups) node.setEnabled(node.name === "top-" + top || node.name === "seat-" + seat);
      draw();
    };
    let yaw = 0,
      aimX = 2.92,
      aimY = 1.75,
      height = 1.61,
      radius = 5.65;
    const pose = () => {
      // Keep the eye between the two side walls at all zoom levels.
      const min = Math.asin(Math.max(-0.91, (0.29 - aimX) / radius));
      const max = Math.asin(Math.min(0.91, (5.71 - aimX) / radius));
      yaw = bound(yaw, min, max);
      const x = aimX + Math.sin(yaw) * radius;
      const z = radius * Math.cos(yaw);
      // Avoid going through the pendant shades while orbiting over the table.
      const near = Math.min(Math.hypot(x - 1.407, z - 1.735), Math.hypot(x - 1.407, z - 2.735));
      const y = Math.min(height, 1.91 + Math.max(0, near - 0.27));
      camera.position.set(x, y, z);
      camera.setTarget(new Vector3(aimX, aimY, 0));
      draw();
    };
    const reset = (view: Shot) => {
      const [x, y, z, tx, ty, lens] = shots[view === "vecer" ? "celok" : view];
      camera.fov = 2 * Math.atan(18 / lens);
      aimX = tx;
      aimY = ty;
      height = y;
      radius = Math.hypot(x - tx, z);
      yaw = Math.atan2(x - tx, z);
      pose();
    };
    const zoom = (direction: number) => {
      radius = bound(radius * Math.exp(-direction * 0.165), 1.25, 7.3);
      pose();
    };
    const turn = (dx: number, dy: number) => {
      yaw -= dx * 2.35;
      height = bound(height + dy * 2.2, 1.04, 2.37);
      aimY = bound(aimY + dy * 2.7, 0.62, 3.47);
      pose();
    };
    const pointers = new Map<number, { x: number; y: number }>();
    const pinch = () => {
      const [a, b] = [...pointers.values()];
      return a && b ? Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) : 0;
    };
    canvas.addEventListener(
      "pointerdown",
      (e) => {
        if (e.button !== 0) return;
        canvas.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        canvas.focus({ preventScroll: true });
      },
      events,
    );
    canvas.addEventListener(
      "pointermove",
      (e) => {
        const prev = pointers.get(e.pointerId);
        if (!prev) return;
        const old = pinch();
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (old) {
          radius = bound((radius * old) / pinch(), 1.25, 7.3);
          pose();
        } else {
          turn((e.clientX - prev.x) / canvas.clientWidth, (e.clientY - prev.y) / canvas.clientHeight);
        }
      },
      events,
    );
    for (const key of ["lostpointercapture", "pointercancel", "pointerup"] as const) {
      canvas.addEventListener(key, (e) => pointers.delete(e.pointerId), events);
    }
    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        zoom(bound(-e.deltaY * (e.deltaMode === 0 ? 0.012 : 0.38), -2, 2));
      },
      { ...events, passive: false },
    );
    canvas.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "ArrowLeft") turn(0.05, 0);
        else if (e.key === "ArrowRight") turn(-0.05, 0);
        else if (e.key === "ArrowUp") turn(0, 0.06);
        else if (e.key === "ArrowDown") turn(0, -0.06);
        else if (e.key === "+") zoom(1);
        else if (e.key === "-") zoom(-1);
        else return;
        e.stopPropagation();
        e.preventDefault();
      },
      events,
    );
    canvas.addEventListener("webglcontextlost", fail, events);
    return { setParts, reset, zoom, dispose };
  } catch (e) {
    dispose();
    throw e;
  }
}
