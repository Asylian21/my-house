import { kit, type Finish } from './mesh';
import { sofa } from './sofa';
import { tables } from './tables';

export const finishes: Record<Finish,[string,number,number]> = {
  Oat:['#d8caba',.86,0], Flax:['#e6d9c0',.87,0], Moss:['#788361',.82,0],
  Spice:['#b66d50',.86,0], Oak:['#71462f',.42,0], Stone:['#ddc9aa',.41,0],
  Bronze:['#ab8051',.33,.84], Cover:['#514139',.61,0], Page:['#e6dcc8',.8,0],
  Glaze:['#345752',.19,0], Coffee:['#593219',.12,0],
};

export function salon(dense=false){
  const k=kit(dense);
  sofa(k);
  tables(k);
  return k.parts;
}
