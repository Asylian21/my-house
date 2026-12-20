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

Od 19. 12. 2026 je hlavnou [technickou miestnosťou 1.07](http://localhost:5173/podorys?variant=c&heating=b&living=b&room=1.07) **V rade +15 cm**. Rovná priečka hrúbky 139 mm sa posunula o 150 mm smerom k WC a kúpeľni. Technická miestnosť má 2 839 × 2 971 mm a 8,43 m². WC má 3,15 m² a umývadlo so zrkadlom je o 150 mm bližšie k dverám. V kúpeľni s plochou 7,04 m² má skrinka pod 800 mm umývadlom šírku 1 063 mm. Šírka veže práčky a sušičky zostáva 686 mm.

Od R10 sú pri stene sprchy zľava nádrž DEFRO DBO-S 800 l, zásobník peliet a kotol DEFRO Firewood Duo Plus 15 kW pri východnej fasáde. Vývody nádrže smerujú k zásobníku peliet. Po jeho bok ostáva od vývodov 392 mm. Vedenie potrubí musí obísť zásobník a zachovať prístup k vývodom. [R9 s peletami pri stene](http://localhost:5173/archiv/podorys/technicka?layout=r9&passage=1) je v archíve. Dymovod vedie cez stenu do vonkajšieho komína. V R9 sa os nádrže posunula o 64 mm smerom k sprche na X 25 260, Y 8 266 mm. Za plášťom zostáva nominálne 36 mm. Dodávateľ musí preveriť montáž izolácie, presahy obručí a prístup na údržbu podľa [návodu DBO](https://www.defro.pl/wp-content/uploads/pliki_produktow/bufory/DBO/instrukcja/Instrukcja%20obs%C5%82ugi%20-%20Bufor%20DBO%20-%20wyd.6_lipiec%202023.pdf#page=8).

Na priečke za WC nasleduje od nádrže smerom ku kuchyni najprv bojler a potom [DEFRO Air DRX 300 V](https://www.defro.pl/wp-content/uploads/pliki_produktow/rekuperatory/DRX/STANDARD/V/karta%20techniczna/karta%20techniczna%20DRX%20V.pdf) so štyrmi hornými hrdlami a odsúvateľným otvoreným regálom 600 × 280 × 750 mm. V **R11** sa bojler posunul po priečke o 190 mm k rekuperácii. Od okraja nádrže po bojler aj od bojlera po riadiaci modul je v pôdoryse **210 mm** (v R10 to bolo 20 a 400 mm). Na servisnej strane tak chýba 190 mm do približne 400 mm podľa [návodu DEFRO, časť 6.1](https://www.defro.pl/wp-content/uploads/pliki_produktow/rekuperatory/DRX/STANDARD/WSPOLNY/instrukcje/Instrukcja%20obs%C5%82ugi%20-%20DRX_wyd.%2022_grudzie%C5%84%202026.pdf#page=27). Pred montážou treba vyriešiť prístup k regulácii. Po stenu kuchyne ostáva 30 mm. Preveriť prístup k filtrom, odvod kondenzátu a prašnosť v miestnosti s kotlom.

Podlaha v kúte medzi dverami ostáva voľná. Medzi nádržou a rekuperáciou visí [Dražice OKH 125 NTR/DV](https://www.dzd.cz/ohrivace-a-zasobniky-teple-vody/neprimotopne/neprimotopny-zasobnik-okh-ntr-dv) s objemom 115 l a piatimi spodnými prípojkami. Šírka je 520 mm, hĺbka so závesom 540 mm, výška 1 050 mm. Zvislý rozsah je 1 200 až 2 250 mm nad podlahou, X 24 681 až 25 221 a Y 8 955 až 9 475 mm (os Y 9 215 mm). [Výkres výrobcu](https://www.dzd.cz/images/sortiment/okh-ntr-dv/PL_OKH_NTR-DV.pdf) vyžaduje aspoň 600 mm miesta na servis zdola. Statik musí preveriť kotvenie plného bojlera a rekuperácie do 139 mm priečky. Osi kotiev sú na Y 8 990 a 9 440 mm. Prvá je 78 mm od hrany styku priečok na Y 8 912 mm. Overiť aj kolízie so zrkadlom a rozvodmi umývadla WC. Prívod a spiatočku k susednej nádrži, izoláciu, bezpečnostné prvky a letný ohrev musí navrhnúť projektant. [Archívna štúdia R7 a R8](http://localhost:5173/archiv/podorys/technicka/bojler) porovnáva polohy bojlera pri kuchyni. Dĺžky potrubí z tejto štúdie pre aktuálne rozloženie neplatia. Rozmery webu aj importu Unreal vychádzajú zo [spoločných údajov](../lib/technical-equipment.json).

Vonkajšie dvere **EAST-03** sa v R10 posunuli o ďalších 100 mm smerom k obývačke a kuchyni, spolu o 300 mm oproti R6. Otvor 900 × 2 250 mm je na Y 9 300–10 200 mm. Krídlo sa otvára von, pánt je pri sprche. Medzi otvorom a nosnou stenou kuchyne zostáva 512 mm muriva. Statik musí posúdiť ostenie aj preklad. Vnútorné dvere z kuchyne sa neposunuli. Dve klimatizačné jednotky na fasáde sa posunuli spolu s dverami na Y 10 690 mm. Medzera medzi ich pôdorysom a hranou otvoru je 46 mm. Presné osadenie a servisný prístup musí potvrdiť dodávateľ.

**Bočný vstup a drevník v R18**

Stred otvoru EAST-03, stred bránky aj znížený obrubník sú na osi **Y 9 750 mm**. [Chodník na parcele](http://localhost:5173/podorys?variant=c&heating=b&living=b&site=1&view=side-entry) má po celej dĺžke šírku 1 800 mm. Bránka medzi stĺpikmi má 1 200 mm, pánt je pri drevníku. [Pohľad v 3D](http://localhost:5173/3d?variant=c&heating=b&living=b&view=side-entry) sa dá otvoriť aj cez ponuku **Bočný vstup**. Poloha domu aj línia plota sa zachovali.

Od 20. 12. 2026 tvorí pravé čelné pole medzi pracovňou a bočným plotom plný antracitový plot vysoký 1 600 mm. Ľavé pole ostáva lamelové. [Drevník do L](http://localhost:5173/3d?variant=c&heating=b&living=b&view=firewood) sleduje osi domu a má falcovanú pultovú strechu bez stredového hrebeňa. Na každom ramene krytina klesá od otvorenej strany o **75 mm k príslušnému plotu**. Na dlhom ramene je to 75 mm na hĺbke 970 mm, na krátkom 75 mm na hĺbke 485 mm. V rohu sa obe roviny spájajú po uhlopriečke od vysokého vnútorného po nízky vonkajší roh. Dlhé rameno má **5 870 × 970 mm** so šiestimi poľami na dva rady polien. Pri čelnom plote pokračujú dve jednoradové polia s rozmermi spolu **1 450 × 485 mm**. Krytina končí na X 28 490 mm, presne na hrane 450 mm širokého štrkového pásu pri fasáde.

Strecha pri bránke končí na Y 8 950 mm, približne 80 mm pred stĺpikom. V pôdoryse presahuje o 100 mm cez kraj chodníka, ostáva tu 1 700 mm voľnej šírky pred bránkou. Pri 385 skúšaných polohách do otvorenia na 96° je najmenšia medzera od obálky drevníka po kľučku približne 49 mm. V R17 už dĺžku neurčuje konzola komína. Ide o štúdiu, presné vytýčenie, požiarne odstupy, odvodnenie a kotvenie treba posúdiť pred realizáciou. Napojenie a úpravu obrubníka treba koordinovať so správcom.

Pod oboma ramenami aj okolo kláta je svetlosivá veľkoformátová betónová dlažba. Kladie sa v rastri 3 × 7 s úzkymi 4 mm škárami, pri chodníku sa výškovo napája na jeho sklon. [Spoločné rozmery pre web a Dom](../lib/side-access.json) zachovávajú stred kláta na X 28 950, Y 5 060 mm a priemer aj výšku 520 mm. Medzi kôrou a dlhým ramenom ostáva približne 710 mm. Sekera je pevnou súčasťou modelu. Priestor na švih sa neposudzoval.

[Priechod od vonkajších dverí](http://localhost:5173/archiv/podorys/technicka?passage=1) je v hlavnom návrhu voľný. Priamy pás šírky 600 mm v osi voľného otvoru Y 9 798 mm vedie 210 mm od motora a 282 mm od horáka. V R9 boli tieto vzdialenosti 110 mm a 182 mm. V R6 motor do pásu zasahoval o 90 mm a v R7 mal rezervu 60 mm. [DEFRO](https://defro.cz/nabidka-heat/firewood-duo/) umožňuje osadenie zásobníka z oboch strán. Rozdiel hĺbok L a K pri 15 kW je 72 mm. [Návod, strany 15 až 16](https://e-kominki24h.pl/templates/images/files/1652/1755679863-instrukcja-obslugi-firewood-duo-plus-wyd-ii-pazdziernik-2024-razem-z-gwarancja.pdf#page=16) uvádza skrátenie pružnej hadice pri montáži so zachovaním spádu aspoň 45° bez zalomenia. Hadica má aj bezpečnostnú funkciu. Skrátenie závitovky ani otočenie pohonu návod nepotvrdzuje. Model zachováva rozmery výrobcu.

**Priestorová štúdia.** Pred montážou treba upraviť odstupy a vedenie dymovodu. Medzi kotlom a fasádou ostáva 1 mm, za kotlom 380 mm a pred čelom 1 915 mm. Os vonkajšieho komína je vzdialená 1 060 mm od osi vývodu v pôdoryse. [Návod kotla](https://e-kominki24h.pl/templates/images/files/1652/1755679863-instrukcja-obslugi-firewood-duo-plus-wyd-ii-pazdziernik-2024-razem-z-gwarancja.pdf#page=16) uvádza 500 mm po bokoch aj vzadu, 2 000 mm vpredu a pripojenie najviac 400 až 500 mm. Nádrž bez izolácie má Ø745 mm, v modeli po otvorení vonkajších dverí ostáva 648 mm. Projektant musí overiť aj servis, výmenu nádrže, prietoky a tlakové straty vzduchotechniky, kondenzát, prívod spaľovacieho vzduchu a polohu nasávania voči komínu.

Parameter `heating=b` aj označenie C/B/B sú zachované. Pôdorys, webové 3D, manuál a exporty používajú `heatingModelFor('B', false)`. [Archívna technická B](http://localhost:5173/archiv/podorys?variant=c&heating=b&living=b&room=1.07) a voľba **Pôvodné** v Dome obnovujú kúrenie pred prvým otočením kotla, regál a pôvodný dymovod. Priečka aj bočné dvere sú v oboch rozloženiach na novom mieste. Pôvodný regál pri kuchyni má preto šírku 450 mm a zostáva 42 mm za hranou nového otvoru. Voľba **Predtým** v samostatnej štúdii ukazuje medzistav z 18. decembra s nádržou pri kuchyni, starým otvorom a ešte užšou miestnosťou.

Konštrukčné zadanie doplnené 14. 9. 2026: povala bude slúžiť iba na odkladanie vecí, mimo otvorenej katedrály obývačky 1.03. Nosné stropy budú drevené, bez betónovej stropnej dosky a betónovej nadbetonávky. Monolitické základy a prízemná doska zostávajú predmetom predchádzajúceho zadania. Používateľ žiada aspoň jeden schod pri vstupe; výšku hotovej podlahy má určiť nový návrh podľa zameraných základov a terénu. Uličný referenčný bod R0 je oznámených 184,200 m, nejde automaticky o hotovú podlahu. Podrobnosti a stav návrhu sú vo [výkresovej dokumentácii](construction-drawings.md); tieto požiadavky sa nesmú zameniť s už overenými realizačnými prierezmi a výškami.

Následné spresnenie základov: podľa stavebníka je doska vyliata **aj s lodžiou a krytou terasou**. Priestorový pohľad preto zahŕňa celý L-obrys vrátane oboch plôch; hranica uzavretého interiéru ho nesmie skrátiť. Zobrazenie má ulicu dole, garáž vľavo a dlhé krídlo vpravo. Oznámený rozsah nenahrádza zameranie skutočných líc, hrúbky alebo výstuže. Nové vnútorné trasy R4–R6 a ich stav opisuje [priestorový podklad základov](construction-foundation-axon.md).

Spresnenie kuchyne 14. 9. 2026: [samostatný ostrovček](kitchen-island.md) s hotovou doskou 2 640 × 920 mm končí pravou hranou presne na úrovni pracovnej dosky linky oproti. Pravá linka pri stene zostáva v pôvodnej plnej dĺžke až po zadnú hranu ostrovčeka smerom k obývačke; medzi nimi je priechod 900 mm. Odstup 800 mm od sedačky B zostáva. Nadväzujúci architektonický návrh presúva drez s umývačkou na ostrovček a indukciu s integrovaným odsávačom do niky pri stene. Rúra so zasúvacími dvierkami je vo vysokej skrini vedľa chladničky; ostrovček má uzavreté plytké úložisko zo strany obývačky. Najnovšie spresnenie presúva umývačku do krajného východného modulu ostrovčeka smerom k malému oknu, s jednou zásuvkovou skrinkou medzi umývačkou a drezom. Čierne pracovné dosky a dubové čelá všetkých skriniek vracajú pôvodný materiálový charakter. Materiály a svetlo opisuje rovnaký detail kuchyne.

Kuchyňa 18. 10. 2026: zdedená medzera **97 mm** pri stene WC a technickej miestnosti je odstránená posunom celej zadnej zostavy k lícu **Y 11 012 mm**. Hĺbka zostavy zostáva, ostrovček sa nehýbe; pracovná ulička medzi doskami má **1 247 mm**, bočný priechod **900 mm**. Rovnaká oprava platí pre všetky archívne kombinácie C a webový aj Unreal model.

Kuchyňa 22. 9. 2026, revízia po vizuálnom pripomienkovaní: dubová nadstavba široká **3 210 mm** vo výške **2 258–2 700 mm** končí zarovno s varnou nikou pred dverami. Predchádzajúce premostenie nad dverami a vysoké ľavé zakončenie boli na požiadavku stavebníka odstránené. Pri okne zostáva nízka bočná linka a nad ňou súvislá svetlá stena. Digestor má viditeľnú 80 mm kazetu, filtre a grafitové čelo so spodnou hranou vo výške 1 520 mm.

**R12 · Kuchyňa a technická miestnosť.** Z digestora ide samostatné potrubie Ø 150 mm cez stenu do technickej miestnosti. Nad vnútornými dverami sa tiahne pod stropom k východnej fasáde. Výduch V1 je 561 mm nad hornou vonkajšou jednotkou v modeli a smeruje priamo von. Zo strany obývačky je v osi dverí biela vnútorná klimatizácia Daikin Stylish FTXA50CW. Nemení sa poloha dverí ani zariadení R11. V pôdoryse a 3D archívnych zostáv A a B ostáva pôvodná recirkulácia. [Trasa odťahu](http://localhost:5173/archiv/podorys/technicka?view=3d&camera=duct) · [Pohľad z kuchyne](http://localhost:5173/archiv/podorys/technicka?view=3d&camera=kitchen) · [Fasáda](http://localhost:5173/archiv/podorys/technicka?view=3d&camera=climate). [Aktuálny detail kuchyne](kitchen-island.md).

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
| [Nádrž vedľa kotla](http://localhost:5173/archiv/podorys/technicka) | Porovnanie hlavnej zostavy **V rade +15 cm** s predchádzajúcim stavom a ďalšími možnosťami. [Pohľad pri kuchyni](http://localhost:5173/archiv/podorys/technicka?view=3d&camera=service) ukazuje rekuperáciu, malý regál a bojler. Voľby v štúdii nemenia hlavný návrh. |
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

Od **R14** je v hlavnom návrhu FRONT-07 (O4) jediným oknom pracovne 1.04. Na východnej fasáde je namiesto EAST-01 (O5) súvislá stena. Pod klimatizáciou je svetlosivý ušiak s podnožkou, pootočený o 12° smerom k uličnému oknu. V R15 sa dá v [pracovni](http://localhost:5173/3d?variant=c&heating=b&living=b&room=1.04) sadnúť do kresla s nohami na podnožke. [Návrh pracovne](office-desk.md) počíta s prívodom čerstvého vzduchu z rekuperácie. Klimatizáciu a polohu bývalého okna preberáme z `lib/office-comfort.json`, rozmery a polohu novej zostavy z `lib/reading-corner.json`. Archívne štúdie zachovávajú bočné okno.

**Sprcha 1.05 v R14.** Oba vývody a termostatická batéria sú na kúpeľňovej strane priečky `IW-BATH-105-SOUTH-E` pri technickej miestnosti 1.07. Stena má hrúbku 140 mm, kúpeľňové líce je na Y 7 601 mm, povrch obkladu na Y 7 591 mm. Rameno vedie od tyče k stredu hlavice na X 27 020 mm a Y 7 224 mm. Plocha 1 250 × 900 mm, zástena, otvor, okno a žľab nemenia polohu. Viditeľnú zostavu definuje `lib/shower-column.json`. Trasu skrytých prívodov, kotvenie a hydroizoláciu musí dopracovať projektant. Archívne varianty zachovávajú sprchu na strane pracovne.

Dodatočná pravá priečka pri kuchynskej linke a dverách technickej miestnosti bola 13. 9. 2026 na výslovnú žiadosť stavebníka zrušená kvôli vzhľadu interiéru. Pravý koniec linky zostáva otvorený. Následnými zadaniami stavebníka z 13.–14. 9. 2026 sa dvere do technickej miestnosti posúvajú o **200 mm doprava (na východ)**, teda pôvodných 150 mm a ďalších 50 mm, otvor je X **26 081–26 881 mm** pri zachovaní šírky 800 mm a krídla 700 mm. Zadná linka sa na pravom konci predlžuje o **200 mm** na X **26 001 mm** vrátane spodných a horných skriniek, pracovnej dosky, obkladu a osvetlenia. Medzera korpusu pred otvorom zostáva 80 mm; táto stavebná úprava nemení obrys ostrovčeka. Následné rozmiestnenie drezu, varenia a rúry je nahradené aktuálnym návrhom v detaile kuchyne. Ľavá priečka pri chodbe zostáva. Pravú priečku znovu nepridávať bez nového zadania.

**AK-01 a AK-02, revízia 16. 9. 2026:** stena spálňa / chlapčenská izba a stena kúpeľňa / dievčenská izba používajú **SM30: jednu vrstvu klasickej obvodovej keramickej tehly 300 mm**, bez vaty, dutiny a akustickej predsteny. **Dôvod odhlučnenia zostáva.** Líca X 14 943–15 243 mm, dĺžka oboch úsekov 3 048 mm a chodba 1 099 mm sa nemenia; bežné omietky a kúpeľňové povrchy sú navyše. [Aktuálna skladba a poznámky](acoustic-walls.md).

Predchádzajúca SA30 100 + 100 + 100 mm, päťvrstvový detail s omietkami a výpočet približne 58 dB sú [archívnou štúdiou](sa30-acoustic-wall-study.md). Na SM30 sa neprenášajú. Konkrétny výrobok obvodovej tehly, jeho hmotnosť a nepriezvučnosť zatiaľ nie sú určené. Rola `PARTITION` zostáva do statického posúdenia; 300 mm tehla sama nepotvrdzuje nosnú funkciu.

Kandidátna podporná trasa **R7** zostáva pod vlastnou hmotnosťou oboch stien. Starý prepočet dvoch 100 mm plášťov neplatí; nový prepočet čaká na výber výrobku. [Geometria, podklady a hranice návrhu R7](construction-foundation-axon.md).

**Aktívne riešenie AK-03 (pracovňa / kúpeľňa so sprchou) je H200, revízia 16. 9. 2026:** na žiadosť stavebníka zostáva iba jedna Silentboard 12,5 mm. Od kúpeľne: 15 mm VC omietka + 100 mm LeierPLAN 10 N+F, Devecser + 15 mm VC omietka + 45 mm dutina W623 na pružných Direktschwingabhänger s vatou 40 mm + 12,5 mm Silentboard. Základ má **187,5 mm**, H200 zostáva identifikátorom. Hydroizolácia, lepidlo, obklad a finálna stierka sú navyše.

Požiadavka je **Rw ≥ 51 dB**, nový predbežný model dáva **Rw ≈ 55,77 dB ≈ 56 dB**, o 2,15 dB menej než starší odhad s dvoma doskami. Nejde o meranie presnej zostavy ani hotového domu. [Aktuálny výpočet a predpoklady](office-acoustic-wall-scientific-rationale.md). Systém jednej dosky, stabilitu muriva, kotvy a napojenia treba technicky potvrdiť.

**Zarovnanie podľa výslovnej voľby stavebníka:** kúpeľňové líce H200 aj líce priečky do chodby je **Y 6 552 mm**. Líce pracovne je **Y 6 364,5 mm**; na tejto strane ostáva rozdiel hrúbok 47,5 mm voči 140 mm priečke. Dvere pracovne zostávajú Y 5 421–6 322 mm, rezerva k stene je **42,5 mm**. Dvere kúpeľne zostávajú Y 6 701,5–7 501,5 mm a na osi Y 7 101,5 mm; rezerva je **149,5 mm**. Obložku pracovne treba zosúladiť s 42,5 mm. Sprcha a okná zostávajú na mieste; tabuľa a radiátor sledujú nové líca. Pracovňa má 12,1352895 m², kúpeľňa 7,214871 m². [Skladba a D1](office-acoustic-wall-thinner-options.md).

Predchádzajúca **SA25-AKU 274 mm** (12 mm omietka + 250 mm Leiertherm 25/30 AKU Mátraderecske + 12 mm omietka) je uchovaná iba ako [historická záloha](office-acoustic-wall-study.md). Jej pracovňové líce Y 6 328 mm, posun vstupu 100 mm a výrobcom doložených Rw 56 dB patria tejto zálohe; nepoužívajú sa pre aktuálne H200.

Ostatné varianty sa nemažú. Sú dostupné cez `/archiv`; snímky `/v1` a `/v2` zostávajú zachované. Dispozičné štúdie a staršie kombinácie A/B sú historické pracovné alternatívy, nie hlavný návrh.

Hlavné cesty `/koncept-2d`, `/podorys`, `/3d`, `/navrh-3d` a `/docs/manual` sú pevne nastavené na C/B/B. Staré alebo neplatné parametre sa upravia na hlavný návrh, pričom pohľad na parcelu a manuál zostávajú zachované. Hlavná navigácia vždy vedie na C/B/B aj pri prezeraní archívu. Prepínače alternatív sú dostupné iba v `/archiv/podorys`; archívna zostava si zachová výber v manuáli a v `/archiv/3d`.

Sekcie: `/` prehľad projektu, `/docs` dokumentácia, `/3d` dom v 3D, `/podorys` samostatný interiérový plán. Pôvodné adresy zostávajú funkčné.

Rozhranie `/docs` bolo 14. 9. 2026 nahradené [knižnicou súborov](document-library.md), napojenou na celú novú výkresovú sadu vrátane R7. Aktuálnosť exportu a jeho stavebná schválenosť sú odlišné údaje; otvorené statické a konštrukčné body zostávajú uvedené pri dokumentoch.

Hranica parcely 6012/26 sa odvodzuje z nezmeneného katastrálneho polygónu S-JTSK. Aktívny pôdorys aj 3D používajú spoločný `twin-active-site.ts`. Pôvodný lokálny rámec C3 a historické osadenie zostávajú v `twin-site.ts`.

Používateľ potvrdil platnosť C3 a následne požiadal **uličný aj pravý (východný) kolmý odstup presne 3 000 mm**. Revízia `CLIENT-PLACEMENT-20260913` v `twin-house-placement.ts` posúva celý dom o 77,913405454 mm doprava oproti pôvodnému osadeniu; Y sa nemení. Rozmery, dispozícia a vnútorné súradnice domu zostávajú zachované. Pevné prvky pozemku sa zobrazujú v posunutom rámci domu; prístupy a plot sa napájajú na tento rámec. Stav je `CLIENT_REQUESTED_SETBACK`, nie geodetické zameranie stavby. Ostatné odstupy sa naďalej odvodzujú kolmo ku katastrálnym hranám.

## Odborné zdôvodnenie H200

Detail pri zárubniach sa riadi [D1 — napojenie H200](office-acoustic-wall-junction.md) na `/docs/akustika-h200/napojenie`: pevné spoločné ostenie, systémové podtesnenie a dve nadväzujúce škáry J1/J2. Polohy dverí zostávajú; obálka H200 má po revízii 187,5 mm a spoločné kúpeľňové/chodbové líce; 5 mm spoje sú dokumentované vo zväčšenom detaile.

[Odborná technická správa — princíp, metodika, výpočet a literatúra](office-acoustic-wall-scientific-rationale.md) je súčasne dostupná v aplikácii na `/docs/akustika-h200`, z prehľadu dokumentácie a priamo z detailu AK-03. Obsahuje nový prepočet jednej Silentboard na približne 56 dB, porovnanie s predchádzajúcou R2 a hranice modelového výsledku. Spoločný obsah je v `lib/h200-research.json`; Markdown sa obnovuje cez `node scripts/plan-documentation/generate-h200-research.mjs`.
