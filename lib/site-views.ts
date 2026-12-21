export const DRAINAGE_VIEWS = [
  ["roof-rain", "Strecha"],
  ["roof-edge", "Žľab"],
  ["rain-tank", "Pod povrchom"],
  ["rain-garden", "Záhrada"],
] as const;

export const drainageViewFor = (value?: string) =>
  DRAINAGE_VIEWS.find(([id]) => id === value)?.[0];

const siteViews = ["side-entry", "firewood", "kylie", ...DRAINAGE_VIEWS.map(([id]) => id)] as const;
export type SiteView = typeof siteViews[number];
export const siteViewFor = (query: string | string[] | undefined) => siteViews.find(view => view === query);
