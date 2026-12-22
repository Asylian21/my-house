# Dom pre macOS · zostavenie a overenie

[Ovládanie](dom-prechadzka.md) · [Obnova editovateľnej scény](unreal-main-recovery.md)

## Dom R34 · Obývačka a pozemok

[Celok](../output/unreal/dom-salon-20261222-r34/Nahlady/Obyvacka.png) · [Detail stolíkov](../output/unreal/dom-salon-20261222-r34/Nahlady/Stoliky.png) · [Trávnik pri terase](../output/unreal/dom-salon-20261222-r34/Nahlady/Zahrada.png)

[Kontrola mapy](../scripts/unreal/dom-salon-validation.mjs) porovnáva nové diely so spoločným modelom. Pred TV sa skrátil neviditeľný obrys stolíkov o 420 mm, na strane ležadla sa zúžil o 100 mm. Zostávajú pôvodné miesta na sedenie a ležanie. Odtokový rošt pri vjazde je oddelený od skrytých poklopov.

## Dom R33 · Záhrada a zvuk · 22. decembra 2026

[Porovnanie pred a po](../output/unreal/dom-zahrada-20261222-r33/Nahlady/Porovnanie.html) obsahuje osem dvojíc nezmenených snímok z Unrealu pri rozlíšení 1 920 × 1 080 a rovnakom profile obrazu. Posuňte zvislú hranicu alebo vyberte jedno vydanie. Ďalších päť záberov ukazuje noc a dážď. Galéria je lokálna a na tomto Macu funguje aj bez servera.

| Pohľad | R32 | R33 |
| --- | --- | --- |
| Okraj terasy | [Pred úpravou](../output/unreal/dom-zahrada-20261222-r33/Nahlady/01-terasa-R32.png) | [Pozvoľné napojenie](../output/unreal/dom-zahrada-20261222-r33/Nahlady/01-terasa.png) |
| Trávnik | [Pred úpravou](../output/unreal/dom-zahrada-20261222-r33/Nahlady/02-trava-R32.png) | [Detail stebiel](../output/unreal/dom-zahrada-20261222-r33/Nahlady/02-trava.png) |
| Bazén | [Pred úpravou](../output/unreal/dom-zahrada-20261222-r33/Nahlady/04-bazen-R32.png) | [Cez deň](../output/unreal/dom-zahrada-20261222-r33/Nahlady/04-bazen.png) · [V noci](../output/unreal/dom-zahrada-20261222-r33/Nahlady/04-bazen-noc.png) |
| Kachle | [Pred úpravou](../output/unreal/dom-zahrada-20261222-r33/Nahlady/05-ohen-R32.png) | [Polená a plamene](../output/unreal/dom-zahrada-20261222-r33/Nahlady/05-ohen.png) · [V noci](../output/unreal/dom-zahrada-20261222-r33/Nahlady/05-ohen-noc.png) |

[Skúška kurzora](../scripts/unreal/dom-pointer-qa.mjs) používa skutočné okno na Macu. V [skúšobnej zostave](../output/unreal/dom-zahrada-20261222-r33/native-candidate-review.json) aj [nainštalovanej aplikácii](../output/unreal/dom-zahrada-20261222-r33/native-installed-review.json) sa vykreslili obe fázy načítania. Čistý profil aj profil s uloženým oknom 2 560 × 1 440 sa otvorili na celej obrazovke 3 456 × 2 234. Vlastná citlivosť 1,60× a hlasitosť 40 % v skúšobnom profile ostali zachované. Prechádzka po simulovanej strate znova získala myš, v ponuke aj na paneli sa kurzor uvoľnil. Pri ďalšom spustení dostal iba skúšobný proces [180 pohybov myši](../output/unreal/dom-zahrada-20261222-r33/scoped-motion.log) počas 13 sekúnd. Išlo o simulované vstupy. V [otvorenom paneli](../output/unreal/dom-zahrada-20261222-r33/Nahlady/09-ovladanie.png) sa klávesom Tab dalo prejsť až na posuvník hudby.

[Svetlo v záhrade](../output/unreal/dom-zahrada-20261222-r33/Nahlady/Svetlo-v-zahrade.wav) je pôvodná stereo slučka s dĺžkou 160 sekúnd. Pri 50 % hlasitosti kleslo zosilnenie hudby pri otvorení dverí z 0,150 na 0,033 a po doznení sa vrátilo na 0,150. Ide o zmenu približne o 13 dB v zvukovom mixe. Skúška overila tiež vypnutie a opätovné spustenie hudby.

V oboch zostavách prešla kontrola 215 zariadení vrátane 19 dverí, priechodu na dvor aj prepínača krbu. [Overenie zálohy](../output/unreal/dom-zahrada-20261222-r33/archive-verification.json) porovnalo 6 475 súborov s ich kontrolnými súčtami. Snímky mimo obrazovky slúžia na kontrolu vzhľadu. Merania výkonu starších vydaní sa na R33 nevzťahujú.

## Predchádzajúci Dom R32 z 22. decembra 2026

V [technickej miestnosti](../output/unreal/dom-povala-20261222-r32/Nahlady/01-digestor.png) už pod stropom nevedie potrubie. V [samostatnom WC](../output/unreal/dom-povala-20261222-r32/Nahlady/02-wc.png) aj v [kúpeľni](../output/unreal/dom-povala-20261222-r32/Nahlady/03-kupelna.png) vidno po jednom plochom ventile. Ventilátor oboch miestností je na povale. Vstavaný digestor má samostatný odťah. [Z dvora](../output/unreal/dom-povala-20261222-r32/Nahlady/04-fasada.png) vidno oddelené výduchy pod lemom východnej fasády.

V [bežnom pôdoryse](../output/unreal/dom-povala-20261222-r32/Nahlady/05-podorys.png) sú viditeľné len koncové prvky. [Obe trasy](../output/unreal/dom-povala-20261222-r32/Nahlady/06-povala.png) sa zobrazia cez **Vrstvy → Odťahy na povale**. [Šikmý prestup od digestora, izoláciu a kondenzát](kitchen-island.md#odťahy-v1-a-v2) treba preveriť pred realizáciou. Model zobrazuje rozmiestnenie, steny v Unreale ostávajú súvislé.

V [skúšobnej zostave](../output/unreal/dom-povala-20261222-r32/native-candidate-review.json) aj [po inštalácii](../output/unreal/dom-povala-20261222-r32/native-installed-review.json) prebehla kontrola 215 zariadení vrátane 19 dverí, 14 krokov cez technickú na dvor a späť, spustenia prechádzky a panela Môj dom. Pri [overení zálohy](../output/unreal/dom-povala-20261222-r32/archive-verification.json) sa skontrolovalo 6 459 súborov. Výkon sa pri tomto vydaní nemeral.

## Predchádzajúci Dom R31 z 22. decembra 2026

[Pôdorys odťahov](../output/unreal/dom-odtah-20261222-r31/Nahlady/05-podorys.png) sa dá porovnať so zábermi priamo z aplikácie. [Digestor V1](../output/unreal/dom-odtah-20261222-r31/Nahlady/01-digestor.png) vedie popri nádrži ponad bojler. Biele nasávanie [vo WC](../output/unreal/dom-odtah-20261222-r31/Nahlady/02-wc.png) sa spája s vetvou [v kúpeľni](../output/unreal/dom-odtah-20261222-r31/Nahlady/03-kupelna.png) pred ventilátorom V2. [Z dvora](../output/unreal/dom-odtah-20261222-r31/Nahlady/04-fasada.png) vidno oba výduchy medzi oknom a K2.

V [skúšobnej zostave](../output/unreal/dom-odtah-20261222-r31/native-candidate-review.json) aj [po inštalácii](../output/unreal/dom-odtah-20261222-r31/native-installed-review.json) prešla kontrola 215 zariadení vrátane 19 dverí, 14 krokov cez technickú na dvor a späť, spustenie prechádzky aj panel Môj dom. Pri opakovanej kontrole štartu nainštalovanej aplikácie bolo herné okno v popredí a postava viditeľná. Overená [editovateľná záloha](../output/unreal/dom-odtah-20261222-r31/archive-verification.json) obsahuje 6 448 súborov. Výkon sa pri tomto vydaní nemeral.

Model znázorňuje potrubia, ventilátor, uchytenie a manžety prestupov. Steny v Unreale zostávajú súvislé. [Prietoky, súbeh s kúrením a odstupy](kitchen-island.md#odťahy-v1-a-v2) treba posúdiť pred realizáciou.

## Predchádzajúci Dom R30 z 22. decembra 2026

Zábery priamo z aplikácie ukazujú [kuchyňu od ostrovčeka](../output/unreal/dom-kuchyna-wc-20261222-r30/Nahlady/01-kuchyna.png), [mikrovlnku nad rúrou](../output/unreal/dom-kuchyna-wc-20261222-r30/Nahlady/02-mikrovlnka.png), [WC od dverí](../output/unreal/dom-kuchyna-wc-20261222-r30/Nahlady/03-wc.png) a [detail umývadla](../output/unreal/dom-kuchyna-wc-20261222-r30/Nahlady/04-umyvadlo.png).

V [skúšobnej zostave](../output/unreal/dom-kuchyna-wc-20261222-r30/native-candidate-review.json) aj [po inštalácii](../output/unreal/dom-kuchyna-wc-20261222-r30/native-installed-review.json) prebehla kontrola 215 prvkov vrátane 19 dverí, 15 svetiel a štyroch polôh postavy. Samostatná skúška overila trasu cez technickú miestnosť na dvor a späť. Overenie [editovateľnej zálohy](../output/unreal/dom-kuchyna-wc-20261222-r30/archive-verification.json) zahŕňalo 6 437 súborov.

R30 preberá nastavenia vykresľovania z R29. V tejto kontrole sa výkon nemeral.

## Nainštalovaný Dom R29 z 22. decembra 2026

R29 zrýchľuje vykresľovanie. Mapa a obsah sú bajt po bajte zhodné s R28.

| Vyvážený profil, vnútorne 1 716 × 965 | FPS R28 → R29 | p95 ms | p99 ms |
| --- | --- | --- | --- |
| Chôdza, deň | 43,0 → 60,6 | 29,9 → 21,2 | 37,6 → 25,8 |
| Chôdza, noc | 43,2 → 58,3 | 30,9 → 22,3 | 36,0 → 25,8 |
| Kuchyňa, deň | 41,6 → 56,8 | 26,3 → 19,6 | 29,4 → 22,5 |
| Kuchyňa, noc | 43,5 → 55,7 | 25,0 → 19,8 | 25,4 → 20,4 |
| Terasa, deň | 51,7 → 69,6 | 21,2 → 16,0 | 23,7 → 19,2 |
| Terasa, noc | 51,8 → 59,1 | 21,1 → 17,9 | 22,1 → 18,5 |
| Ulica, deň | 47,4 → 68,3 | 23,0 → 16,4 | 24,0 → 17,7 |
| Ulica, noc | 47,0 → 61,0 | 22,4 → 17,3 | 23,7 → 18,6 |
| Bazén, deň | 61,6 → 81,3 | 17,5 → 12,8 | 19,8 → 15,3 |
| Bazén, noc | 62,2 → 66,8 | 17,3 → 16,3 | 18,1 → 16,9 |
| Terasa, dážď | 54,6 → 60,8 | 19,0 → 16,9 | 19,8 → 17,1 |
| Terasa, búrka | 54,5 → 60,9 | 19,2 → 16,8 | 19,9 → 17,0 |
| Terasa, sneženie | 54,6 → 60,9 | 19,0 → 17,0 | 19,7 → 17,2 |

- Merané 22. 12. 2026 na M5 Pro so 48 GB, okno 2 560 × 1 440, napájanie zo siete, bez limitu FPS, dve striedavé kolá na verziu.
- Pri limite 40 FPS klesol priemerný príkon celého Macu na terase zo 65 na 54 W, v kuchyni zo 68 na 61 W a na ulici z 58 na 43 W (tri páry na pohľad).
- [Kandidát](../output/unreal/dom-vykon-20261222-r29d/native-candidate-review.json) aj [nainštalovaná aplikácia](../output/unreal/dom-vykon-20261222-r29d/native-installed-review.json) prešli skúškou 209 prvkov vrátane 19 dverí a prechodom domom. [Záloha projektu](../output/unreal/dom-vykon-20261222-r29d/archive-verification.json) má overených všetkých 6 408 súborov.
- Otvorené: vo Vyváženom ostávajú štyri z trinástich trás pod 60 FPS (kuchyňa vo dne aj v noci, chôdza a terasa v noci). Fotoreal v kuchyni nezrýchlil. Pamäť ostáva okolo 10 GB. Keď je aktívna iná aplikácia, Dom beží na 10 FPS.

## Predchádzajúci Dom R28 z 21. decembra 2026

[Čítanie+ v hlavnej scéne](../output/unreal/dom-citanie-20261221-r28/Nahlady/01-citanie.png) zachováva svetlík O11. [Detail lavice](../output/unreal/dom-citanie-20261221-r28/Nahlady/02-kniznica.png) ukazuje voľnú dosku pri kachliach a sedák pri knižnici. Z [pohovky](../output/unreal/dom-citanie-20261221-r28/Nahlady/03-pohovka.png) vidno napojenie lamiel na hornú hranu TV zostavy. Z [terasy](../output/unreal/dom-citanie-20261221-r28/Nahlady/04-terasa.png) je viditeľný nový parapet.

- [Kontrola uloženej mapy](../scripts/unreal/dom-nook-validation.mjs) preverila zmenu výšky rámu, skla a jeho kolízie, výšku sedáka aj konce 79 lamiel pod šikminou. Ostatné časti domu vrátane strechy a oboch komínových variantov zostali na mieste.
- [Skúšobný balík](../output/unreal/dom-citanie-20261221-r28/native-candidate-review.json) aj [nainštalovaná aplikácia](../output/unreal/dom-citanie-20261221-r28/native-installed-review.json) prešli skúškou ovládania 209 prvkov vrátane 19 dverí. Oproti R27 ubudli presne tri dvierka na mieste otvorenej knižnice.
- [Kontrola archívu projektu](../output/unreal/dom-citanie-20261221-r28/archive-verification.json) overila obsah všetkých 6 407 súborov. [Aktuálne vydanie](../unreal/current-release.json) určuje balík aj editovateľnú mapu.

## Predchádzajúci Dom R27 z 21. decembra 2026

- [Overenie pred výmenou](../output/unreal/dom-dazd-20261221-final/native-candidate-review.json) a [kontrola z Aplikácií](../output/unreal/dom-dazd-20261221-final/native-installed-review.json) zahŕňajú štart a panel Môj dom. Skúška ovládania preverila 212 zariadení vrátane 19 dverí.
- V R27 vznikli zábery detailu vtoku, celku domu, prístupov k nádržiam a dažďového záhona.
- [Záznam o inštalácii](../output/unreal/dom-dazd-20261221-final/visual-installation.json) zachytáva odtlačky balíka a mapy R27. Pri skúšobnej obnove prešla kontrola všetkých 6 393 súborov editovateľného projektu.

## Predchádzajúci Dom R26 z 21. decembra 2026

Na [pohľade od jedálenského stola](../output/unreal/dom-okno-20261221-r26/Nahlady/54-okno.png) vidno po celej šírke svetlíka O11 rovnaký pás omietky. [Celá štítová stena](../output/unreal/dom-okno-20261221-r26/Nahlady/55-okno-celok.png) ukazuje ostenia spoločné s oknom O8. Obe okná sú široké 1 850 mm. Spodná hrana svetlíka zostala vo výške 3 050 mm, vrchol klesol o 123 mm na 4 346 mm nad podlahou.

[Meranie v opätovne načítanej scéne](../output/unreal/final-20261221-r26-audit/side-clearance.json) potvrdilo sklon 35,019° pre rám, sklo aj podhľad. Zvislá vzdialenosť od rámu po hotový povrch stropu je na oboch koncoch 148,93 mm. Zmenilo sa 17 zo 6 843 objektov. Komín K1, kachle, skrinka aj stolovanie zostali na mieste. Rozmery sú z modelu.

- Pri [štarte aplikácie](../output/unreal/dom-okno-20261221-r26/qa/interactive-play-1797849545509-32b1f1de-7206-4bdf-b8f2-84695904a3a5/suite.json) sa otvorila prechádzka s murovaným komínom. Skontrolovali sme aj [obrazovku pauzy](../output/unreal/dom-okno-20261221-r26/qa/interactive-pause-1797849599532-816ef60f-820a-470f-b190-169d68ef2c8d/suite.json), [prepínanie komína](../output/unreal/dom-okno-20261221-r26/Nahlady/51-krb-prepnutie.png) a [ovládanie dvierok](../output/unreal/dom-okno-20261221-r26/qa/HomeQA-Boiler-e0cbf1c0-babe-4190-9c50-40acc90bdca5/controls/test.json).
- [Porovnanie skúšobnej a nainštalovanej aplikácie](../output/unreal/final-20261221-r26-audit/capture-comparison.json) zahŕňa deväť dvojíc snímok a tri skúšky pohybu a ovládania. [Rozdiely snímok](../output/unreal/final-20261221-r26-audit/render-comparison.json) sú uvedené pre každý záber zvlášť. Ide o automatizované skúšky v Unreal Engine.
- [Kontrola archívov](../output/unreal/final-20261221-r26-audit/installed-archive.log) porovnala balíky R26 a R25 s podpísanými aplikáciami. Pri [skúške obnovy](../output/unreal/final-20261221-r26-audit/restore-r26.log) sa všetkých 6 369 súborov zhodovalo so zdrojom.

## Predchádzajúci Dom R25 z 21. decembra 2026

[Porovnanie s R24](../output/unreal/dom-rovina-20261221-r25/Porovnanie-K1.html) ukazuje úpravu v pôdoryse aj z piatich pohľadov v Dome. V [obývačke](../output/unreal/dom-rovina-20261221-r25/Nahlady/38-obyvacka.png) má pevné okno aj horné trojuholníkové presklenie šírku **1 850 mm**. Ľavé ostenie sa posunulo o 150 mm a krajná skrinka pri TV sa rozšírila o 100 mm. [Obostavba K1](../output/unreal/dom-rovina-20261221-r25/Nahlady/41-krb-plewa-cely.png) má po omietnutí 647 × 437 mm. Čelo lícuje s dvierkami skrinky. [Detail s kótami](../output/unreal/dom-rovina-20261221-r25/Zarovnanie-K1-O8-TV-R25.png) uvádza rozmery v milimetroch.

Os systémového telesa aj [čistenie z terasy](../output/unreal/dom-rovina-20261221-r25/Nahlady/45-komin-otvorene.png) zostali na mieste. Kachle, podložka, stôl, šesť stoličiek a svietidlá sa posunuli o 37 mm smerom ku kuchyni. [Meranie po importe](../output/unreal/final-20261221-r25-audit/side-clearance.json) potvrdilo zhodu oboch ostení aj spoločné líce. Rozmery sú návrhové. Osadenie, odstupy a prestupy pred realizáciou preverí projektant s kominárom.

- [Štart Domu](../output/unreal/dom-rovina-20261221-r25/qa/interactive-play-1797844619821-c6c6a49b-bf6d-43c9-9e73-949cc0c88282/suite.json) otvoril prechádzku s murovaným komínom. Pri kachliach sa zobrazí [panel variantov](../output/unreal/dom-rovina-20261221-r25/Nahlady/39-krb-panel.png). Kláves **K** prepne na [americký komín](../output/unreal/dom-rovina-20261221-r25/Nahlady/42-krb-americky-cely.png) a späť. Overili sme aj [panel Môj dom](../output/unreal/dom-rovina-20261221-r25/qa/interactive-pause-1797844727211-83d6bfaa-77bc-40eb-b19d-5c8c7548c95a/suite.json).
- [Kontrola ovládania](../output/unreal/dom-rovina-20261221-r25/qa/HomeQA-Boiler-3889abff-dc4a-4a65-9c28-d10e051db32c/controls/test.json) zahŕňa 212 prvkov vrátane troch dvierok rozšírenej skrinky, ohňa a čistiacich dvierok. [Záznam skúšok](../output/unreal/dom-rovina-20261221-r25/native-installed-review.json) obsahuje aj prechody pracovňou a bočným vstupom. Vstupy boli automatizované. Plynulosť a fyzické ovládanie sa samostatne nehodnotili.
- [Porovnanie zostáv](../output/unreal/final-20261221-r25-audit/capture-comparison.json) priraďuje 45 dvojíc záberov k rovnakému programu a mape. [Rozdiely snímok](../output/unreal/final-20261221-r25-audit/render-comparison.json) uvádzajú výsledky pre každý záber zvlášť. Overené skratky otvorili [kachle](../output/unreal/final-20261221-r25-audit/installed-kylie-launcher.png), [obostavbu](../output/unreal/final-20261221-r25-audit/installed-plewa-launcher.png), [celok](../output/unreal/final-20261221-r25-audit/installed-wide-launcher.png), [dvierka](../output/unreal/final-20261221-r25-audit/installed-cleanout-launcher.png) a [rovnú rúru](../output/unreal/final-20261221-r25-audit/installed-american-launcher.png).
- [Kontrola aplikácií](../output/unreal/final-20261221-r25-audit/installed-archive.log) porovnala podpisy a obsah balíkov R25 a R24 s príslušnými zálohami. Pri [skúške obnovy](../output/unreal/final-20261221-r25-audit/restore-r25.log) sa všetkých 6 363 súborov zhodovalo s [editovateľnou scénou](../unreal/current-release.json).

## Predchádzajúci Dom R24 z 21. decembra 2026

Pri bežnom spustení majú **Austroflamm Kylie Xtra 2.0** [murovaný komín K1](../output/unreal/dom-plewa-20261221-r24/Nahlady/41-krb-plewa-cely.png). Po [príchode ku kachliam](../output/unreal/dom-plewa-20261221-r24/Nahlady/52-krb-prechadzka.png) sa zobrazí panel **Krb · varianty komína**. Kláves K alebo kliknutie s kurzorom po stlačení Tab prepne na [americký komín s rovnou rúrou](../output/unreal/dom-plewa-20261221-r24/Nahlady/42-krb-americky-cely.png). [Porovnanie z rovnakej kamery](../output/unreal/dom-plewa-20261221-r24/Porovnanie-K1.html) ukazuje zarovnanie pri okne oproti R23, oba varianty, strechu a dvierka z terasy.

V interiéri sa obostavba rozšírila o 97 mm na **497 × 400 mm**. Od podlahy po šikmý strop lícuje s ostením. Teleso PLEWA M.KE 16 zostáva široké 400 mm. [Pohľad zboku](../output/unreal/dom-plewa-20261221-r24/Nahlady/50-plewa-zboku.png) ukazuje napojenie dymovodu Ø130 mm. Pri prepnutí na americký komín sa kachle vrátia o 285 mm bližšie k stene. [Detail sokla](../output/unreal/dom-plewa-20261221-r24/Nahlady/43-krb-sokel.png) zachytáva spodný okraj bez modrého pruhu. [Odstupy, dimenzovanie a prístup cez stenu](active-design.md) ostávajú na potvrdenie projektantom a kominárom.

- [Kontrola modelu](../output/unreal/final-20261221-r24-audit/side-clearance.json) po [otvorení uloženej mapy](../output/unreal/dom-plewa-20261221-r24/visual-import-report.json) potvrdila zmenu jediného zo 6 843 objektov oproti R23. Bočná plocha sa stretáva so stenou aj rámom v tej istej rovine. Technická miestnosť má stále vlastný komín a dve rozloženia.
- V [skúšobnej zostave](../output/unreal/dom-plewa-20261221-r24/native-candidate-review.json) aj [nainštalovanom Dome](../output/unreal/dom-plewa-20261221-r24/native-installed-review.json) prešlo po 48 skúšok. [Kontrola 212 ovládaných predmetov](../output/unreal/dom-plewa-20261221-r24/qa/HomeQA-Boiler-0e5ca562-1cfd-4f86-bbda-ba72b7614cb0/controls/test.json) overila aj polohu ohňa po prepnutí komína a zatvorenie dvierok po návrate k rovnej rúre. Z terasy sa podarilo [zamieriť na dvierka a otvoriť ich](../output/unreal/dom-plewa-20261221-r24/qa/HomeQA-Boiler-0e5ca562-1cfd-4f86-bbda-ba72b7614cb0/plewaDoorOpen/test.json). Prešli aj skúšky prechodu cez [technickú miestnosť](../output/unreal/dom-plewa-20261221-r24/qa/HomeQA-Boiler-0e5ca562-1cfd-4f86-bbda-ba72b7614cb0/walk/test.json), [pracovňu](../output/unreal/final-20261221-r24-audit/HomeQA-Office-1ce55252-d72e-4e62-bf4f-28011e1f33cc/test.json) a [bočnú bránku](../output/unreal/final-20261221-r24-audit/HomeQA-Side-d5fb0978-c627-48c5-a5ae-d7cd2d273ea2/test.json).
- [Štart aplikácie](../output/unreal/dom-plewa-20261221-r24/qa/interactive-play-1797839938951-b9ccbd8a-12a7-4264-bb18-974498bdaa36/suite.json) otvoril prechádzku s murovaným komínom bez ponuky. [Panel Môj dom](../output/unreal/dom-plewa-20261221-r24/qa/interactive-pause-1797839985080-a4f967f7-31f0-4169-a58d-5d00d7f142da/native/capture.png) sa otvoril v režime pauzy. Skúšky prebehli v programe bez hodnotenia výkonu a fyzickej klávesnice.
- [Porovnanie 45 dvojíc záberov](../output/unreal/final-20261221-r24-audit/capture-comparison.json) potvrdilo zhodu programu a mapy. [Meranie rozdielov v obraze](../output/unreal/final-20261221-r24-audit/render-comparison.json) uvádza výsledky pre každý záber zvlášť. Overené skratky otvorili [hlavný krb](../output/unreal/final-20261221-r24-audit/installed-kylie-launcher.png), [rovnú rúru](../output/unreal/final-20261221-r24-audit/installed-american-launcher.png), [PLEWA](../output/unreal/final-20261221-r24-audit/installed-plewa-launcher.png), [celý kút](../output/unreal/final-20261221-r24-audit/installed-wide-launcher.png) a [čistenie z terasy](../output/unreal/final-20261221-r24-audit/installed-cleanout-launcher.png).
- Rozbalený [balík R24](../output/unreal/final-20261221-r24-audit/final-package.json) a [záloha R23](../output/unreal/final-20261221-r24-audit/previous-package.json) sa zhodovali s príslušnými podpísanými aplikáciami. Pri [skúške obnovy](../output/unreal/final-20261221-r24-audit/restore-r24.log) sa všetkých 6 353 súborov [editovateľnej scény](../unreal/current-release.json) zhodovalo so zdrojovým projektom. Po [odstránení dočasných zostáv](../output/unreal/final-20261221-r24-audit/cleanup-done.json) zostala v macOS [jedna registrácia Domu](../output/unreal/final-20261221-r24-audit/verified-registrations.json).

## Predchádzajúci Dom R23 z 21. decembra 2026

Pri bežnom spustení majú **Austroflamm Kylie Xtra 2.0** [rovný komín](../output/unreal/dom-komin-20261220-r23/Nahlady/42-krb-americky-cely.png). Po [príchode ku kachliam](../output/unreal/dom-komin-20261220-r23/Nahlady/52-krb-prechadzka.png) sa zobrazí panel **Krb · varianty komína**. Kláves K alebo kliknutie s kurzorom po stlačení Tab prepne na [murovaný variant](../output/unreal/dom-komin-20261220-r23/Nahlady/41-krb-plewa-cely.png). [Porovnanie z rovnakej kamery](../output/unreal/dom-komin-20261220-r23/Porovnanie-K1.html) ukazuje aj bočný pohľad, strechu a dvierka z terasy.

V štúdii PLEWA vystupuje do izby celé teleso 400 × 400 mm. [Pohľad zboku](../output/unreal/dom-komin-20261220-r23/Nahlady/50-plewa-zboku.png) ukazuje posun kachlí o 285 mm smerom k stolu a napojenie dymovodu Ø130 mm. [Detail sokla](../output/unreal/dom-komin-20261220-r23/Nahlady/43-krb-sokel.png) zachytáva spodný okraj bez modrého pruhu. [Odstupy, dimenzovanie a prístup cez stenu](active-design.md) ostávajú na potvrdenie projektantom a kominárom.

- [Kontrola modelu](../output/unreal/final-20261220-r23-audit/side-clearance.json) po [otvorení uloženej mapy](../output/unreal/dom-komin-20261220-r23/visual-import-report.json) potvrdila 29 zmenených a 11 nových objektov, spolu 6 843. Technická miestnosť má stále vlastný komín a dve rozloženia.
- V [skúšobnej zostave](../output/unreal/dom-komin-20261220-r23/native-candidate-review.json) aj [nainštalovanom Dome](../output/unreal/dom-komin-20261220-r23/native-installed-review.json) prešlo po 47 skúšok. [Kontrola 212 ovládaných predmetov](../output/unreal/dom-komin-20261220-r23/qa/HomeQA-Boiler-2512334d-d851-430f-9922-8ce9acc97b91/controls/test.json) overila aj polohu ohňa po prepnutí komína a zatvorenie dvierok po návrate k rovnej rúre. Z terasy sa podarilo [zamieriť na dvierka a otvoriť ich](../output/unreal/dom-komin-20261220-r23/qa/HomeQA-Boiler-2512334d-d851-430f-9922-8ce9acc97b91/plewaDoorOpen/test.json). Prešli aj skúšky prechodu cez [technickú miestnosť](../output/unreal/dom-komin-20261220-r23/qa/HomeQA-Boiler-2512334d-d851-430f-9922-8ce9acc97b91/walk/test.json), [pracovňu](../output/unreal/final-20261220-r23-audit/HomeQA-Office-8fc5e584-1bf9-4ada-bfba-60cfe844dac2/test.json) a [bočnú bránku](../output/unreal/final-20261220-r23-audit/HomeQA-Side-f2804627-f7fd-4b2a-bc7a-338b1e565f35/test.json).
- [Štart aplikácie](../output/unreal/dom-komin-20261220-r23/qa/interactive-play-1797809782068-38805841-08c2-41cc-88dd-81fbebb620f2/suite.json) otvoril prechádzku bez ponuky. [Panel Môj dom](../output/unreal/dom-komin-20261220-r23/qa/interactive-pause-1797809826747-25abdad4-e3a5-4daa-ab0d-aca49820cbe7/native/capture.png) sa otvoril v režime pauzy. Skúšky prebehli v programe bez hodnotenia výkonu a fyzickej klávesnice.
- [Porovnanie 44 dvojíc záberov](../output/unreal/final-20261220-r23-audit/capture-comparison.json) potvrdilo zhodu programu a mapy. [Meranie rozdielov v obraze](../output/unreal/final-20261220-r23-audit/render-comparison.json) uvádza výsledky pre každý záber zvlášť. Overené skratky otvorili [rovnú rúru](../output/unreal/final-20261220-r23-audit/installed-kylie-launcher.png), [PLEWA](../output/unreal/final-20261220-r23-audit/installed-plewa-launcher.png), [celý kút](../output/unreal/final-20261220-r23-audit/installed-wide-launcher.png) a [čistenie z terasy](../output/unreal/final-20261220-r23-audit/installed-cleanout-launcher.png).
- Rozbalený [balík R23](../output/unreal/final-20261220-r23-audit/final-package.json) a [záloha R22](../output/unreal/final-20261220-r23-audit/previous-package.json) sa zhodovali s príslušnými podpísanými aplikáciami. Pri [skúške obnovy](../output/unreal/final-20261220-r23-audit/restore-r23.log) sa všetkých 6 352 súborov [editovateľnej scény](../output/unreal/dom-komin-20261220-r23/editable-pin.json) zhodovalo so zdrojovým projektom. Po [odstránení dočasných zostáv](../output/unreal/final-20261220-r23-audit/cleanup-done.json) zostala v macOS [jedna registrácia Domu](../output/unreal/final-20261220-r23-audit/verified-registrations.json).

## Predchádzajúci Dom R22 z 20. decembra 2026

V [obývačke 1.03](../output/unreal/dom-kylie-20261220-r22/Nahlady/38-obyvacka.png) stoja pri presklení **Austroflamm Kylie Xtra 2.0**. [Pohľad od stola](../output/unreal/dom-kylie-20261220-r22/Nahlady/36-krb.png) ukazuje zaoblené dvierka smerom k sedačke, drevenú rukoväť vpravo a sokel. Na [detaile ohniska](../output/unreal/dom-kylie-20261220-r22/Nahlady/37-ohen.png) vidno polená za sklom. Nad kachľami vedie dymovod K1 priamo do pôvodného strešného prestupu. [Rozmery a podmienky napojenia](active-design.md) platia pre návrh. Pred realizáciou treba overiť prechod Ø130 na Ø150 mm s kominárom.

- [Kontrola modelu](../output/unreal/final-20261220-r22-audit/side-clearance.json) po [opätovnom otvorení mapy](../output/unreal/dom-kylie-20261220-r22/visual-import-report.json) potvrdila zmenu 25 objektov z 6 832. Poloha komína aj zariadení technickej miestnosti zostala zachovaná.
- V [nainštalovanej aplikácii](../output/unreal/dom-kylie-20261220-r22/native-installed-review.json) aj [skúšobnej zostave](../output/unreal/dom-kylie-20261220-r22/native-candidate-review.json) prešlo po 33 skúšok. [Ovládanie](../output/unreal/dom-kylie-20261220-r22/qa/HomeQA-Boiler-8c0ad29f-91db-4bc3-bb54-f7ed84928e53/controls/test.json) overilo zapnutie a vypnutie ohňa aj jeho polohu v ohnisku. Prešli aj skúšky chôdze cez technickú miestnosť s [hlavným](../output/unreal/dom-kylie-20261220-r22/qa/HomeQA-Boiler-8c0ad29f-91db-4bc3-bb54-f7ed84928e53/walkDefault/test.json) a [prepínaným rozložením](../output/unreal/dom-kylie-20261220-r22/qa/HomeQA-Boiler-8c0ad29f-91db-4bc3-bb54-f7ed84928e53/walk/test.json).
- Pri dvoch štartoch bez aktívneho okna sa prechádzka pozastavila. [Ďalší štart](../output/unreal/dom-kylie-20261220-r22/qa/interactive-play-1797804565629-bcf509cb-0ae5-462b-abca-2b1ad36d29cc/suite.json) otvoril prechádzku bez menu. [Okno Domu](../output/unreal/dom-kylie-20261220-r22/qa/interactive-play-1797804565629-bcf509cb-0ae5-462b-abca-2b1ad36d29cc/native/runtime.json) bolo v popredí vo všetkých 240 meraniach. [Panel Môj dom](../output/unreal/dom-kylie-20261220-r22/qa/interactive-pause-1797804289357-5bc56976-d975-412d-83c3-49d1b112f6d8/native/capture.png) sa otvoril v režime pauzy.
- [Porovnanie 30 dvojíc záberov](../output/unreal/final-20261220-r22-audit/capture-comparison.json) overilo, že obe zostavy použili rovnakú mapu aj program. [Rozdiely obrazu](../output/unreal/final-20261220-r22-audit/render-comparison.json) sú zmerané pre každý pohľad osobitne. Obe skratky otvorili správny pohľad na [kachle](../output/unreal/final-20261220-r22-audit/installed-kylie-launcher.png) a [oheň](../output/unreal/final-20261220-r22-audit/installed-fire-launcher.png).
- Po rozbalení sa [podpísaný balík R22](../output/unreal/final-20261220-r22-audit/final-package.json) a [záloha R21](../output/unreal/final-20261220-r22-audit/previous-package.json) zhodovali s príslušnými aplikáciami. Pri [skúške obnovy](../output/unreal/final-20261220-r22-audit/restore-r22.log) sa všetkých 6 339 súborov [editovateľnej scény](../output/unreal/dom-kylie-20261220-r22/editable-pin.json) zhodovalo so zdrojovým projektom. [Čistenie](../output/unreal/final-20261220-r22-audit/cleanup-done.json) odstránilo 9 dočasných adresárov a duplicitných kópií.

## Predchádzajúci Dom R21 z 20. decembra 2026

[Dom R21](../output/unreal/dom-kotol-20261220-r21/native-installed-review.json) a [jeho editovateľná scéna](../output/unreal/dom-kotol-20261220-r21/editable-pin.json) používajú rovnakú mapu C/B/B. [Pri vstupe z kuchyne](../output/unreal/dom-kotol-20261220-r21/Nahlady/10-od-dveri.png) sa otvorí panel s výberom **Čelom k bojleru**. Vľavo stojí zásobník peliet a za ním [kotol pri sprche](../output/unreal/dom-kotol-20261220-r21/Nahlady/34-kotol.png). [Bojler na priečke pri kúpeľni](../output/unreal/dom-kotol-20261220-r21/Nahlady/07-stena-pri-kupelni.png) je oproti kotlu, akumulačná nádrž stojí v kúte pri kuchyni podľa odsúhlaseného pôdorysu. [Komín K2](../output/unreal/dom-kotol-20261220-r21/Nahlady/33-komin-zboku.png) sa posunul o 37 cm k dverám na dvor. [Prestup fasádou](../output/unreal/dom-kotol-20261220-r21/Nahlady/18-komin.png) je v osi zadného hrdla kotla.

- Po [opätovnom otvorení mapy](../output/unreal/dom-kotol-20261220-r21/visual-import-report.json) zostalo 6 832 objektov, zmenilo sa 82. [Kontrola modelu](../output/unreal/final-20261220-r21-audit/side-clearance.json) potvrdila rovnaké dvere, bránku a chodník. Zásobník končí 85 mm pred ostením. Medzi horákom a pôdorysom bojlera je 824 mm. [Montážne a servisné odstupy](active-design.md) ostávajú nedostatočné.
- Dve **skúšky chôdze** po 14 krokoch preverili cestu z kuchyne cez technickú na dvor a späť. Prvá nechala [predvolené kúrenie](../output/unreal/dom-kotol-20261220-r21/qa/HomeQA-Boiler-fc544d51-a629-4d4d-9136-b6890b68bad4/walkDefault/test.json), druhá [prepla klávesom K](../output/unreal/dom-kotol-20261220-r21/qa/HomeQA-Boiler-fc544d51-a629-4d4d-9136-b6890b68bad4/walk/test.json) na [Pôvodné](../output/unreal/dom-kotol-20261220-r21/Nahlady/35-kotol-povodne.png) a pri návrate overila obnovenie R21. Samostatnou skúškou prešla [pracovňa](../output/unreal/final-20261220-r21-audit/HomeQA-Office-7a226e68-ed1f-488e-9684-37fb11d14bb9/test.json) aj [prechod cez bránku](../output/unreal/final-20261220-r21-audit/HomeQA-Side-52ebe4b9-8cc9-45e2-b5be-fc8d01f7a15f/test.json) v oboch smeroch na trase 13,65 m s 798 vzorkami. [Automatizovaná skúška](../output/unreal/dom-kotol-20261220-r21/qa/HomeQA-Boiler-fc544d51-a629-4d4d-9136-b6890b68bad4/controls/test.json) zahŕňala 211 ovládacích prvkov, šesť stavov technickej miestnosti a 21 snímok zariadení.
- V samostatnej zostave aj v aplikácii v `/Applications/Dom.app` prešlo 30 prípadov. Pri [27 dvojiciach snímok](../output/unreal/final-20261220-r21-audit/capture-comparison.json) sa polohy zariadení zhodovali. [Najväčšia odchýlka v obraze](../output/unreal/final-20261220-r21-audit/render-comparison.json) bola v jase a farbe tieňa pri potrubí nad dverami. [Spustenie](../output/unreal/dom-kotol-20261220-r21/qa/interactive-play-1797797766440-eb57471c-9d74-4613-af65-82f182006d0b/suite.json) aj [panel Môj dom](../output/unreal/dom-kotol-20261220-r21/qa/interactive-pause-1797797670451-86a7a11a-08ea-4bf6-8d7b-ec24a3dca240/suite.json) sa overovali na nainštalovanej aplikácii. Tieto skúšky neposudzujú výkon.
- [Podpísaný balík](../output/unreal/final-20261220-r21-audit/final-package.json) a [záloha R20](../output/unreal/final-20261220-r21-audit/previous-package.json) sa po rozbalení zhodovali s príslušnými aplikáciami. Pri [skúške obnovy](../output/unreal/final-20261220-r21-audit/restore-r21.log) sa všetkých 6 314 súborov zhodovalo so zdrojovým projektom. [Čistenie](../output/unreal/final-20261220-r21-audit/cleanup-done.json) odstránilo 9 pracovných kópií a dočasných adresárov a uvoľnilo 11,26 GiB. V [registri macOS](../output/unreal/final-20261220-r21-audit/final-ls.txt) zostala jediná aplikácia Dom. Otvorenie zo skratiek overili [vstup do miestnosti](../output/unreal/final-20261220-r21-audit/installed-technical-launcher.png), [obe nádrže](../output/unreal/final-20261220-r21-audit/installed-service-launcher.png) a [detail bojlera](../output/unreal/final-20261220-r21-audit/installed-detail-launcher.png).

## Predchádzajúci Dom R20 z 20. decembra 2026

[Inštalácia R20](../output/unreal/dom-vstup-20261220-r20/native-installed-review.json) a [editovateľná scéna](../unreal/current-release.json) používajú rovnakú mapu C/B/B. Na [bočnom vstupe](../output/unreal/dom-vstup-20261220-r20/Nahlady/25-branka.png) sa dvere aj [bránka](../output/unreal/dom-vstup-20261220-r20/Nahlady/27-otvorena-branka.png) otvárajú do dvora k obývačke. [Pohľad zhora](../output/unreal/dom-vstup-20261220-r20/Nahlady/31-strecha.png) ukazuje koniec drevníka a dlažby na spoločnej hrane s chodníkom širokým 160 cm.

* **Peň a klimatizácie.** Oproti R19 sa [peň so sekerou](../output/unreal/dom-vstup-20261220-r20/Nahlady/32-pracovna-klima.png) posunul o 60 cm k ulici a o 25 cm k dlhému ramenu drevníka. Podľa [merania po otvorení mapy](../output/unreal/final-20261220-r20-audit/entry-measurements.json) je od okraja pňa k najbližšiemu rohu jednotky pri pracovni približne 75 cm, k dlhému ramenu 48 cm a ku krátkemu 63,5 cm. [Jednotka obývačky](../output/unreal/dom-vstup-20261220-r20/Nahlady/17-klima.png) je 40,6 cm od okraja dverného otvoru. Ide o pôdorysné vzdialenosti. Skúška nezahŕňala švih sekerou ani montážne a servisné odstupy. [Upozornenie k odstupom kotla](active-design.md) ostáva v platnosti.
* **Prechádzka.** Postava prešla z technickej miestnosti [cez bočné dvere a bránku](../output/unreal/final-20261220-r20-audit/HomeQA-Side-cca21ed8-c2d1-4116-9960-a5f52d4bf1e7/test.json) k ulici a späť. Trasa mala 13,65 m a 798 vzoriek. Ďalšie skúšky overili [vstup do pracovne](../output/unreal/final-20261220-r20-audit/HomeQA-Office-7a932a7a-ff06-4cf9-9b14-7a3d409dc8b9/test.json) aj cestu cez vonkajšie dvere v rozložení [V rade](../output/unreal/dom-vstup-20261220-r20/qa/HomeQA-Boiler-502f233f-05da-4382-b11a-04e7737941e2/walkDefault/test.json) a [pri prepnutí kúrenia](../output/unreal/dom-vstup-20261220-r20/qa/HomeQA-Boiler-502f233f-05da-4382-b11a-04e7737941e2/walk/test.json).
* **Overenie aplikácie.** Po [importe](../output/unreal/dom-vstup-20261220-r20/visual-import-report.json) sa uložilo a znova načítalo 6 832 objektov. Oproti R19 sa zmenilo 26 objektov a pribudol jeden kolízny objem. [Porovnanie záberov](../output/unreal/final-20261220-r20-audit/render-comparison.json) zahŕňa 24 pohľadov pred inštaláciou a po nej. Skúšky preverili [štart prechádzky](../output/unreal/dom-vstup-20261220-r20/qa/interactive-play-1797760395884-1e92bf00-a626-430d-9618-9fcd89e7125f/suite.json), [panel Môj dom](../output/unreal/dom-vstup-20261220-r20/qa/interactive-pause-1797760317563-57676b44-14ad-49d5-8d3e-a0594ccd69b4/suite.json) a [ovládanie 211 prvkov](../output/unreal/dom-vstup-20261220-r20/qa/HomeQA-Boiler-502f233f-05da-4382-b11a-04e7737941e2/controls/test.json) vrátane šiestich kontrol technickej miestnosti a 21 snímok zariadení. Išlo o automatizované skúšky a vizuálnu kontrolu záberov.
* **Obnova.** Všetkých 6 304 súborov zo [skúšobnej obnovy](../output/unreal/final-20261220-r20-audit/restore-r20.log) sa zhodovalo so zdrojovým projektom. Po rozbalení sme overili podpis a zhodu obsahu [balíka R20](../output/unreal/final-20261220-r20-audit/final-package.json) aj [zálohy R19](../output/unreal/final-20261220-r20-audit/previous-package.json). Po [odstránení dočasných výstupov](../output/unreal/final-20261220-r20-audit/cleanup-done.json) zostala v [registrácii macOS](../output/unreal/final-20261220-r20-audit/ls-verified.txt) iba aplikácia `/Applications/Dom.app`. Zo skratiek sa otvorili [pracovňa zvonka](../output/unreal/final-20261220-r20-audit/installed-office-launcher.png), [detail pňa](../output/unreal/final-20261220-r20-audit/installed-axe-launcher.png), [bočný vstup](../output/unreal/final-20261220-r20-audit/installed-gate-launcher.png) a [klimatizácia obývačky](../output/unreal/final-20261220-r20-audit/installed-ac-launcher.png).

## Predchádzajúci Dom R19 z 20. decembra 2026

[Inštalácia](../output/unreal/dom-technicka-20261220-r19/native-installed-review.json) a [editovateľná scéna R19](../output/unreal/dom-technicka-20261220-r19/editable-pin.json) používali rovnakú mapu C/B/B. [Nové rozloženie](../output/unreal/dom-technicka-20261220-r19/Nahlady/13-kurenie.png) zachováva priamy prechod od bočných dverí. Na [priečke pri WC](../output/unreal/dom-technicka-20261220-r19/Nahlady/07-stena-pri-wc.png) zostal zavesený bojler. **Odstupy kotla nevyhovujú návodu výrobcu.** Rozmery sú v [hlavnom návrhu](active-design.md).

* [Meranie po otvorení mapy](../output/unreal/final-20261220-r19-audit/side-clearance.json) potvrdilo os bočných dverí, chodníka a bránky Y 9 950 mm. Pri [importe z R18](../output/unreal/dom-technicka-20261220-r19/visual-import-report.json) sa odstránili jednotka rekuperácie, regál a príslušná textília. V novej mape zostalo 6 831 objektov.
* Postava prešla dverami na dvor oboma smermi v skúške [V rade](../output/unreal/dom-technicka-20261220-r19/qa/HomeQA-Boiler-c8f2d053-b666-459c-ad2d-f281d2a0ebfe/walkDefault/test.json) aj [pri prepnutí kúrenia](../output/unreal/dom-technicka-20261220-r19/qa/HomeQA-Boiler-c8f2d053-b666-459c-ad2d-f281d2a0ebfe/walk/test.json). Obe trasy mali 14 krokov. [Trasa cez otvorenú bránku](../output/unreal/final-20261220-r19-audit/HomeQA-Side-4e66da8f-cabf-4f37-ac5b-49baa2c07000/test.json) zaznamenala 798 vzoriek v deviatich krokoch. Samostatná [trasa do pracovne](../output/unreal/final-20261220-r19-audit/HomeQA-Office-11c04592-3fe2-4aab-a2a8-8551059cf1e0/test.json) mala 634 vzoriek.
* [Ovládanie v aplikácii](../output/unreal/dom-technicka-20261220-r19/qa/HomeQA-Boiler-c8f2d053-b666-459c-ad2d-f281d2a0ebfe/controls/test.json) zahŕňalo 211 prvkov, šesť kontrol technickej miestnosti a 21 snímok zariadení. Skontrolovali sme [štart v obývačke](../output/unreal/dom-technicka-20261220-r19/qa/interactive-play-1797753270798-109c3334-7214-483f-b4f4-beb69b96314f/suite.json), [panel Môj dom](../output/unreal/dom-technicka-20261220-r19/qa/interactive-pause-1797753222236-8107f02e-e3d7-4889-8cae-ae0515303dd2/suite.json) aj [skratku miestnosti](../output/unreal/final-20261220-r19-audit/installed-technical-launcher.png). Išlo o automatizované skúšky v hre a vizuálnu kontrolu snímok. Fyzické ovládanie a výkon hardvéru sa nehodnotili.
* [Skúšobná obnova](../output/unreal/final-20261220-r19-audit/restore-r19.log) porovnala všetkých 6 287 súborov s editovateľným projektom. [Podpísaná aplikácia R19](../output/unreal/final-20261220-r19-audit/final-package.json) a [záloha R18](../output/unreal/final-20261220-r19-audit/previous-package.json) sa po rozbalení zhodovali s príslušnými balíkmi. [Čistenie](../output/unreal/final-20261220-r19-audit/cleanup-done.json) odstránilo deväť dočasných výstupov. Po čistení zostala v [registrácii macOS](../output/unreal/final-20261220-r19-audit/ls-verified.txt) iba `/Applications/Dom.app` a opakovaná kontrola podpisu, obsahu i verzie prešla. Zo skratiek sa otvorilo [WC](../output/unreal/final-20261220-r19-audit/installed-wc-launcher.png), [práčovňa](../output/unreal/final-20261220-r19-audit/installed-bath-launcher.png) a [bočný vstup](../output/unreal/final-20261220-r19-audit/installed-gate-launcher.png).

## Predchádzajúci Dom R18 z 20. decembra 2026

[Inštalácia R18](../output/unreal/dom-pult-20261220-r18/native-installed-review.json) používala mapu C/B/B pred posunom priečok. [Pohľad zhora](../output/unreal/dom-pult-20261220-r18/Nahlady/31-strecha.png) ukazuje pultovú strechu bez stredového hrebeňa. [Pri kláte](../output/unreal/dom-pult-20261220-r18/Nahlady/28-drevnik-L.png) vidno vyššiu otvorenú hranu oboch ramien. Na Macu ju ukáže aj [skratka strechy](../output/unreal/dom-pult-20261220-r18/Otvorit-strechu-drevnika.command).

* [Meranie po opätovnom otvorení mapy](../output/unreal/final-20261220-r18-audit/side-clearance.json) potvrdilo pokles krytiny z 1 590 na 1 515 mm nad základňou stojana. Dlhé rameno klesá k bočnému plotu na hĺbke 970 mm (7,73 %), krátke k čelnému na hĺbke 485 mm (15,46 %). Spoločná uhlopriečka spája oba rohy bez otvoru. Pred bránkou ostáva voľných 1 700 mm a štrkový pás pri dome má 450 mm. Overenie sa týka geometrie. Kapacitu odtoku, oplechovanie a odvedenie vody na vlastnom pozemku treba doriešiť pri realizácii.
* [Kontrola modelu](../output/unreal/dom-pult-20261220-r18/visual-import-report.json) overila zhodu 392 orientovaných trojuholníkov s webovým modelom. Zmenila sa geometria strechy na jedinom objekte zo 6 834. Zostalo všetkých 56 pohľadov, pôvodný materiál aj kolízie.
* Postava prešla [cez bočnú bránku](../output/unreal/final-20261220-r18-audit/HomeQA-Side-2298fefe-fcb8-4f6b-a447-71afb1e01873/test.json) aj [cez dvere pracovne](../output/unreal/final-20261220-r18-audit/HomeQA-Office-d18efcf3-e7e5-4a48-90a5-5e281818754f/test.json) v oboch smeroch. Ďalšie skúšky overili [ovládanie 211 prvkov](../output/unreal/dom-pult-20261220-r18/qa/HomeQA-Boiler-98ea9a1c-0485-4545-b271-925a705e1a08/controls/test.json), [otvorenú bránku](../output/unreal/dom-pult-20261220-r18/Nahlady/27-otvorena-branka.png) a priechod technickou miestnosťou [v hlavnom rozložení](../output/unreal/dom-pult-20261220-r18/qa/HomeQA-Boiler-98ea9a1c-0485-4545-b271-925a705e1a08/walkDefault/test.json) aj [s prepnutím na pôvodné](../output/unreal/dom-pult-20261220-r18/qa/HomeQA-Boiler-98ea9a1c-0485-4545-b271-925a705e1a08/walk/test.json).
* Pri [štarte](../output/unreal/dom-pult-20261220-r18/qa/interactive-play-1797749096491-484a4c6e-254a-49de-8ba0-3592ff6299ff/native/runtime.json) sa otvorila prechádzka v obývačke. [Panel Môj dom](../output/unreal/dom-pult-20261220-r18/qa/interactive-pause-1797749050030-d92cebe8-cd36-4284-8ce7-c22a11c47a85/suite.json) sa otvoril v pozastavenej hre. Skúšky používali automatické vstupy v Unreal Engine. Výkon ani fyzická klávesnica sa samostatne nemerali.
* [Obnova scény](../output/unreal/final-20261220-r18-audit/restore-r18.log) porovnala všetkých 6 240 súborov s editovateľným projektom. [Podpísaná aplikácia R18](../output/unreal/final-20261220-r18-audit/final-package.json) a [záloha R17](../output/unreal/final-20261220-r18-audit/previous-package.json) majú samostatné archívy. [Postup obnovy](unreal-main-recovery.md) obsahuje aj kontrolné súčty.

## Predchádzajúci Dom R17 z 20. decembra 2026

[Záznam inštalácie R17](../output/unreal/dom-drevnik-20261220-r17/native-installed-review.json) zachytáva vydanie s predĺženým drevníkom, pôvodnou sedlovou strechou a dlažbou okolo kláta.

* [Strecha zhora](../output/unreal/dom-drevnik-20261220-r17/Nahlady/31-strecha.png) spája obe ramená do L. [Od kláta](../output/unreal/dom-drevnik-20261220-r17/Nahlady/28-drevnik-L.png) vidno spoločný roh, dlažbu aj jej napojenie na štrkový pás pri pracovni. Dlhé rameno meria 5 870 mm. Pri čelnom plote pribúda ďalších 1 450 mm na dva jednoradové diely.
* [Meranie po importe](../output/unreal/final-20261220-r17-audit/side-clearance.json) potvrdilo voľný štrkový pás široký 450 mm, 80 mm k stĺpiku a 1 700 mm voľnej šírky pred bránkou. Medzi kôrou [kláta](../output/unreal/dom-drevnik-20261220-r17/Nahlady/29-klat.png) a stojanom ostáva približne 713 mm. Z priestoru dlažby sa odstránilo 590 rastlín. [Rozsah posúdenia](active-design.md) sa týka geometrie modelu.
* [Skúška prechodu](../output/unreal/final-20261220-r17-audit/HomeQA-Side-535af6c6-cb78-41ca-8021-b22a956a0b77/test.json) zaznamenala v 9 krokoch a 804 vzorkách cestu z technickej miestnosti cez dvere EAST-03 a [otvorenú bránku](../output/unreal/dom-drevnik-20261220-r17/Nahlady/27-otvorena-branka.png) von aj späť. [V pracovni](../output/unreal/final-20261220-r17-audit/HomeQA-Office-946d2cf0-4034-4a17-bcc5-f5c568c1815a/test.json) prešla trasa cez dvere v oboch smeroch vrátane kontroly zatvoreného krídla. V ušiaku sa otestovalo sadnutie a vstávanie pri výškach [161 cm](../output/unreal/dom-drevnik-20261220-r17/Nahlady/23-usiak-161.png) a [198 cm](../output/unreal/dom-drevnik-20261220-r17/Nahlady/24-usiak-198.png).
* [Ovládanie](../output/unreal/dom-drevnik-20261220-r17/qa/HomeQA-Boiler-29f68e0e-385b-4a59-a09a-cfaa80e4e158/controls/test.json) zahŕňalo 211 prvkov, šesť kontrol technickej miestnosti a pohyb bránky. Prešla trasa [bez zmeny rozloženia](../output/unreal/dom-drevnik-20261220-r17/qa/HomeQA-Boiler-29f68e0e-385b-4a59-a09a-cfaa80e4e158/walkDefault/test.json) aj [s prepnutím na Pôvodné](../output/unreal/dom-drevnik-20261220-r17/qa/HomeQA-Boiler-29f68e0e-385b-4a59-a09a-cfaa80e4e158/walk/test.json) a opätovným vstupom.
* Pri prvej skúške štartu nebolo okno v popredí. Pri [opakovanom štarte](../output/unreal/dom-drevnik-20261220-r17/qa/interactive-play-1797747135111-2f7a5004-c0c6-47d8-942c-c5de2d7bbb9d/native/runtime.json) mala aplikácia popredie, aktívne okno aj zameranie klávesnice v scéne vo všetkých 240 vzorkách. [Panel Môj dom](../output/unreal/dom-drevnik-20261220-r17/qa/interactive-pause-1797747024870-89a282c0-32e5-469f-b3a4-1389104764b8/suite.json) sa otvoril v pozastavenej hre. Ide o automatické skúšky v Unreal Engine. Výkon a ovládanie fyzickou klávesnicou sa samostatne nemerali.
* [Mapa po opätovnom otvorení](../output/unreal/dom-drevnik-20261220-r17/visual-import-report.json) má 6 834 objektov a 56 pohľadov. [Skúšobná obnova](../output/unreal/final-20261220-r17-audit/restore-r17.log) potvrdila zhodu všetkých 6 239 súborov s editovateľným projektom. [Podpísaný balík](../output/unreal/final-20261220-r17-audit/final-package.json) a [editovateľný projekt](unreal-main-recovery.md) majú samostatné archívy.

## Predchádzajúci Dom R16 z 20. decembra 2026

[Kontrola po inštalácii R16](../output/unreal/dom-woodcourt-20261220-r16/native-installed-review.json) zachytáva skoršiu verziu s plným plotom, kratším drevníkom pri bočnom plote a klátom v tráve.

* [Drevník do L](../output/unreal/dom-woodcourt-20261220-r16/Nahlady/28-drevnik-L.png) má pri bočnom plote štyri dvojradové polia a pri [plnom čelnom plote](../output/unreal/dom-woodcourt-20261220-r16/Nahlady/30-plny-plot.png) dve jednoradové polia. Naľavo od domu zostali lamely. [Pohľad od komína](../output/unreal/dom-woodcourt-20261220-r16/Nahlady/26-drevnik.png) ukazuje prístup k obom ramenám.
* [Meranie po importe](../output/unreal/final-20261220-r16-audit/side-clearance.json) potvrdilo približne 724 mm medzi kôrou [kláta](../output/unreal/dom-woodcourt-20261220-r16/Nahlady/29-klat.png) a dlhým ramenom a 1 121 mm medzi koncom poriska a krátkym ramenom. Medzi krátkym ramenom a fasádou je 140 mm. Ide o vzdialenosti medzi pevnými časťami v zobrazenom stave. Priestor na švih sekery sa neposudzoval.
* [Mapa po opätovnom otvorení](../output/unreal/dom-woodcourt-20261220-r16/visual-import-report.json) má 6 832 objektov a 55 pohľadov. [Skúšobná obnova](../output/unreal/final-20261220-r16-audit/restore-r16.log) porovnala všetkých 6 234 súborov s editovateľným projektom. [Podpísané balíky](../output/unreal/final-20261220-r16-audit/installed-archive.log) v archívoch R16 a R15 sa po rozbalení zhodovali s príslušnými aplikáciami.
* [Cesta cez bočnú bránku](../output/unreal/final-20261220-r16-audit/HomeQA-Side-d12da6b1-8c0a-4881-92f0-1f377f1afb6a/test.json) preverila v 9 krokoch a 804 vzorkách prechod z technickej miestnosti cez EAST-03 po chodníku von a späť. [V pracovni](../output/unreal/final-20261220-r16-audit/HomeQA-Office-adf4b11f-0fd5-45ba-a55e-c5c471294397/test.json) postava prešla dverami v oboch smeroch. Sadnutie do ušiaka, opretie nôh o podnožku a vstávanie prešli pri výškach [161 cm](../output/unreal/dom-woodcourt-20261220-r16/Nahlady/23-usiak-161.png) a [198 cm](../output/unreal/dom-woodcourt-20261220-r16/Nahlady/24-usiak-198.png).
* [Skúška ovládania](../output/unreal/dom-woodcourt-20261220-r16/qa/HomeQA-Boiler-c32582bc-9509-4186-b91e-53e5e1e81b72/controls/test.json) zahŕňala 211 prvkov, z toho 132 pohyblivých prvkov, 15 svetiel a 19 dverí. [Bez prepnutia](../output/unreal/dom-woodcourt-20261220-r16/qa/HomeQA-Boiler-c32582bc-9509-4186-b91e-53e5e1e81b72/walkDefault/test.json) aj [s prepnutím](../output/unreal/dom-woodcourt-20261220-r16/qa/HomeQA-Boiler-c32582bc-9509-4186-b91e-53e5e1e81b72/walk/test.json) sa postava dostala z kuchyne cez technickú miestnosť von a späť. Po návšteve s rozložením **Pôvodné** sa pri návrate obnovilo rozloženie **V rade**.
* [Bežný štart](../output/unreal/dom-woodcourt-20261220-r16/qa/interactive-play-1797744225882-507ea211-b06f-4ac9-b703-1ecb896a75c2/native/runtime.json) otvoril prechádzku v obývačke. Unreal zaznamenal aktívne okno aj klávesnicový vstup v scéne vo všetkých 240 vzorkách. [Panel Môj dom](../output/unreal/dom-woodcourt-20261220-r16/qa/interactive-pause-1797744179801-68ce48f5-5c2e-44da-ace8-0e1d6f80df20/native/runtime.json) prešiel všetkými 17 krokmi. Skratky [Drevník](../output/unreal/final-20261220-r16-audit/installed-rack-launcher.png), [Klát](../output/unreal/final-20261220-r16-audit/installed-axe-launcher.png) a [Plný plot](../output/unreal/final-20261220-r16-audit/installed-privacy-launcher.png) otvorili zodpovedajúce pohľady v nainštalovanej aplikácii. Po odstránení dočasných zostáv eviduje [Launch Services](../output/unreal/final-20261220-r16-audit/final-ls.txt) pod identifikátorom `local.brezi.twin` iba `/Applications/Dom.app`. Skúšky boli automatizované. Fyzické ovládanie a výkon sa nehodnotili.

## Predchádzajúci Dom R15 z 19. decembra 2026

[Kontrola po inštalácii R15](../output/unreal/dom-access-20261219-r15/native-installed-review.json) zachytáva vydanie s možnosťou sadnúť si do ušiaka, so zarovnanou bránkou a skráteným drevníkom.

* [Mapa po uložení a opätovnom otvorení](../output/unreal/dom-access-20261219-r15/visual-import-report.json) má 6 826 objektov a 52 pohľadov. Skúšobná obnova projektu overila 6 230 súborov.
* V pracovni si postava pri výškach [161 cm](../output/unreal/dom-access-20261219-r15/Nahlady/23-usiak-161.png) aj [198 cm](../output/unreal/dom-access-20261219-r15/Nahlady/24-usiak-198.png) sadla do ušiaka, vyložila si nohy na podnožku a vstala na pôvodnom mieste. Skúška zahŕňala aj pracovné kreslo. Záznamy pre [nižšiu](../output/unreal/dom-access-20261219-r15/qa/HomeQA-Boiler-7f723e07-ebef-4ee7-80c8-7a7e0aa1e05f/reading161/test.json) a [vyššiu postavu](../output/unreal/dom-access-20261219-r15/qa/HomeQA-Boiler-7f723e07-ebef-4ee7-80c8-7a7e0aa1e05f/reading198/test.json) obsahujú súradnice bedier, oboch kolien, členkov a špičiek topánok.
* [Bočný vstup](../output/unreal/dom-access-20261219-r15/Nahlady/25-branka.png) má bránku, chodník a dvere v osi Y 9 750 mm. [Meranie po importe](../output/unreal/final-20261219-r15-audit/side-clearance.json) potvrdilo aj koniec [drevníka](../output/unreal/dom-access-20261219-r15/Nahlady/26-drevnik.png) v Y 7 622 mm. V pozdĺžnom smere je to 100 mm pred úrovňou najbližšieho okraja konzoly komína.
* [Skúška cez bočnú bránku](../output/unreal/final-20261219-r15-audit/HomeQA-Side-424a2474-f577-452f-ad97-d231a1a2e059/test.json) zahŕňala 9 krokov a 804 vzoriek. Postava prešla z technickej miestnosti cez dvere EAST-03 aj otvorenú bránku na chodník a späť. V oboch smeroch ostala v páse širokom 60 cm. Bránku otvoril príkaz ovládania domu. [Skúška prechodu do pracovne](../output/unreal/final-20261219-r15-audit/HomeQA-Office-8e469af6-f222-4f08-8f28-d4b32281696f/test.json) preverila dvere DOOR-102-104 v oboch smeroch.
* [Kontrola vybavenia](../output/unreal/dom-access-20261219-r15/qa/HomeQA-Boiler-7f723e07-ebef-4ee7-80c8-7a7e0aa1e05f/controls/test.json) zahŕňala 211 prvkov vrátane 132 pohyblivých prvkov, 15 svetiel a 19 dverí. Pri [prechode bez prepnutia](../output/unreal/dom-access-20261219-r15/qa/HomeQA-Boiler-7f723e07-ebef-4ee7-80c8-7a7e0aa1e05f/walkDefault/test.json) aj pri [prechode s prepnutím](../output/unreal/dom-access-20261219-r15/qa/HomeQA-Boiler-7f723e07-ebef-4ee7-80c8-7a7e0aa1e05f/walk/test.json) sa postava dostala z kuchyne von a späť cez technickú miestnosť. Po prepnutí na **Pôvodné** sa vonku panel skryl a pri návrate sa obnovilo rozloženie **V rade**.
* [Pri štarte](../output/unreal/dom-access-20261219-r15/qa/interactive-play-1797695803939-0f81359b-81e7-4616-9f41-6f177a76add6/native/runtime.json) bolo okno hry aktívne a prechádzka mala klávesnicový vstup vo všetkých 240 vzorkách. [Panel Môj dom](../output/unreal/dom-access-20261219-r15/qa/interactive-pause-1797695852668-8a669c30-e1d1-4776-960c-87843cfad4f6/native/runtime.json) prešiel všetkými 17 krokmi. Unreal pri zachytení oboch snímok hlásil aktívne rozhranie. Samostatné meranie na úrovni macOS nezaznamenalo aplikáciu v popredí ani v jednej z 240 vzoriek pri oboch skúškach. Fyzické ovládanie a výkon preto z tohto behu nehodnotíme.

## Predchádzajúci Dom R14 z 19. decembra 2026

[Kontrola po inštalácii R14](../output/unreal/dom-reading-20261219-r14/native-installed-review.json) zachytáva vydanie s novým ušiakom a sprchou na stene pri technickej miestnosti.

* [Mapa po uložení a opätovnom otvorení](../output/unreal/dom-reading-20261219-r14/visual-import-report.json) má 6 828 objektov a 50 pohľadov. Štyri časti sprchy zmenili polohu. Pribudli rozety, prívody, úchyt a krátke spojenie ramena s hlavicou. Zostavenie pre macOS zahŕňa novú polohu ovládania aj prúdu vody. Skúšobná obnova projektu overila 6 206 súborov.
* [Sprchová súprava](../output/unreal/dom-reading-20261219-r14/Nahlady/22-sprcha.png) je pri technickej miestnosti. [Kontrola modelu](../output/unreal/final-20261219-r14-audit/shower-clearance.json) potvrdila dosadnutie roziet na obklad a rozstup prívodov 150 mm. Hlavica je na osi X 27 020 a Y 7 224 mm. V modeli siaha efekt dopadu vody s priemerom 470 mm najbližšie 93 mm od okraja sprchovej plochy. Skutočný rozstrek vody sme nemerali.
* [Ušiak a podnožka](../output/unreal/dom-reading-20261219-r14/Nahlady/20-pracovna.png) majú zhodnú geometriu s webovou pracovňou. [Meranie po importe](../output/unreal/final-20261219-r14-audit/reading-clearance.json) overilo 32 častí a 38 102 vrcholov. Sedadlo je vo výške 450 mm, podnožka 410 mm. Medzi oboma dielmi je v osi sedenia 199 mm. Nad operadlom ostáva 1 120 mm po klimatizáciu. Postava oba diely obchádza. Na sadnutie jej stále slúži pracovná stolička.
* [Skúška prechodu do pracovne](../output/unreal/final-20261219-r14-audit/HomeQA-Office-89e5fc8e-e470-471d-b398-9232833e7423/test.json) preverila dvere DOOR-102-104 v oboch smeroch. Postava dvakrát otvorila a raz zatvorila dvere. Počas 8 krokov sa uložilo 634 vzoriek.
* [Kontrola vybavenia](../output/unreal/dom-reading-20261219-r14/qa/HomeQA-Boiler-aebab33c-a637-4dfe-8324-933e231eaf23/controls/test.json) zahŕňala 210 prvkov vrátane 132 pohyblivých prvkov, 15 svetiel a 19 dverí. Sprchu ovláda batéria na novej strane. [Snímka zapnutej sprchy](../output/unreal/dom-reading-20261219-r14/Nahlady/23-sprcha-voda.png) je jedným z 21 záberov zariadení. Na snímke tečie voda z hlavice pri technickej miestnosti.
* Pri [prechode bez prepnutia](../output/unreal/dom-reading-20261219-r14/qa/HomeQA-Boiler-aebab33c-a637-4dfe-8324-933e231eaf23/walkDefault/test.json) aj pri [prechode s prepnutím](../output/unreal/dom-reading-20261219-r14/qa/HomeQA-Boiler-aebab33c-a637-4dfe-8324-933e231eaf23/walk/test.json) merala trasa z kuchyne von a späť 15,74 m. Každý beh obsahoval 14 krokov a 1 200 vzoriek. Postava sa v oboch smeroch zmestila do pásu širokého 60 cm. Po prepnutí na **Pôvodné** sa vonku panel skryl a pri návrate sa obnovilo rozloženie **V rade**.
* Prvé skúšobné okno kandidáta sa zavrelo pred záznamom snímky. Kontrola pri opakovanom štarte aj po inštalácii potvrdila, že hra zostala v popredí s aktívnou klávesnicou počas všetkých 240 vzoriek. Panel **Môj dom** prešiel 17 automatizovanými krokmi v popredí. Fyzické ovládanie panela ani výkon sa nehodnotili.

## Predchádzajúci Dom R13 z 19. decembra 2026

[Kontrola po inštalácii R13](../output/unreal/dom-office-20261219-r13/native-installed-review.json) zachytáva vydanie s klimatizáciou v pracovni a plnou bočnou stenou bez okna.

* [Mapa po uložení a opätovnom otvorení](../output/unreal/dom-office-20261219-r13/visual-import-report.json) má 6 826 objektov. Z bočného okna EAST-01 sa odstránilo 52 objektov vrátane parapetov, závesov, koľajnice, žalúzií, skla a jeho odrazu. Murivo aj izolácia nadväzujú na preklad. Všetkých 41 objektov pevného okna FRONT-07 ostalo zachovaných. Skúšobná obnova editovateľného projektu overila 6 200 súborov.
* [Pohľad do pracovne](../output/unreal/dom-office-20261219-r13/Nahlady/20-pracovna.png) a [bočná fasáda](../output/unreal/dom-office-20261219-r13/Nahlady/21-pracovna-zvonka.png) zobrazujú novú stenu. [Kontrola modelu](../output/unreal/final-20261219-r13-audit/office-clearance.json) potvrdila 105 mm voľna nad klimatizáciou a 348 mm ku skrini. Sedadlo je vo výške 430 mm, všetky štyri dubové nohy sa dotýkajú podlahy. Postava kreslo obchádza. Na sadnutie jej stále slúži pracovná stolička.
* [Skúška prechodu do pracovne](../output/unreal/final-20261219-r13-audit/HomeQA-Office-606c612f-6a86-4a90-8226-8c96f9fffe86/test.json) preverila dvere DOOR-102-104 v oboch smeroch. Postava dvakrát otvorila a raz zatvorila dvere. Počas 8 krokov sa uložilo 634 vzoriek.
* [Kontrola vybavenia](../output/unreal/dom-office-20261219-r13/qa/HomeQA-Boiler-662c6175-3ea2-4b06-9aac-ff7c49950b1f/controls/test.json) zahŕňala 210 prvkov vrátane 132 pohyblivých prvkov, 15 svetiel a 19 dverí. Ovládanie už neobsahuje päť akcií zrušeného okna. Žalúzie, ich náklon a závesy predného okna zostávajú funkčné.
* Pri [prechode bez prepnutia](../output/unreal/dom-office-20261219-r13/qa/HomeQA-Boiler-662c6175-3ea2-4b06-9aac-ff7c49950b1f/walkDefault/test.json) aj pri [prechode s prepnutím](../output/unreal/dom-office-20261219-r13/qa/HomeQA-Boiler-662c6175-3ea2-4b06-9aac-ff7c49950b1f/walk/test.json) merala trasa z kuchyne von a späť 15,74 m. Každý beh obsahoval 14 krokov a 1 200 vzoriek. Postava sa v oboch smeroch zmestila do pásu širokého 60 cm. Po prepnutí na **Pôvodné** sa vonku panel skryl a pri návrate sa obnovilo rozloženie **V rade**.
* Pri prvej skúške štartu prešlo okno hry na pozadie. Pri opakovanom štarte v režime Metal zostalo v popredí s aktívnou klávesnicou počas všetkých 240 vzoriek. Panel **Môj dom** prešiel 17 automatizovanými krokmi. V popredí bol počas 138 z 240 vzoriek. Fyzické ovládanie panela ani výkon sa nehodnotili.

## Predchádzajúci Dom R12 z 19. decembra 2026

[Kontrola po inštalácii R12](../output/unreal/dom-kitchen-20261219-r12/native-installed-review.json) zachytáva vydanie s odťahom digestora a klimatizáciou nad dverami do technickej miestnosti.

* [Mapa po uložení a opätovnom otvorení](../output/unreal/dom-kitchen-20261219-r12/visual-import-report.json) má 6 870 objektov. Pribudlo šesť modelov a tri kamery. Desať dielov recirkulačnej mriežky v hornej skrinke je skrytých. Kolízie, 44 doterajších pohľadov aj kód aplikácie zostali nezmenené. Skúšobná obnova editovateľného projektu overila 6 192 súborov.
* [Vnútorná klimatizácia](../output/unreal/dom-kitchen-20261219-r12/Nahlady/17-klimatizacia.png) je nad dverami v kuchyni vo výške 2 620 až 2 915 mm. Na opačnej strane steny vedie [potrubie s priemerom 150 mm](../output/unreal/dom-kitchen-20261219-r12/Nahlady/18-odtah.png) do [výustky nad vonkajšími jednotkami](../output/unreal/dom-kitchen-20261219-r12/Nahlady/19-vyustka.png). Po opätovnom načítaní mapy [meranie](../output/unreal/final-20261219-r12-audit/door-clearance.json) potvrdilo 561 mm od hornej jednotky po spodok výustky a 130 mm po bočný okraj dverného otvoru.
* Klimatizácia začína 520 mm nad rámom, od skrinky ju delí 81 mm. Nad ňou zostáva 296 mm po šikmý strop. V technickej miestnosti je spodok odťahu aspoň 214 mm nad rámom a 304 mm nad pôvodným regálom. Skúška 38 kuchynských mechanizmov po 133 polohách neodhalila kolíziu s novými prvkami.
* Potrubie a manžety znázorňujú trasu. Konštrukcie ostávajú v modeli súvislé. Pred realizáciou treba preveriť výrezy, prívod vzduchu, umiestnenie výustky a [súbeh spotrebičov](active-design.md).
* Pri [prechode bez prepnutia](../output/unreal/dom-kitchen-20261219-r12/qa/HomeQA-Boiler-1ad1bb02-3e5a-4cb2-acf5-cbde132ad0b7/walkDefault/test.json) aj pri [prechode s prepnutím](../output/unreal/dom-kitchen-20261219-r12/qa/HomeQA-Boiler-1ad1bb02-3e5a-4cb2-acf5-cbde132ad0b7/walk/test.json) merala trasa z kuchyne von a späť 15,74 m. Každý beh obsahoval 14 krokov a 1 200 vzoriek. Postava sa v oboch smeroch zmestila do pásu širokého 60 cm. Po prepnutí na **Pôvodné** sa vonku panel skryl a pri návrate sa obnovilo rozloženie **V rade**.
* [Kontrola vybavenia](../output/unreal/dom-kitchen-20261219-r12/qa/HomeQA-Boiler-1ad1bb02-3e5a-4cb2-acf5-cbde132ad0b7/controls/test.json) zahŕňala 215 prvkov, z toho 135 pohyblivých prvkov, 15 svetiel a 19 dverí. Pri šiestich prepnutiach sa overilo vybavenie v oboch rozloženiach. Pri bežnom štarte v režime Metal zostalo okno hry aktívne počas všetkých 240 vzoriek. Panel **Môj dom** dvakrát prešiel 17 automatizovanými krokmi na pozadí. Fyzické ovládanie panela ani výkon sa nehodnotili.

## Predchádzajúci Dom R11 z 19. decembra 2026

[Kontrola po inštalácii R11](../output/unreal/dom-centered-20261219-r11/native-installed-review.json) zachytáva vydanie s bojlerom v strede medzi nádržou a rekuperáciou.

* Po opätovnom otvorení v editore obsahuje [mapa R11](../output/unreal/dom-centered-20261219-r11/visual-import-report.json) všetkých 6 864 objektov z R10. Zmenilo sa šesť modelov s časťami bojlera a jeho kolízna obálka. Prechody, kamery a kód aplikácie zostali rovnaké. Skúšobná obnova editovateľného projektu overila 6 185 súborov.
* [Bojler medzi nádržou a rekuperáciou](../output/unreal/dom-centered-20261219-r11/Nahlady/07-stena-pri-wc.png) sa spolu s kotvami a piatimi vývodmi posunul o 190 mm ku kuchyni. [Meranie po načítaní](../output/unreal/final-20261219-r11-audit/door-clearance.json) potvrdilo **210 mm po oboch stranách** v pôdoryse. Po obruč nádrže je v priemete približne 209 mm. Pod bojlerom je voľných 540 × 520 × 1 200 mm.
* Na servis elektroniky rekuperácie chýba 190 mm do [odporúčaných približne 400 mm](active-design.md). Os najbližšej kotvy je 78 mm od konca priečky na strane WC. Pred montážou treba vyriešiť prístup k elektronike a overiť únosnosť priečky.
* Pri [prechode bez prepnutia](../output/unreal/dom-centered-20261219-r11/qa/HomeQA-Boiler-7f6c98c9-62e8-476c-8587-c6b2a891a8e5/walkDefault/test.json) aj pri [prechode s prepnutím](../output/unreal/dom-centered-20261219-r11/qa/HomeQA-Boiler-7f6c98c9-62e8-476c-8587-c6b2a891a8e5/walk/test.json) merala trasa z kuchyne von a späť 15,74 m. Každý beh obsahoval 14 krokov a 1 200 vzoriek. Postava sa v oboch smeroch zmestila do pásu širokého 60 cm. Po prepnutí na **Pôvodné** sa vonku panel skryl a pri návrate sa obnovilo rozloženie **V rade**.
* [Kontrola vybavenia](../output/unreal/dom-centered-20261219-r11/qa/HomeQA-Boiler-7f6c98c9-62e8-476c-8587-c6b2a891a8e5/controls/test.json) zahŕňala 215 prvkov, z toho 135 pohyblivých prvkov, 15 svetiel a 19 dverí. Pri šiestich prepnutiach sa overilo vybavenie v oboch rozloženiach. V režime Metal prešiel bežný štart s postavou aj skúška panela **Môj dom**. Výkon sa nemeral.

## Predchádzajúci Dom R10 z 19. decembra 2026

[Kontrola po inštalácii R10](../output/unreal/dom-facade-20261219-r10/native-installed-review.json) zachytáva vydanie s kotlom pri fasáde a bojlerom bližšie k akumulačnej nádrži.

* Po opätovnom otvorení v editore obsahuje [mapa R10](../output/unreal/dom-facade-20261219-r10/visual-import-report.json) všetkých 6 864 objektov z R9. Zmenilo sa 105 objektov vrátane kolízií. Nové zostavenie aplikácie upravuje ovládanie kotla, zdroj jeho svetla a polohy oboch variantov vybavenia. Skúšobná obnova editovateľného projektu overila 6 178 súborov.
* Na pohľade [od kuchyne](../output/unreal/dom-facade-20261219-r10/Nahlady/13-kurenie.png) stojí kotol pri fasáde a zásobník peliet medzi kotlom a akumulačnou nádržou. [Bojler a rekuperácia](../output/unreal/dom-facade-20261219-r10/Nahlady/07-stena-pri-wc.png) zostali na priečke s WC. [Bočné dvere a klimatizácie](../output/unreal/dom-facade-20261219-r10/Nahlady/09-klimatizacie.png) sú o 100 mm bližšie ku kuchyni. [Voľný kút](../output/unreal/dom-facade-20261219-r10/Nahlady/05-volny-kut.png) pri bočných dverách po prepnutí na **Pôvodné** zaberie [regál široký 450 mm](../output/unreal/dom-facade-20261219-r10/Nahlady/06-povodny-regal.png).
* [Kontrola pohybu](../output/unreal/final-20261219-r10-audit/door-clearance.json) zahŕňala po 133 polôh oboch dverí aj s kovaním. Motor končí 12 mm pred hranou otvoru. Pri pásme širokom 600 mm na osi krídla zostáva od motora 162 mm a od horáka 234 mm. Na osi voľného otvoru z pôdorysu sú tieto vzdialenosti 210 a 282 mm.
* Zo stredu miesta na plnenie peliet (X 26 560, Y 9 190 mm) je k zásobníku 515 mm a k šikmému podávaču približne 371 mm. Veko zostalo zatvorené. Model nesimuluje manipuláciu s vrecom. Medzi kotlom a obkladom zostáva iba 1 mm. [Montážne odstupy aj vedenie dymovodu](active-design.md) si vyžadujú ďalšiu úpravu.
* Pri [prechode bez prepnutia](../output/unreal/dom-facade-20261219-r10/qa/HomeQA-Boiler-6e3ee2b2-d872-4f3a-8688-93cc2d11d0e7/walkDefault/test.json) aj pri [prechode s prepnutím](../output/unreal/dom-facade-20261219-r10/qa/HomeQA-Boiler-6e3ee2b2-d872-4f3a-8688-93cc2d11d0e7/walk/test.json) merala trasa z kuchyne von a späť 15,74 m. Každý beh obsahoval 14 krokov a 1 200 vzoriek. Postava so šírkou kolízie 44 cm sa v oboch smeroch zmestila do oboch sledovaných pásov. Po prepnutí na **Pôvodné** sa vonku panel skryl a pri návrate sa obnovilo rozloženie **V rade**.
* [Kontrola vybavenia](../output/unreal/dom-facade-20261219-r10/qa/HomeQA-Boiler-6e3ee2b2-d872-4f3a-8688-93cc2d11d0e7/controls/test.json) zahŕňala 215 prvkov, z toho 135 pohyblivých prvkov, 15 svetiel a 19 dverí. Pri šiestich prepnutiach sa overila poloha kotla a jeho svetla, ovládanie rolety na skrini a šírka regála. V režime Metal prešiel bežný štart s postavou aj skúška panela **Môj dom**. Výkon sa nemeral.

## Predchádzajúci Dom R9 z 19. decembra 2026

[Kontrola po inštalácii R9](../output/unreal/dom-west-20261219-r9/native-installed-review.json) zachytáva vydanie so zásobníkom peliet pri fasáde a oboma zavesenými zariadeniami na priečke s WC.

* Po opätovnom otvorení v editore obsahuje [mapa R9](../output/unreal/dom-west-20261219-r9/visual-import-report.json) všetkých 6 864 objektov z R8. Zmenilo sa 26 objektov vrátane kolízií. Kód aplikácie zostal rovnaký ako pri R8. Skúšobná obnova editovateľného projektu overila 6 171 súborov.
* V pohľade [od bočných dverí na priečku s WC](../output/unreal/dom-west-20261219-r9/Nahlady/07-stena-pri-wc.png) sú vedľa seba akumulačná nádrž, bojler a rekuperácia. V [uvoľnenom kúte](../output/unreal/dom-west-20261219-r9/Nahlady/05-volny-kut.png) pri bočných dverách sa po prepnutí na **Pôvodné** zobrazí [regál](../output/unreal/dom-west-20261219-r9/Nahlady/06-povodny-regal.png).
* [Geometrická kontrola](../output/unreal/final-20261219-r9-audit/door-clearance.json) zahŕňala po 133 polôh oboch dverí aj s kovaním, štyri spínače a päť svetiel. Priamo pod bojlerom je voľných 520 × 540 × 1 200 mm. Od bojlera po rekuperáciu je 400 mm. Najbližší vypínač je od rekuperácie vzdialený 628 mm. Od obkladu sprchy je plášť nádrže vzdialený 36 mm a oceľová obruč približne 35 mm. Ide o merania modelu. Kotvenie, montážne odstupy a servis musí preveriť dodávateľ.
* Pri [prechode bez prepnutia](../output/unreal/dom-west-20261219-r9/qa/HomeQA-Boiler-ca3826b6-f6ed-476b-be37-eedbeb092d16/walkDefault/test.json) aj pri [prechode s prepnutím](../output/unreal/dom-west-20261219-r9/qa/HomeQA-Boiler-ca3826b6-f6ed-476b-be37-eedbeb092d16/walk/test.json) merala trasa z kuchyne von a späť 15,89 m. Každý beh obsahoval 14 krokov a 1 208 vzoriek. Postava so šírkou kolízie 44 cm sa pri prechode v oboch smeroch zmestila do pásu širokého 60 cm. Po prepnutí na **Pôvodné** sa vonku panel skryl a pri návrate sa obnovilo rozloženie **V rade**.
* [Kontrola vybavenia](../output/unreal/dom-west-20261219-r9/qa/HomeQA-Boiler-ca3826b6-f6ed-476b-be37-eedbeb092d16/controls/test.json) zahŕňala 215 prvkov, z toho 135 pohyblivých prvkov, 15 svetiel a 19 dverí. Pri šiestich kontrolách rozloženia sa overila aj funkčnosť rolety na skrini a správna poloha regála. V režime Metal prešiel bežný štart s postavou aj skúška panela **Môj dom**. Výkon sa nemeral.

## Predchádzajúci Dom R8 z 19. decembra 2026

[Kontrola po inštalácii R8](../output/unreal/dom-service-20261219-r8/native-installed-review.json) zachytáva vydanie s bojlerom a rekuperáciou po stranách dverí do kuchyne.

* Po opätovnom otvorení v editore obsahuje [mapa](../output/unreal/dom-service-20261219-r8/visual-import-report.json) všetkých 6 864 objektov z R7. Zmenilo sa 55 objektov. Obnova editovateľného projektu overila 6 160 súborov.
* V pohľade [od kotla na kuchynské dvere](../output/unreal/dom-service-20261219-r8/Nahlady/07-pri-kuchyni.png) je vľavo rekuperácia, vpravo bojler. Od zárubne zostáva 13 mm na strane rekuperácie a 54,5 mm na strane bojlera. Pod bojlerom je voľný priestor 520 × 540 × 1 200 mm.
* [Bočné dvere a klimatizácie](../output/unreal/dom-service-20261219-r8/Nahlady/09-klimatizacie.png) sú o ďalších 50 mm bližšie ku kuchyni. Od ostenia k [bojleru](../output/unreal/dom-service-20261219-r8/Nahlady/05-pri-dverach.png) zostáva 62 mm. V rozložení **Pôvodné** končí [regál široký 550 mm](../output/unreal/dom-service-20261219-r8/Nahlady/06-povodny-regal.png) 42 mm pred otvorom. [Kontrola pohybu](../output/unreal/final-20261219-r8-audit/door-clearance.json) overila na oboch dverách po 133 polôh vrátane kovania. Ide o vzorky digitálneho modelu. Odstupy pri montáži aj servise musí preveriť dodávateľ.
* Pri [prechode bez prepnutia](../output/unreal/dom-service-20261219-r8/qa/HomeQA-Boiler-08fd158e-9c65-4e67-8d7e-2f3b657cf88f/walkDefault/test.json) aj pri [prechode s prepnutím](../output/unreal/dom-service-20261219-r8/qa/HomeQA-Boiler-08fd158e-9c65-4e67-8d7e-2f3b657cf88f/walk/test.json) merala trasa z kuchyne von a späť 15,89 m. Každý beh obsahoval 14 krokov a 1 208 vzoriek. Postava so šírkou kolízie 44 cm sa pri prechode v oboch smeroch zmestila do pásu širokého 60 cm. Po prepnutí na **Pôvodné** sa vonku panel skryl a pri návrate sa obnovilo rozloženie **V rade**.
* [Kontrola vybavenia](../output/unreal/dom-service-20261219-r8/qa/HomeQA-Boiler-08fd158e-9c65-4e67-8d7e-2f3b657cf88f/controls/test.json) zahŕňala 215 prvkov, z toho 135 pohyblivých prvkov, 15 svetiel a 19 dverí. Pri šiestich kontrolách rozloženia sa overila aj funkčnosť rolety na skrini a správna poloha skráteného regála. V režime Metal prešiel bežný štart s postavou aj skúška panela **Môj dom**. Výkon sa nemeral.

## Predchádzajúci Dom R7 z 19. decembra 2026

[Kontrola po inštalácii R7](../output/unreal/dom-door-20261219-r7/native-installed-review.json) zachytáva vydanie s bojlerom na priečke s WC a prvým posunom bočných dverí.

* Po opätovnom otvorení v editore obsahuje [mapa](../output/unreal/dom-door-20261219-r7/visual-import-report.json) všetkých 6 864 objektov z R6. Záloha editovateľného projektu obsahuje 6 153 súborov.
* [Bočné dvere a obe klimatizácie](../output/unreal/dom-door-20261219-r7/Nahlady/09-klimatizacie.png) sú o 15 cm bližšie ku kuchyni. Vnútorné dvere zostali na mieste. V rozložení **V rade** je [miesto za dverami voľné](../output/unreal/dom-door-20261219-r7/Nahlady/05-volny-priestor.png). V rozložení **Pôvodné** má [regál pri kuchyni](../output/unreal/dom-door-20261219-r7/Nahlady/06-povodny-regal.png) šírku 60 cm, aby nezasahoval do otvoru.
* Pri [prechode bez prepnutia](../output/unreal/dom-door-20261219-r7/qa/HomeQA-Boiler-a2324865-ff4b-480f-ba8d-29dba1cbf9dc/walkDefault/test.json) zostala postava v [rozložení V rade](../output/unreal/dom-door-20261219-r7/qa/HomeQA-Boiler-a2324865-ff4b-480f-ba8d-29dba1cbf9dc/walkDefault/Saved/Diagnostics/region-ROOM-1-07.png). Pri bočných dverách sa jej kolízny objem so šírkou 44 cm v oboch smeroch zmestil do pásu širokého 60 cm. Počas celej skúšky zostala v kontakte s podlahou bez prieniku do prekážok.
* [Prechod s prepnutím](../output/unreal/dom-door-20261219-r7/qa/HomeQA-Boiler-648f9aee-4169-4c1c-9d66-e9b093913c41/walk/test.json) z kuchyne cez technickú von a späť meral 15,96 m pri 14 krokoch skúšky a 1 210 vzorkách. Po prepnutí na **Pôvodné** sa vonku panel skryl. Pri návrate sa obnovilo rozloženie **V rade**.
* [Kontrola vybavenia](../output/unreal/dom-door-20261219-r7/qa/HomeQA-Boiler-648f9aee-4169-4c1c-9d66-e9b093913c41/controls/test.json) zahŕňala 215 prvkov, z toho 135 pohyblivých prvkov, 15 svetiel a 19 dverí. Šesť kontrol rozloženia preverilo aj ovládanie a kolíziu skrine. Skriňa je dostupná iba v pôvodnom rozložení pri sprche. Ide o automatizované skúšky funkčnosti bez merania výkonu. [Pôdorys s vyznačenou trasou](http://localhost:5173/archiv/podorys/technicka?passage=1) zobrazuje [obmedzenia pri realizácii](active-design.md).

## Predchádzajúci Dom R6 z 19. decembra 2026

[Kontrola po inštalácii R6](../output/unreal/dom-dhw-20261219-r6/native-installed-review.json) zachytáva vydanie so závesným bojlerom pred posunom dverí.

* Po opätovnom otvorení obsahuje [mapa](../output/unreal/dom-dhw-20261219-r6/visual-import-report.json) rovnakých 6 864 objektov ako v R5. Zmenilo sa šesť objektov vybavenia a kolízny objem bojlera. Záloha editovateľného projektu obsahuje 6 153 súborov.
* [Bojler na stene](../output/unreal/dom-dhw-20261219-r6/Nahlady/07-pri-kuchyni.png) má päť spodných prípojok a siaha od 120 do 225 cm nad podlahou. V režime **Pôvodné** zostala [nádrž v rohu](../output/unreal/dom-dhw-20261219-r6/Nahlady/15-pri-kuchyni-povodne.png).
* [Prechod](../output/unreal/dom-dhw-20261219-r6/qa/HomeQA-Boiler-f9722f23-c3d6-4231-a275-406b8327081f/walk/test.json) z kuchyne cez technickú von a späť meral 16,19 m pri 14 krokoch skúšky a 1 220 vzorkách. Po prepnutí na **Pôvodné** sa vonku panel skryl. Pri návrate sa obnovilo rozloženie **V rade**.
* [Kontrola vybavenia](../output/unreal/dom-dhw-20261219-r6/qa/HomeQA-Boiler-f9722f23-c3d6-4231-a275-406b8327081f/controls/test.json) zahŕňala 215 prvkov, z toho 135 pohyblivých prvkov, 15 svetiel a 19 dverí. Prešlo aj šesť kontrol rozloženia. Ide o automatizované skúšky funkčnosti bez merania výkonu. [Porovnanie trás pri dverách](http://localhost:5173/archiv/podorys/technicka?passage=1) je samostatná geometrická štúdia.

## Predchádzajúci Dom R5 z 19. decembra 2026

[Kontrola po inštalácii R5](../output/unreal/dom-core-20261219-r5/native-installed-review.json) zachytáva vydanie s bojlerom na podlahe.

* Po opätovnom otvorení v editore obsahuje [mapa](../output/unreal/dom-core-20261219-r5/visual-import-report.json) všetkých 6 854 pôvodných objektov a 10 nových. Zo zálohy sa obnovilo a overilo 6 146 súborov.
* V režime Metal prešiel bežný štart s postavou aj skúška panela **Môj dom**. Snímky z aplikácie zachytávajú obe rozloženia aj novú polohu umývadiel, rekuperáciu, bojler a klimatizácie.
* [Prechod](../output/unreal/dom-core-20261219-r5/qa/HomeQA-Boiler-0a1c4411-a69d-4e86-8cc0-351ee5678ced/walk/test.json) z kuchyne cez technickú von a späť má 16,19 m, 14 krokov skúšky a 1 220 vzoriek. Vnútri sa pri prvom vstupe aktivovala voľba **V rade**, po prepnutí **Pôvodné**. Vonku sa panel skryl. Pri návrate sa obnovila voľba **V rade**.
* [Kontrola vybavenia](../output/unreal/dom-core-20261219-r5/qa/HomeQA-Boiler-0a1c4411-a69d-4e86-8cc0-351ee5678ced/controls/test.json) zahŕňa 215 ovládaných prvkov, z toho 135 pohyblivých prvkov, 15 svetiel a 19 dverí. Šesť kontrol rozloženia preverilo aj roletu servisnej skrine, ovládač a kontrolky kotla. Išlo o automatizované vstupy v Unreal Engine. Výkon sa nemeral.

## Predchádzajúci Dom R4 z 18. decembra 2026

Vydanie `dom-boiler-20261218-r4` používalo názov **Pri stene**. [Vtedajšie snímky](../output/unreal/dom-boiler-20261218-r4/Nahlady) zachytávajú miestnosť pred posunom priečky.

Po kontrole podpisu a obsahu balíka prešli skúšky štartu v režime Shipping na Metal, panela **Môj dom**, chôdze cez technickú miestnosť a prepínania oboch rozložení. Na trase dlhej 16,1 m sa panel po odchode skryl a pri návrate sa obnovila voľba **Pri stene**. Skúška použila vstupy v Unreal Engine. Šesť [záberov z aplikácie](../output/unreal/dom-boiler-20261218-r4/Nahlady) umožňuje porovnať kotol, fasádu a miesto pri dverách. [Lokálny záznam skúšky](../output/unreal/dom-boiler-20261218-r4/native-installed-review.json) obsahuje aj väzbu na konkrétne spustenia.

### Kontrola projektu po čistení

* V priečinkoch aplikácií aj v registri Launch Services zostal pre `local.brezi.twin` jediný záznam `/Applications/Dom.app`. Spustenie cez `npm run unreal:open -- boiler` s diagnostickým záznamom potvrdilo správny proces, zobrazený panel, dve dostupné možnosti a aktívnu voľbu **Pri stene**.
* Opakovaná [skúška chôdze](../output/unreal/dom-boiler-20261218-r4/qa/HomeQA-Boiler-869e7379-258d-47fc-8835-1f02d7bdd937/walk/test.json) a [kontrola vybavenia](../output/unreal/dom-boiler-20261218-r4/qa/HomeQA-Boiler-869e7379-258d-47fc-8835-1f02d7bdd937/controls/test.json) prešli aj po odstránení starých zostavení. Scéna uchováva obidva varianty v jednom balíku.
* Web prešiel kontrolou kódu, 553 jednotkovými testami, zostavením a 28 skúškami vykreslenia. Overenie knižnice dokumentácie potvrdilo 78 záznamov a 186 súborov. Na počítači aj v úzkom zobrazení 390 × 844 sa po návrate z archívu otvoril nový hlavný pôdorys.
* Samostatná kontrola TypeScriptu stále hlási staršie chyby. Pri porovnaní s `69f3a27` sa ich zoznam nezmenil. Tento krok je mimo `npm test`.
* Čistenie odstránilo generované balíky, vyrovnávacie pamäte a pracovné kópie po kontrole záloh. Uchované zostali editovateľné projekty, testovacie záznamy, snímky a súbory na overenie R4. Dva pracovné projekty potrebujú aj svoje skompilované súbory v `Binaries/Mac`. Nainštalovaná aplikácia má vlastný podpísaný balík.

[Lokálny audit a postup obnovy](../output/unreal/final-20261218-audit/README.md) obsahuje merania miesta na disku, kontroly a odkazy na podklady. Lokálne výstupy a záložné ZIP súbory sa do Gitu neukladajú.

Nasledujúce kapitoly dokumentujú zostavy z **12. decembra** a ich vtedajšie kontroly. Výsledky merania výkonu platia pre označené vydania.

## Čas a počasie v scéne

Záloha vtedajšej R4 je v `output/unreal/dom-weather-20261212-r3/installation-rollback/dom2-20261212-r4.zip`. Po výmene prešli dve nezávislé spustenia nainštalovanej aplikácie, jedno so štartom za postavou a druhé s otvoreným panelom počasia. Kontrola podpisu aj obnova zdrojov prešli.

Zostava `dom-weather-20261212-r3` z 12. decembra 2026 zachováva návrh C/B/B, oba odstupy 3 000 mm a postavu pri štarte. V galérii `output/unreal/dom-weather-20261212-r3/pocasie/index.html` sú rovnaké pohľady pri rôznych nastaveniach. Drevník so štyrmi poľami má 1 084 polien v dvoch radoch do hĺbky. Vedľa technického východu sú na konzolách dve statické vonkajšie jednotky. Počasie vizuálne mení oblohu, svetlo, tiene, opar a zrážky. Sneh sa postupne neukladá a na zemi nevznikajú mláky.

Prešlo 18 statických snímok vrátane kontroly snehu a nočnej oblohy na Metal SM5 aj SM6. Zvlášť boli skontrolované aktívne okná s postavou, s dažďom pri 80 % a so snežením pri 85 %. Natívny test prešiel všetkými šiestimi režimami, voľbou času, oboma posuvníkmi aj zbalením a opätovným otvorením panela. Samostatný test domu zaznamenal 5 322 snímok a 215 zariadení vrátane overenia uloženej scény.

Pri dvoch denných 30-sekundových obletoch terasy na Apple M5 Pro so 48 GB pamäte bolo okno celý čas v popredí. Výstup mal 2560 × 1440 pixelov, profil **Plynulosť**, jasnú oblohu a čas 16.30. Hodnoty nezahŕňajú meranie výkonu v búrke ani na slabšom hardvéri.

| Zahrievacie snímky | Merané snímky | Priemerné FPS | p95 v ms | p99 v ms | Najdlhšia snímka v ms | Snímky nad 100 ms |
|---:|---:|---:|---:|---:|---:|---:|
| 300 | 2 328 | 77,58 | 16,80 | 28,99 | 203,40 | 2 |
| 900 | 2 560 | 85,32 | 14,22 | 16,80 | 24,82 | 0 |

Prvá jazda obsahovala dve viditeľné oneskorenia. Opakovaná jazda bola rovnomernejšia. Dve merania s rôznym zahrievaním nestačia na určenie príčiny rozdielu ani na porovnanie s predchádzajúcim vydaním.

Vydanie s počasím používa ako základ `dom2-20261212-r4`. Pri príprave novej kópie z tohto základu nasleduje po zostavení editora a hry import cez `node scripts/unreal/visual-upgrade.mjs import --script scripts/unreal/dom-weather-import.py`. Východisková mapa už obsahuje interiér a vybavenie. Opätovný import celej zostavy R4 by ho zdvojil. Na otvorenie hotovej verzie použite [obnovu zdrojov](unreal-main-recovery.md).

Import pridáva oblohu, zrážky, väčší drevník a klimatizácie. Editor po uložení znovu otvorí mapu a skontroluje pôvodné objekty, priechody a väzby zariadení. Zo zoznamu 33 pohľadov zostáva zachované aj ich poradie. Na konci sú nové pohľady `night-sky`, `climate` a `wood-store`.

Na opakovanie kontroly nastavte `DOM_VISUAL_OUTPUT` na adresár zostavy so súborom `visual-package.json`. Posledný príkaz vytvorí miestnu galériu z overených pôvodných PNG. Pri presúvaní galérie ponechajte vedľa seba adresáre `pocasie` a `qa`.

```sh
node scripts/unreal/dom-weather-qa.mjs
node scripts/unreal/visual-upgrade-interactive.mjs --context play --view terrace --weather-panel-test --weather 2 --strength 0.8 --hour 16.5 --label hudrain
node scripts/unreal/dom2-home-run.mjs
node scripts/unreal/dom-weather-gallery.mjs
```

Prvá kontrola používa stále kamery mimo obrazovky. Overuje pripojenie oblohy a hmly, čas a stav zrážok. Tieto snímky slúžia na kontrolu obrazu. Na meranie plynulosti treba aktívne okno a pohyb kamery. Test zariadení ukladá scénu s dažďom pri intenzite 37,5 %, obnoví predvolený stav, načíta scénu a skontroluje počasie po ďalšom obnovení. Pracuje v samostatnom priečinku, aby neprepísal používateľské scény.

## Pôvodná zostava R4 z 12. decembra 2026

Zostava `dom2-20261212-r4` bežala ako samostatná aplikácia na Macu s čipom Apple M5 Pro a 48 GB pamäte. Merania porovnávajú novembrovú inštaláciu a decembrový balík na tom istom počítači. V profile **Plynulosť** pri výstupe **2560 × 1440** prebehlo 24 jázd. Každý riadok má tri minútové merania pre každú verziu po 300 zahrievacích snímkach. Všetky započítané merania mali okno po celý čas v popredí.

| Trasa | FPS pred | FPS po | p95 pred → po v ms | p99 pred → po v ms | 1 % low po | Pamäť po v MiB |
|---|---:|---:|---:|---:|---:|---:|
| Chôdza cez deň | 84,27 | 85,40 | 17,86 → 17,78 | 21,82 → 23,12 | 40,37 | 2 987 |
| Terasa cez deň | 72,06 | 72,79 | 16,44 → 16,30 | 18,08 → 18,42 | 51,94 | 2 999 |
| Chôdza v noci | 63,63 | 65,50 | 28,82 → 28,02 | 37,09 → 36,95 | 25,27 | 2 994 |
| Terasa v noci | 43,91 | 44,16 | 34,60 → 34,29 | 39,73 → 40,57 | 24,17 | 3 004 |

Mediány FPS stúpli o 0,57 až 2,94 %. Rozdiely sú malé a čiastočne sa prekrývajú s rozptylom meraní. Časy p95 sa mierne skrátili vo všetkých prípadoch. Časy p99 sa predĺžili v troch prípadoch, najviac o 1,30 ms pri dennej chôdzi. Nočná terasa zostáva pod cieľom 60 FPS. Pamäť v tabuľke je medián vzorkovaných špičiek RSS. Počas denného obletu terasy sa zvýšila z 2 646 na 2 999 MiB. Rozlíšenie primárneho obrazu pri pohybe bolo pri poslednom odčítaní 1280 × 720, TSR vytváral obraz 2560 × 1440. Výsledky sa vzťahujú na intervaly medzi snímkami enginu.

### Väčší výstup a kompatibilita

Nasledujúce jazdy porovnávajú profily v novej verzii. Pre každý vyplnený údaj o FPS prebehla jedna minútová denná jazda na M5 Pro. Veľkosť primárneho obrazu aj výstupu TSR pochádza z poslednej snímky. Automatika ich môže počas jazdy meniť.

| Profil a výstup scény | Chôdza FPS | Terasa FPS | Primárny obraz pri chôdzi / terase | Výstup TSR |
|---|---:|---:|---|---|
| Plynulosť · Retina 3456 × 2234 | 85,83 | 71,76 | 1195 × 772 v oboch prípadoch | 2389 × 1544 |
| Plynulosť · 4K | 85,26 | 72,75 | 1280 × 720 v oboch prípadoch | 2560 × 1440 |
| Automaticky · 4K | 39,25 | 40,27 | 1869 × 1051 / 2125 × 1196 | 3840 × 2160 |
| Automaticky · Metal SM5 1920 × 1080 | 70,51 | — | 1594 × 897 | 1920 × 1080 |

Prvý pokus o meranie celej Retiny sa v okne zmestil len do 2940 × 1900. Bol vyradený. Započítané merania Retiny prebehli v režime celej obrazovky so zhodnou veľkosťou výstupu a zobrazovacej plochy. Pri 4K mala scéna pevný výstup 3840 × 2160 v okne 1920 × 1080. Pri profile Plynulosť po časovej rekonštrukcii nasledovalo priestorové zväčšenie. Skúška Metal SM5 potvrdila funkčnosť na tomto Macu. Fyzický Mac s čipom M1 ani M2 nebol k dispozícii.

### Obraz a ovládanie

* Prehliadka prešla 202,83 m v 133 krokoch cez 13 miestností, tri terasy a tri vonkajšie prístupy. Preverila 16 dverí a tri otvorené priechody. Trasa testuje pohyb v bežiacej hre.
* Test vybavenia počas 19 947 snímok skontroloval 135 pohyblivých zostáv, 15 svetelných okruhov, 19 mechanizmov dverí, 26 polôh postavy a 21 záberov zariadení. Samostatný test panela vykonal 17 akcií cez Slate vrátane uloženia, ochrany proti prepísaniu, obnovenia, výberu miestnosti a ovládania dennej doby.
* Pri vizuálnom porovnaní je najväčší rozdiel v obývačke, kuchyni a na terase. Niektoré pôvodné kamery v technickej miestnosti a šatníku ukazujú podobný detail ako predtým. Vzdialené okolie je stále zjednodušené. Pri nočnom pohľade z terasy sú rozsvietené okná výrazne jasné. V sprche a pri napúšťaní vane vidno zjednodušený prúd vody. Na rebríku v šachte môže pomôcť pohľad z vlastných očí cez **V**.
* Pracovné súbory sú v `output/unreal/dom2-20261212-r4`. Podadresár `porovnanie` obsahuje samostatnú galériu s 33 porovnaniami, 9 zábermi v profile Fotoreal a 28 ukážkami ovládania. Podadresár `performance` obsahuje časové údaje a zdrojové odkazy pre jednotlivé jazdy. Presný postup overenia je uvedený nižšie.

### Kontrola nainštalovanej aplikácie

Po výmene aplikácie v `/Applications/Dom.app` prešli kontrola podpisu, test štartovacieho záberu a 17 krokov panela Môj dom. Pri bežnom spustení cez `npm run unreal:open` bola postava v obývačke o 16.30. Vyskúšané boli pohyb, prepnutie kamery, Tab a Esc, otvorenie a zatvorenie dvierok rúry cez E a ľavým kliknutím v hernom režime, ako aj zapnutie a vypnutie programu podržaním E.

Pri automatizovaných kliknutiach s voľným kurzorom sa v kuchyni výber nie vždy zhodoval s polohou ukazovateľa. Pri jednej skúške bola pod kurzorom rúra a výzva označovala zásuvku pod ňou. Nie je overené, či sa rozdiel opakuje s fyzickou myšou. Dlhší popis akcie môže pri otvorenom spodnom paneli čiastočne prekrývať rad šípok. Pre presné ovládanie sa tlačidlom **HRA** vráťte k zameriavaču a riaďte sa názvom predmetu pri výzve.

Podpísané novembrové vydanie je v `output/unreal/dom2-20261212-r4/installation-rollback/interior-textiles-workshop-20261119.zip`. Pôvodný výber vydania uchováva súbor `current-selection.json` v rovnakom priečinku. Overený archív editovateľnej decembrovej verzie a spôsob jeho obnovy opisuje [návod na obnovu](unreal-main-recovery.md).

## Podklady

Zostava vychádza z lokálnej verzie `interior-textiles-workshop-20261119-r2`. Importér pracuje s kópiou tohto projektu a s pôvodnými identifikátormi prvkov. Pred úpravami načíta mapu, po uložení ju znova otvorí a porovná pôvodné objekty, transformácie, podlahy, kolízne plochy, dvere a väzby pohyblivých častí. Vstupy chôdze a všetkých 33 pohľadov sa preberajú z pôvodného projektu.

V mape z 12. decembra zostalo všetkých 6 285 pôvodných objektov. Po uložení a opätovnom otvorení ich bolo 6 833. Niektoré pôvodné objekty zostávajú v mape skryté, pretože ich viditeľné časti teraz tvoria pohyblivé zostavy. Zmeny možno spätne nájsť podľa značiek prvkov v `dom2-reloaded-witness.json` a v štyroch správach o importe.

| Správa | Obsah |
|---|---|
| `dom_interior-pass.json` | 19 skupín detailov, 30 materiálov a 339 priradení na prvkoch interiéru |
| `dom_fittings-pass.json` | 147 ovládačov, 568 pohyblivých dielov, 22 upravených záclon a 185 lamiel |
| `dom_exterior-pass.json` | Profilovanie plechov a soklov, fasáda, terasa, vegetácia, materiál hladiny, tri časti posuvnej brány, bránka a skleník |
| `dom_atmosphere-pass.json` | Materiály efektov, geometria a 18 syntetizovaných zvukov |

Prvky sú naviazané na spoločný stav domu. Doň patria aj ďalšie zariadenia, polohy postavy a ovládanie svetiel. Pri teste v aplikácii bolo registrovaných 215 položiek. Test použil 213 priamo, stav vane overil cez napúšťanie a stav garáže aj cez systém pôvodných dverí. Počty dielov a ovládačov sa preto nesčítavajú. Vizuálne a zvukové efekty spotrebičov nepredpovedajú skutočnú spotrebu, akustiku ani intenzitu osvetlenia dokončeného domu.

Na otvorenie aktuálnej verzie použite [obnovu](unreal-main-recovery.md). Nasledujúci postup dokumentuje vytvorenie tejto verzie z pôvodnej inštalácie. Platí pre stav, keď pôvodná inštalácia, výber vydania a lokálne podklady stále zodpovedajú východiskovej verzii. Opakované pridanie tých istých prvkov do už upravenej mapy importér odmietne.

```sh
export DOM_VISUAL_OUTPUT="output/unreal/dom2-$(date +%Y%m%d-%H%M%S)"
node scripts/unreal/visual-upgrade.mjs prepare
node scripts/unreal/dom2-runtime.mjs build
node scripts/unreal/visual-upgrade.mjs import --script scripts/unreal/dom2-import.py
node scripts/unreal/visual-upgrade.mjs package
node scripts/unreal/visual-upgrade.mjs check
```

Kód hry a editora sa zostavuje samostatne. Pre Mac sa pripravujú shadery Metal SM6 aj SM5. Príkaz `package` kontroluje chyby prekladu materiálov vrátane náhradného materiálu, obsah balíka a podpis aplikácie. Súbory `source-clone.json`, `dom2-build.json`, `visual-import-report.json`, `visual-authoring-validation.json` a `visual-package.json` v adresári zostavy viažu výsledok na konkrétne zdroje.

## Opakovateľné kontroly

Pri kontrole existujúceho balíka nastavte `DOM_VISUAL_OUTPUT` na jeho adresár. Testy aplikácie spúšťajte postupne. Počas merania FPS ponechajte jej okno aktívne.

```sh
npm run unreal:test
npm run unreal:photoreal:test
npm run unreal:lawn:test
npm run unreal:surface:test
node scripts/unreal/dom2-home-run.mjs --all --devices
node scripts/unreal/visual-upgrade-interactive.mjs --context play --startup-test --warmup 300 --frames 240
node scripts/unreal/visual-upgrade-interactive.mjs --context pause --section home --dashboard-test --warmup 300 --frames 240
BREZI_MODEL_OUTPUT="$DOM_VISUAL_OUTPUT" node scripts/unreal/walkthrough-qa.mjs --visual --close-reopen --screenshots --offscreen
```

Prvý natívny test používa čistý adresár s vlastnými nastaveniami a scénami. Kontroluje skutočné polohy pohyblivých dielov, svetelné okruhy, zariadenia, uloženie a načítanie, návrat do východiskového stavu a polohy postavy. Test panela používa rozhranie Slate a číta jeho stav. Test prechodov vedie postavu po súvislej trase cez dom. Tieto tri kontroly majú odlišný účel a dopĺňa ich vizuálna kontrola snímok.

Štartovací záber musí zachytiť aktívnu prehliadku v popredí. Príkaz `node tests/unreal-avatar-framing-native.mjs cesta/k/native/runtime.json` overí projekciu postavy, okraje oboch tienidiel a bod mierenia v kuchyni. Test trasy pri čerstvom spustení očakáva postavu vysokú 198 cm, polovičnú výšku kolízneho telesa 99 cm a oči 187 cm nad podlahou. Výšku zorného bodu meria nad podlahou v každej vzorke.

### Porovnanie obrazu

Obe sady snímok musia mať rovnaké kamery a rozlíšenie 2560 × 1440, denný režim a profil Plynulosť. Nástroj overí ich väzbu na príslušné vydania a skopíruje nemodifikované PNG do miestnej galérie. Kópiu celej zložky `porovnanie` možno otvoriť aj bez pripojenia.

```sh
node scripts/unreal/dom2-gallery.mjs --before "$PRED/suite.json" --after "$PO/suite.json" \
  --home "$TEST_DOMU/Saved/HomeQA.json" \
  --cinematic "$DEN/suite.json" --cinematic "$NOC/suite.json"
```

Premenné `PRED` a `PO` označujú adresáre s predchádzajúcou a novou sériou 33 záberov. Voliteľný parameter `--home` používa adresár `qa/HomeQA-…` s ukážkami ovládania. Voliteľné parametre `--cinematic` pridávajú do samostatnej časti zábery v profile Fotoreal. Premenné `DEN` a `NOC` sú adresáre denných a nočných záberov v rozlíšení 1920 × 1080. Ukážky pohybov a detailov z profilu Fotoreal sa nepoužívajú na meranie FPS.

## Meranie výkonu

Pred výmenou aplikácie porovnáva `node scripts/unreal/dom2-bench.mjs run` pôvodnú inštaláciu a nový balík. Na tej istej trase používa tri jednominútové merania pre každú verziu, dennú aj nočnú chôdzu a oblet terasy. Pri opakovaní strieda poradie verzií. Opätovné spustenie doplní chýbajúce merania. Po výmene je možné čítať uložené výsledky cez `report` alebo merať samotnú novú verziu cez `run --side after`.

Pre každú trasu sa porovnáva medián priemerných FPS a časov snímok p95 a p99. Nižší čas znamená plynulejší pohyb. Protokol rozlišuje veľkosť okna, vnútorné rozlíšenie vykresľovania a výstup TSR. Staršia verzia neposkytovala všetky údaje o vnútornom rozlíšení. Neplatné časové údaje GPU sa vynechávajú. Pamäť je vzorkovaná rezidentná pamäť procesu. Snímky vytvorené na pozadí slúžia len na vizuálne porovnanie.
