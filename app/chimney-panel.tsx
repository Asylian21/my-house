"use client";

import { Check, Flame, House, PanelsTopLeft } from "lucide-react";
import type { ChimneyView } from "@/lib/babylon-chimney";

interface StudyProps {
  view:ChimneyView;
  walking:boolean;
  masonry:boolean;
  open:boolean;
  blocked:boolean;
  onSelect:(masonry:boolean,open?:boolean)=>void;
  onView:(view:ChimneyView)=>void;
}

const cameras=[
  ["stove","Kachle",Flame],
  ["terrace","Terasa",PanelsTopLeft],
  ["roof","Strecha",House],
] as const;

export function ChimneyPanel({view,walking,masonry,open,blocked,onSelect,onView}:StudyProps){
  const outside=walking && view==="terrace";
  return (
    <aside className="chimney-study glass" aria-label="Krb · varianty komína">
      <header><span>Štúdia K1</span><strong>Kylie Xtra</strong></header>
      {!outside && <div role="group" aria-label="Typ komína">
        {([false,true] as const).map(choice=>(
          <button type="button" aria-pressed={masonry===choice} key={String(choice)}
            onClick={()=>{if(choice!==masonry)onSelect(choice)}}>
            {masonry===choice && <Check size={15} aria-hidden="true"/>}
            {choice?"Murovaný":"Americký"}
          </button>
        ))}
      </div>}
      <p role="status">{blocked?"Ustúpte o krok od kachlí a skúste znova."
        :!masonry?"Hlavný návrh · rúra priamo cez strechu"
        :view==="terrace"?"PLEWA · prístup k čisteniu z terasy"
        :view==="roof"?"PLEWA · komínové teleso 40 × 40 cm"
        :"PLEWA 40 × 40 cm · k stolu približne 82 cm"}</p>
      {!walking && <div role="group" aria-label="Pohľad na komín">
        {cameras.map(([key,label,Icon])=>
          <button key={key} type="button" aria-pressed={key===view} onClick={()=>onView(key)}>
            <Icon size={15} aria-hidden="true"/>{label}
          </button>)}
      </div>}
      {masonry && view==="terrace" &&
        <button type="button" className="chimney-hatch" aria-expanded={open} onClick={()=>onSelect(true,!open)}>
          {open?"Zavrieť":"Otvoriť"} čistiace dvierka
        </button>}
    </aside>
  );
}
