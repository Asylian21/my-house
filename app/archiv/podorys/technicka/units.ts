const length = new Intl.NumberFormat('sk-SK', { maximumFractionDigits: 1 });
const area = new Intl.NumberFormat('sk-SK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const cm = (mm: number) => `${length.format(mm/10)} cm`;
export const sizeCm = (width: number, depth: number) => `${length.format(width/10)} × ${cm(depth)}`;
export const m2 = (metres: number) => `${area.format(metres)} m²`;
