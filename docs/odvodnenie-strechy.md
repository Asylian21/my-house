# Strecha a dažďová voda · C / B / B

Koordinačná štúdia pre parcelu 6012/26 v Březí u Mikulova, 21. 12. 2026. Zachováva pôdorys domu a odstupy 3 000 mm pri ulici aj na pravej strane. Dopĺňa riešenie okraja strechy a trasy dažďovej vody pre dnešný dom s bazénom. Staršie výkresy IO 01 opisujú inú dispozíciu. Rozmery v štúdii slúžia na priestorovú koordináciu. Pred realizáciou ich musí potvrdiť projektant ZTI, statik a dodávateľ strechy.

## Ako si návrh pozrieť

- [Strecha](http://localhost:5173/podorys?variant=c&heating=b&living=b&view=roof&z=Z10) ukazuje falce, spády, zberné plochy, riešenie hrany a osi Z01 až Z10. Výber zvodu sa prenesie do [pôdorysu pozemku](http://localhost:5173/podorys?variant=c&heating=b&living=b&view=rain&z=Z10). Samostatné vrstvy sa dajú vypnúť a výkres exportovať do PNG.
- [Pohľad na žľab](http://localhost:5173/3d?variant=c&heating=b&living=b&view=roof-edge) a [pohľad pod povrch](http://localhost:5173/3d?variant=c&heating=b&living=b&view=rain-tank) prepneš aj v menu **Strecha a dažďová voda**. Farebné podzemné rozvody sú viditeľné iba v tomto technickom pohľade. Bežný pohľad a Unreal ukazujú skutočný povrch s poklopmi.
- V nainštalovanom **Dome R27** sú strecha aj záhrada súčasťou bežnej prechádzky. Zo zatvorenej aplikácie sa dá ísť priamo na [detail vtoku](../output/unreal/dom-dazd-20261221-final/Otvorit-zlab.command), [poklopy nádrží](../output/unreal/dom-dazd-20261221-final/Otvorit-nadrze.command) alebo [dažďový záhon](../output/unreal/dom-dazd-20261221-final/Otvorit-zahon.command).
- V lokálnej zostave `output/unreal/dom-dazd-20261221-final` otvor `Dom-Strecha.command` pre bežnú prechádzku alebo `Dom-Strecha-4K.command` pre náročnejší detail vtoku v profile Cinematic. Priečinok `Pohlady` obsahuje desať štartovacích pohľadov. [Galériu](../output/unreal/dom-dazd-20261221-final/Nahlady/index.html), [výkres A3](../output/unreal/dom-dazd-20261221-final/Nahlady/Dom-dazdova-voda.pdf) a zoznamy bodov v CSV nájdeš v `Nahlady`.

## Detail odkvapu

Zvislé drážky na čelnom plechu nadväzujú na rytmus krytiny. Vodorovná pohľadová hrana zakrýva spádované dno, vtokové koše a prechod do fasády. V nároží a úžľabí sa hrany spájajú vo vlastnom pokose podľa dvoch sklonov strechy. Na šikmých hranách oboch štítov pokračuje oplechovanie.

| Úsek | Dĺžka hrany | Zvod | Spoločný zberač |
| --- | ---: | --- | --- |
| Ulica | 21,600 m | Z01, Z02, Z03 | W, W, E |
| Vonkajšia strana krídla | 19,035 m | Z04, Z05, Z06 | E |
| Krídlo pri terase | 10,835 m | Z07, Z08 | C |
| Záhrada | 14,600 m | Z09, Z10 | W, C |

Spolu je to **66,070 m**. Otvor žľabu je na hlavnom trakte 216 mm a na krídle približne 184 mm. Bežný spád dna je 3 ‰. Pri pokosoch a podhľade konca krídla je výškový priebeh upravený. Pri každom vtoku je vyznačený vonkajší poistný otvor 204 × 20 mm. Zvod 80 × 70 mm má os 91 mm za vonkajším povrchom 200 mm izolácie. Šesť panelov fotovoltiky je posunutých po sklone o 225 mm v pôdoryse smerom k hrebeňu. Odstup a kotvenie pred montážou premeria dodávateľ.

Pôdorysný priemet strechy je 252,965 m². Z toho priamo k vtokom patrí 238,615 m². Ďalších 14,350 m² sa sústreďuje v úžľabí medzi Z07 a Z10. Vypočítané krajné prietoky týchto dvoch vtokov dávajú celú vodu z úžľabia vždy iba jednému z nich. Pri daždi 14 mm za 5 min príde zo strechy spolu približne 11,81 l/s pred stratami.

Pred výrobou prepočítať kapacitu podľa [ČSN EN 12056-3](https://csnonline.agentura-cas.cz/Detailnormy.aspx?k=61409), najmä bodový prítok v úžľabí, prúdenie cez mriežku, výšku hladiny a odtok pri upchatí. Preveriť vyústenie prepadov mimo otvorov a chodníkov, dilatáciu, lem hydroizolácie, tepelný most, prístup na čistenie, mráz a tesný prestup soklom. Otvory prepadov sú v modeli vyznačené pre kontrolu vzhľadu. Ich hydraulická kapacita ostáva otvorená.

## Od domu k nádržiam

Miestne súradnice X, Y sú v milimetroch v pôdorysnom rámci domu. Uličný ľavý roh fasády je (6 440, 3 000). X rastie doprava a Y do záhrady. Z sa vzťahuje na podlahu ±0,000. Pracovný terén je −55 mm. Pri spádových potrubiach je uvedená spodná hrana modelovej rúry, pri výtlakoch os. Pre vytyčovanie treba geodetické zameranie. Všetky dĺžky v tabuľke sú vodorovné priemety trás. Spoločné úseky sa započítavajú len raz.

| Vetva | Pracovný vonkajší priemer | Dĺžka | Z na začiatku a konci v mm | Spád |
| --- | ---: | ---: | --- | ---: |
| W popri garáži do filtra | 160 mm | 39,089 m | −690 → −1 081 | 1 % |
| E popri bočnej fasáde do filtra | 160 mm | 38,869 m | −690 → −1 079 | 1 % |
| C pri terase do filtra | 160 mm | 10,583 m | −840 → −946 | 1 % |
| Z09 do R3 | 110 mm | 1,910 m | −680 → −699 | 1 % |
| Z07 do C1 a Z08 do C2 | 110 mm | po 0,590 m | −680 → −686 | 1 % |
| F → AN | 200 mm | 0,925 m | −1 230 → −1 260 | 3,24 % |
| AN → RN | 200 mm | 0,725 m | −1 360 → −1 382 | 3 % |
| V od roštu cez V1 do RN | 125 mm | 26,855 m | −820 → −1 357 | 2 % |

Zvod sa pri sokli zalomí von a vedie k spádovej revízii osadenej 1 100 mm pred lícom fasády. Krátky úsek pri základoch je plytký. Treba overiť výšku pásu, hydroizoláciu, krytie, ochranu proti mrazu aj únosnosť poklopov na vjazde. R1 až R7, C1 až C3 a V1 až V3 sprístupňujú vetvy. Zberače od strechy vedú do filtra F so servisným otvorom. Overiť prietok a výškovú stratu konkrétneho filtra, možnosť čistenia a bezpečný obtok.

**Preveriť tri križovania** v pôdoryse navrhovaných sietí. W križuje vodu v (12 861, 1 900) a elektrinu v (4 780, 4 667). V križuje elektrinu v (3 290, 4 355). Chýbajú zamerané výšky sietí. Trasy nie sú napojené do splaškovej vetvy.

## Prečo za bazénom

- **Akumulačná nádrž AN** je pod trávnikom v bode (14 950, 21 000), za terasou pri bazéne. V modeli oddeľuje jej plášť od terasy 1,325 m. Filter má vlastný poklop v (17 150, 21 000). Na trávniku ostáva prístupný aj poklop nádrže. Vonkajší obal Ø 2,55 m, výška 2,00 m, strop −1 010 mm a dno −3 010 mm predstavujú priestorovú rezervu. Pri menovitých 8,5 m³ vychádza medzi odberom a prepadom najviac približne **7,99 m³** pred odpočítaním stien. Výtlak Ø 32 mm vedie k odberu pri skleníku. Systém úžitkovej vody dopracovať podľa [ČSN EN 16941-1](https://csnonlinefirmy.agentura-cas.cz/html_nahledy/75/523428/523428_nahled.htm).
- **Retenčná nádrž RN** má naľavo od AN vymedzený priestor 4,80 × 2,40 × 1,50 m, od (8 150, 19 800) po (12 950, 22 200), 1,50 m od bazénovej šachty. Strop je v −1 230 mm a dno v −2 730 mm. Cieľom je **14 m³ využiteľnej retencie**. Geometrický obal má 17,28 m³. Dodávateľ musí preukázať čistý objem so stenami, prítokmi, voľnou výškou aj zvyškovou hladinou. Vjazd má 4,2 m rošt a samostatnú trasu s predčistením V1 priamo do RN. Preveriť prípustnosť vody z vjazdu, potrebné predčistenie a ochranu AN pred spätným tokom.
- **Dažďový záhon** v bode (5 350, 19 200) pri skleníku ukazuje možné miesto regulovaného výtlaku Ø 50 mm z RN. V modeli je povrchová výsadba. Tvar priehlbiny, prietok, eróznu ochranu a bezpečnostný prepad treba navrhnúť podľa miestneho prieskumu. Záhon nemá v bilancii pripísaný žiadny garantovaný objem.
- **Pozor na vodu a výkop.** [Podklad k základom](../foundation-analysis/inputs/source-register.md) uvádza ustálenú hladinu 1,40 m v sonde približne 278 m od parcely. Hladinu priamo na pozemku treba zmerať. Obe nádrže vyžadujú kontrolu vztlaku aj v prázdnom stave, únosnosti pri tomto krytí, paženia, prístupu na osadenie a vplyvu na bazén, šachtu, základy a susednú parcelu. Typovú samonosnú nádrž zo starého výkresu nemožno automaticky prevziať do hlbšieho uloženia.

## Kontrola retencie pred rozhodnutím

[Technická správa IO 01, 03/2026, s. 4–5](../arch-docs/projektova%20dokumentace/D_Vykresova%20dokumentace/D4_ZTI/IO01%2001%20TZ.pdf) obsahuje 17 dažďov pre Znojmo od 5 min po 72 h. Staré údaje o nádržiach a vsaku sa medzi správou, výpočtom a výkresmi 02, 06 a 07 líšia. Štúdia používa nový pôdorys strechy namiesto pôvodných 246 m². Pre citlivosť pridáva vjazd podľa IO 01 s prepočtom 48 × 0,7 = 33,6 m². V pôvodnej tabuľke je 31,2 m². Skutočnú spádovanú časť vjazdu treba zamerať. Ďalšie spevnené plochy ani bazén nie sú započítané.

| Skúška s prázdnou RN na začiatku | Potrebná retencia | Rozdiel oproti 14 m³ |
| --- | ---: | ---: |
| Len strecha, 35 mm, AN plná, bez odtoku | 8,85 m³ | 5,15 m³ voľných |
| Strecha a vjazd, AN plná, predpokladaný odvod 0,04 l/s, maximum pri 4 h | 12,46 m³ | 1,54 m³ voľných |
| Strecha a vjazd, 71,8 mm za 72 h, AN prázdna, bez odtoku | 12,58 m³ | 1,42 m³ voľných |
| Rovnaký dážď, AN plná, bez odtoku | 20,58 m³ | **chýba 6,58 m³** |

**Na 14 m³ sa nedá spoliehať bez preukázaného odtoku.** Pri 0,04 l/s by trvalo vyčerpanie plnej RN asi 97 h bez ďalšieho dažďa. Predpoklad stálych 0,04 l/s je iba skúška citlivosti. Pri výpadku by muselo byť v AN voľných najmenej 6,58 m³, čo používanie na závlahu nezaručí. Ak odvod nemožno potvrdiť, pri tomto scenári treba počítať minimálne s 20,58 m³ čistého priestoru mimo plnej AN, ešte pred rezervou. Taký objem sa do navrhnutého obalu RN nezmestí. Projektant musí prehodnotiť veľkosť a umiestnenie retencie alebo iný povolený odtok, ochranu pri výpadku, signalizáciu hladiny a núdzovú cestu vody na vlastnom pozemku. Predpísané overenia riešia [TNV 75 9011, čl. 5.1](https://mze.gov.cz/public/portal/file/209372/TNV_75_9011__brezen_2013.pdf#page=10) a [metodika MMR](https://mmr.gov.cz/getattachment/e16069fa-3bf8-4a1d-82af-28a17df865c5/Metodika-vsakovani_srpen2019.pdf.aspx?ext=.pdf&lang=cs-CZ#page=13).

## Model a overenie

Web a Unreal používajú spoločné body v `lib/roof-drainage.ts`, `lib/roof-metalwork.ts`, `lib/rainwater-site.ts` a `lib/rainwater-geometry.ts`. Vstupy výpočtu sú v `lib/roof-catchments.ts` a `lib/rainwater-balance.ts`. Kontrolu spustí `node_modules/.bin/vitest run tests/roof-drainage.test.ts`.

Import je určený pre čistú lokálnu kópiu R26 so zodpovedajúcim zdrojovým projektom. Pred spustením zvoliť nový, nepoužitý výstupný priečinok. Príkazy na Macu vytvoria samostatný balík bez inštalácie.

```sh
export DOM_VISUAL_OUTPUT="output/unreal/dom-dazd-$(date +%Y%m%d-%H%M%S)"
node scripts/unreal/visual-upgrade.mjs prepare
node scripts/unreal/visual-upgrade.mjs import --script scripts/unreal/dom-drainage-import.py
node scripts/unreal/visual-upgrade.mjs package
node scripts/unreal/visual-upgrade.mjs check
node scripts/unreal/dom-boiler-qa.mjs roofEdge roofInlet roofValley roofHip roofCourt roofRain rainTank rainGarden gableWide facade
```
