// Offline gallery of original, receipt-bound Dom captures. The HTML references
// the sibling qa directory; it never resizes, copies or rewrites any image.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, realpath, rename, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { configuration } from './visual-upgrade.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const modes = ['Jasno', 'Oblačno', 'Dážď', 'Búrka', 'Hmla', 'Sneh'];
const sections = [
  ['terrace', 'Terasa'], ['rain', 'Intenzita dažďa'], ['night-sky', 'Nočná obloha'],
  ['climate', 'Klimatizácia'], ['wood-store', 'Zásoba dreva'], ['other', 'Dom a okolie'], ['panel', 'Ovládanie'],
];
const defaults = new Set(['terrace', 'climate', 'wood-store', 'night-sky', 'firewood', 'street', 'pool', 'interior']);
const status = {
  native: ['visual-native-capture-suite-validated-awaiting-image-review',
    'native-offscreen-capture-validated-diagnostic-only', 'native-capture-and-focused-timing-validated'],
  interactive: ['visual-interactive-native-capture-validated-awaiting-control-review',
    'native-ui-capture-identity-and-pixels-validated-awaiting-control-review'],
};

async function readBound(file, hash) {
  assert.equal(await realpath(file), file, 'Unexpected link in capture path');
  const bytes = await readFile(file);
  assert.equal(sha(bytes), hash, 'Capture hash differs: ' + file);
  return bytes;
}

async function photo(root, session, row, labels, interactive) {
  const options = row.options;
  const dir = resolve(row.evidence);
  assert.equal(dirname(dir), session, 'Capture outside its session');
  const file = resolve(dir, 'capture.png');
  assert.equal(row.screenshotPath, file, 'Unbound capture path');
  const runtime = JSON.parse(await readBound(resolve(dir, 'runtime.json'), row.runtimeReportSha256));
  assert(runtime.status === 'capture-complete' && runtime.screenshotSaved === true && runtime.rhi === 'Metal'
    && runtime.processId === row.outcome.pid && runtime.buildConfiguration === 'Shipping', 'Unexpected renderer or process');
  assert.equal(runtime.screenshotKind, interactive ? 'fitted-slate-ui-capture-actual-window-pixels'
    : 'current-scene-render-target-preserving-view-history');
  const ui = runtime.gameplayUI;
  const sky = ui?.atmosphere;
  const view = runtime.activeView;
  assert.equal(view, row.view, 'Wrong viewpoint');
  assert(labels.has(view), 'Viewpoint missing from this build');
  if (interactive) {
    assert(ui.weatherPanelOpen === true && ui.context === 'play' && ui.applicationForeground === true
      && ui.gameplayActive === true && ui.controlsOpen === false && ui.hudCursor === true, 'Weather HUD was not live');
    if (options.weatherPanelTest) assert.equal(ui.weatherPanelPassed, true);
  }
  const hour = sky.hour;
  assert(Number.isFinite(hour) && hour >= 0 && hour <= 24);
  const mode = sky.weatherMode ?? null;
  const strength = sky.weatherStrength ?? null;
  if (mode !== null || options.weather != null || interactive) {
    assert(Number.isInteger(mode) && modes[mode] && Number.isFinite(strength) && strength >= 0 && strength <= 1,
      'Weather state missing');
    if (options.weather != null) assert.equal(mode, options.weather);
    if (options.strength != null) assert(Math.abs(strength - options.strength) < .00001);
  }
  const png = await readBound(file, row.screenshotSha256);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.toString('ascii', 12, 16), 'IHDR');
  const pixels = [png.readUInt32BE(16), png.readUInt32BE(20)];
  assert.deepEqual(pixels, runtime.screenshotPixels);
  assert.deepEqual(pixels, row.pixels);
  const lens = runtime.walking.presentationCamera;
  const camera = [...lens.eyeCm, ...lens.forward, lens.authoredHorizontalFovDegrees, pixels[0] / pixels[1]];
  assert(camera.length === 8 && camera.every(Number.isFinite));
  const minutes = Math.round(hour * 60) % 1440;
  const time = [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, '0')).join(':');
  const night = minutes >= 21 * 60 || minutes < 5 * 60;
  const weather = mode === null ? (night ? 'Noc' : 'Deň') : modes[mode];
  const percent = mode > 0 ? Math.round(strength * 100) : null;
  const src = relative(resolve(root, 'pocasie'), file).split(sep).map(encodeURIComponent).join('/');
  return { view, label: labels.get(view), mode, weather, percent, time, night, pixels, src, interactive,
    camera: camera.map(x => x.toFixed(5)).join('/'), profile: options.profile, strength,
    compatibility: runtime.shaderPlatform === 'METAL_SM5', recorded: runtime.recordedAtUtc };
}

export async function collectPhotos(directory, interactiveSuites = []) {
  const root = await realpath(directory);
  const receiptPath = resolve(root, 'visual-package.json');
  const bytes = await readFile(receiptPath), receipt = JSON.parse(bytes), digest = sha(bytes);
  assert(receipt.status === 'visual-upgrade-standalone-package-validated' && receipt.gameConfiguration === 'Shipping'
    && receipt.activeDesign === 'C/B/B' && receipt.streetAndRightSetbackMm === 3000, 'Invalid Dom package receipt');
  const data = JSON.parse(await readFile(resolve(root, 'Project/BreziTwin/Content/Data/viewpoints.json')));
  const labels = new Map((data.views ?? data.viewpoints).map(view => [view.id, view.label]));
  const qa = resolve(root, 'qa');
  const selected = new Set(interactiveSuites.map(file => resolve(file)));
  const photos = [];
  const sessions = await readdir(qa, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  for (const entry of sessions) {
    if (!entry.isDirectory() || !/^(native|interactive)-/.test(entry.name)) continue;
    const session = resolve(qa, entry.name);
    const path = resolve(session, 'suite.json');
    const interactive = entry.name.startsWith('interactive-');
    if (interactive && selected.size && !selected.has(path)) continue;
    const suite = await readFile(path, 'utf8').then(JSON.parse).catch(error => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    const [valid, ...cases] = status[interactive ? 'interactive' : 'native'];
    if (suite?.status !== valid || suite.receiptSha256 !== digest) continue;
    assert(suite.session === session && suite.receiptPath === receiptPath && suite.activeDesign === receipt.activeDesign
      && suite.sourceMapSha256 === receipt.sourceMapSha256 && suite.streetAndRightSetbackMm === 3000, 'Suite binding differs');
    for (const row of suite.cases) {
      if (!cases.includes(row.status)) continue;
      const o = row.options;
      if (interactive ? !(o.weatherPanel || o.weatherPanelTest)
        : o.motion !== 'static' || (o.weather == null && !defaults.has(row.view))) continue;
      photos.push(await photo(root, session, row, labels, interactive));
    }
  }
  assert.equal(sha(await readFile(receiptPath)), digest, 'The release changed during verification');
  return photos;
}

function groups(items, key) {
  const result = new Map();
  for (const item of items) {
    const id = key(item);
    if (!result.has(id)) result.set(id, []);
    result.get(id).push(item);
  }
  return [...result.values()];
}

export function gallerySections(photos) {
  // Prefer broad coverage with the same physical camera, then the largest
  // original of each setting. A benchmark replay never adds a new thumbnail.
  const sorted = [...photos].sort((a,b) => b.pixels[0] - a.pixels[0]
    || Number(!!a.compatibility) - Number(!!b.compatibility) || b.recorded.localeCompare(a.recorded));
  const all = groups(sorted, p => JSON.stringify([p.interactive, p.view, p.camera, p.time, p.mode, p.percent])).map(g => g[0]);
  const coverage = group => new Set(group.map(p => p.mode)).size;
  const terrace = groups(all.filter(p => p.view === 'terrace' && !p.interactive), p => p.camera)
    .sort((a,b) => coverage(b) - coverage(a) || b.length - a.length)[0] ?? [];
  const compare = (a,b) => Number(a.night) - Number(b.night) || a.mode - b.mode || a.percent - b.percent || a.time.localeCompare(b.time);
  terrace.sort(compare);
  const candidates = sorted.filter(p => p.view === 'terrace' && !p.interactive && p.mode === 2 && p.camera === terrace[0]?.camera);
  const rain = groups(candidates.sort(compare), p => JSON.stringify([p.time,p.profile,p.pixels]))
    .filter(g => g[0].percent !== g.at(-1).percent).sort((a,b) => Number(a[0].night) - Number(b[0].night)
      || (b.at(-1).percent-b[0].percent) - (a.at(-1).percent-a[0].percent))[0];
  const bySection = new Map(sections.map(([id]) => [id, []]));
  bySection.set('terrace', terrace);
  if (rain) bySection.set('rain', [rain[0], rain.at(-1)]);
  for (const item of all.sort(compare)) {
    if (item.interactive) bySection.get('panel').push(item);
    else if (item.view !== 'terrace') bySection.get(bySection.has(item.view) ? item.view : 'other').push(item);
  }
  return sections.map(([id, name]) => ({ id, name, photos: bySection.get(id) })).filter(g => g.photos.length);
}

function display(groups) {
  const el = id => document.getElementById(id);
  if (!groups.length) {
    el('viewer').hidden = true;
    el('empty').hidden = false;
    return;
  }
  let group, index;
  const tabs = el('tabs'), strip = el('strip');
  const buttons = (container, list, choose) => {
    container.replaceChildren(...list.map((item, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.onclick = () => choose(i);
      return button;
    }));
    return [...container.children];
  };
  const names = buttons(tabs, groups, i => open(i, 0));
  names.forEach((b, i) => { b.textContent = groups[i].name; });
  function caption(p, i) {
    const weather = (p.night && p.mode !== null ? 'Noc · ' : '') + p.weather;
    const value = p.percent === null ? '' : ' · ' + p.percent + ' %';
    if (group.id === 'rain') return (i ? 'Silnejší dážď' : 'Slabší dážď') + value;
    if (group.id === 'other') return p.label + ' · ' + weather;
    return weather + value;
  }
  function select(container, active) {
    [...container.children].forEach((child, i) => child.setAttribute('aria-pressed', String(i === active)));
    const item = container.children[active];
    if (!item) return;
    if (item.offsetLeft < container.scrollLeft || item.offsetLeft + item.offsetWidth > container.scrollLeft + container.clientWidth)
      container.scrollLeft = item.offsetLeft - (container.clientWidth - item.offsetWidth) / 2;
  }
  function show(next) {
    const count = group.photos.length;
    index = (next + count) % count;
    const p = group.photos[index];
    const title = caption(p, index);
    el('title').textContent = title;
    el('context').textContent = (group.id === 'other' ? '' : p.label + '  ·  ') + p.time;
    el('number').textContent = String(index + 1).padStart(2, '0') + '  /  ' + String(count).padStart(2, '0');
    el('original').href = p.src;
    el('resolution').textContent = p.pixels.join(' × ') + ' px';
    el('photo').alt = [p.label, title, p.time].join(' · ');
    el('photo').src = p.src;
    select(strip, index);
    select(el('rain'), index);
    history.replaceState(null, '', '#' + group.id + '/' + (index + 1));
  }
  function open(which, initial) {
    group = groups[which];
    select(tabs, which);
    el('previous').hidden = el('next').hidden = strip.hidden = group.photos.length === 1;
    const comparing = group.id === 'rain';
    el('rain').hidden = !comparing;
    strip.hidden ||= comparing;
    strip.style.setProperty('--count', group.photos.length);
    const container = comparing ? el('rain') : strip;
    buttons(container, group.photos, show).forEach((button, i) => {
      const p = group.photos[i];
      if (!comparing) {
        const image = document.createElement('img');
        image.alt = '';
        image.loading = 'lazy';
        image.src = p.src;
        button.append(image);
      }
      const text = document.createElement('span');
      text.textContent = caption(p, i);
      button.append(text);
      button.setAttribute('aria-label', text.textContent + ' · ' + p.time);
    });
    show(initial);
  }
  el('previous').onclick = () => show(index - 1);
  el('next').onclick = () => show(index + 1);
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, Home: -index, End: group.photos.length - index - 1 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    if (tabs.contains(e.target)) {
      const i = names.indexOf(e.target);
      const n = e.key === 'Home' ? 0 : e.key === 'End' ? groups.length - 1 : (i + step + names.length) % names.length;
      names[n].focus();
      open(n, 0);
    } else {
      show(index + step);
      if (strip.contains(e.target) || el('rain').contains(e.target))
        (group.id === 'rain' ? el('rain') : strip).children[index].focus();
    }
  });
  const [id, slide] = location.hash.slice(1).split('/');
  const i = Math.max(0, groups.findIndex(g => g.id === id));
  open(i, Number.isInteger(+slide) && +slide > 0 && +slide <= groups[i].photos.length ? +slide - 1 : 0);
}

export function renderGallery(groups) {
  const privateFields = new Set(['camera', 'profile', 'recorded', 'strength']);
  const publicPhoto = photo => Object.fromEntries(Object.entries(photo).filter(([name]) => !privateFields.has(name)));
  const data = groups.map(g => ({ ...g, photos: g.photos.map(publicPhoto) }));
  return `<!doctype html>
<html lang="sk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dom · Počasie v Březí</title>
<style>
*{box-sizing:border-box} [hidden]{display:none!important}
:root{color-scheme:dark;--text:#f7f3e9;--soft:#bdbfb9;--gold:#e5c494;--line:#393f40}
body{margin:0;background:#14191a;color:var(--text);font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
main{width:min(94%,max(800px,calc((100svh - 312px)*1.778)),1500px);margin:0 auto;padding:18px 0}
header,.info,.lead,.caption,footer,nav,#rain{display:flex;align-items:center;gap:14px}
header,.info,footer{justify-content:space-between}
header{margin-bottom:13px}h1{font:400 clamp(23px,2.1vw,36px)/1.15 Georgia,serif;letter-spacing:-.02em;margin:0}
svg{width:26px;height:auto;fill:none;stroke:currentColor;stroke-width:1.55}
.lead svg{color:var(--gold);width:32px}.tag,#number,#resolution,#context,footer{color:var(--soft);font-size:13px;font-variant-numeric:tabular-nums}
.tag{letter-spacing:.14em;font-size:11px;text-align:right}
button,a{color:inherit;font:inherit;cursor:pointer;background:none;text-decoration:none;border:none;padding:0}
button:hover,a:hover{color:var(--gold)}:focus-visible{outline:2px solid #fff4ce;outline-offset:-3px}
nav,#strip{position:relative;overflow-x:auto;scrollbar-width:thin;scrollbar-color:#606660 transparent}
nav{gap:clamp(15px,2.2vw,34px);border-bottom:1px solid var(--line);margin-bottom:12px}
nav button{padding:9px 0 11px;color:var(--soft);border-bottom:2px solid transparent;white-space:nowrap;font-size:14px}
nav button[aria-pressed=true]{color:var(--gold);border-color:currentColor}
figure{margin:0}.stage{position:relative;background:#0d1010;border-radius:6px;overflow:hidden}
#photo{display:block;width:100%;aspect-ratio:16/9;object-fit:contain}
.stage button{position:absolute;top:50%;transform:translateY(-50%);height:44px;width:44px;border-radius:50%;background:#101618af;display:grid;place-items:center}
.stage button:hover{background:#121718ed}#previous{left:12px}#next{right:12px}
.info{padding:13px 0 15px;min-height:67px}#title{font-size:19px;line-height:1.25;font-weight:500}
.caption{gap:9px;flex-wrap:wrap}#number{white-space:pre;color:var(--gold);letter-spacing:.07em;margin-right:8px}
#original{display:flex;align-items:center;gap:8px;white-space:nowrap;font-size:13px}#original svg{width:17px}
#strip{display:flex;gap:12px;padding:0 0 6px}
#strip button{flex:0 0 clamp(114px,calc((100% + 12px)/var(--count) - 12px),150px);min-width:0;color:var(--soft);text-align:left;position:relative}
#strip img{display:block;width:100%;aspect-ratio:16/9;object-fit:contain;border-radius:4px;background:#0d1010}
#strip span{display:block;padding:6px 0 0;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#strip button[aria-pressed=true],#strip button:hover{color:var(--gold)}
#strip button[aria-pressed=true] img{outline:2px solid var(--gold);outline-offset:-2px}
#rain{justify-content:center;gap:8px}#rain button{border:1px solid var(--line);border-radius:8px;padding:12px 22px}
#rain button[aria-pressed=true]{background:var(--gold);color:#182021;border-color:transparent}
footer{border-top:1px solid var(--line);margin-top:12px;padding:12px 0 0;font-size:12px}
#empty{padding:35px 0;border-top:1px solid var(--line)}
@media(max-width:720px){main{width:94%}header{margin:4px 0 12px}.lead{gap:8px}.lead svg{width:25px}.tag{font-size:9px}
nav{gap:0 16px;flex-wrap:wrap}nav button{font-size:13px;padding:8px 0}.caption{display:grid;grid-template-columns:auto 1fr;gap:4px}#number{grid-row:span 2;font-size:11px;margin-right:4px}
#title{font-size:16px}#context,#resolution{font-size:11px}#original{display:grid;gap:1px;text-align:right;font-size:12px}
#original svg,footer span:last-child{display:none}#strip button{flex-basis:125px}.stage button{width:32px;height:40px;border-radius:6px}
#previous{left:6px}#next{right:6px}#rain button{font-size:13px;padding:10px 12px}
footer{font-size:11px}}
</style></head><body><main>
<header><div class="lead"><svg aria-hidden="true" viewBox="0 0 32 32"><path d="M2 15 16 3 30 15M6 12v16h20V12M13 28V17h6v11"/></svg>
<h1>Počasie v Březí</h1></div><div class="tag">DOM &nbsp;·&nbsp; C / B / B</div></header>
<p id="empty" hidden>Z tejto verzie Domu zatiaľ nie sú k dispozícii overené zábery.</p>
<div id="viewer"><nav id="tabs" aria-label="Pohľady"></nav>
<figure><div class="stage"><img id="photo" alt="">
<button id="previous" aria-label="Predchádzajúci záber"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg></button>
<button id="next" aria-label="Ďalší záber"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button></div>
<figcaption class="info"><div class="caption" aria-live="polite" aria-atomic="true"><span id="number"></span><strong id="title"></strong><span id="context"></span></div>
<a id="original" target="_blank" rel="noopener">Otvoriť originál <span id="resolution"></span><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M10 4H4v16h16v-6M11 13 21 3M12 3h9v9"/></svg></a></figcaption></figure>
<div id="strip" role="group" aria-label="Náhľady záberov"></div>
<div id="rain" role="group" aria-label="Porovnanie intenzity dažďa" hidden></div></div>
<footer><span>Pôvodné zábery z aplikácie Dom</span><span>← &nbsp; → &nbsp; Listovať medzi zábermi</span></footer>
</main><script>(${display.toString()})(${JSON.stringify(data).replaceAll('<','\\u003c')})</script></body></html>`;
}

async function main() {
  const { values } = parseArgs({ options: { interactive: { type: 'string', multiple: true } } });
  assert(process.env.DOM_VISUAL_OUTPUT, 'Set DOM_VISUAL_OUTPUT to the release directory');
  const { output } = configuration();
  const groups = gallerySections(await collectPhotos(output, values.interactive));
  const folder = resolve(output, 'pocasie');
  await mkdir(folder, { recursive: true });
  assert.equal(await realpath(folder), folder);
  const target = resolve(folder, 'index.html'), temporary = resolve(folder, randomUUID() + '.tmp');
  await writeFile(temporary, renderGallery(groups), {flag: 'wx'});
  await rename(temporary, target);
  console.log(JSON.stringify({ target, sections: Object.fromEntries(groups.map(g => [g.id, g.photos.length])) }));
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
