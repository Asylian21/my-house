# Hlavný návrh C / B / B — záväzné východisko projektu

Potvrdené stavebníkom 13. 9. 2026: hlavný variant je **C · Výklenok, technická miestnosť B, obývacia zóna B**.

Používateľ následne výslovne určil, že **všetky hlavné a predvolené cesty vedú na C/B/B a ostatné varianty sú dostupné len cez archív**. Tento zápis spresňuje staršie poznámky, v ktorých sa A/B voľby ešte prepínali priamo na hlavných stránkach. Hlavný variant sa mení až novým výslovným zadaním používateľa, nie otvorením inej zostavy na porovnanie.

| Pozícia v C / B / B | Význam | Parameter v URL |
| --- | --- | --- |
| C | Dispozícia C · Výklenok | `variant=c` |
| prvé B | Technická miestnosť B | `heating=b` |
| druhé B | Obývacia zóna B | `living=b` |

Používateľské označenie je **HLAVNÝ NÁVRH C / B / B**. V URL sú hodnoty malé písmená; identifikátory obývačky a technickej miestnosti v modeli sú `B`.

Referenčný pôdorys: <http://localhost:5173/koncept-2d?variant=c&heating=b&living=b>.

### Obývačka a záhrada · R34

[Sedačka a stolíky](/3d?variant=c&heating=b&living=b&view=salon) v miestnosti 1.03 používajú [rovnaký model](../lib/salon) na webe aj v Dome pre Mac. Sedačka zostáva na pôvodnom mieste so súvislým ležadlom. Nižší stolík má travertínovú dosku 1 060 × 840 mm vo výške 360 mm. Vedľa neho je dubový stolík s priemerom 540 mm a okrajom vo výške 440 mm. V pôdoryse otvoríte detail kliknutím na sedačku alebo stolík.

V bežnom pohľade na pozemok je súvislý trávnik a drevená terasa bez kruhových poklopov. Rošt pri vjazde zostáva. [Štúdia vody](/3d?variant=c&heating=b&living=b&view=rain-tank) je samostatný návrh na neskoršie rozhodnutie.

### Záhrada a zvuk · Unreal R33

V [Dome pre macOS](dom-macos-app.md) sa terén pri drevenej terase na posledných 60 cm plynulo zdvíha o 46,5 mm. Úzky tmavý lem oddeľuje trávnik od dosiek. Rozmery terasy, poloha bazéna, odvodnenie aj osadenie domu v pôdoryse ostávajú rovnaké. Nová hladina reaguje na ovládanie bazéna. Oba varianty komína majú rovnaké polená a plamene. Predvolený je murovaný komín.

### Skryté odťahy cez povalu · web a Unreal R32

Kuchyňa má vstavaný digestor. V technickej miestnosti zostáva strop voľný. V samostatnom WC a kúpeľni s práčovňou vidno iba dva biele kruhové ventily s presahom 8 mm. Spoločný ventilátor je na povale. V [pôdoryse](http://localhost:5173/podorys?variant=c&heating=b&living=b) zobrazí rozvody voľba **Vrstvy → Odťahy na povale**.

V1 z kuchyne a V2 zo sanitárnych miestností sú oddelené až po výduchy na východnej fasáde. Vzduch sa odvádza von. Rekuperácia zostáva zrušená. Pred realizáciou preveriť najmä šikmý prestup nosnou stenou, drevenú konštrukciu stropu, izoláciu, kondenzát, hluk ventilátora nad pracovňou a súbeh s kúrením. [Trasy, výšky a otvorené otázky](kitchen-island.md#odťahy-v1-a-v2).

### Kuchyňa 1.03 a WC 1.06 · web a Unreal R30

V [stĺpe pri chladničke](kitchen-island.md#rúra-a-vstavaná-mikrovlnka) zostali pod rúrou dve zásuvky. Rúra je o 220 mm nižšie. Od podlahy zaberá pás 630–1 225 mm a mikrovlnka nad ňou 1 235–1 617 mm. V pôdoryse otvorí symbol spotrebiča čelný pohľad s výškami. [Rozmery stĺpa](../lib/kitchen-appliance-stack.json) používa aj import do Unrealu.

V [samostatnom WC za kuchyňou](../lib/guest-wc.json) sa os misy posunula o 200 mm k chodbe. Od steny chodby aj od hrany dosky je teraz vzdialená 750 mm. Pred misou ostáva voľných 1 500 × 1 280 mm. Miestnosť má pôvodných 1 969 × 1 800 mm.

Kamenná doska široká 1 800 mm a hlboká 469 mm siaha od steny po stenu. Horná plocha je vo výške 850 mm. Pod doskou sú tri závesné dubové moduly so šiestimi výsuvmi a priestorom na odpad. Pod nimi ostáva 270 mm na upratovanie. Zapustené umývadlo má 650 × 335 mm, podsvietené zrkadlo 1 440 × 1 100 mm.

### Výkon · Unreal R29

R29 mení len vykresľovanie. Mapa, geometria, dispozícia, materiály aj osadenie C/B/B s odstupmi 3 000 mm sú zhodné s R28. [Merania a otvorené body](dom-overenie.md#nainštalovaný-dom-r29-z-22-decembra-2026).

### Čítanie+ v obývačke 1.03 · Unreal R28

V [Dome pre macOS](dom-macos-app.md) je predvolenou súčasťou C/B/B [návrh č. 12 **Čítanie + lamely**](http://localhost:5173/archiv/3d/obyvacka?variant=c&heating=b&living=b&navrh=citanie-lamely). Zmena platí len pre Unreal. Verejný pôdorys a webová galéria zostávajú bez zmeny.

Pod pevným oknom O8 siaha od komína po knižnicu murovaná lavica široká **1 850 mm**. Horná plocha kamennej dosky je 390 mm nad podlahou. Pri komíne ostáva 910 mm voľnej dosky. Na strane knižnice je ľanový sedák 932 × 570 mm s hrúbkou 60 mm. Výška sedu je **450 mm**.

Pri pravom ostení nahrádza tri dvierka TV zostavy knižnica so šiestimi osvetlenými priehradkami. Nad knižnicou a televízorom sleduje 79 dubových lamiel oba sklony stropu. Trojuholníkový svetlík O11 zostáva celý voľný. Poloha kachlí, oba varianty komína K1 aj odvodnenie strechy z R27 sa nemenia.

### Strecha a dažďová voda · R27

Hlavný návrh C/B/B má od 21. 12. 2026 zapustené žľaby na všetkých štyroch odkvapových hranách. Cez oba štíty pokračuje falcovaný lem. Desať skrytých zvodov Z01 až Z10 vedie cez tri zberače a filter k akumulačnej nádrži pod trávnikom za bazénom. Vjazd má vlastnú vetvu s predčistením do samostatnej retencie. Osadenie domu a sklon strechy ostávajú podľa R26.

[Strecha](/podorys?variant=c&heating=b&living=b&view=roof) a [Dažďová voda](/podorys?variant=c&heating=b&living=b&view=rain) sú vrstvy hlavného pôdorysu. V [3D pohľade pod povrch](/3d?variant=c&heating=b&living=b&view=rain-tank) sa dajú porovnať podzemné trasy s domom, bazénom a záhradou. Na koordináciu odvodnenia majú tieto vrstvy prednosť pred starším zakreslením v IO 01.

**Rozhodnutie o vzhľade a polohe je schválené.** Objem AN 8,5 m³ je menovitý. Cieľ RN 14 m³ závisí od preukázaného odtoku. Pri plnej AN a modelovom daždi 71,8 mm za 72 hodín bez odtoku vychádza vrátane vjazdu potreba 20,58 m³. Pred realizáciou overiť miestny vsak, hladinu vody, bezpečný prepad, vzájomné odstupy sietí a hydrauliku žľabov.

### Obývačka 1.03 · R26

Od 21. 12. 2026 je hlavným riešením **murovaný komín K1 s kachľami Austroflamm Kylie Xtra 2.0**. Rovnakú zostavu otvára [pôdorys](http://localhost:5173/podorys?variant=c&heating=b&living=b&room=1.03), [3D pohľad pri okne](http://localhost:5173/3d?variant=c&heating=b&living=b&view=kylie), [manuál](http://localhost:5173/docs/manual?variant=c&heating=b&living=b) aj Dom pre macOS. Kachle stoja v severozápadnom kúte pri pevnom presklení. Liatinové dvierka smerujú pod uhlom 45° k sedačke. Antracitový plášť so skosenými bokmi má pri podlahe drevený sokel, rukoväť je vpravo a regulátor pod sklom.

**Zarovnanie pri okne.** Obostavba komína vľavo aj vysoká skrinka TV zostavy vpravo dosadajú na ostenia pevného okna O8. Obe čelá sú na Y **18 598 mm**, teda 437 mm od zadnej steny. Ľavé ostenie sa posunulo o 150 mm doprava. Okno O8 aj trojuholníkový svetlík O11 nad ním teraz zaberajú X 22 190–24 040 mm a majú šírku **1 850 mm**.

**Svetlík O11.** Šikmý rám je rovnobežný s podhľadom obývačky. Oba majú sklon **35,02°**, takže pás omietky nad svetlíkom má rovnakú šírku po celej dĺžke. Spodná hrana zostáva 3 050 mm nad podlahou, vrchol je vo výške približne 4 346 mm. V R26 sa zmenil len sklon hornej hrany svetlíka. Oknu O8, obostavbe komína a TV zostave zostali rozmery z R25. [Pohľad z obývačky a z terasy je na výkrese PO-07.](construction-drawings.md)

Podľa [technického listu PLEWA M.KE 16](https://www.plewa.de/wp-content/uploads/2023/04/Produktdatenblatt_M.KE_2023-Web.pdf) má systémové teleso 400 × 400 mm a prieduch 160 × 160 mm. Biela obostavba presahuje teleso o 247 mm smerom k oknu a o 37 mm smerom do izby. Hotový rozmer je **647 × 437 mm**. Čelo pri podlahe zostáva hladké, bez vystupujúcej soklovej lišty. Prestup strechou aj čistiace dvierka zostávajú v osi prieduchu.

**TV zostava a jedáleň.** Skrinka pri okne sa rozšírila o 100 mm na 701 mm. Celá zostava má 3 501 × 437 mm. Stredné pole pre 98″ TV zostalo na X 24 741–27 041 mm. Kachle, jedálenský stôl aj všetkých šesť stoličiek sa posunuli o 37 mm smerom ku kuchyni, takže odstup stola od kachlí zostáva rovnaký. Zarovnanie oboch strán okna je na [výkrese RE-02](construction-drawings.md).

| Prvok | Poloha a rozmery v [modeli](../lib/kylie-masonry.ts) |
| --- | --- |
| Kachle | [Austroflamm 077101](https://www.austroflamm.com/products/Kylie-Xtra-2.0-IT/technical-data/Kylie-Xtra-2.0-Productdatasheet-077101-en.pdf), šírka 604 mm, hĺbka 406 mm, výška 1 401 mm, 276 kg a 7,4 kW. |
| Horné hrdlo a dymovod | Os X 21 853 mm, Y 18 298 mm, 126 mm od chrbta kachlí. Dymovod Ø130 mm vedie oblúkom do čela stĺpa približne vo výške 1 740 mm. |
| Murovaný komín K1 | Os X 21 743 mm, Y 18 835 mm. Pôdorys telesa je X 21 543–21 943 mm, Y 18 635–19 035 mm. Nad strechou zostáva štvorcový plášť široký 400 mm. |
| Prístup k čisteniu | Dvierka na terase pri pevnom presklení, stred približne 670 mm nad vzťažnou rovinou podlahy. V Dome sa otvárajú klávesom **E**. |

**Podmienky realizácie.** Od rámu ohniska k rohu stola aj k najbližšej zasunutej stoličke je v modeli približne 820 mm. [Výrobca kachlí](https://www.austroflamm.com/products/Kylie-Xtra/technical-data/Kylie-Xtra-Productdatasheet-077101-en.pdf#page=2) uvádza vpredu pri horľavom zariadení 800 mm. Pri vysunutí stoličky môže rezerva zaniknúť. Projektant a kominár musia preveriť odstupy vrátane presklenia, ochranu podlahy, zaťaženie, skladbu a dilatáciu doplnenej obostavby pri okne, dimenzovanie spalinovej cesty, prestup strechou, prívod vzduchu pri chode digestora a prístup cez obvodovú stenu k prieduchu. Dvierka v modeli označujú miesto čistenia. Stavebný detail zostáva na dopracovanie.

#### Porovnanie komínov K1

**Americký** zostáva druhou možnosťou v [archívnej štúdii](http://localhost:5173/archiv/3d?variant=c&heating=b&living=b&view=komin) a pri kachliach v [Dome](dom-prechadzka.md). Po prepnutí klávesom **K** sa kachle s podložkou posunú o 322 mm späť ku štítovej stene. Z hrdla Ø130 mm na X 21 853 mm, Y 18 620 mm vedie súosový prechod do zvislej rúry Ø150 mm. Murované teleso aj dvierka na terase sa skryjú. Nový bežný štart obnoví murovanú zostavu. Výber nemení komín K2 v technickej miestnosti. Archívna obývačka A si ponecháva valcové kachle.

### Technická miestnosť 1.07 a bočný dvor

Od 20. 12. 2026 platí pre [technickú miestnosť 1.07](http://localhost:5173/podorys?variant=c&heating=b&living=b&room=1.07) **R21 · Čelom k bojleru**. Priečky zostali podľa R19 a bočný vstup podľa R20. V porovnaní s R18 je priečka pri WC a práčovni o 220 mm bližšie ku kotlu, priečka pri sprche o 260 mm bližšie ku kuchyni. Hrúbky 139 a 140 mm sa zachovali. Technická miestnosť má 2 619 × 2 711 mm (7,10 m²), WC 1 969 × 1 800 mm (3,54 m²) a kúpeľňa v tvare L 8,02 m². V kúpeľni má zostava s umývadlom šírku 1 283 mm a veža s práčkou a sušičkou 686 mm.

**Rozmiestnenie v R21** vychádza zo [spoločných rozmerov pre web a Dom](../lib/technical-equipment.json). V pôdoryse rastie X smerom k východnej fasáde a Y smerom k obývačke.

- **Kotol DEFRO Firewood Duo Plus 15 kW** stojí v kúte pri sprche a východnej fasáde. Po otočení o 90° smeruje čelom a horákom na západ k bojleru. Teleso zaberá X 26 694–27 350 mm a Y 8 227–8 715 mm.
- **Zásobník peliet** je po zmene strany podávača medzi kotlom a vonkajšími dverami. Zaberá X 26 806–27 420 mm a Y 8 801–9 415 mm. Jeho hrana končí 85 mm pred južným ostením EAST-03.
- **Akumulačná nádrž DEFRO DBO-S 800 l** stojí v severozápadnom kúte pri kuchyni. Stred je na X 25 560 mm a Y 10 135 mm. Od plášťa Ø958 mm po hotovú západnú stenu zostáva 180 mm, po stenu kuchyne 88 mm. Vývody smerujú šikmo k bojleru pod uhlom 240° od kladnej osi X.
- **Závesný bojler [Dražice OKH 125 NTR/DV](https://www.dzd.cz/ohrivace-a-zasobniky-teple-vody/neprimotopne/neprimotopny-zasobnik-okh-ntr-dv), 115 l** sa posunul po západnej priečke o 1 029 mm k sprche, oproti kotlu na os Y 8 471 mm. Obálka 520 × 540 × 1 050 mm siaha od X 24 901 po 25 441 mm. Spodná hrana je 1 200 mm nad podlahou, pod prípojkami sa počíta so servisným priestorom 600 mm. Kotvenie a prípojky treba zosúladiť so 139 mm priečkou pri práčovni.

**Komín K2** sa po východnej fasáde posunul o 370 mm k dverám na X 28 315 mm a Y 8 471 mm. Z hrdla na zadnej strane kotla smeruje dymovod Ø159 mm priamo cez stenu do vonkajšieho komína. Os je vo výške 1 014 mm nad podlahou vrátane 50 mm podstavca. Od konca hrdla po os komína je 826 mm. Medzi hrdlom a obkladom ostáva len 11 mm.

Podlaha pod bojlerom zostáva voľná. V hlavnom návrhu nie je rekuperácia ani malý regál. Vetranie domu, najmä pracovne s pevným oknom, zostáva otvorené. Digestor má samostatný výduch. [Staršia štúdia R18](http://localhost:5173/archiv/podorys/technicka) zachováva vtedajšiu zostavu vrátane rekuperácie.

Vonkajšie dvere **EAST-03** sa oproti R18 posunuli o 200 mm k obývačke, spolu o 500 mm oproti R6. Otvor 900 × 2 250 mm je na Y 9 500–10 400 mm. Krídlo sa od R20 otvára von k obývačke. Pánty sú na severnom ostení, kľučka je bližšie ku komínu. Pri kuchyni zostáva 312 mm muriva.

Obe vonkajšie jednotky sú na východnej fasáde. Jednotka obývačky zostáva na konzolách, os sa posunula o 360 mm na Y 11 250 mm. Od dverí ju delí 406 mm, od kuchynského otvoru 106 mm. Jednotka pracovne stojí na dvoch nízkych pätkách na osi vnútornej jednotky Y 5 712 mm. Pred realizáciou overiť preklad, montážne a servisné odstupy, prúdenie vzduchu, uloženie pätiek a odvod kondenzátu.

**Bočný vstup a drevník od R20**

Stred otvoru EAST-03, stred bránky aj znížený obrubník sú na osi **Y 9 950 mm**. [Chodník na parcele](http://localhost:5173/podorys?variant=c&heating=b&living=b&site=1&view=side-entry) má po celej dĺžke šírku 1 600 mm. Bránka medzi stĺpikmi má 1 200 mm. Otvára sa do dvora k obývačke, pánty sú na rovnakom konci ako na dverách. [Pohľad v 3D](http://localhost:5173/3d?variant=c&heating=b&living=b&view=side-entry) sa dá otvoriť aj cez ponuku **Bočný vstup**. Poloha domu aj línia plota sa zachovali.

Od 20. 12. 2026 tvorí pravé čelné pole medzi pracovňou a bočným plotom plný antracitový plot vysoký 1 600 mm. Ľavé pole ostáva lamelové. [Drevník do L](http://localhost:5173/3d?variant=c&heating=b&living=b&view=firewood) sleduje osi domu a má falcovanú pultovú strechu bez stredového hrebeňa. Na každom ramene krytina klesá od otvorenej strany o **75 mm k príslušnému plotu**. Na dlhom ramene je to 75 mm na hĺbke 970 mm, na krátkom 75 mm na hĺbke 485 mm. V rohu sa obe roviny spájajú po uhlopriečke od vysokého vnútorného po nízky vonkajší roh. Dlhé rameno má **6 070 × 970 mm** so šiestimi poľami na dva rady polien. Pri čelnom plote pokračujú dve jednoradové polia s rozmermi spolu **1 450 × 485 mm**. Krytina končí na X 28 490 mm, presne na hrane 450 mm širokého štrkového pásu pri fasáde.

Strecha drevníka a dlažba pod ním končia na Y 9 150 mm, presne na južnom okraji chodníka a približne 80 mm pred stĺpikom. Opačný okraj chodníka je na Y 10 750 mm. V modeli sa dvere aj bránka môžu otvoriť súčasne. Pri 385 skúšaných polohách bránky po otvorenie na 96° ostáva medzi jej krídlom vrátane kovania a drevníkom vyše 190 mm. Presné vytýčenie, požiarne odstupy, odvodnenie a kotvenie treba posúdiť pred realizáciou. Napojenie a úpravu obrubníka treba koordinovať so správcom.

Pod oboma ramenami aj okolo kláta je svetlosivá veľkoformátová betónová dlažba. Kladie sa v rastri 3 × 7 s úzkymi 4 mm škárami, pri chodníku sa výškovo napája na jeho sklon. [Spoločné rozmery pre web a Dom](../lib/side-access.json) určujú stred kláta na X 29 200, Y 4 460 mm a priemer aj výšku 520 mm. Medzi kôrou a dlhým ramenom ostáva 480 mm, po krátke rameno 635 mm. Po fasádu je to 900 mm a k najbližšiemu rohu jednotky pracovne približne 754 mm. Vzdialenosti sa merajú v pôdoryse od okraja kláta. Sekera je pevnou súčasťou modelu. Priestor na švih sa neposudzoval.

Od vonkajších dverí po odbočenie ku kuchyni vedie v modeli priamy pás široký 600 mm so stredom na Y 9 902 mm. Jeho južný okraj je 187 mm od zásobníka peliet. Priama trasa ďalej k západnej stene by narazila na akumulačnú nádrž. Overenie pohybu postavy cez dvere a bránku sa týka iba modelu.

**Priestorová štúdia s nedostatočnými odstupmi kotla.** [Návod DEFRO, obr. 7 na strane 16](https://e-kominki24h.pl/templates/images/files/1652/1755679863-instrukcja-obslugi-firewood-duo-plus-wyd-ii-pazdziernik-2024-razem-z-gwarancja.pdf#page=16) uvádza minimálne 500 mm po bokoch aj vzadu a 2 000 mm vpredu. Za telesom je 150 mm k fasáde, na boku 216 mm k priečke sprchy. Od čela po protiľahlú stenu je 1 793 mm, po priemet bojlera 1 253 mm. Medzi priemetmi horáka a bojlera ostáva 824 mm. Pod bojlerom je podlaha voľná, predpísaná hĺbka pred čelom kotla však chýba aj po samotnú stenu.

Pred realizáciou treba prepracovať odstupy, overiť stranu podávača u dodávateľa a vyriešiť servis, pripojenie, prívod vzduchu aj protipožiarny detail prestupu. Nádrž bez izolácie má Ø745 mm, pri otvorenom krídle má model čistý priechod 648 mm. Dopravu aj budúcu výmenu treba vyriešiť osobitne.

Parameter `heating=b` aj označenie C/B/B sú zachované. Pôdorys, webové 3D, manuál a exporty používajú `heatingModelFor('B', false)`. [Archívna technická B](http://localhost:5173/archiv/podorys?variant=c&heating=b&living=b&room=1.07) a voľba **Pôvodné** v Dome obnovujú kúrenie pred prvým otočením kotla, regál a pôvodný dymovod. Priečka aj bočné dvere sú v oboch rozloženiach na novom mieste. Pôvodný regál pri kuchyni má preto šírku 250 mm a zostáva 42 mm za hranou nového otvoru. Voľba **Predtým** v samostatnej štúdii ukazuje medzistav z 18. decembra s nádržou pri kuchyni, starým otvorom a ešte užšou miestnosťou.

Konštrukčné zadanie doplnené 14. 9. 2026: povala bude slúžiť iba na odkladanie vecí, mimo otvorenej katedrály obývačky 1.03. Nosné stropy budú drevené, bez betónovej stropnej dosky a betónovej nadbetonávky. Monolitické základy a prízemná doska zostávajú predmetom predchádzajúceho zadania. Používateľ žiada aspoň jeden schod pri vstupe; výšku hotovej podlahy má určiť nový návrh podľa zameraných základov a terénu. Uličný referenčný bod R0 je oznámených 184,200 m, nejde automaticky o hotovú podlahu. Podrobnosti a stav návrhu sú vo [výkresovej dokumentácii](construction-drawings.md); tieto požiadavky sa nesmú zameniť s už overenými realizačnými prierezmi a výškami.

Následné spresnenie základov: podľa stavebníka je doska vyliata **aj s lodžiou a krytou terasou**. Priestorový pohľad preto zahŕňa celý L-obrys vrátane oboch plôch; hranica uzavretého interiéru ho nesmie skrátiť. Zobrazenie má ulicu dole, garáž vľavo a dlhé krídlo vpravo. Oznámený rozsah nenahrádza zameranie skutočných líc, hrúbky alebo výstuže. Nové vnútorné trasy R4–R6 a ich stav opisuje [priestorový podklad základov](construction-foundation-axon.md).

Spresnenie kuchyne 14. 9. 2026: [samostatný ostrovček](kitchen-island.md) s hotovou doskou 2 640 × 920 mm končí pravou hranou presne na úrovni pracovnej dosky linky oproti. Pravá linka pri stene zostáva v pôvodnej plnej dĺžke až po zadnú hranu ostrovčeka smerom k obývačke; medzi nimi je priechod 900 mm. Odstup 800 mm od sedačky B zostáva. Nadväzujúci architektonický návrh presúva drez s umývačkou na ostrovček a indukciu s integrovaným odsávačom do niky pri stene. Rúra so zasúvacími dvierkami je vo vysokej skrini vedľa chladničky; ostrovček má uzavreté plytké úložisko zo strany obývačky. Najnovšie spresnenie presúva umývačku do krajného východného modulu ostrovčeka smerom k malému oknu, s jednou zásuvkovou skrinkou medzi umývačkou a drezom. Čierne pracovné dosky a dubové čelá všetkých skriniek vracajú pôvodný materiálový charakter. Materiály a svetlo opisuje rovnaký detail kuchyne.

Kuchyňa 18. 10. 2026: zdedená medzera **97 mm** pri stene WC a technickej miestnosti je odstránená posunom celej zadnej zostavy k lícu **Y 11 012 mm**. Hĺbka zostavy zostáva, ostrovček sa nehýbe; pracovná ulička medzi doskami má **1 247 mm**, bočný priechod **900 mm**. Rovnaká oprava platí pre všetky archívne kombinácie C a webový aj Unreal model.

Kuchyňa 22. 9. 2026, revízia po vizuálnom pripomienkovaní: dubová nadstavba široká **3 210 mm** vo výške **2 258–2 700 mm** končí zarovno s varnou nikou pred dverami. Predchádzajúce premostenie nad dverami a vysoké ľavé zakončenie boli na požiadavku stavebníka odstránené. Pri okne zostáva nízka bočná linka a nad ňou súvislá svetlá stena. Digestor má viditeľnú 80 mm kazetu, filtre a grafitové čelo so spodnou hranou vo výške 1 520 mm.

**R32 · Kuchyňa a technická miestnosť.** Na kuchynskej strane zostáva v osi dverí Daikin Stylish FTXA50CW. [Digestor V1](http://localhost:5173/3d?variant=c&heating=b&living=b&view=kitchen-exhaust) vedie priamo zo skrinky cez stenu na povalu. [Strop technickej miestnosti](http://localhost:5173/3d?variant=c&heating=b&living=b&view=utility-ceiling) zostáva bez viditeľného rozvodu. [Kúpeľňa](http://localhost:5173/3d?variant=c&heating=b&living=b&view=bath-exhaust) a [WC](http://localhost:5173/3d?variant=c&heating=b&living=b&view=wc-exhaust) majú každý vlastný ventil V2. Archívne zostavy A a B zachovávajú recirkuláciu.

Všetky ďalšie úpravy a opravy vychádzajú z C/B/B. Výber musí prechádzať z pôdorysu do 3D aj dokumentácie. Predvolené hodnoty historických geometrických generátorov sa nemenia; hlavné vstupné stránky používajú `ACTIVE_DESIGN`.

## Hlavné vstupy a archív

| Cesta | Záväzné správanie |
| --- | --- |
| `/` | Prehľad hlavného návrhu; hlavné odkazy vedú na C/B/B. |
| `/docs` | Knižnica novej dokumentácie C/B/B: zložky, vyhľadávanie, náhľady a sťahovanie výkresov a správ; zachováva stav koordinácie a archívu. |
| `/podorys`, `/koncept-2d` | Pôdorys C/B/B bez prepínačov alternatív. `site=1` zobrazí parcelu, `view=manual` manuál. |
| `/3d`, `/navrh-3d` | 3D hlavného návrhu C/B/B. |
| `/docs/manual` | Manuál a tlač hlavného návrhu C/B/B. |
| `/docs/model` | Technické podklady a model s výberom C/B/B. |
| `/archiv` | Vstup k alternatívam, dispozičným štúdiám a historickým snímkam. |
| `/archiv/podorys` | Alternatívne zostavy C s prepínačmi A/B; `mode=study` sprístupní zachované dispozičné štúdie. |
| [Nádrž vedľa kotla](http://localhost:5173/archiv/podorys/technicka) | Porovnanie historickej zostavy R18 **V rade +15 cm** s predchádzajúcim stavom a ďalšími možnosťami. [Pohľad pri kuchyni](http://localhost:5173/archiv/podorys/technicka?view=3d&camera=service) ukazuje rekuperáciu, malý regál a bojler. Voľby v štúdii nemenia hlavný návrh. |
| `/archiv/podorys?...&view=manual` | Manuál konkrétnej archívnej zostavy; zachová jej `heating` a `living`. |
| `/archiv/3d` | 3D konkrétnej archívnej zostavy C; zachová jej `heating` a `living`. |
| `/v1`, `/v2`, `/archiv/model` | Zachované historické vstupy, dostupné z archívu. |
| `/koncept-2d-2` | Starý odkaz na experiment E presmeruje do `/archiv/podorys?variant=e&mode=study`. |

Hlavná navigácia **vždy vracia C/B/B**, aj keď je práve otvorená archívna zostava C/A/B. Iba odkazy na ďalšie zobrazenia danej archívnej zostavy zachovávajú C/A/B. Na mobile sú archívny manuál a 3D dostupné v menu „Zobrazenia archívnej zostavy“.

Príklady, ktoré sa pri ďalšej práci nesmú zameniť:

- `/podorys?variant=c&heating=a&living=b` je starý hlavný odkaz: presmeruje na C/B/B.
- `/archiv/podorys?variant=c&heating=a&living=b` je zámerne zvolená archívna zostava C/A/B: zostane C/A/B.
- Hlavný odkaz „3D dom“ z archívu otvorí `/3d?variant=c&heating=b&living=b`. Odkaz „3D archívnej zostavy“ otvorí `/archiv/3d?variant=c&heating=a&living=b`.

## Implementačné oporné body

- [lib/twin-design-selection.ts](../lib/twin-design-selection.ts): `ACTIVE_DESIGN` je B/B, `PREVIEW_DESIGN` je jeho alias. `designHref(path)` aj `designHref(path, design)` vytvárajú hlavný odkaz C/B/B. Alternatívu prenáša iba `designHref(path, design, true)` do archívu.
- [app/active-design-route.ts](../app/active-design-route.ts): `requireActiveDesign()` opravuje historické, neplatné alebo duplicitné variantové parametre hlavných stránok a odstraňuje `mode=study`; zachová ostatné parametre, napríklad `site=1` a `view=manual`.
- [app/project-nav.tsx](../app/project-nav.tsx): hlavné odkazy sa neodvodzujú od práve prezeranej archívnej zostavy.
- [app/koncept-2d/studio.tsx](../app/koncept-2d/studio.tsx) a [documentation-studio.tsx](../app/koncept-2d/documentation-studio.tsx): alternatívy a prepínače povolí iba explicitný režim `archive`; hlavný pohľad zostáva C/B/B.
- `ARCHIVE_DESIGN` a historické normalizátory či geometrické generátory môžu mať predvolenú zostavu A/A. To nemení hlavný návrh a nie je dôvod na návrat hlavných vstupov k A/A.

Po zmene navigácie overiť hlavné vstupy bez parametrov, starý hlavný odkaz s A, alternatívu otvorenú cez archív, jej prechod medzi plánom/manuálom/3D a návrat hlavnou navigáciou na C/B/B. Existujúce kontroly sú v [tests/twin-design-preview.test.ts](../tests/twin-design-preview.test.ts) a [tests/rendered-html.test.mjs](../tests/rendered-html.test.mjs). Stav predchádzajúcich overení je v [zázname navigácie](project-navigation-verification.md); lokálne overenie nie je potvrdením publikovania.

## Zachované geometrické rozhodnutia

**Priečka garáž / spálňa a šatník, 16. 9. 2026:** označený vnútorný úsek je bežná murovaná **SP14, 140 mm**, X 11 003–11 143 mm a Y 5 744–8 749 mm. Líce pri izbách zostáva; garáž získava 161 mm a po zarovnaní zuba pri regáli má 25,151355 m². Regál je skrátený na 1 839 × 500 mm, kosačka posunutá o 161 mm k stene s medzerou 20 mm. Vonkajšie pokračovanie pri lodžii, zateplenie a os B/R6 zostávajú. [Rozsah revízie a dokumentácia](construction-garage-partition.md).

**HS portál GARDEN-02 / D5**, označený stavebníkom na obrázku ako „Terasové presklenie 2500“, má od 15. 9. 2026 šírku **2 200 mm** pri zachovaní výšky **2 400 mm** a parapetu **0 mm**. Ide o otvor zo spálne **1.10** do dvora. Os **X 13 090 mm** zostáva; ostenia sú **X 11 990–14 190 mm**, po 150 mm muriva navyše na oboch stranách. Rám, posuvné krídlo, otvor v murive a izolácii, fasádny obklad, pôdorys a výkresy používajú tieto rozmery. [Revízia a rozsah dokumentácie](construction-openings.md). Samostatný portál obývačky WING-WEST-01 zostáva 2 250 × 2 400 mm.

Veľké čelné okno pracovne **FRONT-07** je podľa zadania z 13. 9. 2026 posunuté o **150 mm doprava (na východ), od stola ku skrini**. Otvor je X **24 442–26 442 mm**; rozmery **2 000 × 1 600 mm**, parapet 900 mm a pevné zasklenie s rámom 35 mm zostávajú. Polohu určuje `ACTIVE_WINDOW_POSITIONS` v `lib/twin-active-house.ts`.

Od **R14** je v hlavnom návrhu FRONT-07 (O4) jediným oknom pracovne 1.04. Na východnej fasáde je namiesto EAST-01 (O5) súvislá stena. Pod klimatizáciou je svetlosivý ušiak s podnožkou, pootočený o 12° smerom k uličnému oknu. V R15 sa dá v [pracovni](http://localhost:5173/3d?variant=c&heating=b&living=b&room=1.04) sadnúť do kresla s nohami na podnožke. [Návrh pracovne](office-desk.md) vyžaduje dopracovať prívod čerstvého vzduchu a jeho odvod aj pri zatvorených dverách. Klimatizáciu a polohu bývalého okna preberáme z `lib/office-comfort.json`, rozmery a polohu novej zostavy z `lib/reading-corner.json`. Archívne štúdie zachovávajú bočné okno.

**Sprcha 1.05 od R19.** Vývody a termostatická batéria sú na kúpeľňovej strane priečky `IW-BATH-105-SOUTH-E` pri technickej miestnosti. Kúpeľňové líce je na Y 7 861 mm, povrch obkladu na Y 7 851 mm. Stred hlavice je na X 27 020 mm a Y 7 484 mm. Sprchová plocha má 1 250 × 1 160 mm, zástena 500 mm a voľný vstup 660 mm. Žľab je vycentrovaný a okno ostáva na pôvodnom mieste. Zostavu definuje `lib/shower-column.json`. Projektant dopracuje trasu skrytých prívodov, kotvenie a hydroizoláciu.

Dodatočná pravá priečka pri kuchynskej linke a dverách technickej miestnosti bola 13. 9. 2026 na výslovnú žiadosť stavebníka zrušená kvôli vzhľadu interiéru. Pravý koniec linky zostáva otvorený. Následnými zadaniami stavebníka z 13.–14. 9. 2026 sa dvere do technickej miestnosti posúvajú o **200 mm doprava (na východ)**, teda pôvodných 150 mm a ďalších 50 mm, otvor je X **26 081–26 881 mm** pri zachovaní šírky 800 mm a krídla 700 mm. Zadná linka sa na pravom konci predlžuje o **200 mm** na X **26 001 mm** vrátane spodných a horných skriniek, pracovnej dosky, obkladu a osvetlenia. Medzera korpusu pred otvorom zostáva 80 mm; táto stavebná úprava nemení obrys ostrovčeka. Následné rozmiestnenie drezu, varenia a rúry je nahradené aktuálnym návrhom v detaile kuchyne. Ľavá priečka pri chodbe zostáva. Pravú priečku znovu nepridávať bez nového zadania.

**AK-01 a AK-02, revízia 16. 9. 2026:** stena spálňa / chlapčenská izba a stena kúpeľňa / dievčenská izba používajú **SM30: jednu vrstvu klasickej obvodovej keramickej tehly 300 mm**, bez vaty, dutiny a akustickej predsteny. **Dôvod odhlučnenia zostáva.** Líca X 14 943–15 243 mm, dĺžka oboch úsekov 3 048 mm a chodba 1 099 mm sa nemenia; bežné omietky a kúpeľňové povrchy sú navyše. [Aktuálna skladba a poznámky](acoustic-walls.md).

Predchádzajúca SA30 100 + 100 + 100 mm, päťvrstvový detail s omietkami a výpočet približne 58 dB sú [archívnou štúdiou](sa30-acoustic-wall-study.md). Na SM30 sa neprenášajú. Konkrétny výrobok obvodovej tehly, jeho hmotnosť a nepriezvučnosť zatiaľ nie sú určené. Rola `PARTITION` zostáva do statického posúdenia; 300 mm tehla sama nepotvrdzuje nosnú funkciu.

Kandidátna podporná trasa **R7** zostáva pod vlastnou hmotnosťou oboch stien. Starý prepočet dvoch 100 mm plášťov neplatí; nový prepočet čaká na výber výrobku. [Geometria, podklady a hranice návrhu R7](construction-foundation-axon.md).

**Aktívne riešenie AK-03 (pracovňa / kúpeľňa so sprchou) je H200, revízia 16. 9. 2026:** na žiadosť stavebníka zostáva iba jedna Silentboard 12,5 mm. Od kúpeľne: 15 mm VC omietka + 100 mm LeierPLAN 10 N+F, Devecser + 15 mm VC omietka + 45 mm dutina W623 na pružných Direktschwingabhänger s vatou 40 mm + 12,5 mm Silentboard. Základ má **187,5 mm**, H200 zostáva identifikátorom. Hydroizolácia, lepidlo, obklad a finálna stierka sú navyše.

Požiadavka je **Rw ≥ 51 dB**, nový predbežný model dáva **Rw ≈ 55,77 dB ≈ 56 dB**, o 2,15 dB menej než starší odhad s dvoma doskami. Nejde o meranie presnej zostavy ani hotového domu. [Aktuálny výpočet a predpoklady](office-acoustic-wall-scientific-rationale.md). Systém jednej dosky, stabilitu muriva, kotvy a napojenia treba technicky potvrdiť.

**Zarovnanie podľa výslovnej voľby stavebníka:** kúpeľňové líce H200 aj líce priečky do chodby je **Y 6 552 mm**. Líce pracovne je **Y 6 364,5 mm**; na tejto strane ostáva rozdiel hrúbok 47,5 mm voči 140 mm priečke. Dvere pracovne zostávajú Y 5 421–6 322 mm, rezerva k stene je **42,5 mm**. Dvere kúpeľne zostávajú Y 6 701,5–7 501,5 mm a na osi Y 7 101,5 mm; rezerva je **149,5 mm**. Obložku pracovne treba zosúladiť s 42,5 mm. Sprcha a okná zostávajú na mieste; tabuľa a radiátor sledujú nové líca. Pracovňa má 12,1352895 m². Kúpeľňa mala po tomto kroku 7,214871 m², od R19 má 8,021981 m². [Skladba a D1](office-acoustic-wall-thinner-options.md).

Predchádzajúca **SA25-AKU 274 mm** (12 mm omietka + 250 mm Leiertherm 25/30 AKU Mátraderecske + 12 mm omietka) je uchovaná iba ako [historická záloha](office-acoustic-wall-study.md). Jej pracovňové líce Y 6 328 mm, posun vstupu 100 mm a výrobcom doložených Rw 56 dB patria tejto zálohe; nepoužívajú sa pre aktuálne H200.

Ostatné varianty sa nemažú. Sú dostupné cez `/archiv`; snímky `/v1` a `/v2` zostávajú zachované. Dispozičné štúdie a staršie kombinácie A/B sú historické pracovné alternatívy, nie hlavný návrh.

Hlavné cesty `/koncept-2d`, `/podorys`, `/3d`, `/navrh-3d` a `/docs/manual` sú pevne nastavené na C/B/B. Staré alebo neplatné parametre sa upravia na hlavný návrh, pričom pohľad na parcelu a manuál zostávajú zachované. Hlavná navigácia vždy vedie na C/B/B aj pri prezeraní archívu. Voľby dispozície A/B sú dostupné iba v `/archiv/podorys`. Archívna zostava si zachová výber v manuáli a v `/archiv/3d`. Komíny K1 sa na webe prepínajú výlučne v archívnej štúdii `/archiv/3d?variant=c&heating=b&living=b&view=komin`.

Sekcie: `/` prehľad projektu, `/docs` dokumentácia, `/3d` dom v 3D, `/podorys` samostatný interiérový plán. Pôvodné adresy zostávajú funkčné.

Rozhranie `/docs` bolo 14. 9. 2026 nahradené [knižnicou súborov](document-library.md), napojenou na celú novú výkresovú sadu vrátane R7. Aktuálnosť exportu a jeho stavebná schválenosť sú odlišné údaje; otvorené statické a konštrukčné body zostávajú uvedené pri dokumentoch.

Hranica parcely 6012/26 sa odvodzuje z nezmeneného katastrálneho polygónu S-JTSK. Aktívny pôdorys aj 3D používajú spoločný `twin-active-site.ts`. Pôvodný lokálny rámec C3 a historické osadenie zostávajú v `twin-site.ts`.

Používateľ potvrdil platnosť C3 a následne požiadal **uličný aj pravý (východný) kolmý odstup presne 3 000 mm**. Revízia `CLIENT-PLACEMENT-20260913` v `twin-house-placement.ts` posúva celý dom o 77,913405454 mm doprava oproti pôvodnému osadeniu; Y sa nemení. Rozmery, dispozícia a vnútorné súradnice domu zostávajú zachované. Pevné prvky pozemku sa zobrazujú v posunutom rámci domu; prístupy a plot sa napájajú na tento rámec. Stav je `CLIENT_REQUESTED_SETBACK`, nie geodetické zameranie stavby. Ostatné odstupy sa naďalej odvodzujú kolmo ku katastrálnym hranám.

## Odborné zdôvodnenie H200

Detail pri zárubniach sa riadi [D1 — napojenie H200](office-acoustic-wall-junction.md) na `/docs/akustika-h200/napojenie`: pevné spoločné ostenie, systémové podtesnenie a dve nadväzujúce škáry J1/J2. Polohy dverí zostávajú; obálka H200 má po revízii 187,5 mm a spoločné kúpeľňové/chodbové líce; 5 mm spoje sú dokumentované vo zväčšenom detaile.

[Odborná technická správa — princíp, metodika, výpočet a literatúra](office-acoustic-wall-scientific-rationale.md) je súčasne dostupná v aplikácii na `/docs/akustika-h200`, z prehľadu dokumentácie a priamo z detailu AK-03. Obsahuje nový prepočet jednej Silentboard na približne 56 dB, porovnanie s predchádzajúcou R2 a hranice modelového výsledku. Spoločný obsah je v `lib/h200-research.json`; Markdown sa obnovuje cez `node scripts/plan-documentation/generate-h200-research.mjs`.
