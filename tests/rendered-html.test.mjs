import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

async function render(path = "/archiv/model", method = "GET") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(`http://localhost${path}`, {
      method,
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

const source = (relativePath) =>
  readFile(new URL(`../${relativePath}`, import.meta.url), "utf8");

test("serves the pinned v2 model and its floor-plan studio without leaving v2", async () => {
  for (const path of ["/v2", "/v2/"]) {
    let response = await render(path);
    if ([301, 302, 307, 308].includes(response.status)) {
      const target = new URL(response.headers.get("location"), "http://localhost");
      assert.equal(target.pathname, "/v2");
      response = await render(target.pathname);
    }
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert.match(html, /<title>Dom 6012\/26 · Digitálne dvojča · v2<\/title>/);
    assert.match(html, /class="scene-canvas"/);
    assert.match(html, /Parcela 6012\/26/);
  }

  for (const variant of ["existing", "a", "b", "c", "d", "e"]) {
    const response = await render(`/v2/koncept-2d?variant=${variant}`);
    assert.equal(response.status, 200, variant);
    const html = await response.text();
    assert.match(html, /<title>Dom · Dispozičné štúdio 2D · v2<\/title>/);
    assert.match(html, new RegExp(`id="floor-plan-tab-${variant}"[^>]*aria-selected="true"`));
    assert.match(html, /href="\/v2"/);
    assert.doesNotMatch(html, /href="\/"|NaN|This page couldn’t load/);
  }
  const redirect = await render("/v2/koncept-2d-2");
  assert.equal(redirect.status, 307);
  assert.equal(redirect.headers.get("location"), "/v2/koncept-2d?variant=e");
  assert.equal((await render("/v2/missing")).status, 404);
});

test("preserves v2 source and bundled assets from the exact pushed snapshot", async () => {
  const snapshot = JSON.parse(await source("versions/v2/snapshot.json"));
  assert.equal(snapshot.branch, "v2");
  assert.equal(snapshot.commit, "0bcbb57774fd551137c2b596a899a0432b148f28");
  for (const file of snapshot.files) {
    let content = await readFile(new URL(`../${file.destination}`, import.meta.url));
    if (file.source.startsWith("public/")) {
      const bundled = await readFile(new URL(`../dist/client/${file.destination.slice("public/".length)}`, import.meta.url));
      assert.equal(createHash("sha256").update(bundled).digest("hex"), file.sha256, file.destination);
    } else {
      const text = content.toString();
      assert.doesNotMatch(text, /@\/(?!versions\/v2\/)|["'`]\/(?:assets|archviz|koncept-2d)\//, file.destination);
      for (const match of text.matchAll(/(["'`])(\/v2-assets\/[^"'`$]+)\1/g)) {
        await access(new URL(`../public${match[2]}`, import.meta.url));
      }
      content = Buffer.from([...snapshot.replacements].reverse()
        .reduce((value, [from, to]) => value.replaceAll(to, from), text));
    }
    assert.equal(createHash("sha256").update(content).digest("hex"), file.sha256, file.destination);
  }
});

test("serves the historical v1 model at its public route", async () => {
  let historicalStyles;
  for (const path of ["/v1", "/v1/"]) {
    let response = await render(path);
    if ([301, 302, 307, 308].includes(response.status)) {
      const target = new URL(response.headers.get("location"), "http://localhost");
      assert.equal(target.pathname, "/v1");
      response = await render(target.pathname);
    }
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert.match(html, /<title>Dom 6012\/26 · Digitálne dvojča · v1<\/title>/);
    assert.match(html, /class="scene-canvas"/);
    assert.match(html, /Parcela 6012\/26/);
    historicalStyles = html.match(/<link rel="stylesheet"[^>]+href="([^"]+)"/)?.[1];
    assert.ok(historicalStyles, "v1 must load its historical stylesheet");
  }

  const current = await render("/");
  assert.equal(current.status, 200);
  const currentHtml = await current.text();
  assert.match(currentHtml, /<title>Dom 6012\/26 · Digitálne dvojča<\/title>/);
  const currentStyles = currentHtml.match(/<link rel="stylesheet"[^>]+href="([^"]+)"/)?.[1];
  assert.ok(currentStyles);
  assert.notEqual(currentStyles, historicalStyles, "v1 must keep its own styles");
  assert.equal((await render("/v1/missing")).status, 404);
});

test("keeps v1 source and assets identical to the historical snapshot", async () => {
  const snapshot = JSON.parse(await source("versions/v1/snapshot.json"));
  assert.equal(snapshot.commit, "1057ed30e7a3d5b63a938acf47208ae1f3f296af");
  for (const file of snapshot.files) {
    let content = await readFile(new URL(`../${file.destination}`, import.meta.url));
    if (!file.source.startsWith("public/")) {
      const text = content.toString();
      assert.doesNotMatch(text, /@\/(?!versions\/v1\/)|["'`]\/assets\//, file.destination);
      content = Buffer.from(text.replaceAll("@/versions/v1/", "@/").replaceAll("/v1-assets/", "/assets/"));
    }
    assert.equal(createHash("sha256").update(content).digest("hex"), file.sha256, file.destination);
    if (file.source.startsWith("public/")) {
      const bundled = await readFile(new URL(`../dist/client/${file.destination.slice("public/".length)}`, import.meta.url));
      assert.equal(createHash("sha256").update(bundled).digest("hex"), file.sha256, file.destination);
    }
  }
});

test("legacy panorama URLs still resolve to identical bytes in the compact web build", async () => {
  for (const size of ["2k", "4k", "8k"]) {
    const path = `/assets/environment/suburban-field-01-${size}.jpg`;
    const response = await render(`${path}?v=1`);
    assert.equal(response.status, 307);
    const target = new URL(response.headers.get("location"));
    assert.equal(target.href, `http://localhost/v1-assets/environment/suburban-field-01-${size}.jpg?v=1`);
    await assert.rejects(access(new URL(`../dist/client${path}`, import.meta.url)), { code: "ENOENT" });
    const original = await readFile(new URL(`../public${path}`, import.meta.url));
    const bundled = await readFile(new URL(`../dist/client${target.pathname}`, import.meta.url));
    assert.ok(original.equals(bundled), path);
  }
});

const sharedFiles = JSON.parse(await readFile(new URL("../worker/shared-assets.json", import.meta.url), "utf8"));
for (const [path, shared] of Object.entries(sharedFiles)) {
  if (!shared.startsWith("/v2-assets/")) continue;
  test(`keeps ${path} available while packaging the identical asset once`, async () => {
    assert.equal(shared, `/v2-assets${path}`);
    for (const method of ["GET", "HEAD"]) {
      const response = await render(`${path}?v=4k`, method);
      assert.equal(response.status, 307);
      assert.equal(response.headers.get("location"), `http://localhost${shared}?v=4k`);
    }
    await assert.rejects(access(new URL(`../dist/client${path}`, import.meta.url)), { code: "ENOENT" });
    const original = await readFile(new URL(`../public${path}`, import.meta.url));
    const bundled = await readFile(new URL(`../dist/client${shared}`, import.meta.url));
    assert.ok(original.equals(bundled));
  });
}

test("shows TM-01 only as a separate house copy in the archive", async () => {
  const path = "/archiv/podorys/technicka/defro";
  assert.ok((await (await render("/archiv")).text()).includes(path));
  const result = await render(path);
  assert.equal(result.status, 200);
  const html = await result.text();
  assert.match(html, /data-study="TM-01"/);
  assert.match(html, /Kotol čelom ku kuchyni/);
  assert.match(html, /DEFRO DBO-S 800 l/);
  assert.match(html, /DEFRO-TM-01\.pdf/);
  assert.match(html, /DEFRO-TM-01\.dxf/);
  assert.doesNotMatch(html, /TECHNICAL-PLUS15-DBOS800-WALL-WOOD-PELLET-BOILER/);
  const main = await (await render("/podorys?variant=c&heating=b&living=b&room=1.07")).text();
  assert.doesNotMatch(main, /data-study="TM-01"|DEFRO-TM-01\.pdf/);
});

test("server-renders the Slovak digital-twin product shell", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<html[^>]+lang="sk"/i);
  assert.match(html, /<title>Dom 6012\/26 · Digitálne dvojča<\/title>/i);
  assert.match(html, /Březí u Mikulova/);
  assert.match(html, /Živý výkres/);
  assert.match(html, /Parcela 6012\/26/);
  assert.match(html, /Bazén 6,0 × 2,7 m/);
  assert.match(
    html,
    /role="treeitem"[^>]+aria-selected="false"[^>]*>[\s\S]{0,400}?Bazén 6,0 × 2,7 m/,
  );
  assert.match(html, /Technologická šachta bazéna/);
  assert.match(html, /Areál a komunikácia<\/span><small>7<\/small>/);
  assert.match(html, /ČÚZK/);
  assert.match(html, /Skutočné prípojky|Evidovaná výmera/);
  assert.match(html, /aria-label="Prieskumník digitálneho dvojčaťa"/);
  assert.match(html, /aria-label="Detail vybraného objektu"/);
  assert.doesNotMatch(html, /Your site is taking shape|Building your site/);
  assert.doesNotMatch(html, /Overené 04|12 % realizácie|react-loading-skeleton/);
});

test("opens in the experience with nothing on screen but the drawing", async () => {
  const html = await (await render()).text();

  // The product became a visualisation, so the first frame is the model.
  assert.match(
    html,
    /<main class="twin-shell" data-workspace="experience" data-panels="overlay">/,
  );
  assert.match(html, /<section class="viewport" data-workspace="experience"/);
  assert.match(html, /class="scene-canvas"/);
  assert.match(html, /class="viewport-state" role="status"/);
  assert.match(html, /Skladám digitálne dvojča/);

  // No control may be painted before there is a model to control: the HUD is
  // mounted only once the scene reports ready.
  assert.doesNotMatch(html, /class="hud"/);
  assert.doesNotMatch(html, /aria-label="Kamera a navigácia"/);
  assert.doesNotMatch(html, /aria-label="Otvoriť príkazy modelu"/);
  assert.doesNotMatch(html, /class="palette-scrim"/);
  assert.doesNotMatch(html, /class="help-sheet"/);

  // Documentation still exists for readers and crawlers, only folded away.
  for (const panel of ["scene-panel", "inspector"]) {
    assert.match(
      html,
      new RegExp(`class="${panel}"[^>]+data-open="false"[^>]+inert`),
      `${panel} should stay in the document but out of the tab order`,
    );
  }
  assert.match(html, /class="skip-link"[^>]*>Preskočiť na prieskumník modelu/);
  assert.match(
    html,
    /class="panel-scrim" data-active="false"[^>]+tabindex="-1"/,
  );
});

test("keeps the two workspaces and the auto-hiding chrome wired to one model", async () => {
  const [studio, viewport, visibility, palette, globals] = await Promise.all([
    source("app/twin-studio.tsx"),
    source("app/babylon-viewport.tsx"),
    source("app/use-chrome-visibility.ts"),
    source("app/command-palette.tsx"),
    source("app/globals.css"),
  ]);

  // Documentation and Experience are the only top-level axis; the render style
  // and the chrome are derived from it rather than set by hand.
  assert.match(studio, /viewModeForWorkspace\(workspace\)/);
  assert.match(studio, /chromeContract\(workspace, movement\)/);
  assert.match(studio, /data-workspace=\{workspace\}/);
  assert.match(studio, /workspaceForMovement\(current, next\)/);

  // Chrome visibility is one hook over one pure model, pinned by anything the
  // user opened on purpose.
  assert.match(studio, /useChromeVisibility\(\{/);
  assert.match(studio, /pinned: panelOpen \|\| paletteOpen \|\| helpOpen/);
  assert.match(visibility, /stepChrome\(/);
  assert.match(visibility, /window\.addEventListener\("pointermove"/);
  assert.match(visibility, /CHROME_IDLE\.tickMs/);
  // High-frequency input must not re-render React on every event.
  assert.match(visibility, /if \(next === previous\) return;/);
  assert.match(visibility, /if \(next\.visible !== previous\.visible\) setVisible/);
  // A camera drag is not a request for controls; a tap on touch is.
  assert.match(visibility, /TAP_SLOP_PX/);
  assert.match(visibility, /dragging: draggingRef\.current/);
  // The pointer position reaches the model, which is what lets it tell a real
  // move from the one a resting cursor gets when the layout shifts under it.
  assert.match(visibility, /x: event\.clientX,\s*\n\s*y: event\.clientY,/);

  // The HUD is a safe-area grid of slots, never hand-placed overlays.
  assert.match(viewport, /className="hud"/);
  assert.match(viewport, /data-autohide=\{chrome\.autoHide\}/);
  assert.match(viewport, /data-visible=\{chromeVisible\}/);
  for (const slot of ["hud-row-top", "hud-row-middle", "hud-row-bottom"]) {
    assert.match(viewport, new RegExp(`className="${slot}"|${slot}"`));
  }
  assert.match(globals, /\.hud \{[\s\S]{0,220}?grid-template-rows: auto minmax\(0, 1fr\) auto;/);
  assert.match(
    globals,
    /\.hud\[data-autohide="true"\]\[data-visible="false"\] \.hud-fade \{[\s\S]{0,120}?opacity: 0;/,
  );
  assert.match(globals, /\.hud-slot > \* \{\n {2}pointer-events: auto;/);

  // Survey instruments belong to Documentation only, so the Experience bottom
  // row carries nothing but the dock.
  assert.match(viewport, /\{chrome\.surveyOverlays && \(/);
  assert.match(viewport, /className="survey-compass glass hud-fade"/);
  assert.match(viewport, /className="render-readout glass hud-fade"/);
  // Provenance has exactly one home; the floating duplicate legend is gone.
  assert.doesNotMatch(viewport, /evidence-strip/);
  assert.doesNotMatch(globals, /\.evidence-strip/);
  assert.match(studio, /className="evidence-rail-title"[\s\S]{0,160}?openInspector\("sources"\)/);
  // The HUD sizes itself against the canvas, which the docked panels shrink to
  // roughly half the window in Documentation.
  assert.match(globals, /\.canvas-region \{\n {2}container: viewport \/ inline-size;/);
  assert.match(globals, /@container viewport \(max-width: \d+px\)/);
  assert.match(globals, /\.hud-slot \{[\s\S]{0,220}?max-width: 100%;/);
  assert.match(viewport, /\{chrome\.reticle && /);
  assert.match(viewport, /data-enabled=\{chrome\.virtualPad && navigationMode === "flight"\}/);
  assert.match(viewport, /<WalkControls/);
  assert.match(viewport, /aria-label="Prejsť do miestnosti"/);

  // One searchable surface replaces the scattered buttons it grew out of.
  assert.match(viewport, /aria-label="Otvoriť príkazy modelu"/);
  assert.match(viewport, /aria-keyshortcuts="Meta\+K Control\+K"/);
  assert.match(studio, /event\.key\.toLowerCase\(\) === "k"/);
  assert.match(palette, /role="combobox"/);
  assert.match(palette, /aria-activedescendant=/);
  assert.match(palette, /role="listbox"/);
  assert.match(palette, /filterCommands\(commands, query\)/);
  assert.match(studio, /\{paletteOpen && \(/);
  // Rooms and characters live in the palette instead of over the render.
  assert.match(studio, /rooms: INTERIOR_ROOMS\.map/);
  assert.match(studio, /avatars: WALK_AVATARS\.map/);
  assert.doesNotMatch(viewport, /walk-avatar-picker|walk-hud/);
  assert.doesNotMatch(globals, /\.walk-hud|\.walk-avatar-option/);

  // The mode switch is one segmented control, not a scatter of toggles.
  assert.match(viewport, /aria-label="Režim pracovného priestoru"/);
  assert.match(viewport, /WORKSPACE_MODE_OPTIONS\.map/);
  assert.match(studio, /event\.key\.toLowerCase\(\) === "m"/);
});

test("keeps Babylon client-only and removes the disposable starter preview", async () => {
  const [viewport, studio, scene, garage, page, layout, globals, packageJson] =
    await Promise.all([
      source("app/babylon-viewport.tsx"),
      source("app/twin-studio.tsx"),
      source("lib/babylon-scene.ts"),
      source("lib/twin-garage.ts"),
      source("app/page.tsx"),
      source("app/layout.tsx"),
      source("app/globals.css"),
      source("package.json"),
    ]);

  assert.match(viewport, /void import\("@\/lib\/babylon-scene"\)/);
  assert.match(viewport, /ResizeObserver/);
  assert.match(viewport, /window\.matchMedia/);
  assert.match(viewport, /controllerRef\.current\?\.dispose\(\)/);
  assert.match(scene, /adaptToDeviceRatio: false/);
  assert.match(scene, /setHardwareScalingLevel\(/);
  assert.match(scene, /removeByType\("ArcRotateCameraMouseWheelInput"\)/);
  assert.match(scene, /useNaturalPinchZoom = ORBIT_ZOOM\.useNaturalPinchZoom/);
  assert.match(scene, /!ORBIT_ZOOM\.preventBrowserGesture/);
  // Dedicated exponential wheel zoom: normalized pixels, pinch gain and a
  // framerate-independent glide, with the canvas listener owning the gesture.
  assert.match(scene, /addEventListener\("wheel", this\.handleCanvasWheel/);
  assert.match(scene, /normalizeWheelPixels\(event\)/);
  assert.match(scene, /orbitZoomMultiplier\(pixels, gesture\)/);
  // The glide step lives in the contract (`stepOrbitZoom` wraps
  // `easeOrbitRadius`) so the scene only consumes the settled result.
  assert.match(scene, /stepOrbitZoom\(/);
  // Screen-space passes are an interior walkthrough feature: the stack follows
  // the active walking camera with hysteresis and the photo pipeline is
  // re-attached last so ACES sees the occluded, reflected linear image.
  assert.match(scene, /this\.syncInteriorPostFx\(\)/);
  assert.match(scene, /shouldEngageInteriorPostFx\(\{/);
  assert.match(scene, /interiorPostFxPlan\(\{/);
  assert.match(scene, /stepAdaptivePostFx\(/);
  assert.match(scene, /new SSAO2RenderingPipeline\(\s*"interior-ambient-occlusion"/);
  assert.match(scene, /new SSRRenderingPipeline\(\s*"interior-reflections"/);
  assert.doesNotMatch(
    scene,
    /attachCamerasToRenderPipeline\([^)]*this\.orbitCamera/s,
  );
  assert.match(scene, /CascadedShadowGenerator\.IsSupported/);
  // Water keeps true refraction; glazing is alpha-blended so the interior
  // fit-out shows through from outside and the terrace from inside.
  assert.match(scene, /poolWater\.subSurface\.isRefractionEnabled = true/);
  assert.match(scene, /glass\.subSurface\.isRefractionEnabled = false/);
  // Walkthrough: collider-driven walking with the interior fit-out.
  assert.match(scene, /enterWalkthrough\(/);
  assert.match(scene, /Collisions\/collisionCoordinator/);
  assert.match(scene, /AvatarController/);
  assert.match(scene, /assertInventory\(INTERACTIVE_DOOR_INVENTORY\)/);
  assert.match(scene, /event\.code === "KeyE"/);
  assert.match(scene, /getDoorInteraction\(id\?: string\)/);
  assert.match(scene, /doorInteractionHasLineOfSight/);
  assert.match(scene, /pickWithRay/);
  assert.match(
    scene,
    /toggleDoorInteraction\(restoreCanvasFocus = true, id\?: string\)/,
  );
  assert.match(scene, /buildPorchCurtainWall\(/);
  assert.match(scene, /Štítový trojuholníkový svetlík · zasklenie/);
  assert.match(scene, /pevné presklenie 2 000/);
  assert.match(scene, /pás venca/);
  assert.match(scene, /pool-water-normal\.png/);
  assert.match(scene, /street-grey-block-paver-albedo/);
  assert.match(scene, /street-grey-block-paver-normal/);
  assert.match(scene, /surfaceFinish\.visualJointMm/);
  assert.match(scene, /paverJointInsetPx = paverJointPx \/ 2/);
  assert.match(scene, /realisticMaterials\.roadReserve/);
  assert.match(scene, /road\.backFaceCulling = false/);
  assert.match(scene, /roadReserve\.backFaceCulling = false/);
  assert.match(scene, /Riedka náletová vegetácia krajnice/);
  assert.match(scene, /Stožiar verejného osvetlenia/);
  assert.match(scene, /LED hlavica verejného osvetlenia/);
  assert.match(scene, /Orientačný popis parcely/);
  assert.match(scene, /if \(parcel\.labelPointSjtskMm && !parcel\.isSubject\)/);
  assert.match(scene, /parcelCameraForWidth/);
  assert.match(scene, /parcelLabelScaleForRadius/);
  assert.match(scene, /hedge-privet-albedo\.png/);
  assert.match(scene, /krížená botanická karta/);
  assert.doesNotMatch(scene, /BILLBOARDMODE_Y/);
  assert.doesNotMatch(scene, /material\.unlit = true/);
  assert.match(scene, /await this\.archviz\?\.ready/);
  assert.match(scene, /await this\.scene\.whenReadyAsync\(\)/);

  // Walking: the character is chosen from the palette and remembered.
  assert.match(viewport, /controller\.setWalkAvatar\(id\)/);
  assert.match(viewport, /WALK_AVATAR_STORAGE_KEY/);
  assert.match(
    studio,
    /case "avatar":[\s\S]{0,120}?setWalkAvatar\(action\.avatarId\)/,
  );
  // Movement keys are read from the canvas, so a pointer click on the HUD has
  // to give the keyboard back; keyboard activation keeps its place.
  assert.match(viewport, /hud\.addEventListener\("click", restoreCanvasFocus\)/);
  assert.match(viewport, /if \(event\.detail === 0\) return;/);
  assert.match(viewport, /canvasRef\.current\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(viewport, /event\.detail !== 0/);

  // Doors keep their diegetic prompt at the centre of the view.
  assert.match(viewport, /controllerRef\.current\?\.getDoorInteraction\(\)/);
  assert.match(viewport, /className="door-prompt glass"/);
  assert.match(viewport, /aria-keyshortcuts="E"/);
  assert.match(viewport, /aria-live="polite"/);
  assert.match(
    viewport,
    /Dvere otvoríte kliknutím na dvere alebo na ponúknuté tlačidlo/,
  );
  assert.match(
    viewport,
    /medzerník zastaví pohyb a Escape ukončí prehliadku/,
  );
  // The door key is disclosed in the one help sheet rather than in a panel.
  assert.match(viewport, /<dt>Dvere, poklop, rebrík<\/dt>\s*<dd>E<\/dd>/);
  assert.match(globals, /\.door-prompt/);

  // Garage cinematic keeps its own call to action while standing in 1.12.
  assert.match(viewport, /walkRoomId === GARAGE_VEHICLE\.roomId/);
  assert.match(viewport, /aria-label="Ovládanie auta v garáži"/);
  assert.match(viewport, /requestGarageVehicleAction\(\)/);
  assert.match(scene, /buildInteractiveGarageDoor\(\)/);
  assert.match(scene, /buildGarageVehicle\(\)/);
  assert.match(scene, /garageVehicleSurfaceElevationM/);
  assert.match(scene, /prefers-reduced-motion: reduce/);
  assert.match(garage, /GARAGE-VEHICLE-SKODA-SUPERB/);
  assert.match(garage, /state: "closing-after-park"/);
  assert.match(garage, /state: "closing-after-leave"/);

  // The parcel overview still turns the cadastre layer back on.
  assert.match(viewport, /event\.key === "5"\) applyPreset\("parcels"\)/);
  assert.match(viewport, /preset === "parcels"\) onParcelOverviewRequest\(\)/);
  assert.match(studio, /preset === "parcels"[\s\S]{0,220}?cadastre: true/);

  assert.match(page, /<ProjectHome \/>/);
  assert.match(layout, /lang="sk"/);
  assert.match(layout, /Dom 6012\/26 · Digitálne dvojča/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
  await assert.rejects(access(new URL("../app/_sites-preview", import.meta.url)));
  await assert.rejects(
    access(new URL("../public/_sites-preview", import.meta.url)),
  );
});

test("styles the interface from one token set rather than ad-hoc values", async () => {
  const globals = await source("app/globals.css");

  // One accent, one spacing scale, one elevation scale, one motion scale.
  for (const token of [
    "--accent:",
    "--sp-4:",
    "--r-md:",
    "--e-2:",
    "--glass-blur:",
    "--dur-3:",
    "--ease-soft:",
    "--hud-gutter:",
    "--ctl-lg:",
  ]) {
    assert.ok(
      globals.includes(token),
      `${token} is missing from the design tokens`,
    );
  }

  // Every floating surface shares one material.
  assert.match(globals, /\.glass \{[\s\S]{0,320}?backdrop-filter: var\(--glass-blur\);/);

  // The shell is a grid keyed on the workspace, not a pile of fixed overlays.
  assert.match(globals, /\.twin-shell\[data-workspace="documentation"\] \{/);
  assert.match(globals, /\.twin-shell\[data-workspace="experience"\] \{/);
  assert.match(globals, /\.twin-shell\[data-panels="overlay"\] \.scene-panel/);

  // Motion and translucency are preferences, not decoration.
  assert.match(globals, /@media \(prefers-reduced-motion: reduce\)/);

  // Every interactive control keeps a visible keyboard ring.
  assert.match(globals, /:focus-visible \{/);

  // The interface must survive a phone and a coarse pointer.
  assert.match(globals, /@media \(max-width: \d+px\)/);
  assert.match(globals, /@media \(pointer: coarse\)/);
});

test("ships and discloses every local illustrative rendering asset", async () => {
  const assets = [
    ["../public/assets/archviz/sky.hdr", "233f52414449414e4345"],
    ["../public/assets/textures/lawn-albedo.jpg", "ffd8ff"],
    ["../public/assets/textures/lawn-normal.jpg", "ffd8ff"],
    ["../public/assets/textures/plaster-white-albedo.jpg", "ffd8ff"],
    ["../public/assets/textures/plaster-white-normal.jpg", "ffd8ff"],
    ["../public/assets/textures/larch-albedo.jpg", "ffd8ff"],
    ["../public/assets/textures/larch-normal.jpg", "ffd8ff"],
    ["../public/assets/textures/deck-plank-albedo.jpg", "ffd8ff"],
    ["../public/assets/textures/deck-plank-normal.jpg", "ffd8ff"],
    ["../public/assets/textures/metal-anthracite-albedo.jpg", "ffd8ff"],
    ["../public/assets/textures/metal-anthracite-normal.jpg", "ffd8ff"],
    ["../public/assets/textures/gravel-albedo.jpg", "ffd8ff"],
    ["../public/assets/textures/gravel-normal.jpg", "ffd8ff"],
    ["../public/assets/textures/concrete-albedo.jpg", "ffd8ff"],
    ["../public/assets/textures/concrete-normal.jpg", "ffd8ff"],
    ["../public/assets/textures/vinyl-oak-albedo.jpg", "ffd8ff"],
    ["../public/assets/textures/vinyl-oak-normal.jpg", "ffd8ff"],
    ["../public/assets/textures/tile-porcelain-albedo.jpg", "ffd8ff"],
    ["../public/assets/textures/tile-porcelain-normal.jpg", "ffd8ff"],
    ["../public/assets/textures/epoxy-grey-albedo.jpg", "ffd8ff"],
    ["../public/assets/textures/epoxy-grey-normal.jpg", "ffd8ff"],
    ["../public/assets/textures/tile-wall-albedo.jpg", "ffd8ff"],
    ["../public/assets/textures/tile-wall-normal.jpg", "ffd8ff"],
    ["../public/assets/textures/oak-veneer-albedo.jpg", "ffd8ff"],
    ["../public/assets/textures/oak-veneer-normal.jpg", "ffd8ff"],
    ["../public/assets/textures/stone-dark-albedo.jpg", "ffd8ff"],
    ["../public/assets/textures/stone-dark-normal.jpg", "ffd8ff"],
    ["../public/assets/textures/boucle-taupe-albedo.jpg", "ffd8ff"],
    ["../public/assets/textures/boucle-taupe-normal.jpg", "ffd8ff"],
    ["../public/assets/textures/rug-wool-taupe-albedo.jpg", "ffd8ff"],
    ["../public/assets/textures/rug-wool-taupe-normal.jpg", "ffd8ff"],
    ["../public/assets/avatar/avatar.glb", "676c5446"],
    ["../public/assets/avatar/vanguard.glb", "676c5446"],
    ["../public/assets/avatar/robot-expressive.glb", "676c5446"],
    ["../public/assets/avatar/michelle-light-diffuse.png", "89504e470d0a1a0a"],
    ["../public/assets/textures/hedge-privet-albedo.png", "89504e470d0a1a0a"],
    ["../public/assets/textures/pool-water-normal.png", "89504e470d0a1a0a"],
    ["../public/assets/vegetation/ornamental-grass-card.png", "89504e470d0a1a0a"],
    ["../public/assets/vegetation/perennial-cluster-card.png", "89504e470d0a1a0a"],
  ];
  const [sceneSource, interiorSource, avatarSource, avatarContract, readme] =
    await Promise.all([
      source("lib/babylon-scene.ts"),
      source("lib/babylon-interior.ts"),
      source("lib/babylon-avatar.ts"),
      source("lib/twin-avatar.ts"),
      source("README.md"),
    ]);

  for (const [relativePath, signature] of assets) {
    const bytes = await readFile(new URL(relativePath, import.meta.url));
    assert.ok(bytes.byteLength > 3 * 1024, `${relativePath} is unexpectedly small`);
    assert.equal(
      bytes.subarray(0, signature.length / 2).toString("hex"),
      signature,
      `${relativePath} has an unexpected file signature`,
    );
    const publicUrl = relativePath.replace("../public", "");
    const fileName = relativePath.split("/").at(-1);
    const textureName = publicUrl
      .replace("/assets/textures/", "")
      .replace(".jpg", "");
    if (publicUrl.endsWith(".glb")) {
      assert.ok(
        avatarSource.includes(publicUrl) || avatarContract.includes(publicUrl),
        `${publicUrl} is not wired into Babylon`,
      );
      assert.ok(readme.includes(fileName), `${relativePath} is not disclosed`);
      continue;
    }
    const wired = [sceneSource, interiorSource, avatarSource, avatarContract].some(
      (candidate) =>
        candidate.includes(publicUrl) ||
        candidate.includes(`"${textureName}"`) ||
        candidate.includes(`"${textureName.replace(/-(albedo|normal)$/, "")}-albedo"`),
    );
    assert.ok(wired, `${publicUrl} is not wired into Babylon`);
    const setName = fileName.replace(/-(albedo|normal)\.jpg$/, "");
    assert.ok(
      readme.includes(fileName) || readme.includes(`\`${setName}\``),
      `${relativePath} is not disclosed`,
    );
  }
  assert.match(readme, /OpenAI imagegen/);
  assert.match(avatarSource, /material\.albedoTexture = avatarDiffuse/);
  assert.match(readme, /ilustračný záhradný koncept/);
});

test("ships complete, unmodified Blender assets within the hosting limit", async () => {
  const root = new URL("../public/assets/archviz/", import.meta.url);
  const manifest = JSON.parse(await readFile(new URL("export-manifest.json", root), "utf8"));
  const environment = JSON.parse(await readFile(new URL("environment-manifest.json", root), "utf8"));
  assert.equal(manifest.sourceSha256, environment.sourceSha256);
  assert.equal(manifest.files.length, 9);
  assert.equal(manifest.files.filter(({ kind }) => kind === "interior").length, 4);
  for (const file of manifest.files) {
    assert.match(file.file, /^[a-z0-9-]+\.glb$/);
    const bytes = await readFile(new URL(file.file, root));
    assert.equal(bytes.byteLength, file.bytes, file.file);
    assert.ok(bytes.byteLength < 20 * 1024 * 1024, `${file.file} exceeds the hosting asset limit`);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), file.sha256, file.file);
    assert.equal(bytes.readUInt32LE(0), 0x46546c67);
    assert.equal(bytes.readUInt32LE(8), bytes.byteLength);
    const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
    assert.ok(gltf.images.length > 0, `${file.file} lost its textures`);
    assert.ok(gltf.images.every((image) => Number.isInteger(image.bufferView)), `${file.file} needs an external texture`);
  }
  const grass = JSON.parse(await readFile(new URL("grass-placements.json", root), "utf8"));
  assert.equal(grass.stride, 5);
  assert.equal(grass.placements.length, grass.desktopCount * grass.stride);
  assert.ok(grass.placements.every(Number.isFinite));
  assert.ok(grass.mobileCount > 0 && grass.mobileCount < grass.desktopCount);
});


test("renders the separate interactive floor-plan concept with dimensioned geometry", async () => {
  const response = await render("/archiv/podorys?variant=d&mode=study");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Dom · Archív pôdorysov/);
  assert.match(html, /class="fp-plan"/);
  assert.match(html, /viewBox="5550 -12350 17300 10850"/);
  assert.match(html, /id="expansion"/);
  assert.match(html, /id="bed-width"/);
  assert.match(html, /D · Súkromná spálňa/);
  assert.match(html, /Úložný výklenok/);
  assert.match(html, /Šatníkový vstup → kúpeľňa · 800 mm/);
  assert.match(html, /id="nested-closet-depth"/);
  assert.match(html, /id="garage-bay-width"/);
  assert.match(html, /fp-shared-route/);
  assert.match(html, /Súkromná spálňa · zatvárateľné dvere 800 mm/);
  assert.match(html, /1660 mm/);
  assert.match(html, /Dvere do garáže/);
  assert.match(html, /fp-door-gap/);
  assert.doesNotMatch(html, /NaN|This page couldn’t load/);
});

test("renders variant E in the shared studio with its private storage and covered garden recess", async () => {
  const response = await render("/archiv/podorys?variant=e");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Dom · Archív pôdorysov/);
  assert.match(html, /E · Zalomenie a krytý zárez/);
  assert.match(html, /id="alcove-width"/);
  assert.match(html, /id="passage-depth"/);
  assert.match(html, /id="bedroom-door-offset"/);
  assert.match(html, /fp-private-alcove/);
  assert.match(html, /fp-garage-gain/);
  assert.match(html, /fp-garden-recess/);
  assert.match(html, /fp-loggia-roof/);
  assert.match(html, /Krytý zárez/);
  assert.match(html, /Garáž → záhrada · 900 mm/);
  assert.match(html, /Vstup → zväčšená garáž · 800 mm/);
  assert.match(html, /fp-shared-route/);
  assert.match(html, /id="floor-plan-tab-e"[^>]*aria-selected="true"/);
  assert.match(html, /Zúženie pri rohu priečky/);
  assert.doesNotMatch(html, /NaN|This page couldn’t load/);
});


test("selects every floor-plan variant on one route with one accessible tab panel", async () => {
  for (const variant of ["existing", "a", "b", "c", "d", "e"]) {
    const response = await render(`/archiv/podorys?variant=${variant}&mode=study`);
    assert.equal(response.status, 200);
    const html = await response.text();
    const main = html.match(/<main[\s\S]*?<\/main>/)?.[0];
    assert.ok(main, variant);
    assert.equal((main.match(/role="tab"/g) ?? []).length, 6, variant);
    assert.equal((main.match(/aria-selected="true"/g) ?? []).length, 1, variant);
    assert.match(main, new RegExp(`id="floor-plan-tab-${variant}"[^>]*aria-selected="true"`));
    assert.match(main, new RegExp(`role="tabpanel"[^>]*aria-labelledby="floor-plan-tab-${variant}"`));
    assert.equal((main.match(/class="fp-plan"/g) ?? []).length, 1, variant);
    assert.equal((main.match(/id="bed-width"/g) ?? []).length, 1, variant);
    assert.doesNotMatch(main, /href="\/koncept-2d-2"|NaN/);
    assert.match(main, /class="fp-shell fp-loggia-pier"/);
    assert.match(main, /Rohová podpera do L · 1,40 × 1,00 m/);
    assert.match(main, /class="fp-terrace fp-garden-recess"/);
    assert.match(main, /Garáž → záhrada · 900 mm/);
    assert.match(main, /Steny a priečky/);
    // Exterior walls are drawn in their real build-up: 200 mm insulation bands over 300 mm masonry, solid piers on top.
    assert.match(main, /Zateplenie 20 cm na murive 30 cm/);
    assert.match(main, /<pattern id="fp-insulation"/);
    assert.equal((main.match(/class="fp-insulation"/g) ?? []).length, 8, variant);
    assert.ok(main.indexOf('class="fp-insulation"') < main.indexOf('class="fp-shell fp-loggia-pier"'), variant);
    // Every rendered sweep must rotate the actual leaf by 90 degrees around
    // its hinge, even when the masonry opening is wider than the leaf.
    const hingedDoors = [...main.matchAll(/<g class="fp-door">([\s\S]*?)<\/g>/g)];
    assert.ok(hingedDoors.length > 5, variant);
    for (const [, door] of hingedDoors) {
      const paths = [...door.matchAll(/<path d="([^"]+)"/g)].map(match => match[1]);
      assert.match(paths[1], /^M[-\d.,]+A/);
      const [hx, hy, lx, ly] = paths[0].match(/-?\d+(?:\.\d+)?/g).map(Number);
      const [cx, cy, rx, ry, rotation, large, sweep, ax, ay] = paths[1].match(/-?\d+(?:\.\d+)?/g).map(Number);
      assert.equal(rx, ry);
      assert.equal(Math.hypot(lx-hx, ly-hy), rx);
      assert.equal(Math.hypot(cx-hx, cy-hy), rx);
      assert.deepEqual([ax, ay], [lx, ly]);
      assert.equal(Math.abs((cx-hx)*(lx-hx)+(cy-hy)*(ly-hy)), 0);
      assert.deepEqual([rotation, large], [0, 0]);
      assert.equal(sweep, Number((cx-hx)*(ly-hy)-(cy-hy)*(lx-hx)>0));
    }
    if (variant === "e") assert.match(main, /id="alcove-width"/);
    else assert.doesNotMatch(main, /id="alcove-width"/);
    if (variant === "c") {
      assert.match(main, /role="switch" aria-checked="false" aria-labelledby="closet-garage-label"/);
      assert.match(main, /Dve súvislé skrine po 1,91 m/);
      assert.doesNotMatch(main, /Garáž → šatník · 800 mm/);
      // The route starts 400 mm inside the bed, which sits 554 mm off the 7791 bedroom wall.
      assert.match(main, /M14343,-8745V-5704L14003,-5304H13863V-4904/);
      assert.match(main, /Dvere sú presne oproti spálni/);
      // Client sketch: bath under the window, vanity left and WC right; a towel ladder replaces the doorway cabinet.
      const bathText = main.replaceAll("<!-- -->", "");
      assert.match(bathText, /pri stene šatníka je namiesto skrine rebríkový radiátor 60 × 150 cm s hĺbkou 10 cm/);
      assert.match(bathText, /Vaňa 1,96 × 0,75 m leží pod oknom cez celú šírku kúpeľne/);
      assert.match(bathText, /Umývadlová skrinka 0,90 × 0,50 m so zrkadlom je vľavo pri priečke ku garáži a závesné WC vpravo pri nosnej stene/);
      assert.match(bathText, /Medzi umývadlom a WC zostáva 0,76 m voľného priestoru/);
      assert.doesNotMatch(main, /WC je pri uličnej stene, umývadlová skrinka 60 × 50 cm pri pravej stene/);
      assert.match(main, /Rebríkový radiátor pri dverách kúpeľne · 60 × 150 cm/);
      assert.doesNotMatch(main, /Vysoká skrinka pri dverách kúpeľne/);
      // Geometry, including the 500 mm transfer from bathroom to garage.
      assert.match(main, /x="12982" y="-4254" width="1961" height="750"/);
      assert.match(main, /x="14243" y="-5204" width="700" height="400"/);
      assert.match(main, /x="12982" y="-5604" width="500" height="900"/);
      assert.match(main, /aria-label="Vyrovnané detské izby"/);
      assert.match(main, /data-facing="EAST"><title>Súvislá skriňa v zádverí · posuvné čelá · 1,90 × 0,70 m/);
      assert.match(main, /Vstavaná skriňa z chodby · dvor · 2,77 × 0,70 m/);
      assert.match(main, /Lavička s botníkom · 0,85 × 0,45 m/);
      assert.match(main, /Zádverie → centrálna chodba · posuvné 900 mm/);
      assert.match(main, /Zádverie → pracovňa · 800 mm/);
      assert.match(main, /data-pocket-direction="-1"/);
      // The pocket leaf sits on the centre line of the 140 mm hall partition (6412–6552).
      assert.match(main, /M20690,-6482h900/);
      assert.doesNotMatch(main, /M20690,-6431h900|M20690,-6460\.5h900/);
      assert.doesNotMatch(main, /data-facing="SOUTH"|data-facing="NORTH"/);
      assert.match(main, /id="expansion"[^>]*max="100"/);
      // Both child rooms are 5 298 × 2 908 mm; the hall is centred between the facades.
      const text = main.replaceAll("<!-- -->", "");
      assert.match(text, /<dt>Do ulice<\/dt><dd>15,41 m²<\/dd>/);
      assert.match(text, /<dt>Do dvora<\/dt><dd>15,41 m²<\/dd>/);
      assert.match(text, /<dt>Rozdiel izieb<\/dt><dd>0,00 m²<\/dd>/);
      assert.doesNotMatch(main, /15,14|15,67/);
      assert.match(text, /Detské izby 5,30 × 2,91 m/);
      // Both child-room doors are 900 mm openings at 17442–18342, exactly opposite each other.
      assert.match(text, /obe majú zhodne 5,30 × 2,91 m, lebo chodba široká 1,10 m je vystredená medzi fasádami, a ich dvere 90 cm sú vystredené presne oproti sebe/);
      assert.match(main, /x="17442" y="-6552" width="900" height="140" class="fp-door-gap"/);
      assert.match(main, /x="17442" y="-7791" width="900" height="140" class="fp-door-gap"/);
      assert.doesNotMatch(main, /y="-6501" width="900" height="140"|y="-7741" width="900" height="140"/);
      // The bedroom door and the closet's pocket door share the garden room's wall line.
      assert.match(main, /x="13943" y="-7791" width="800" height="140" class="fp-door-gap"/);
      assert.match(main, /x="11793" y="-7791" width="800" height="140" class="fp-door-gap"/);
      // The bathroom door sits in the wall moved onto the hall's south plane (6412–6552), opposite the bedroom door.
      assert.match(main, /x="13943" y="-6552" width="800" height="140" class="fp-door-gap"/);
      assert.doesNotMatch(main, /x="13943" y="-5744" width="800" height="140"/);
      assert.match(main, /Vstavaná skriňa na konci chodby · posuvné dubové čelá · 1,10 × 0,46 m/);
      assert.match(text, /kúpeľňa má tvar L s rozšírením 1,46 × 0,81 m a skriňa na konci chodby má hĺbku 1,10 m namiesto 1,91 m/);
      assert.match(main, /Kúpeľňa: 5,30 m²/);
      assert.match(main, /Zádverie, chodba, vstup: 6,46 m²/);
      assert.match(main, /Pracovňa: 12,14 m²/);
      assert.match(main, /ZÁDVERIE 2,53 m/);
      assert.match(text, /<dt>Voľné po zariadení<\/dt><dd>4,74 m²<\/dd>/);
      assert.match(main, /nosné murivo 300 mm/);
      assert.match(main, /priečka 140 mm; detská si drží plochu a chodba sa rozširuje na 1,10 m/);
      assert.match(text, /Spoločná chodba je posunutá o 5 cm k dvoru a vystredená medzi fasádami, takže obe detské izby majú hĺbku 2,91 m/);
      // The hall end in front of the bathroom belongs to the bathroom: 16,28 m² instead of 17,46 m².
      assert.match(main, /16,28/);
      assert.doesNotMatch(main, /17,46/);
      assert.match(main, /Spálňa za novou priečkou · dvere 800 mm/);
      assert.match(main, /11,05/);
      assert.match(main, /4,20/);
      assert.match(text, /554 mm k preskleniu/);
      assert.match(main, /Šatník má pevnú hĺbku/);
      assert.doesNotMatch(main, /id="nested-closet-depth"/);
      assert.match(main, /Stena šatníka, vstup do spálne a stena detskej izby sú v jednej línii bez odskoku/);
      assert.match(main, /Otvorený vstup z chodby → kúpeľňa · 800 mm/);
      assert.doesNotMatch(main, /Chodba → spálňa · 800 mm/);
    }
  }
  const fallback = await render("/archiv/podorys?variant=unknown");
  assert.match(await fallback.text(), /class="pd-plan"/);
});

test("redirects the previous experimental address to the E tab", async () => {
  const response = await render("/koncept-2d-2");
  assert.equal(response.status, 307);
  assert.equal(response.headers.get("location"), "/archiv/podorys?variant=e&mode=study");
});

test("renders active C as a measured model manual while retaining the editable study", async () => {
  const response=await render('/archiv/podorys?variant=c&living=a&heating=a');
  assert.equal(response.status,200);
  const html=await response.text();
  for(const label of ['Pôdorys domu','Archívna zostava','Miestnosti a súpis predmetov','Výber a informácie o návrhu','Terasy pri dome','Zobraziť celý dom','Jednotky rozmerov','Hľadať prvky v zvolenej oblasti'])assert.ok(html.includes(label),label);
  assert.match(html,/class="pd-plan"/);
  const kitchenPlanSvg=html.match(/<svg\b[^>]*class="pd-plan"[^>]*>([\s\S]*?)<\/svg>/)?.[1];
  assert.ok(kitchenPlanSvg,'The default working plan must render an SVG.');
  assert.match(kitchenPlanSvg,/<path\b[^>]*data-item="kitchen-hob"/);
  assert.match(kitchenPlanSvg,/<path\b[^>]*data-item="kitchen-sink"/);
  assert.doesNotMatch(kitchenPlanSvg,/<path\b[^>]*data-item="kitchen-(?:upper|extractor)"/,
    'The upper row and canopy stay above the normal plan cut, leaving the hob and doorway visible.');
  assert.match(html,/data-item="Spálňa za novou priečkou"/);
  assert.match(html,/Práčka/);
  assert.match(html,/Sušička/);
  assert.match(html,/Terasová stolička 1/);
  assert.match(html,/Terasová stolička 2/);
  assert.match(html,/id="pd-help-title"/);
  assert.match(html,/aria-labelledby="pd-help-title"/);
  assert.doesNotMatch(html,/NaN|Infinity|This page couldn’t load|id="expansion"/);
  assert.ok(html.length<1_300_000,'The canvas must not eagerly render all manual room sheets.');
  // Living-room layout switch in the right inspector: A is the default, only A pieces are drawn.
  assert.match(html,/class="pd-living-switch"/);
  assert.match(html,/aria-label="Variant obývacej zóny"/);
  assert.match(html,/aria-pressed="true"[^>]*><b>A<\/b><span>TV stena pri západnej stene/);
  assert.match(html,/aria-pressed="false"[^>]*><b>B<\/b><span>TV stena pri záhradnom štíte/);
  assert.match(html,/data-item="sofa"/);
  assert.doesNotMatch(html,/data-item="sofa-B"|data-item="FIREPLACE-STOVE-B-KYLIE-XTRA"/);
  const livingB=await render('/archiv/podorys?variant=c&living=b&heating=a');
  assert.equal(livingB.status,200);
  const livingBHtml=await livingB.text();
  assert.match(livingBHtml,/aria-pressed="true"[^>]*><b>B<\/b>/);
  assert.match(livingBHtml,/data-item="sofa-B"/);
  assert.match(livingBHtml,/data-item="LIVING-103-TV-WALL-B"/);
  assert.match(livingBHtml,/data-item="FIREPLACE-STOVE-B-KYLIE-XTRA"/);
  assert.doesNotMatch(livingBHtml,/data-item="sofa"|data-item="FIREPLACE-STOVE-2026-08-24"/);
  assert.doesNotMatch(livingBHtml,/3D model zatiaľ ukazuje variant A/);
  assert.match(livingBHtml,/href="\/archiv\/3d\?variant=c&amp;heating=a&amp;living=b"/);
  assert.doesNotMatch(livingBHtml,/NaN|Infinity/);
  const manual=await render('/archiv/podorys?variant=c&view=manual&living=a&heating=a');
  assert.equal(manual.status,200);
  const manualHtml=await manual.text();
  assert.match(manualHtml,/Manuál vášho domu\./);
  assert.match(manualHtml,/class="pd-room-sheet-plan"/);
  assert.match(manualHtml,/Tlačiť \/ uložiť PDF/);
  assert.match(manualHtml,/obývačka 1\.03 vo variante A/);
  const manualB=await render('/archiv/podorys?variant=c&view=manual&living=b');
  const manualBHtml=await manualB.text();
  assert.match(manualBHtml,/obývačka 1\.03 vo variante B/);
  assert.match(manualBHtml,/Jedálenský stôl 900 × 2 000 mm pre šesť osôb stojí pozdĺž západnej steny/);
  assert.match(manualBHtml,/Samostatný kuchynský ostrovček má pracovnú dosku 2 640 × 920 mm/);
  assert.match(manualHtml,/Jedálenský stôl 2 000 × 900 mm pre šesť osôb/);
  assert.match(manualHtml,/Jedálenská stolička 6/);
  const study=await render('/archiv/podorys?variant=c&mode=study');
  assert.equal(study.status,200);
  assert.match(await study.text(),/id="expansion"/);
});

test('renders either heating size independently of the living layout and carries it into the manual and 3D link', async () => {
  for (const [id,kw,litres] of [['a',19,1000],['b',15,800]]) {
    const response=await render(`/archiv/podorys?variant=c&living=b&heating=${id}&view=manual`);
    assert.equal(response.status,200);
    const html=await response.text();
    assert.match(html,/data-testid="pd-heating-switch"/);
    assert.match(html,new RegExp(`aria-pressed="true"[^>]*><b>${id.toUpperCase()}<\\/b><span>${kw} kW`));
    assert.match(html,new RegExp(`data-item="TECHNICAL-PLUS${kw}-DBOS${litres}-BUFFER-TANK-${litres}L"`));
    assert.match(html,new RegExp(`data-item="TECHNICAL-PLUS${kw}-DBOS${litres}-BOILER-FLUE"`));
    assert.match(html,new RegExp(`data-item="TECHNICAL-SHELVING-${id.toUpperCase()}-OPEN-SHELVING"`));
    assert.doesNotMatch(html,new RegExp(`data-item="TECHNICAL-SHELVING-${id==='a'?'B':'A'}-OPEN-SHELVING"`));
    assert.match(html,/Vonkajšie dvere sa otvárajú von\. Pri kuchyni zostáva 312 mm muriva\./);
    assert.match(html,/otvorený oceľový regál 250 × 300 × 2 000 mm/);
    assert.doesNotMatch(html,/Vonkajšie dvere sú posunuté o 300 mm/);
    assert.match(html,/čelom doprava do miestnosti/);
    assert.match(html,/Čelo kotla →/);
    assert.match(html,/Dvierka sú zatvorené/);
    assert.doesNotMatch(html,/Priestor dvierok\*/);
    assert.match(html,/data-item="[^"]+-PELLET-FEED-HOSE"[^>]*style="stroke:none"/);
    assert.doesNotMatch(html,new RegExp(`data-item="TECHNICAL-PLUS${kw===19?15:19}-DBOS`));
    assert.match(html,/data-item="sofa-B"/);
    assert.match(html,new RegExp(`href="/archiv/3d\\?variant=c&amp;heating=${id}&amp;living=b"`));
    assert.match(html,/Izolácia je odnímateľná/);
    assert.match(html,/Primárne pelety/);
    assert.doesNotMatch(html,/osadiť pred zastrešením|NaN|Infinity/);
  }
});

test('keeps the path straight from EAST-03 through the side gate to the dropped kerb', async () => {
  const overview=await (await render('/')).text();
  function approach(attribute) {
    const polygon=overview.match(new RegExp(attribute+'="EAST-03" points="([^"]+)"'));
    assert.ok(polygon, 'Missing side entrance polygon '+attribute);
    const points=polygon[1].split(' ').map(pair=>pair.split(',').map(Number));
    assert.deepEqual([...new Set(points.map(([,y])=>-y))].sort((a,b)=>a-b),[9150,10750]);
    return points;
  }
  const inside=approach('data-approach');
  const outside=approach('data-road-approach');
  assert.ok(inside.some(([x])=>Math.abs(x-28040)<=2));
  assert.ok(outside.some(([x])=>x>34000));
  // Both ends of the joint must be identical, including the slight skew of the boundary.
  const joint=points=>new Set(points.filter(([x])=>x>31000&&x<31100).map(p=>p.join(',')));
  assert.equal(joint(inside).size,2);
  assert.deepEqual(joint(inside),joint(outside));
});

test('links the main side entry plan and exterior view without changing room or archive arrivals', async () => {
  const query='?variant=c&heating=b&living=b';
  const detailedPlan='/podorys'+query+'&site=1&view=side-entry';
  const scene='/3d'+query+'&view=side-entry';
  const markup=async path=>(await (await render(path)).text()).replaceAll('&amp;','&');
  const plan=await markup(detailedPlan);
  assert.ok(plan.includes('href="'+scene+'"'));
  assert.match(plan,/Bočný vstup v 3D/);
  // The hidden full-house export has its own complete copy of the scene.
  const visiblePlan=html=>html.match(/<svg class="pd-plan"[\s\S]*?<\/svg>/)?.[0]??'';
  const siteDrawing=visiblePlan(plan);
  assert.equal(siteDrawing.match(/data-opening-swing="EAST-03"/g)?.length,1);
  for (const mount of ['wall','ground']) {
    assert.equal(siteDrawing.split('data-outdoor-unit="'+mount+'"').length,2);
  }
  const utility=visiblePlan(await markup('/podorys'+query+'&room=1.07'));
  assert.match(utility,/data-outdoor-unit="wall"/);
  assert.doesNotMatch(utility,/data-outdoor-unit="ground"/);
  assert.equal(utility.match(/data-opening-swing="EAST-03"/g)?.length,1);
  const office=visiblePlan(await markup('/podorys'+query+'&room=1.04'));
  assert.match(office,/data-outdoor-unit="ground"/);
  assert.doesNotMatch(office,/data-outdoor-unit="wall"/);
  const firewood='/3d'+query+'&view=firewood';
  assert.ok(plan.includes('href="'+firewood+'"'));
  for (const id of ['SITE-WOODCOURT-PAVING','SITE-WOODCOURT-ROOF','SITE-FIREWOOD-RETURN','SITE-CHOPPING-BLOCK','FENCE-PHYSICAL-FRONT-RIGHT'])
    assert.ok(plan.includes('data-site-object="'+id+'"'));
  assert.match(plan,/Pultová strecha drevníka do L · na oboch ramenách klesá o 75 mm smerom k plotu/);
  assert.match(plan,/data-roof-joint="woodcourt" points="29940,-3565 30910,-3080"/);
  for(const direction of ['east','south'])assert.ok(plan.includes(`data-roof-fall="${direction}"`));
  const wood=await markup(firewood);
  assert.ok(wood.includes('href="'+detailedPlan+'"'));
  assert.match(wood,/Drevník/);
  assert.doesNotMatch(await markup('/archiv'+firewood),/Drevník<\/button>/);
  const preview=await markup(scene);
  assert.ok(preview.includes('href="'+detailedPlan+'"'));
  assert.match(preview,/Bočný vstup/);
  const room=await markup(scene+'&room=1.04');
  assert.ok(!room.includes('href="'+detailedPlan+'"'));
  const archived=await markup('/archiv'+scene);
  assert.ok(!archived.includes('href="'+detailedPlan+'"'));
  assert.doesNotMatch(archived,/Bočný vstup/);
});

test('the living room stove view returns to 1.03 and does not replace room or archive views', async () => {
  const design='?variant=c&heating=b&living=b';
  const room='/podorys'+design+'&room=1.03';
  const view='/3d'+design+'&view=kylie';
  const markup=async path=>(await (await render(path)).text()).replaceAll('&amp;','&');
  const plan=await markup(room);
  for (const id of ['FIREPLACE-STOVE-B-KYLIE-XTRA-K1','FIREPLACE-HEARTH-B-K1','FLUE-LIVING-103-B-K1','K1-ELBOW-B','K1-HATCH-B'])
    assert.ok(plan.includes('data-item="'+id+'"'),id);
  for (const id of ['FIREPLACE-STOVE-B-KYLIE-XTRA','FIREPLACE-HEARTH-B','FLUE-LIVING-103-B'])
    assert.ok(!plan.includes('data-item="'+id+'"'),id);
  assert.ok(plan.includes('data-k1-hatch="terrace"'));
  assert.ok(plan.includes('PLEWA M.KE 16'));
  const manual=await markup('/docs/manual'+design);
  assert.ok(manual.includes('647 × 437 mm'));
  assert.ok(manual.includes('O11 · Štítový trojuholníkový svetlík'));
  assert.ok(plan.includes('data-item="Krytá terasa-glazing-R25"'));
  assert.ok(plan.includes('data-item="LIVING-103-TV-WALL-B-R25"'));
  assert.ok(!plan.includes('data-item="Krytá terasa-glazing"'));
  assert.ok(manual.includes('Čistiace dvierka K1 z terasy'));
  assert.ok(!manual.includes('Ø150 mm bez kolena'));
  assert.ok(plan.includes('Austroflamm Kylie Xtra 2.0'));
  assert.ok(!plan.includes('FIREPLACE-STOVE-B-2026-09-11'));
  const detail=await markup(view);
  assert.ok(detail.includes('href="'+room+'"'));
  assert.ok(detail.includes('Krb · Kylie Xtra'));
  assert.ok(!(await markup(view+'&room=1.04')).includes('href="'+room+'"'));
  assert.ok(!(await markup('/archiv'+view)).includes('Krb · Kylie Xtra'));
});

test('exposes the two K1 chimneys exclusively in the C/B/B comparison under the archive', async () => {
  const query='?variant=c&heating=b&living=b&view=komin';
  const markup=async path=>(await (await render(path)).text()).replaceAll('&amp;','&');
  const archive=await markup('/archiv');
  assert.ok(archive.includes('href="/archiv/3d'+query+'"'));
  assert.ok(archive.includes('Kylie Xtra a dva komíny'));
  const study=await markup('/archiv/3d'+query);
  assert.ok(study.includes('Krb · Kylie Xtra'));
  assert.ok(study.includes('archive-k1'));
  for (const path of ['/3d'+query,'/archiv/3d'+query.replace('living=b','living=a'),'/archiv/3d'+query.replace('heating=b','heating=a')]) {
    // The main toolbar includes a shortcut to the stove. Only the explicit
    // archive study can mount the second chimney and its switch.
    assert.ok(!(await markup(path)).includes('archive-k1'),path);
  }
});

test('keeps the window-seat concepts in a separate archive with deep links', async () => {
  const path = '/archiv/3d/obyvacka?variant=c&heating=b&living=b';
  const markup = async url => (await (await render(url)).text()).replaceAll('&amp;','&');
  assert.ok((await markup('/archiv')).includes('href="'+path+'"'));
  const hero = await markup(path);
  assert.ok(hero.includes('citanie-celok.webp'));
  assert.ok(hero.includes('href="/3d?variant=c&heating=b&living=b"'));
  const moon = await markup(path+'&navrh=mesiac&pohlad=stit');
  assert.ok(moon.includes('mesiac-stit.avif') && moon.includes('166 cm') && moon.includes('Mesačné okno'));
  const roll = await markup(path+'&navrh=krajina&tv=1');
  assert.ok(roll.includes('krajina-celok-tv.avif') && roll.includes('Spustiť obraz') && roll.includes('74 cm'));
  const nest = await markup(path+'&navrh=hniezdo&s=mesiac');
  assert.ok(nest.includes('hniezdo-celok.avif') && nest.includes('mesiac-celok.avif') && nest.includes('44 cm'));
  const slats = await markup(path+'&navrh=citanie-lamely&pohlad=stit&s=citanie');
  assert.ok(slats.includes('citanie-lamely-stit.avif') && slats.includes('citanie-stit.webp'));
  assert.ok(slats.includes('Čítanie + lamely') && slats.includes('Knižnica a lamely v štíte'));
  assert.ok(slats.includes('39 cm') && slats.includes('45 cm'));
  const reveal = await markup(path+'&navrh=ostenie&pohlad=detail');
  assert.ok(reveal.includes('ostenie-bok.avif') && reveal.includes('Knihy zboku'));
  const reading = await markup(path+'&navrh=ostenie&pohlad=detail&s=citanie-lamely');
  assert.ok(reading.includes('ostenie-detail.avif') && reading.includes('citanie-lamely-detail.avif'));
  assert.ok(!reading.includes('ostenie-bok.avif'));
  for (const id of ['os','pas','ostenie','polica','relief']) {
    const study = await markup(path+'&navrh='+id+'&pohlad=stit');
    assert.ok(study.includes(id+'-stit.avif') && study.includes('45 cm'),id);
  }
  const mix = await markup(path+'&navrh=citanie&rezim=3d&tv=0');
  assert.ok(mix.includes('Vlastná kombinácia') && mix.includes('Odkryť TV'));
  const pair = await markup(path+'&navrh=obluk&pohlad=detail&s=linia');
  assert.ok(pair.includes('obluk-detail.webp'));
  assert.ok(pair.includes('linia-detail.webp'));
  assert.ok(pair.includes('Rozdelenie porovnania'));
  const custom = await markup(path+'&rezim=3d&vrch=dub&okno=vyska');
  assert.ok(custom.includes('Poskladaj si stenu'));
  assert.ok(custom.includes('50 cm'));
  for(const main of ['/3d','/podorys','/docs/manual']) {
    const html = await markup(main+'?variant=c&heating=b&living=b&navrh=obluk&rezim=3d');
    assert.ok(!html.includes('ls-study') && !html.includes('citanie-celok.webp'),main);
  }
});

test('links the R21 and R20 comparison from the archive and opens the approved layout', async () => {
  const path = '/archiv/podorys/technicka/otocenie';
  const archive = await (await render('/archiv')).text();
  assert.ok(archive.includes('href="' + path + '"'));
  const response = await render(path);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<input(?=[^>]*name="placement")(?=[^>]*value="new")(?=[^>]*checked)/);
  assert.match(html, /R21 · teraz/);
  assert.match(html, /Predchádzajúce rozloženie · R20/);
  assert.match(html, /82,4 cm/);
});

test('opens the boiler comparison at the archived R8 position without adding alternatives to the main plan', async () => {
  const path='/archiv/podorys/technicka/bojler';
  const archive=await (await render('/archiv')).text();
  assert.ok(archive.includes(`href="${path}"`));
  const response=await render(path);
  assert.equal(response.status,200);
  const html=await response.text();
  assert.match(html,/data-entry-y-mm="9200"/);
  assert.match(html,/data-bojler="kitchen"/);
  assert.match(html,/Archív R8 a porovnanie s R7/);
  assert.match(html,/11,5 m/);
  assert.match(html,/44,5 mm/);
  assert.match(html,/Príklad regulácie/);
  const main=await (await render('/podorys?variant=c&heating=b&living=b&room=1.07')).text();
  assert.doesNotMatch(main,/data-bojler="kitchen"|Bojler v kúte pri kuchyni/);
});

test('isolates the three-room comparison and keeps its working links, cautions and camera on reload', async () => {
  const path='/archiv/podorys/technicka';
  const archive=await (await render('/archiv')).text();
  assert.ok(archive.includes(`href="${path}"`));
  const response=await render(path);
  assert.equal(response.status,200);
  const html=await response.text();
  assert.match(html,/data-layout="wider"/);
  assert.match(html,/8,43 m²/);
  assert.match(html,/57,2 cm/);
  assert.match(html,/Vývody nádrže smerujú k zásobníku/);
  assert.match(html,/data-hopper-side="WEST"/);
  assert.match(html,/39,2 cm/);
  assert.match(html,/105,1 × 194,7 cm/);
  assert.match(html,/DEFRO Air DRX 300 V/);
  assert.match(html,/Dražice OKH 125 NTR\/DV/);
  assert.match(html,/Malý regál pod rekuperáciou/);
  assert.match(html,/2× klíma/);
  assert.match(html,/data-entry-y-mm="9300"/);
  assert.match(html,/Vonkajšie dvere sú o 30 cm bližšie ku kuchyni/);
  assert.match(html,/51,2 cm/);
  assert.doesNotMatch(html,/servisn[aáou]+ skri[ňn]|roletov[aáou]+ skri[ňn]|okrová plocha patrí skrini/i);
  assert.match(html,/66,4 cm/);
  assert.match(html,/Od nádrže po bojler<\/dt><dd>21 cm/);
  assert.match(html,/Od regulácie po bojler<\/dt><dd>21 cm/);
  assert.match(html,/Pri regulácii rekuperácie chýba/);
  assert.match(html,/spodná hrana 120 cm nad podlahou · servisný priestor 60 cm/);
  assert.doesNotMatch(html,/Priamy priechod široký/);
  const passage=await (await render(path+'?passage=1')).text();
  assert.match(passage,/data-focus="tech"/);
  assert.match(passage,/Priamy priechod široký 60 cm\. Od okraja pásu zostáva 21 cm k motoru podávača a 28,2 cm k horáku/);
  assert.match(passage,/Zvonka sa dá prejsť rovno popri kotle/);
  assert.doesNotMatch(passage,/Červený obrys|zasahuje o 9 cm/);
  assert.doesNotMatch(html,/Pracovná doska|Vysunúť zásuvku/);
  assert.match(html,/191,5 cm/);
  assert.match(html,/20,5 cm/);
  assert.match(html,/106 cm/);
  const r9=await (await render(path+'?layout=r9&passage=1')).text();
  assert.match(r9,/data-hopper-side="EAST"/);
  assert.match(r9,/data-entry-y-mm="9200"/);
  assert.match(r9,/Od nádrže po bojler<\/dt><dd>2 cm/);
  assert.match(r9,/Od regulácie po bojler<\/dt><dd>40 cm/);
  assert.doesNotMatch(r9,/Pri regulácii rekuperácie chýba/);
  assert.match(r9,/176 cm/);
  assert.match(r9,/11 cm k motoru podávača a 18,2 cm k horáku/);
  assert.match(html,/64,8 cm/);
  assert.match(html,/href="\/podorys\?variant=c&amp;heating=b&amp;living=b&amp;room=1.07"/);
  const current=await (await render(path+'?layout=today')).text();
  assert.match(current,/data-layout="today"/);
  assert.match(current,/data-entry-y-mm="9000"/);
  assert.match(current,/Servisná skriňa/);
  assert.match(current,/7,99 m²/);
  assert.doesNotMatch(current,/Pracovná doska so skrinkami/);
  assert.match(current,/106 cm/);
  const withoutOutdoorUnits=await (await render(path+'?layout=today&view=3d&camera=climate')).text();
  assert.match(withoutOutdoorUnits,/data-camera="passage"/);
  assert.doesNotMatch(withoutOutdoorUnits,/>Klimatizácie<|>Bojler a vetranie</);
  const service=await (await render(path+'?view=3d&camera=service')).text();
  assert.match(service,/data-camera="service"/);
  assert.match(service,/Na stene za WC visí vedľa nádrže bojler Dražice/);
  assert.match(service,/Podlaha medzi dverami zostáva voľná/);
  const outdoor=await (await render(path+'?view=3d&camera=climate')).text();
  assert.match(outdoor,/data-camera="climate"/);
  assert.match(outdoor,/Dve vonkajšie jednotky na fasáde/);
  const row=await (await render(path+'?layout=row&view=3d&camera=entry')).text();
  assert.match(row,/data-camera="entry"/);
  assert.match(row,/24,2 cm/);
  const other=await (await render(path+'?layout=setback&rack=off&view=3d&camera=passage')).text();
  assert.match(other,/data-camera="passage"/);
  assert.match(other,/10,7 cm/);
  assert.match(other,/194,7 cm/);
  assert.doesNotMatch(other,/Otvorený regál pod rekuperáciou/);
  assert.match(other,/179,5 cm/);
  assert.doesNotMatch(other,/Keramická doska|NaN cm/);
  const niche=await (await render(path+'?wc=full')).text();
  assert.match(niche,/Výklenok 15 cm/);
  assert.match(niche,/8,14 m²/);
  assert.match(niche,/3,42 m²/);
  assert.match(niche,/57,2 cm/);
  const main=await (await render('/podorys?variant=c&heating=b&living=b&room=1.07')).text();
  assert.doesNotMatch(main,/V rade \+15 cm|Pracovná doska so skrinkami/);
});

test('shows the office reading corner only on the current design and preserves the street window', async () => {
  const office='podorys?variant=c&heating=b&living=b&room=1.04';
  const main=await (await render('/'+office)).text();
  const archive=await (await render('/archiv/'+office)).text();
  for(const id of ['office-chair','office-footstool','office-air']){
    const symbol=new RegExp(`data-office-comfort="${id}"`);
    assert.match(main,symbol);
    assert.doesNotMatch(archive,symbol);
  }
  for(const html of [main,archive])assert.match(html,/data-item="Výplň otvoru FRONT-07"/);
  assert.doesNotMatch(main,/data-item="Bočná výplň otvoru EAST-01"/);
  assert.match(archive,/data-item="Bočná výplň otvoru EAST-01"/);
});

test('marks the utility-side shower fittings on the current bathroom plan', async () => {
  const bathroom='podorys?variant=c&heating=b&living=b&room=1.05';
  const main=await (await render('/'+bathroom)).text();
  const archive=await (await render('/archiv/'+bathroom)).text();
  for(const part of ['mixer','riser','arm','head','glass']){
    const marker=new RegExp(`data-shower-part="${part}"`);
    assert.match(main,marker);
    assert.doesNotMatch(archive,marker);
  }
  assert.match(main,/WALK-IN-1250-wall"/);
  assert.match(archive,/WALK-IN-1250"/);
  assert.doesNotMatch(archive,/WALK-IN-1250-wall"/);
});

test('marks the active ceiling valves and keeps attic ductwork off the ordinary room plan', async () => {
  const active=await (await render('/podorys?variant=c&heating=b&living=b&room=1.07')).text();
  const archived=await (await render('/archiv/podorys?variant=c&heating=b&living=b&room=1.07')).text();
  for(const id of ['kitchen-exhaust','wc-exhaust','bath-exhaust','kitchen-air']){
    const symbol=new RegExp(`data-overhead="${id}"`);
    assert.match(active,symbol);
    assert.doesNotMatch(archived,symbol);
  }
  for(const id of ['wc-exhaust','bath-exhaust']){
    assert.match(active,new RegExp(`data-ceiling-valve="${id}"`));
  }
  assert.doesNotMatch(archived,/data-ceiling-valve=/);
  assert.doesNotMatch(active,/data-duct="V[12]"/);
  const path='/archiv/podorys/technicka?view=3d&camera=';
  for(const camera of ['duct','kitchen']){
    const view=await (await render(path+camera)).text();
    assert.match(view,new RegExp(`data-camera="${camera}"`));
    assert.match(view,camera==='duct'?/56,1 cm/:/FTXA50CW/);
    assert.match(view,/východnej fasáde/);
    assert.doesNotMatch(view,/strešnému výduchu/);
    for (const previous of ['&layout=r9','&wc=full']){
      const historical=await (await render(path+camera+previous)).text();
      assert.match(historical,/data-camera="overview"/);
      assert.doesNotMatch(historical,/>Odťah digestora<|>Nad dverami<|data-overhead="kitchen-exhaust"/);
    }
  }
});

test('keeps the bathroom basin above its counter and below the tap in the default plan', async () => {
  const html=await (await render('/podorys?variant=c&heating=b&living=b&room=1.05')).text();
  // The K1 hatch contains nested groups. Stop at the next layer in the
  // first drawing so the print copy cannot supply missing basin parts.
  const drawing=html.match(/<g class="pd-model-components">([\s\S]*?)<g class="pd-doors">/)?.[1];
  assert.ok(drawing);
  const vanity=Array.from(drawing.matchAll(/<title>Kúpeľňová zostava · ([^<]+)<\/title>/g), match=>match[1]);
  const layers=['súvislá tmavá doska pod umývadlom','veľké matne čierne umývadlo',
    'vnútorná čierna misa','čierna výpusť umývadla','ústie čiernej batérie','nástenná čierna batéria'];
  assert.deepEqual(vanity.filter(part=>layers.includes(part)),layers);
  assert.ok(!vanity.includes('horná skrinka nad zrkadlom'));
  assert.ok(!vanity.includes('súvislá horná línia'));
});

test('returns from immersive archived 3D to the same archived floor plan', async () => {
  for (const [living,heating] of [['A','A'],['A','B'],['B','A']]) {
    const query=`?variant=c&heating=${heating.toLowerCase()}&living=${living.toLowerCase()}`;
    const response=await render(`/archiv/3d${query}`);
    assert.equal(response.status,200);
    const html=await response.text();
    assert.match(html,new RegExp(`<title>Dom · Archív C / ${heating} / ${living} · 3D</title>`));
    assert.ok(html.includes(`/archiv/podorys${query.replaceAll('&','&amp;')}`));
    assert.match(html,/data-immersive="true"/);
    assert.match(html,/class="preview-exit"[^>]+href="\/archiv\/podorys\?/);
    assert.match(html,/Ukončiť 3D náhľad/);
    assert.doesNotMatch(html,/class="project-nav"|class="design-preview-bar"/);
    assert.match(html,/class="scene-canvas"/);
  }
});

test('separates project sections and defaults the current floor plan to C/B/B',async()=>{
  for(const path of ['/','/docs','/archiv','/koncept-2d','/podorys','/3d','/navrh-3d','/docs/manual','/docs/model']){
    const response=await render(path);assert.equal(response.status,200,path);
    const html=await response.text();
    const immersive = path==='/3d'||path==='/navrh-3d';
    if(immersive){
      assert.match(html,/data-immersive="true"/,path);
      assert.match(html,/class="preview-exit"[^>]+href="\/podorys\?variant=c&amp;heating=b&amp;living=b"/,path);
      assert.match(html,/Ukončiť 3D náhľad/,path);
      assert.doesNotMatch(html,/aria-label="Sekcie projektu"|class="design-preview-bar"/,path);
    }else{
      assert.match(html,/aria-label="Sekcie projektu"/,path);
      assert.match(html,/href="\/docs"/,path);
    }
    assert.match(html,/href="\/podorys\?variant=c&amp;heating=b&amp;living=b"/,path);
    assert.doesNotMatch(html,/NaN|This page couldn’t load/,path);
    if(path!=='/archiv'&&!immersive)assert.match(html,/HLAVNÝ NÁVRH/,path);
    assert.doesNotMatch(html,/aria-label="Variant (technickej miestnosti|obývacej zóny)"|role="tablist" aria-label="Varianty pôdorysu"/,path);
    if(path==='/podorys'||path==='/koncept-2d'||path==='/docs/manual'){
      for (const id of ['sofa-B','coffee-1-B','coffee-2-B']) {
        assert.match(html,new RegExp('data-item="'+id+'-R34"'));
        assert.doesNotMatch(html,new RegExp('data-item="'+id+'"'));
      }
      assert.match(html,/data-item="TECHNICAL-PLUS15-DBOS800-WALL-WOOD-PELLET-BOILER"/);
      assert.match(html,/data-item="TECHNICAL-PLUS15-DBOS800-WALL-CHIMNEY"/);
      assert.doesNotMatch(html,/data-item="TECHNICAL-[^"]*OPEN-SHELVING"/);
      assert.match(html,/Dom na parcele/);
    }
  }
  const room=await(await render('/podorys?variant=c&heating=b&living=b&room=1.07')).text();
  assert.match(room,/Komín Ø/);
  assert.match(room,/Dymovod →/);
  assert.match(room,/← Kotol/);
  assert.match(room,/data-gap="burner-heater">82,4 cm</);
  assert.match(room,/data-gap="hopper-opening">8,5 cm</);
  assert.match(room,/data-item="TECHNICAL-SERVICE-DHW"/);
  assert.doesNotMatch(room,/data-item="TECHNICAL-[^"]*(?:HRV|SERVICE-RACK)"|DRX 300 V/);
  assert.match(room,/Odstupy kotla sú príliš malé/);
  assert.match(room,/Porovnanie odstupov kotla/);
  assert.match(room,/Pred montážou treba upraviť rozloženie a napojenie komína/);
  assert.match(room,/gwarancja\.pdf#page=16/);
  assert.match(room,/2 619 × 2 711 mm/);
  const old=await(await render('/archiv/podorys?variant=c&heating=b&living=b')).text();
  assert.match(old,/data-item="TECHNICAL-PLUS15-DBOS800-WOOD-PELLET-BOILER"/);
  assert.match(old,/data-item="TECHNICAL-[^"]*OPEN-SHELVING"/);
  assert.doesNotMatch(old,/data-item="TECHNICAL-[^"]*WALL-CHIMNEY"/);
  const site=(await(await render('/koncept-2d?variant=c&heating=b&living=b&site=1')).text()).replaceAll(/<!--.*?-->/g,'');
  assert.match(site,/class="parcel-geometry"/);
  assert.equal((site.match(/>3,000 m</g)??[]).length,2);
  assert.doesNotMatch(site,/3,078 m/);
  assert.match(site,/2,056 m/);
  const archive=await(await render('/archiv')).text();
  for(const variant of ['existing','a','b','c','d','e'])assert.ok(archive.includes(`/archiv/podorys?variant=${variant}&amp;mode=study`));
  assert.doesNotMatch(archive,/href="\/koncept-2d/);
  assert.match(archive,/href="\/v1"/);assert.match(archive,/href="\/v2"/);
});


test('canonicalizes stale main-route selections to C/B/B and preserves the requested view',async()=>{
  for(const path of ['/koncept-2d','/podorys','/3d','/navrh-3d','/docs/manual']){
    for(const query of ['variant=a&heating=a&living=a&mode=study','variant=unknown&heating=invalid&living=invalid','variant=c&heating=a&heating=b&living=b']){
      const response=await render(`${path}?${query}&site=1&view=manual`);
      assert.equal(response.status,307,`${path}?${query}`);
      const target=new URL(response.headers.get('location'),'http://localhost');
      assert.equal(target.pathname,path==='/navrh-3d'?'/3d':path);
      assert.equal(target.searchParams.get('variant'),'c');
      assert.equal(target.searchParams.get('heating'),'b');
      assert.equal(target.searchParams.getAll('heating').length,1);
      assert.equal(target.searchParams.get('living'),'b');
      assert.equal(target.searchParams.has('mode'),false);
      assert.equal(target.searchParams.get('site'),'1');
      assert.equal(target.searchParams.get('view'),'manual');
    }
  }
});

test('prints each acoustic plan with its own hatch definitions and the centred bathroom axis', async () => {
  const response = await render('/koncept-2d?variant=c&heating=b&living=b&view=manual');
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /pd-office-acoustic-sheet/);
  assert.match(html, /data-bathroom-door-axis="7101\.5"/);
  assert.match(html, /H200/);
  assert.match(html, /Rw ≈ 56 dB/);
  assert.match(html, /predbežný odhad/);
  assert.doesNotMatch(html, /SA25-AKU|Rw 56 dB/);
  const ids = [...html.matchAll(/<pattern id="(pd-pattern-[^"]+)"/g)].map(m => m[1]);
  assert.ok(ids.length > 10, 'manual contains multiple independently rendered plans');
  assert.equal(new Set(ids).size, ids.length, 'a hidden plan must not capture another plan’s paint servers');
  const references = [...html.matchAll(/fill="url\(#(pd-pattern-[^)]+)\)"/g)].map(m => m[1]);
  for (const reference of references) assert.ok(ids.includes(reference), `missing hatch ${reference}`);
  assert.ok(references.some(id => id.endsWith('-masonry')));
  assert.ok(references.some(id => id.endsWith('-plaster')));
  assert.ok(references.some(id => id.endsWith('-gypsum-board')));
});

test('links the H200 technical rationale and distinguishes NRC evidence from the project prediction', async () => {
  const reportResponse = await render('/docs/akustika-h200');
  assert.equal(reportResponse.status, 200);
  const report = await reportResponse.text();
  for (const id of ['abstrakt','skladba','princip','vypocet','neistoty','literatura','zdroj-1','zdroj-5']) assert.ok(report.includes(`id="${id}"`), id);
  assert.ok(report.includes('768bf32f-8313-435f-ab85-8680efba61b2'));
  assert.ok(report.includes('nie je skúškou presnej zostavy'));
  assert.ok(report.includes('56 dB'));
  assert.ok(report.includes('51 dB'));
  assert.ok(report.includes('64,07 Hz'));
  for (const path of ['/docs','/docs/manual?variant=c&heating=b&living=b']) {
    const response=await render(path);
    assert.equal(response.status,200);
    assert.ok((await response.text()).includes('href="/docs/akustika-h200"'),path);
  }
});

test('documents both H200 jamb contacts and links the enlarged junction from the manual', async () => {
  const response = await render('/docs/akustika-h200/napojenie');
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.ok(html.includes('D-AK03-01 / R2'));
  assert.ok(html.includes('J1: čelo jedinej Silentboard'));
  assert.ok(html.includes('J2: aj pod lícom vonkajšej dosky'));
  assert.ok(html.includes('W623.de-B2'));
  assert.ok(html.includes('37,5 mm dorovnanie + 5 mm spoj J2'));
  assert.ok(html.includes('neurčuje výsledné Rw'));
  assert.ok(html.includes('J1 oddeliť pásikom, J2 uzavrieť mäkko'));
  assert.ok(html.includes('Medzi rovnobežné plochy J2 nedávať tvrdý Uniflott ani maltu'));
  for (const id of ['zdroj-1', 'zdroj-2', 'zdroj-3', 'zdroj-4', 'zdroj-5']) assert.ok(html.includes(`id="${id}"`));
  for (const path of ['/docs/akustika-h200','/docs/manual?variant=c&heating=b&living=b']) {
    const linked = await render(path);
    assert.equal(linked.status, 200);
    assert.ok((await linked.text()).includes('href="/docs/akustika-h200/napojenie"'));
  }
});
