export const DRAINAGE_VIEWS = [
  ["roof-rain", "Strecha"],
  ["roof-edge", "Žľab"],
  ["rain-tank", "Pod povrchom"],
  ["rain-garden", "Záhrada"],
] as const;

export const drainageViewFor = (value?: string) =>
  DRAINAGE_VIEWS.find(([id]) => id === value)?.[0];

// Inspection cameras in plan millimetres. Each eye stays inside its room,
// below the duct, so switching to 3D leaves the roof and walls in place.
const airViews = [
  {id:"kitchen-air", room:"1.03", label:"Klimatizácia", eye:[25250,14300,1530], target:[26481,11100,2570], fov:.82},
  {id:"kitchen-exhaust", room:"1.07", label:"V1 · Digestor", eye:[27050,10140,1450], target:[25410,8650,2260], fov:1.04},
  {id:"wc-exhaust", room:"1.06", label:"V2 · WC", eye:[23180,10450,1460], target:[24020,9140,2130], fov:1.02},
  {id:"bath-exhaust", room:"1.05", label:"V2 · Kúpeľňa", eye:[23100,6900,1350], target:[25150,7560,2200], fov:1.04},
] as const;
export const airViewFor = (value?: string) => airViews.find(view => view.id === value);
export const inspectionLabelFor = (view?: string) => view === "kylie" ? "Krb · Kylie Xtra" : airViewFor(view)?.label;
const siteViews = ["side-entry", "firewood", "kylie", ...airViews.map(view => view.id), ...DRAINAGE_VIEWS.map(([id]) => id)] as const;
export type SiteView = typeof siteViews[number];
export const siteViewFor = (query: string | string[] | undefined) => siteViews.find(view => view === query);

export function planFocusFor(view?: SiteView) {
  if (!view) return "";
  const air = airViewFor(view);
  if (air) return "&room=" + air.room;
  if (view === "kylie") return "&room=1.03";
  if (view.startsWith("roof-")) return "&view=roof";
  if (view.startsWith("rain-")) return "&view=rain";
  return "&site=1&view=side-entry";
}
