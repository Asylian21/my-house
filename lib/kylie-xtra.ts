/** Austroflamm 077101. Dimensions and the flue datum follow the manufacturer's
 * sheet. The sheet metal folds, door, hearth and concentric transition are
 * design geometry, not fabrication templates. All distances are in mm. */
export const KYLIE = {
  label: "Austroflamm Kylie Xtra 2.0",
  article: "077101",
  source: "https://www.austroflamm.com/products/Kylie-Xtra-2.0-IT/technical-data/Kylie-Xtra-2.0-Productdatasheet-077101-en.pdf",
  width: 604, depth: 406, height: 1401,
  chamber: { width: 418, height: 349, depth: 264 },
  outlet: { diameter: 130, fromBack: 126 },
  massKg: 276, nominalKw: 7.4,
  hearth: { thickness: 8, halfWidth: 430, front: 1250 },
  // Existing vertical stack and roof flashing are fixed in the house frame.
  axis: { x: 21853, y: 18620 },
  facingAngleDeg: -45,
  pipe: { diameter: 150, start: 1550, end: 6160 },
} as const;

export type LocalPoint = [number, number];
const {width,depth,axis,outlet} = KYLIE;
const radians = KYLIE.facingAngleDeg * Math.PI / 180;
const c = Math.cos(radians), s = Math.sin(radians);

/** Viewed from the sofa, right is toward the fixed glazing. Depth is
 * measured forward from the short rear panel, not from the chimney axis. */
export function kyliePlan(right:number, forward:number) {
  const d=forward-outlet.fromBack;
  return {x:axis.x+c*d-s*right,y:axis.y+s*d+c*right};
}

export const kylieFront = (x:number) => depth-65*(2*x/width)**2;
export const kylieProfile:LocalPoint[] = [
  [-152,0], [152,0], ...Array.from({length:33},(_,i):LocalPoint=>{
    const x=width*(.5-i/32);
    return [x,kylieFront(x)];
  }),
];

const projected=kylieProfile.map(([x,d])=>kyliePlan(x,d));
const xs=projected.map(p=>p.x), ys=projected.map(p=>p.y);
export const kylieFootprint = {
  x0:Math.floor(Math.min(...xs)),x1:Math.ceil(Math.max(...xs)),
  y0:Math.floor(Math.min(...ys)),y1:Math.ceil(Math.max(...ys)),
};
