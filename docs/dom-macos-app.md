# Dom pre macOS

Aktuálna verzia pre macOS sa spúšťa cez `/Applications/Dom.app` alebo `npm run unreal:open`. Beží samostatne bez editora. Pri prvom štarte používa profil **Automaticky**. Uložená voľba profilu má pri ďalšom spustení prednosť. Postava začína v obývačke, vybavenie domu sa vráti do východiskového stavu.

Kláves **T** rozbalí čas a počasie priamo v scéne. Pre pohľad na Mliečnu cestu vyberte **Jasno** a **23:00**.

* [Prechádzka, počasie, Môj dom, scény a kvalita obrazu](dom-prechadzka.md)
* [Zostavenie, overenie a merania vydania z 12. decembra 2026](dom-overenie.md)
* [Obnova editovateľnej scény C/B/B](unreal-main-recovery.md)

## Technická miestnosť 1.07 s prepínačom rozloženia

[Otvoriť technickú miestnosť](../output/unreal/dom-boiler-20261218-r4/Otvorit-technicku.command) · [Začať prechádzku v obývačke](../output/unreal/dom-boiler-20261218-r4/package/Mac/BreziTwin.app) · [Projekt Unreal](../output/unreal/dom-boiler-20261218-r4/Project/BreziTwin/BreziTwin.uproject)

V samostatnej zostave R4 sa pri každom vstupe do technickej miestnosti vpravo hore zobrazí panel **Technická miestnosť · varianty**. Predvolená je voľba **Pri stene**. Kláves **K** prepína medzi rozloženiami. Po stlačení **Tab** môžete na voľbu kliknúť myšou.

| Voľba | Rozloženie |
| --- | --- |
| [Pri stene](../output/unreal/dom-boiler-20261218-r4/Nahlady/01-nove.png) | Kotol a zásobník pri obvodovej stene, bočný dymovod do čierneho komína na fasáde, roletová skriňa za dverami. |
| [Pôvodné](../output/unreal/dom-boiler-20261218-r4/Nahlady/02-povodne.png) | Stav z nainštalovaného Domu pred prvým otočením kotla. Vráti sa aj pôvodný dymovod, regál a skriňa na svojom mieste. |

Po odchode panel zmizne a vybrané rozloženie zostane viditeľné aj zvonka až do ďalšieho vstupu. Ak by nové umiestnenie zariadenia zasiahlo postavu, ustúpte ku dverám a prepnite znova. Zostava nemení nainštalovaný Dom ani výber C/B/B na webe.

Z rovnakého miesta sa dá porovnať [fasáda s komínom](../output/unreal/dom-boiler-20261218-r4/Nahlady/03-komin.png) a [pôvodná fasáda](../output/unreal/dom-boiler-20261218-r4/Nahlady/04-povodna-fasada.png), ako aj [skriňa pri vstupe](../output/unreal/dom-boiler-20261218-r4/Nahlady/05-skrina.png) a [pôvodný regál](../output/unreal/dom-boiler-20261218-r4/Nahlady/06-regal.png).

[Skúška prechodu v aplikácii](../output/unreal/dom-boiler-20261218-r4/qa/HomeQA-Boiler-145c8f29-560a-477d-8114-4ef1195a4602/walk/test.json) sledovala postavu na trase 16,1 m z kuchyne cez technickú miestnosť von a späť. Pri zatvorených bočných dverách ostal výber zachovaný aj po cúvnutí. Vonku sa panel skryl, pri návrate sa obnovila voľba **Pri stene**. Vstupy počas skúšky spracoval priamo Unreal. [Porovnanie geometrie](../output/unreal/dom-boiler-20261218-r4/qa/layout-match.json) kontroluje obidve zostavy voči nainštalovanému projektu a R2.

[Skúška vybavenia](../output/unreal/dom-boiler-20261218-r4/qa/HomeQA-Boiler-145c8f29-560a-477d-8114-4ef1195a4602/controls/test.json) dvakrát prepla nové rozloženie na pôvodné a späť. Overila polohu všetkých 18 lamiel otvorenej aj zatvorenej rolety, polohu regulátora a štyroch kontroliek zapnutého kotla aj prekážky pre chôdzu.

## Predchádzajúca zostava R2 s komínom na fasáde

Samostatná zostava Unreal C/B/B z 18. decembra 2026 (R2) má štyri priame vstupy. [Náhľady z aplikácie](../output/unreal/dom-boiler-20261218-r2/Nahlady) zachytávajú obraz pri rozlíšení 1 920 × 1 080 px. Stačí spustiť jeden z odkazov na aplikáciu. V otvorenom okne prepnete pohľad cez **Tab → Priestory**. Ak chcete prejsť ku kotlu pešo, zvoľte **Esc → Miestnosti → Technická miestnosť**.

| Pohľad | Otvoriť v aplikácii | Náhľad |
| --- | --- | --- |
| Kotol so zásobníkom a bočné koleno | [Kotol](../output/unreal/dom-boiler-20261218-r2/Otvorit-technicku.command) | [Interiér](../output/unreal/dom-boiler-20261218-r2/Nahlady/01-kotol.png) |
| Skriňa na mieste regála | [Skriňa](../output/unreal/dom-boiler-20261218-r2/Otvorit-skrinu.command) | [Pri vstupe](../output/unreal/dom-boiler-20261218-r2/Nahlady/02-skrina.png) |
| Prestup, konzola a čistiace dvierka | [Komín](../output/unreal/dom-boiler-20261218-r2/Otvorit-komin.command) | [Detail](../output/unreal/dom-boiler-20261218-r2/Nahlady/03-komin.png) |
| Celý komín pri odkvape | [Dom zboku](../output/unreal/dom-boiler-20261218-r2/Otvorit-dom-zboku.command) | [Fasáda](../output/unreal/dom-boiler-20261218-r2/Nahlady/04-fasada.png) |

[Porovnanie pôdorysov](../output/unreal/dom-boiler-20261218-r2/Nahlady/06-podorys.png) · [Prechádzka od obývačky](../output/unreal/dom-boiler-20261218-r2/package/Mac/BreziTwin.app) · [Editovateľný projekt](../output/unreal/dom-boiler-20261218-r2/Project/BreziTwin/BreziTwin.uproject)

Kotol zostal chrbtom k priečke so sprchou a dvierkami ku kuchyni. Oproti R1 sa spolu so zásobníkom posunul o 86 cm k východnej stene a o 4 cm smerom k sprche, aby horák nechal voľný priechod pri vonkajších dverách. Pri pohľade spredu je kotol vľavo a zásobník peliet vpravo. Nádrž 800 l zostala na mieste. Za dverami je pôvodná roletová servisná skriňa. V scéne je vedená ako `TECH-STORE`. Regál aj jeho obsah sú odstránené.

Dymovod Ø159 mm sa vo výške 1 870 mm stáča do obvodovej steny. Na fasáde nadväzuje na čierny komín Ø230 mm s osou 275 mm od líca fasády. Vrch hlavice je 6 160 mm nad podlahou. Komín obývačky zostal pôvodný. Prestup je znázornený bez otvorov v konštrukčných vrstvách. Rozmery, odstupy, kotvenie a požiarne riešenie vyžadujú samostatné odborné overenie.

[Kontrola pohybu dverí](../output/unreal/dom-boiler-20261218-r2/qa/door-clearance.json) preverila pri oboch dverách po 133 polôh. Krídla aj kovanie minuli vybavenie a komín. V [skúške chôdze v hotovej aplikácii](../output/unreal/dom-boiler-20261218-r2/qa/HomeQA-Boiler-a076626d-f8b5-4cdb-847e-b69e9e256630/walk/test.json) prešla postava 16,1 m z kuchyne [cez technickú](../output/unreal/dom-boiler-20261218-r2/qa/HomeQA-Boiler-a076626d-f8b5-4cdb-847e-b69e9e256630/walk/Saved/Diagnostics/region-ROOM-1-07.png) [von](../output/unreal/dom-boiler-20261218-r2/qa/HomeQA-Boiler-a076626d-f8b5-4cdb-847e-b69e9e256630/walk/Saved/Diagnostics/region-SITE-SIDE-ENTRY-APPROACH.png) a späť. Oboje dvere otvorila, zatvorila a opäť otvorila. Všetkých 1 217 vzoriek potvrdilo kontakt s podlahou bez prieniku do prekážok. Po vypršaní času pri prvom zatváraní bočných dverí sa skúška opakovala s krokom simulácie 1/30 s v oddelenom testovacom profile. Výkon sa nemeral.

V [bežnom pohľade na miestnosť](../output/unreal/dom-boiler-20261218-r2/Nahlady/05-technicka.png) vidno aj horné koleno. V [skúške ovládania](../output/unreal/dom-boiler-20261218-r2/qa/HomeQA-Boiler-a076626d-f8b5-4cdb-847e-b69e9e256630/controls/test.json) sa roleta skrine otvorila a zatvorila bez zablokovania. Regulátor pri kotle zapol kúrenie a po uložení a opätovnom načítaní scény zostalo kúrenie zapnuté.

[Predchádzajúca zostava R1](../output/unreal/dom-boiler-20261218-r1/Otvorit-technicku.command) zachováva prvé otočenie kotla a [komín cez strechu](../output/unreal/dom-boiler-20261218-r1/qa/angles/BreziTwin/Saved/Diagnostics/roof-boiler-day-20261218T110818-scene.png).

## Obnova aktuálnej zostavy s oboma rozloženiami

[Hlavný webový pôdorys](http://localhost:5173/podorys?variant=c&heating=b&living=b&room=1.07) zobrazuje rozloženie **Pri stene**. [Archívny pôdorys B](http://localhost:5173/archiv/podorys?variant=c&heating=b&living=b&room=1.07) zobrazuje **Pôvodné**. Lokálne súbory v `output` sa do Gitu neukladajú. Z nainštalovaného projektu `dom-weather-20261212-r3` sa dá vytvoriť nová kópia v nepoužitom adresári.

```sh
export DOM_VISUAL_OUTPUT=output/unreal/dom-boiler-rebuild
node scripts/unreal/visual-upgrade.mjs prepare
node scripts/unreal/dom2-runtime.mjs build
node scripts/unreal/visual-upgrade.mjs import --script scripts/unreal/dom-boiler-import.py
node scripts/unreal/visual-upgrade.mjs package
node scripts/unreal/visual-upgrade-qa.mjs --views room-1-07,boiler,boiler-cabinet,boiler-facade,boiler-stack --profile balanced --pixels 1920x1080 --frames 240 --warmup 240 --offscreen
node scripts/unreal/dom-boiler-qa.mjs
```

## Pôvodná verzia r46a z októbra 2026

Nasledujúci opis a inštalačné príkazy patria k historickej verzii r46a.

Aplikácia sa inštaluje ako `/Applications/Dom.app`. Je to samostatný Shipping balík finálnej scény r46a, ktorú používateľ schválil 2. októbra 2026. Obsahuje vlastný runtime; na spustenie nepotrebuje otvorený Unreal Editor.

Zostáva C/B/B a uličný aj pravý kolmý odstup 3 000 mm. Príprava balíka klonuje schválený projekt; konfigurácia, geometria, mapa a materiály zostávajú byte-identické. V izolovanom klone sa zostaví natívny vstup a aktuálna politika vykresľovania s menu. Bežné spustenie používa finálny pohľad, profil **Plný model** a Retina rozlíšenie. Výslovné argumenty pre diagnostiku si zachovávajú svoje správanie.

Plný model ponecháva celú scénu a vegetáciu, dvojité sklo a miestne tiene. Znižuje výpočtovú kvalitu osvetlenia, odrazov a vnútorné rozlíšenie, čo prinieslo namerané zvýšenie FPS. Jemné hrany a odrazy môžu byť mäkšie; profil Fotoreal zostáva dostupný v menu. [Merania a hranice overenia](unreal-performance.md).

Ikona používa natívny render skutočného modelu domu C/B/B: sivé sedlové strechy, presklený štít a záhradnú stranu domu do L. Je uložená v `unreal/BreziTwin/Build/Mac/Resources/Dom.png` a `Dom.icns`. Zodpovedajúci `Assets.xcassets` používa aj budúce generovanie projektu Xcode. Pôvod renderu a nastavenie kamery zaznamenáva `Dom-icon-source.json`.

### Príprava a inštalácia r46a

`npm run unreal:dom:package` používa `package-final-dom.mjs`. Pre opakované balenie urči nový nepoužitý `DOM_APP_OUTPUT`; predchádzajúci výstup sa neprepisuje. Potrebný je lokálny Unreal Engine 5.8. `npm run unreal:dom:install` overí úplný obsah a podpis balíka a presunie ho do `/Applications/Dom.app`. Výmena existujúcej aplikácie cez `--replace` vyžaduje `DOM_NATIVE_REVIEW`, ktorý schvaľuje presný hash nového balíka a mapy po natívnom vizuálnom a výkonovom overení. Predchádzajúca aplikácia zostáva do overenia inštalácie v izolovanom priečinku `installation-rollback`.

Jednorazovú výmenu pôvodnej ikony zaznamenáva `rebrand-dom-app.mjs` v samostatnom výstupe r2. Jej malý záznam zostáva zachovaný; staré generované aplikácie, rollback po úspešne overenej inštalácii a nepotrebné pracovné kópie boli odstránené pri čistení 3. októbra.

Po natívnom overení sa aktuálna inštalácia zapisuje do `output/unreal/dom-app-current.json`. `npm run unreal:open` potom overí a otvorí túto aplikáciu. Výslovné historické premenné `BREZI_MODEL_OUTPUT` alebo `BREZI_PACKAGE_REPORT` obchádzajú nový predvolený vstup.

## Vyhľadávanie v macOS

Spotlight má v zozname vynechaných umiestnení iba generované priečinky projektu `output/unreal` a `unreal/BreziTwin/Binaries`. Zdroje a potrebné vývojové balíky zostávajú zachované. Nainštalovaná `/Applications/Dom.app` zostáva indexovaná.

Staré registrácie `local.brezi.twin` boli cielene odregistrované. Registrácia aktuálnej aplikácie sa zachováva; databáza ostatných aplikácií sa neresetuje.

Šesť nepotrebných starých balíkov bolo pôvodne presunutých do Koša pod `~/.Trash/Dom-old-apps-20261003-r1`. Pri čistení 3. októbra bol odstránený iba tento presne určený projektový priečinok. Potrebné vývojové závislosti finálnej scény, testovacie vzorky, licencie a používané historické vizuálne podklady zostávajú v projekte. Registrácie starých balíkov a testovacích fixture aplikácií boli cielene odregistrované; fixture súbory zostali zachované.

Záznamy pôvodného balenia, natívneho vstupu a renderu domu sú v `output/unreal/dom-app-20261003-r1`; výmena ikony má záznam v `dom-app-20261003-r2`. Aktuálny výkonový balík a jeho zdrojový projekt sú v `output/unreal/dom-app-20261003-performance-r3`. Jeho Shipping zostavenie je čerstvo zostavené a natívne overené; zachované knižnice Editoru pochádzajú zo schváleného autorského projektu. Nové zostavenie Editoru nie je súčasťou výkonového dôkazu.

## Overenie po čistení

Celý aktuálny autorský projekt je v `output/unreal/dom-app-20261003-performance-r3/Project/BreziTwin`. Zachované zostávajú Source, Config, Content, Build, descriptor a potrebné natívne závislosti. Príprava nového izolovaného balíka prešla kontrolou presnej kópie; po všetkých odstráneniach prešiel read-only plán Shipping zostavenia s 39 akciami, 28 kompiláciami a 226 overenými vstupmi. Tento plán znovu nespúšťal natívnu kompiláciu. [Záznam vstupov na opätovné zostavenie](../output/unreal/performance-20261003-r1/storage-audit/read-only-rebuild-preflight-after-all-cleanup-r3-r1.json).

Nainštalovaný balík po čistení dosiahol v r38 **74,26 FPS**, p99 **23,32 ms**, maximum **28,99 ms**, pri 600 plne fokusovaných vzorkách a výstupe 1920 × 1080. Podpis, payload, mapa a aktuálny výber sa nezmenili. Bežný `npm run unreal:open` úspešne spustil aplikáciu cez LaunchServices s predvoleným Plným modelom a r38. Záverečné naviazanie CUA na okno zlyhalo, preto sa nový GUI/Finder ani natívny Close test netvrdí; skoršie vizuálne a ovládacie testy presne toho istého balíka sú zachované v dokumentácii výkonu.

[Výsledok čistenia a záverečné dôkazy](../output/unreal/performance-20261003-r1/storage-audit/cleanup-final-summary.json) · [Merania a pokrytie natívneho UI](unreal-performance.md).
