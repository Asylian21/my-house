import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export function firewoodView(hull) {
  assert(hull && Array.isArray(hull.center) && hull.center.length === 3 && hull.center.every(Number.isFinite),
    'The baked firewood hull must have a finite centre in Unreal centimetres');
  assert(Array.isArray(hull.size) && hull.size.length === 3 && hull.size.every(n => Number.isFinite(n) && n > 0)
    && Number.isFinite(hull.yaw), 'The baked firewood hull must have positive dimensions and a finite yaw');

  // Match the shipped ABreziPawn::LoadViewpoints composition in hull-local axes.
  const yaw = hull.yaw * Math.PI / 180;
  const forward = [Math.cos(yaw), Math.sin(yaw)];
  const right = [-forward[1], forward[0]];
  const [x, y, z] = hull.center;
  return {
    id: 'firewood',
    label: 'Drevník pri technickej miestnosti',
    eyeCm: [x + 175 * forward[0] - 220 * right[0], y + 175 * forward[1] - 220 * right[1], z + 81.5],
    targetCm: [...hull.center],
    horizontalFovDegrees: 76,
    walking: false,
  };
}

export function appendFirewoodViewpoint(views, hull) {
  const view = firewoodView(hull);
  const index = views.findIndex(row => row.id === view.id);
  if (index === -1) return [...views, view];
  return views.flatMap((row, i) => {
    if (row.id !== view.id) return [row];
    return i === index ? [{ ...row, ...view }] : [];
  });
}

export function addFirewoodView(document, hull) {
  assert(document.coordinateSystem === 'unreal-centimeters' && Array.isArray(document.views),
    'Expected a canonical house viewpoint document');
  return { ...document, views: appendFirewoodViewpoint(document.views, hull) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [source, geometry, output] = process.argv.slice(2);
  assert(process.argv.length === 5, 'Usage: node interior-review-firewood-view.mjs viewpoints.json firewood.json output.json');
  const [document, data] = await Promise.all([source, geometry].map(async file => JSON.parse(await readFile(file, 'utf8'))));
  const hull = data.rackId === 'SITE-FIREWOOD-RACK' ? data.hull : data.firewood?.hull;
  await writeFile(output, JSON.stringify(addFirewoodView(document, hull), null, 2) + '\n');
}
