import { exhaust, sanitary } from "./kitchen-air.json";

export const DRAINAGE_VIEWS = [
  ["roof-rain", "Strecha"],
  ["roof-edge", "Žľab"],
  ["rain-tank", "Pod povrchom"],
  ["rain-garden", "Záhrada"],
] as const;

export const drainageViewFor = (value?: string) =>
  DRAINAGE_VIEWS.find(([id]) => id === value)?.[0];

// Aim at the visible appliances below the ceiling, not the concealed attic runs.
// Eyes, targets and valve coordinates are in plan millimetres.
const [[hoodX,hoodY]]=exhaust.axisMm;
const [[wcX,wcY]]=sanitary.wc.axisMm;
const [[bathX,bathY]]=sanitary.bath.axisMm;
const airViews = [
  {id:"kitchen-air", room:"1.03", label:"Klimatizácia", eye:[25250,14300,1530], target:[26481,11100,2570], fov:.82},
  {id:"kitchen-exhaust", room:"1.03", label:"V1 · Digestor", eye:[25280,13440,1300], target:[hoodX,hoodY+147,1530], fov:.78},
  {id:"utility-ceiling", room:"1.07", label:"Strop · Technická", eye:[27050,10140,1450], target:[25410,8650,2370], fov:1.04},
  {id:"wc-exhaust", room:"1.06", label:"V2 · WC", eye:[23180,10450,1460], target:[wcX,wcY,2380], fov:.81},
  {id:"bath-exhaust", room:"1.05", label:"V2 · Kúpeľňa", eye:[23100,6900,1350], target:[bathX,bathY,2330], fov:.79},
] as const;
export const airViewFor = (value?: string) => airViews.find(view => view.id === value);
const salonViews = [
  {id:"salon", room:"1.03", label:"Sedačka a stolíky", eye:[24070,18360,1230], target:[25870,15740,520], fov:.84},
  {id:"tables", room:"1.03", label:"Travertín a dub", eye:[24000,16900,830], target:[25370,17180,300], fov:.73},
] as const;
export const inspectionViewFor = (id?: string) => salonViews.find(v=>v.id===id) ?? airViewFor(id);
export const airViewFov = (fov: number, aspect: number) => Math.min(1.48, fov / Math.min(1, aspect));
export const inspectionLabelFor = (view?: string) => view === "kylie" ? "Krb · Kylie Xtra" : inspectionViewFor(view)?.label;
const siteViews = ["side-entry", "firewood", "kylie", ...salonViews.map(view => view.id), ...airViews.map(view => view.id), ...DRAINAGE_VIEWS.map(([id]) => id)] as const;
export type SiteView = typeof siteViews[number];
export const siteViewFor = (query: string | string[] | undefined) => siteViews.find(view => view === query);

export function planFocusFor(view?: SiteView) {
  if (!view) return "";
  const detail = inspectionViewFor(view);
  if (detail) return "&room=" + detail.room;
  if (view === "kylie") return "&room=1.03";
  if (view.startsWith("roof-")) return "&view=roof";
  if (view.startsWith("rain-")) return "&view=rain";
  return "&site=1&view=side-entry";
}
