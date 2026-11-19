# Kontrola prekrývajúcich sa povrchov — 18. 10. 2026

Oprava vychádza z hlavného návrhu **C/B/B**. Osadenie domu, oba odstupy 3 000 mm, rozmery otvorov a pohybové mechanizmy zostávajú zachované. Externý monitor bol pri tejto následnej kontrole už odpojený.

Pôvodné blikanie kuchynskej parapety odhalilo všeobecný problém: dve viditeľné plochy môžu zaberať tú istú rovinu. Rozhoduje skutočný prekryv trojuholníkov; samotný prienik obálok alebo dotyk hrán nie je chyba vykresľovania.

## Oprava zdrojového modelu

`lib/surface-face-clipping.mjs` odčíta prekrytú časť statickej nepriehľadnej plochy. Vrcholy zostávajú v pôvodnej rovine; normály, UV a ostatné atribúty sa prenášajú barycentricky. Tolerancia vzdialenosti rovín je **0,01 mm**. Povrch vlastní dokončovacia vrstva alebo detail; napríklad zrkadlo má prednosť pred svojím svetelným pozadím. Opačne orientované dotyky ani samostatné blízke roviny sa touto opravou neodstraňujú.

`lib/babylon-surface-cleanup.ts` aplikuje rovnakú opravu na Babylon model. Zachováva mená, transformácie a identifikátory objektov. Ak sa mení renderovaná geometria kolízneho objektu, pôvodná geometria zostáva v samostatnej skrytej kolíznej kópii. Statické inštancie sa rozbalia iba pri skutočnej oprave. Pohyblivé dvere a ich členy, animované predky, maskované a priehľadné materiály sa nepoužívajú ani ako odrezávaný povrch, ani ako jeho maska. Odchod dverí preto neodhalí otvor vyrezaný do steny.

Rovnaká kontrola prebieha aj po načítaní existujúcich ArchViz podkladov: vyberá skutočne použitú kombináciu importovaných objektov a zdrojových náhrad a opraví ju pred zlúčením statických dielov. Starý vizuálny podklad tak neobnoví pôvodný prekryv.

Potvrdené rodiny obsahovali parapety a murivo pod nimi, veko a teleso piecky, ventilačné detaily kuchynských skríň, kúpeľňové horné skrinky a ich hornú líniu, LED a čelá vstavaných skríň, ostenia a dokončovacie vrstvy, kontakty fasád, rámov a oplotenia.

Priehľadné a pohyblivé styky dostali samostatné konštruktívne opravy:

- Pevné krídla dvoch HS portálov mali 70 mm hlboké profily na dráhach vzdialených len 62 mm. Pevná dráha sa posunula o 10 mm smerom von, čím vznikla 2 mm medzera. Posuvné krídla, ich pohyb a pôvodné kolízie zostávajú zachované.
- Trojuholníkové štítové sklo má 2 mm montážnu škáru pri spodnom a zvislom profile; hrúbka skla sa nemení.
- Spodná hrana sprchového skla je na +15 mm: nad 13 mm hotovou sprchovou plochou je 2 mm škára. Horná hrana zostáva +2 100 mm.

## Zdrojové overenie

Výstupy sú v `output/unreal/surface-repair-20261018-r1/`:

- `source-surface-export/scene.json` a `dom-mm.obj`: čerstvý model s **2 040 objektmi a 418 561 trojuholníkmi**; oprava zasiahla 456 objektov. Lokálny export zaznamenal približne 1,59 s na jednorazovú geometrickú kontrolu.
- `source-surfaces-final-reviewed.json`: nezávislá opätovná kontrola skutočných exportovaných trojuholníkov, aj vnútri jedného objektu. **Nula oprávnených konkurujúcich párov a nula vzorkovaných odkrytých prekryvov.** Šesť zvyšných kontaktov patrí pohyblivým dverám a ich vzorkované prekryvy sú zakryté stenami alebo rámami.
- `source-surface-verification.json`: zhodné svetové trojuholníky všetkých **232 pôvodných viditeľných kolíznych objektov**, **57 pôvodných skrytých kolíznych objektov** a **89 pohyblivých objektov**. Pôvodné kolízie zachováva 131 skrytých kópií. Overené sú všetky stabilné mená/ID, pohybové kontrakty, osadenie C/B/B a 12 cielených zmien zasklenia a pevných krídel.
- `final-surface-target-tests.log`: `npm run unreal:surface:test`; rozšírená sada **72 kontrol** (47 Node a 25 Vitest). Zahŕňajú UV, kolízie, pohyblivé predky, statické inštancie, skutočné trojuholníky cesty a obrubníkov aj opakované takmer rovnobežné rezy. Osobitná kontrola bráni extrapolácii mimo pôvodného trojuholníka a zbytočnému drobeniu pri nesúvisiacich maskách. Nové natívne regresie pokrývajú opačné kópie, rozdielne materiály, float32 uloženie a ponechanie bodov v pôvodnej ploche. Po obnovení odvodeného geometrického podkladu prešlo aj všetkých **494 testov v 63 súboroch** (`all-unit-tests.log`).

Webový priamy náhľad po opätovnom načítaní potvrdil C/B/B, 20 registrovaných interakcií a `archviz=ready`. Podklady sú v `output/playwright/surface-repair-20261018/source-final-*`; snímky sú neupravované. Zaznamenaný 404 pre `favicon.ico` nesúvisí s vykresľovaním modelu.

## Natívna geometria

Natívny model má vlastné odvodené a zaoblené objekty. Oprava preto vychádza z exportu skutočnej scény enginu, nie iba zo zdrojového Babylon modelu. Prvý priechod upravil **440 objektov a 4 933 pôvodných trojuholníkov**, ktorých zachované časti tvoria 12 384 náhradných trojuholníkov. Kontrola nových rezov sa opakuje až do uzavretia: skoro rovnobežná dvojica sa totiž môže stať oprávneným prekryvom až po predchádzajúcom reze.

Pôvodné assety zostávajú zachované. Nové renderované kópie sú v samostatnom priestore `VisualUpgrade/SurfaceRepair20261018`. Pôvodné uzavreté telesá naďalej poskytujú kolízie a distance-field osvetlenie; otvorené orezané kópie nevytvárajú nový distance field. Import prenáša autorské UV, rozdelené normály, farby, materiálové sloty, tangenty, LOD aj nastavenia Nanite. Uložená scéna sa znovu načíta a skontroluje proti svedkovi pred importom.

Export `native-surfaces-after` zapisuje skutočné súradnice s **17 platnými číslicami**. Priebežná nezávislá kontrola oddelene zahrnula aj **26 nepriehľadných dekoratívnych inštancií zo siedmich skupín**: 44 709 trojuholníkov proti sebe aj 59 blízkym objektom hlavnej scény, bez nájdeného oprávneného prekryvu (`native-instanced-props-after-overlap-audit.json`). Animovaná vegetácia má iný kontrakt materiálu a nevstupuje do statického orezávania.

Ďalšia kontrola skúma aj opačne orientované kópie v obojstranných natívnych materiáloch. Ich samotný geometrický smer nestačí na vyhodnotenie: skutočné grafy materiálov používajú znamienko normály na projekciu textúry a normálovej mapy. Dve zhodné plochy tak môžu mať rozdielne tieňovanie. Cielený následný priechod sa viaže na presné trojuholníky a skutočné materiálové sloty; kontakty samostatných stavebných telies nie sú automaticky chybou.

Kontrola skutočne uložených dát tiež odhalila numerické švy, ktoré v presnom výpočte plánu neboli. StaticMesh ukladá lokálne centimetrové súradnice vrcholov ako float32. Pri žľabe sa koncový bod posunul cez susednú hranu o **0,00011997 mm**, čo na dlhej hrane vytvorilo prekryv 1,2997 mm². Natívny prechodový experiment túto chybu reprodukoval a pomocný výpočet sa zhodoval so všetkými 27 uloženými vrcholmi presne (`native-gutter-roundtrip-residual-probe.json`, `native-gutter-quantization-emulation-proof.json`).

Numerická rezerva preto patrí do roviny rezu. Je odvodená od lokálnej float32 mriežky, nie od zväčšenej tolerancie detektora. Rozšírenie masky tvorí pôvodný trojuholník, pásy pri hranách a ohraničené rohové štvorce; ani veľmi úzky trojuholník nevytvorí neobmedzený rohový výbežok. Zachované fragmenty zostávajú barycentricky v pôvodnej ploche a pôvodné fyzické kolízie sa nemenia. Po simulácii uloženia sa opäť kontroluje celý model a následne aj skutočný natívny export.

Táto numerická rezerva úmyselne zmenšuje viditeľné pokrytie pri hranách upravovaných trojuholníkov; nie je to presné zachovanie súčtu plôch. Pri dome (všetky vrcholy pôvodného trojuholníka do 100 m) má vnútorný okraj najviac **0,020133 mm**. Pri vzdialenom podklade, ktorého trojuholníky siahajú do 30 km, dosahuje vnútorný okraj 7,071068 mm a ohraničené rohy rozšírených masiek najviac 7,905695 mm. Dodatočne odstránené pásy majú spolu približne **30 715,288 m²**, prevažne na tomto obrovskom vzdialenom podklade. Ich šírka je odvodená od dvoch lokálnych float32 ULP; nemení sa hĺbka plochy ani pôvodná fyzická geometria. Z toho dôvodu vizuálna kontrola zahŕňa aj vzdialenú krajinu, nielen interiér.

Samotná statická snímka nenahrádza skúšku časovej stability všetkých materiálov alebo pripojeného monitora. Výsledok skutočného finálneho exportu a nainštalovanej aplikácie je uvedený nižšie.

## Webové uloženie vrcholov na GPU

Samostatná záverečná kontrola čítala skutočné lokálne pozície z WebGL2 bufferov všetkých 2 040 zdrojových objektov. CPU export predtým vyšiel čistý, ale float32 uloženie vytvorilo na čelnej vozovke tri tenké prekryvy spolu 40,163 mm². Nová ochrana sa preto viaže na túto cestu: zachované časti upraví iba v ich rovine podľa dvoch lokálnych float32 ULP a pred odovzdaním rendereru opätovne preverí uložené pozície. Najväčšia rezerva je **0,008530 mm**; dodatočný konzervatívny pás má 2 162,111 mm². Jedna preklopená číselná ihla s plochou 13,823 mm² sa odstráni až po overení, že jej výška leží v rovnakej rezerve. Hĺbka, materiály, UV, pohyblivé objekty a pôvodné kolízie zostávajú zachované.

Nový oddelený export je v `source-gpu-repair-export/`; pôvodný export viazaný na natívny import zostáva nezmenený. **2 039 objektov má presne zhodnú geometriu**, mení sa iba čelná vozovka DOM_00005 (86 → 96 trojuholníkov). Čerstvé úplné CPU aj skutočné GPU dáta s **418 571 trojuholníkmi** majú nula oprávnených prekryvov. Doklady sú `source-gpu-repair-audit/source-gpu-storage-review.json`, `source-gpu-repair-geometry-invariance.json` a `source-gpu-repair-verification.json`. Ochrana zabrala pri exporte približne 3,4 ms; celá zdrojová geometrická kontrola 835 ms.

Po načítaní uložených Archviz náhrad prešla aj cielená kontrola skutočných viditeľných GPU dát cesty a priľahlých obrubníkov: **1 180 trojuholníkov, nula prekryvov** (`source-gpu-repair-audit/archviz-road-strict-audit.json`). Náhľad bol `archviz=ready` s 519 vizuálnymi objektmi a 623 náhradami. Neupravované snímky obývačky a kúpeľne sú v `output/playwright/surface-repair-20261018/source-gpu-final-archviz-*`. Táto kontrola netvrdí úplný GPU audit všetkých importovaných Archviz assetov ani časovú stabilitu všetkých shaderov.

Záverečná zdrojová sada má **76 kontrol** (51 Node + 25 Vitest), vrátane presnej cestnej regresie v skutočnom float32 formáte; prešlo aj všetkých **494 testov v 63 súboroch**. Súhrn s hashmi je v `source-gpu-repair-review.json`.

## Konečné natívne overenie a inštalácia

Po prvých 440 opravách nasledoval priechod 83 objektov: odstránil zdvojené opačné plochy 12 profilov, 67 potvrdených odkrytých kontaktov na dvoch hrebeňových krytoch a terasovom čalúnení a švy vzniknuté natívnym float32 uložením. Každý trojuholník všetkých 83 skutočne uložených upravených objektov sa presne zhoduje s overeným predpokladom uloženia.

Čerstvý export `native-surfaces-final` má **2 540 viditeľných objektov a 1 663 027 trojuholníkov**. Úplná kontrola 1 182 371 oprávnených trojuholníkov vykonala 957 221 kandidátnych porovnaní a našla **nula konkurujúcich párov a nula kontaktov**. Samostatná kontrola 26 dekoratívnych inštancií tiež prešla s nulou. Všetkých 87 opačne orientovaných diagnostických nálezov je uzavretých: opravené odkryté prekryvy alebo preukázané vnútorné a zakryté stavebné kontakty; žiadny nezostal nevyhodnotený. Súhrn je `native-final-aggregate-geometry-review.json`.

Nezávislé porovnanie pôvodných **5 589 aktérov a 5 675 komponentov** nenašlo zmenu transformácie, kolízie, navigácie, mesh väzby, materiálu ani pohyblivosti. Všetkých **4 416 pôvodných obsahových súborov okrem mapy** zostalo byte-identických. Upozornenia na malé tangenty sú vyhodnotené zo skutočných grafov materiálov: 45 kontextových mesh používa doslovnú plochú normálu `(0,0,1)`, ďalších 12 používa svetové normály. Žiadny z týchto materiálov nevyžaduje problematickú tangentovú normálovú mapu.

Nový balík prešiel kontrolou **Shipping / Metal**, obsahu a podpisu. Vizuálne boli prezreté pôvodné neupravované snímky **12 denných a dvoch nočných pohľadov v 3 840 × 2 160**, vrátane kuchyne, terás, bazéna, izieb, leteckého pohľadu a vzdialeného horizontu. Neboli pozorované nové diery po numerických rezervách. Priama skúška kandidáta zahŕňala pohyb, prepínanie kamery a miestností, parapetu z rôznych uhlov, zrkadlo a skutočné otvorenie dverí klávesom E. Statické snímky nenahrádzajú úplnú skúšku všetkých animovaných materiálov; výkonnostná akceptácia sa z offscreen snímok neodvodzuje.

Overená zostava je nainštalovaná v **`/Applications/Dom.app`** a má stav `dom-visual-upgrade-installed-native-verified`. Jej bežný štart, C/B/B obývačka a ovládanie boli znovu overené v skutočnom nainštalovanom procese. Predvolené hodnoty zostávajú plný model, chôdza, kuchynský pohľad z obývačky a citlivosť myši 1,2. Pôvodná aplikácia je zachovaná v `installation-rollback/Dom.app`. Mapa má SHA256 `93a4d97e8fef2f8a073b4eb0ef01291caa64d7e1ee72d89e614d5763cee8f65f`; podklady sú `candidate-native-review.json`, `installed-native-review.json` a `visual-installation.json`.
