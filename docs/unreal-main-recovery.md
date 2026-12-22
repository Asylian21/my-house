# Obnova hlavnej scény Unreal

Hlavnú scénu **C/B/B · R34** určuje [unreal/current-release.json](../unreal/current-release.json). Obsahuje identifikátor vydania, SHA-256 uloženej mapy a názov aj kontrolné súčty editovateľného archívu.

R34 pridáva [sedačku a stolíky](../lib/salon) z hlavného webu. Po obnove pozrite `living-salon`, `living-couch`, `living-tables`, `living-fabric` a `living-coffee`. V pohľade `rain-tank` skontrolujte trávnik a terasu bez kruhov. [Overenie R34](../scripts/unreal/dom-salon-validation.mjs) sleduje 6 937 pôvodných objektov, 33 nových dielov a posun kolízie pri stolíkoch.

R33 zachováva rozloženie domu z R32. V `living-fire` skontrolujte tlejúce polená, v `pool` pohyb odrazov a v `exterior-lawn-edge` plynulý prechod z trávnika k terase. V nastaveniach má byť samostatná hlasitosť hudby. [Kontrola mapy R33](../scripts/unreal/dom-garden-validation.mjs) porovnáva všetkých 6 935 pôvodných objektov a dve nové časti okraja terasy. Zachováva kolízie, pôvodných 90 pohľadov aj rozmiestnenie vybavenia.

Od R32 vedú [oba odťahy na povalu](../lib/kitchen-air.json). Po obnove skontrolujte v pohľade `hood-path`, že v technickej miestnosti nevidno potrubie digestora. V pohľadoch `sanitary-wc` a `sanitary-bath` majú byť na strope vo výške 2 600 mm biele kruhové ventily s presahom 8 mm do miestnosti. Ventil vo WC má priemer 150 mm, v kúpeľni 175 mm. V pohľade `exhaust-east` overte dve samostatné výustky v jednej výške s rozstupom osí 1 420 mm. Rozmery aj súradnice v tabuľke sú v milimetroch.

| Trasa | Priebeh na povale | Os Y na fasáde | Výška osi nad podlahou |
| --- | --- | ---: | ---: |
| V1 · digestor Miele DA 2698 | Potrubie Ø150 stúpa z hornej skrinky na X 24 996 do výšky 3 410. Nad kúpeľňou sa stáča na východ. | 7 620 | 2 845 |
| V2 · WC a kúpeľňa | Vetvy Ø100 z WC a Ø125 z kúpeľne sa spájajú nad pracovňou na X 25 020, Y 6 200, Z 3 380. K fasáde pokračuje spoločná vetva Ø160 s ventilátorom. | 6 200 | 2 845 |

Kuchynský stĺp s rúrou a mikrovlnkou a závesná zostava so šiestimi výsuvmi vo WC zostávajú z R30. Pôvodný [odťah ponad dvere](../lib/archive/kitchen-air-r30.json) patrí k R30 a k archívnej štúdii DEFRO.

Od R28 je v obývačke 1.03 predvolené [Čítanie+](active-design.md). Pod oknom O8 je murovaná lavica s kamennou doskou vo výške 390 mm a ľanovým sedákom na strane knižnice. Nad knižnicou a televízorom sú dubové lamely. Trojuholníkový svetlík O11 si zachováva tvar z R26. Strecha aj odvodnenie zostávajú z R27.

Pri bežnom štarte je predvolený **murovaný komín K1**. Z [kachlí Austroflamm Kylie Xtra 2.0](active-design.md) vedie oblúk do bieleho stĺpa zarovnaného s ostením okna. Čistiace dvierka sa otvárajú z terasy. Pri kachliach môžete klávesom **K** prepnúť na **Americký** s rovnou rúrou. Ďalšie stlačenie **K**, voľba **Môj dom → Obnoviť dom** alebo nový bežný štart vrátia murovaný komín. Rozloženie technickej miestnosti aj vonkajší komín K2 zostávajú podľa R21.

Drevník siaha od rohu po bočnú bránku. Na každom ramene klesá pultová strecha od otvoreného okraja o 75 mm k plotu. Obe roviny sa v rohu spájajú po uhlopriečke. Pod nimi a okolo kláta je veľkoformátová betónová dlažba. Pri dome zostáva 450 mm široký štrkový pás. Polohu určuje [spoločný model pozemku](../lib/twin-active-site.ts).

Aj v tomto vydaní si môžete sadnúť do ušiaka v pracovni **1.04** a vyložiť si nohy na podnožku. V režime chôdze sa postavte k ušiaku, namierte naň a stlačte **E**. Pri sadnutí sa nohy automaticky oprú o podnožku. Ďalším stlačením **E** vstanete.

Pri technickej miestnosti **1.07** vedie [chodník od bočnej bránky](../lib/side-access.json) priamo k dverám EAST-03 po osi Y 9 950 mm. Dlhé rameno drevníka meria 6 070 × 970 mm, kratšie ho predlžuje v rohu o 1 450 × 485 mm. Strecha na Y 9 150 mm končí 80 mm pred stĺpikom. Chodník široký 1 600 mm lícuje s koncom drevníka aj dlažby. Medzi stĺpikmi je 1 200 mm. Bránka aj dvere sa otvárajú do dvora k obývačke. Klát sa od R19 posunul o 600 mm k ulici a 250 mm k bočnému plotu. Rozmery sú z modelu. Požiarne odstupy od komína a odvodnenie treba posúdiť osobitne.

[Ušiak a podnožka](../lib/reading-corner.json) sú natočené o 12° smerom k čelnému oknu FRONT-07. Kreslo má šírku 880 mm, výšku 1 080 mm a sedadlo vo výške 450 mm. Podnožka má rozmery 540 × 440 mm a výšku 410 mm. Na [plnej východnej stene pracovne](../lib/office-comfort.json) zostáva klimatizácia Daikin Stylish FTXA20CW.

Kuchyňa a obývacia zóna si zachovávajú klimatizáciu z R12. Vonkajšia jednotka obývačky je na konzolách 406 mm od dverí. Pri pracovni stojí druhá jednotka na pätkách priamo za vnútornou jednotkou. Na kuchynskej strane nad vnútornými dverami ostáva Daikin Stylish FTXA50CW.

[Technická miestnosť](active-design.md) má 7,10 m², WC 3,54 m² a kúpeľňa 8,02 m². Bočné dvere, bránka a chodník sú o 200 mm bližšie k obývačke ako v R18. Kotol pri sprche smeruje na západ k závesnému bojleru Dražice OKH 125 NTR/DV. Zásobník stojí medzi kotlom a dverami na dvor. Nádrž 800 l je v kúte pri kuchyni, s vývodmi šikmo k bojleru. Dymovod ide priamo cez fasádu do komína posunutého o 370 mm k dverám na os Y 8 471 mm. Rekuperácia a malý regál sú odstránené.

Pri vstupe do technickej miestnosti sa zobrazí rozloženie **Čelom k bojleru**. Kláves **K** prepína na **Pôvodné** rozloženie kúrenia so súčasnými priečkami. Model slúži na posúdenie priestoru. [Odstupy kotla](active-design.md) sú menšie ako minimá v návode DEFRO.

Git obsahuje výber vydania, kontrolné súčty, nástroj na obnovu a autorské skripty. Na presnú obnovu po čistom klone potrebujete aj **lokálny ZIP s editovateľným projektom**. Editor z neho dostane uloženú mapu, meshe, materiály, textúry, údaje chôdze a kamier, zdrojový kód C++, konfiguráciu aj podklady pre zostavenie. Súčasťou scény je aj licencovaný model duba English Oak. Archív je uložený lokálne podľa rozhodnutia vlastníka projektu.

## Obnovenie z čistého klonu

Z koreňa repozitára použite Python 3.9 alebo novší. Predvolený príkaz načíta názov archívu z poľa `editableSource.filename` v [súbore vydania](../unreal/current-release.json), vyhľadá ho v `output/unreal/source-backups/` a obnoví do nového adresára `output/unreal/restored-main/Project/BreziTwin`.

```sh
python3 scripts/unreal/editable-source.py restore
```

Pri obnove z iného disku alebo do iného umiestnenia zadajte obe cesty podľa potreby.

```sh
archive=$(python3 -c 'import json; print(json.load(open("unreal/current-release.json"))["editableSource"]["filename"])')
python3 scripts/unreal/editable-source.py restore \
  --archive "/Volumes/Zaloha/$archive" \
  --destination "$PWD/output/unreal/obnova/BreziTwin"
```

Nástroj skontroluje veľkosť a SHA-256 archívu, identitu vydania, počet súborov aj SHA-256 každého z nich. Projekt sprístupní až po úspešnej kontrole všetkých súborov. Vytlačí cestu k `BreziTwin.uproject`.

## Otvorenie v editore na Macu

Nasledujúci príklad používa predvolené umiestnenie obnoveného projektu a inštaláciu Epic Games na tomto Macu. Na inom počítači nastavte cestu k zodpovedajúcej inštalácii UE 5.8.2. Zostavenie C++ potrebuje Xcode s podporovaným Mac SDK.

```sh
UE_ROOT="/Users/Shared/Epic Games/UE_5.8"
PROJECT="$(pwd -P)/output/unreal/restored-main/Project/BreziTwin/BreziTwin.uproject"

"$UE_ROOT/Engine/Build/BatchFiles/Mac/Build.sh" \
  BreziTwinEditor Mac Development "-Project=$PROJECT" -NoHotReload -NoUBTMakefiles -NoUBA
open -a "$UE_ROOT/Engine/Binaries/Mac/UnrealEditor.app" \
  --args "$PROJECT" /Game/Brezi/Maps/Brezi
```

[Kontrola mapy R32](../scripts/unreal/dom-attic-validation.mjs) porovnáva znovu otvorenú scénu s R31. Z pôvodných 6 924 objektov sa skryje iba 11 dielov označených `ExtractPart`. Nahradí ich 11 statických dielov `AtticPart` bez kolízií. Počet kamier zostáva 90. [Šesť pohľadov na odťahy](../scripts/unreal/dom-attic-views.json) mení polohu, cieľ a zorný uhol pri zachovaní identifikátorov. [Spoločná kontrola](../scripts/unreal/dom-extract-validation.mjs) overí aj nezmenené podklady chôdze, 147 definícií vybavenia, 543 väzieb na pohyblivé objekty a 15 vypínačov. V aplikácii zostáva 215 interakcií.

Mapa uchováva diely oboch komínov. Predvolenú polohu kachlí a viditeľnosť murovaného komína nastaví [inicializácia vybavenia domu](../unreal/BreziTwin/Source/BreziTwin/BreziHomeInventory.cpp) pred prvým záberom v hre. Na kontrolu hlavného návrhu spustite v editore **Play** alebo otvorte Dom. Samotná zmena pohľadu počas prehliadky zachová zvolený variant.

| Pohľad v Dome | Identifikátor | Skúška | Skratka na pôvodnom Macu |
| --- | --- | --- | --- |
| Voľný strop technickej miestnosti | `hood-path` | `hoodPath` | [Otvorit-digestor.command](../output/unreal/dom-povala-20261222-r32/Otvorit-digestor.command) |
| Stropný ventil V2 v samostatnom WC | `sanitary-wc` | `sanitaryWC` | [Otvorit-odtah-wc.command](../output/unreal/dom-povala-20261222-r32/Otvorit-odtah-wc.command) |
| Stropný ventil V2 v kúpeľni | `sanitary-bath` | `sanitaryBath` | [Otvorit-odtah-kupelna.command](../output/unreal/dom-povala-20261222-r32/Otvorit-odtah-kupelna.command) |
| V1 a V2 na východnej fasáde | `exhaust-east` | `exhaustEast` | [Otvorit-vyduchy.command](../output/unreal/dom-povala-20261222-r32/Otvorit-vyduchy.command) |
| Kuchyňa pri ostrovčeku | `kitchen-ovens` | `ovens` | [Otvorit-kuchynu.command](../output/unreal/dom-kuchyna-wc-20261222-r30/Otvorit-kuchynu.command) |
| Stĺp vedľa chladničky | `kitchen-ovens-detail` | `ovensDetail` | [Otvorit-mikrovlnku.command](../output/unreal/dom-kuchyna-wc-20261222-r30/Otvorit-mikrovlnku.command) |
| WC 1.06 od dverí | `wc-vanity` | `vanity` | [Otvorit-wc.command](../output/unreal/dom-kuchyna-wc-20261222-r30/Otvorit-wc.command) |
| Zapustená misa a batéria | `wc-vanity-detail` | `vanityDetail` | [Otvorit-umyvadlo.command](../output/unreal/dom-kuchyna-wc-20261222-r30/Otvorit-umyvadlo.command) |
| Čítanie+ · celá štítová stena | `living-nook` | `nook` | [Otvorit-citanie.command](../output/unreal/dom-citanie-20261221-r28/Otvorit-citanie.command) |
| Čítanie+ · lavica a knižnica | `living-nook-books` | `nookBooks` | [Otvorit-kniznicu.command](../output/unreal/dom-citanie-20261221-r28/Otvorit-kniznicu.command) |
| Čítanie+ · pohľad z pohovky | `living-nook-sofa` | `nookSofa` | [Otvorit-citanie-z-pohovky.command](../output/unreal/dom-citanie-20261221-r28/Otvorit-citanie-z-pohovky.command) |
| Čítanie+ · parapet z terasy | `living-nook-terrace` | `nookTerrace` | [Otvorit-okno-z-terasy.command](../output/unreal/dom-citanie-20261221-r28/Otvorit-okno-z-terasy.command) |
| Strecha · odvodnenie domu | `roof-rain` | `roofRain` | [Otvorit-strechu.command](../output/unreal/dom-dazd-20261221-final/Otvorit-strechu.command) |
| Strecha · vnútorný roh pri terase | `roof-valley` | `roofValley` | [Otvorit-uzlabie.command](../output/unreal/dom-dazd-20261221-final/Otvorit-uzlabie.command) |
| Strecha · detail žľabu a vtoku | `roof-edge` | `roofEdge` | [Otvorit-lem.command](../output/unreal/dom-dazd-20261221-final/Otvorit-lem.command) |
| Strecha · nárožie od ulice | `roof-hip` | `roofHip` | [Otvorit-narozie.command](../output/unreal/dom-dazd-20261221-final/Otvorit-narozie.command) |
| Strecha · pohľad zo záhrady | `roof-court` | `roofCourt` | [Otvorit-strechu-zahrada.command](../output/unreal/dom-dazd-20261221-final/Otvorit-strechu-zahrada.command) |
| Záhrada · prístup k nádrži | `rain-tank` | `rainTank` | [Otvorit-nadrze.command](../output/unreal/dom-dazd-20261221-final/Otvorit-nadrze.command) |
| Záhrada · výustka pri skleníku | `rain-garden` | `rainGarden` | [Otvorit-zahon.command](../output/unreal/dom-dazd-20261221-final/Otvorit-zahon.command) |
| Strecha · kôš a falce | `roof-inlet` | `roofInlet` | [Otvorit-zlab.command](../output/unreal/dom-dazd-20261221-final/Otvorit-zlab.command) |
| Trojuholníkový svetlík O11 | `living-gable` | `gable` | [Otvorit-okno.command](../output/unreal/dom-dazd-20261221-final/Otvorit-okno.command) |
| Štítová stena obývačky | `living-gable-wide` | `gableWide` | [Otvorit-okno-celok.command](../output/unreal/dom-dazd-20261221-final/Otvorit-okno-celok.command) |
| Krb pri okne | `living-kylie` | `kylie` | [Otvorit-krb.command](../output/unreal/dom-dazd-20261221-final/Otvorit-krb.command) |
| Murovaný komín | `living-plewa` | `plewa` | [Otvorit-plewa.command](../output/unreal/dom-dazd-20261221-final/Otvorit-plewa.command) |
| Celý kút s komínom | `living-plewa-wide` | `plewaWide` | [Otvorit-komin-celok.command](../output/unreal/dom-dazd-20261221-final/Otvorit-komin-celok.command) |
| Čistiace dvierka z terasy | `living-plewa-cleanout` | `plewaDoor` | [Otvorit-cistenie-komina.command](../output/unreal/dom-dazd-20261221-final/Otvorit-cistenie-komina.command) |
| Americký komín | `living-kylie` | `american` | [Otvorit-americky-komin.command](../output/unreal/dom-dazd-20261221-final/Otvorit-americky-komin.command) |
| Ohnisko | `living-fire` | `fire` | [Otvorit-ohen.command](../output/unreal/dom-dazd-20261221-final/Otvorit-ohen.command) |
| Od kuchynských dverí | `room-1-07` | `entry` | [Otvorit-technicku.command](../output/unreal/dom-dazd-20261221-final/Otvorit-technicku.command) |
| Bojler a nádrž | `core-service` | `service` | [Otvorit-bojler.command](../output/unreal/dom-dazd-20261221-final/Otvorit-bojler.command) |
| Detail zaveseného bojlera | `core-air` | `air` | [Otvorit-detail-bojlera.command](../output/unreal/dom-dazd-20261221-final/Otvorit-detail-bojlera.command) |
| Jednotka obývačky pri bočnom vstupe | `climate` | `climate` | [Otvorit-klimatizacie.command](../output/unreal/dom-dazd-20261221-final/Otvorit-klimatizacie.command) |
| Priestor pri bočných dverách | `boiler-cabinet` | `cabinet` | [Otvorit-priestor.command](../output/unreal/dom-dazd-20261221-final/Otvorit-priestor.command) |
| Od bránky k technickej miestnosti | `side-entry` | `sideEntry` | [Otvorit-branku.command](../output/unreal/dom-dazd-20261221-final/Otvorit-branku.command) |
| Obe ramená drevníka | `woodcourt` | `woodcourt` | [Otvorit-drevnik.command](../output/unreal/dom-dazd-20261221-final/Otvorit-drevnik.command) |
| Spojenie strechy a dlažba | `woodcourt-roof` | `roof` | [Otvorit-strechu-drevnika.command](../output/unreal/dom-dazd-20261221-final/Otvorit-strechu-drevnika.command) |
| Klát so sekerou | `chopping-block` | `axe` | [Otvorit-klat.command](../output/unreal/dom-dazd-20261221-final/Otvorit-klat.command) |
| Plný plot z ulice | `front-privacy` | `privacy` | [Otvorit-plny-plot.command](../output/unreal/dom-dazd-20261221-final/Otvorit-plny-plot.command) |
| Prestup komína cez fasádu | `boiler-facade` | `facade` | [Otvorit-komin.command](../output/unreal/dom-dazd-20261221-final/Otvorit-komin.command) |
| Komín pri odkvape | `boiler-stack` | `stack` | [Otvorit-dom-zboku.command](../output/unreal/dom-dazd-20261221-final/Otvorit-dom-zboku.command) |
| Drevník pri komíne | `shortened-rack` | `shortenedRack` | [Otvorit-drevnik-od-komina.command](../output/unreal/dom-dazd-20261221-final/Otvorit-drevnik-od-komina.command) |
| Ušiak a podnožka v pracovni | `office-comfort` | `officeComfort` | [Otvorit-pracovnu.command](../output/unreal/dom-dazd-20261221-final/Otvorit-pracovnu.command) |
| Sprcha pri technickej miestnosti | `shower-fixture` | `showerFixture` | [Otvorit-sprchu.command](../output/unreal/dom-dazd-20261221-final/Otvorit-sprchu.command) |
| WC s umývadlom | `core-wc` | `wc` | [Otvorit-wc.command](../output/unreal/dom-dazd-20261221-final/Otvorit-wc.command) |
| Kúpeľňa a práčovňa po posune priečky | `core-laundry` | `laundry` | [Otvorit-kupelnu.command](../output/unreal/dom-dazd-20261221-final/Otvorit-kupelnu.command) |
| Klát a jednotka na pätkách pri pracovni | `office-east` | `officeEast` | [Otvorit-pracovnu-zvonka.command](../output/unreal/dom-dazd-20261221-final/Otvorit-pracovnu-zvonka.command) |
| Klimatizácia nad dverami | `kitchen-air` | `kitchenAir` | [Otvorit-klimu.command](../output/unreal/dom-dazd-20261221-final/Otvorit-klimu.command) |
| Technická miestnosť smerom ku kuchyni | `hood-duct` | `hoodDuct` | [Otvorit-odtah.command](../output/unreal/dom-dazd-20261221-final/Otvorit-odtah.command) |
| Obe výustky zboku | `hood-outlet` | `hoodOutlet` | [Otvorit-vyustku.command](../output/unreal/dom-dazd-20261221-final/Otvorit-vyustku.command) |

Tabuľka uvádza dostupné pohľady a názvy samostatných skúšok. Aj skratky uložené v priečinku R27 spúšťajú [aktuálne nainštalovaný Dom](../scripts/unreal/open-current.mjs). Skratky na krb a americký komín používajú rovnaký pohľad `living-kylie`. Americká verzia pridáva parameter `-BreziAmerican`, ktorý zvolí rovnú rúru iba pri tomto spustení. Pred výberom inej štartovacej skratky ukončite otvorený Dom.

Na overenie presnej obnovy použite kontrolný súčet pred prvým uložením mapy.

```sh
sha=$(python3 -c 'import json; print(json.load(open("unreal/current-release.json"))["sourceMapSha256"])')
echo "$sha  output/unreal/restored-main/Project/BreziTwin/Content/Brezi/Maps/Brezi.umap" | shasum -a 256 -c -
```

## Balík R34 na pôvodnom Macu

[Pracovný projekt R34](../output/unreal/dom-salon-20261222-r34/Project/BreziTwin/BreziTwin.uproject) aj lokálna záloha `output/unreal/source-backups/dom-cbb-20261222-salon-r34-editable.zip` obsahujú mapu, materiály, modely aj zvuk. [Generátor hudby](../scripts/unreal/dom-ambient.mjs) a [import do Editora](../scripts/unreal/dom-garden-import.py) slúžia na vytvorenie tejto verzie z kópie R32. Po obnove ich nespúšťajte znova.

Na kontrolu nainštalovanej aplikácie najprv ukončite Dom. Nasledujúce skúšky otvoria samostatné okná na celej obrazovke, overia aktívny pohľad a zvuk a samy sa ukončia. Prvá používa čistý profil. Druhá začína s uloženým režimom okna, vlastnou citlivosťou a hlasitosťou. Obe zapisujú len do skúšobných profilov a záznamov kontroly.

```sh
export DOM_VISUAL_OUTPUT=output/unreal/dom-salon-20261222-r34
node scripts/unreal/visual-upgrade-qa.mjs --installed --verify-only
node scripts/unreal/dom-pointer-qa.mjs --installed
node scripts/unreal/dom-pointer-qa.mjs --installed --saved-controls
```

Na návrat z **R34 na R33** ukončite Dom a skontrolujte zálohu `output/unreal/dom-salon-20261222-r34/installation-rollback/Dom.app`. Tento príkaz vráti nainštalovanú aplikáciu a lokálny výber. Výber editovateľnej scény v Gite zostane zachovaný.

```sh
DOM_VISUAL_OUTPUT=output/unreal/dom-salon-20261222-r34 \
  node scripts/unreal/visual-upgrade-promotion.mjs rollback
```

<a id="balík-r32-na-pôvodnom-macu"></a>

## Archív R32 · balík na pôvodnom Macu

[Import rozvodov na povale](../scripts/unreal/dom-attic-import.py) pracuje s oddelenou kópiou R31. [Pracovný projekt R32](../output/unreal/dom-povala-20261222-r32/Project/BreziTwin/BreziTwin.uproject) aj editovateľný archív R32 už obsahujú nové rozvody, ventily a upravené pohľady. Po obnove z archívu import neopakujte.

Balík sa vytvára v `output/unreal/dom-povala-20261222-r32/package/Mac/BreziTwin.app`. [Kontrola nainštalovanej aplikácie](dom-macos-app.md#obnova-aktuálnej-zostavy-s-oboma-rozloženiami) zahŕňa všetkých šesť upravených pohľadov.

Na návrat z **R32 na R31** ukončite Dom a overte, že záloha R31 je v `output/unreal/dom-povala-20261222-r32/installation-rollback/Dom.app`. V koreňovom priečinku repozitára spustite nasledujúci príkaz. Obnoví lokálnu aplikáciu a výber inštalácie. Výber editovateľnej scény v Gite zostane nezmenený.

```sh
DOM_VISUAL_OUTPUT=output/unreal/dom-povala-20261222-r32 \
  node scripts/unreal/visual-upgrade-promotion.mjs rollback
```

<a id="balík-r31-na-pôvodnom-macu"></a>

## Archív R31 · balík na pôvodnom Macu

[Trasy R31](../lib/archive/kitchen-air-r31.json) viedli pod stropmi miestností. [Štyri vtedajšie pohľady](../scripts/unreal/dom-extract-views.json) doplnili 86 kamier z R30.

[Import odťahov V1 a V2](../scripts/unreal/dom-extract-import.py) vychádza z kópie R30. [Pracovný projekt R31](../output/unreal/dom-odtah-20261222-r31/Project/BreziTwin/BreziTwin.uproject) aj editovateľný archív R31 už obsahujú obe trasy a štyri nové kamery. Po obnove z archívu import neopakujte.

Balík je v `output/unreal/dom-odtah-20261222-r31/package/Mac/BreziTwin.app`. [Kontrola nainštalovanej aplikácie](dom-macos-app.md#obnova-aktuálnej-zostavy-s-oboma-rozloženiami) zahŕňa pohľady na potrubia aj výustky.

Na návrat z **R31 na R30** ukončite Dom a overte, že záloha R30 je v `output/unreal/dom-odtah-20261222-r31/installation-rollback/Dom.app`. V koreňovom priečinku repozitára spustite tento príkaz. Obnoví lokálnu aplikáciu a výber inštalácie. Výber editovateľnej scény v Gite zostane nezmenený.

```sh
DOM_VISUAL_OUTPUT=output/unreal/dom-odtah-20261222-r31 \
  node scripts/unreal/visual-upgrade-promotion.mjs rollback
```

<a id="balík-r30-na-pôvodnom-macu"></a>

## Archív R30 · balík na pôvodnom Macu

[Import kuchyne a WC](../scripts/unreal/dom-joinery-import.py) vychádza z kópie R29. V editovateľnom archíve R30 už sú obe miestnosti upravené. Import po obnove neopakujte. [Kontrola znovu otvorenej mapy](../scripts/unreal/dom-joinery-validation.mjs) očakáva 147 definícií, 543 väzieb na pohyblivé objekty a 15 vypínačov. Štyri [nové pohľady](../scripts/unreal/dom-joinery-views.json) dopĺňajú pôvodných 82.

Balík je v `output/unreal/dom-kuchyna-wc-20261222-r30/package/Mac/BreziTwin.app`. Záloha na návrat k R29 je v `output/unreal/dom-kuchyna-wc-20261222-r30/installation-rollback/Dom.app`.

Ak sa potrebujete vrátiť z R30 na R29, ukončite Dom a spustite nasledujúci príkaz. Výber editovateľnej scény v Gite zostane nezmenený.

```sh
DOM_VISUAL_OUTPUT=output/unreal/dom-kuchyna-wc-20261222-r30 \
  node scripts/unreal/visual-upgrade-promotion.mjs rollback
```

## Archív R29 · balík na pôvodnom Macu

R29 používa mapu aj obsah R28 bez zmeny. Líši sa desiatimi súbormi C++ v `unreal/BreziTwin/Source/BreziTwin`. Balík je v `output/unreal/dom-vykon-20261222-r29d/package/Mac/BreziTwin.app`, predchádzajúci Dom R28 v `output/unreal/dom-vykon-20261222-r29d/installation-rollback/Dom.app`.

Ak sa potrebujete vrátiť z R29 na R28, ukončite Dom a spustite nasledujúci príkaz. Výber editovateľnej scény v Gite zostane nezmenený.

```sh
DOM_VISUAL_OUTPUT=output/unreal/dom-vykon-20261222-r29d \
  node scripts/unreal/visual-upgrade-promotion.mjs rollback
```

## Archív R28 · balík na pôvodnom Macu

[Kontrola mapy R28](../scripts/unreal/dom-nook-validation.mjs) v UE **5.8.2, build 56702186** porovnáva scénu po opätovnom otvorení s R27. Po nahradení troch dvierok knižnicou očakáva 141 definícií vybavenia a 531 väzieb na pohyblivé objekty. Z 82 pohľadov ukazujú [štyri nové](../scripts/unreal/dom-nook-views.json) Čítanie+ a osem pôvodných [odvodnenie domu](odvodnenie-strechy.md).

[Import Čítania+](../scripts/unreal/dom-nook-import.py) vychádza z kópie R27 a [geometrie návrhu č. 12](../scripts/unreal/dom-nook-export.py). Pri obnove z editovateľného archívu R28 už import neopakujte.

Balík R28 nájdete v `output/unreal/dom-citanie-20261221-r28/package/Mac/BreziTwin.app`. [Overenie inštalácie](dom-macos-app.md#obnova-aktuálnej-zostavy-s-oboma-rozloženiami) skontroluje Dom v Aplikáciách. Inštalátor uloží predchádzajúci Dom do `output/unreal/dom-citanie-20261221-r28/installation-rollback/Dom.app`.

Návrat z R28 na R27 platí, len ak je nainštalovaný R28. Ukončite Dom a spustite nasledujúci príkaz. Obnoví lokálnu aplikáciu a výber inštalácie. Výber editovateľnej scény v Gite zostane nezmenený.

```sh
DOM_VISUAL_OUTPUT=output/unreal/dom-citanie-20261221-r28 \
  node scripts/unreal/visual-upgrade-promotion.mjs rollback
```

## Archív R27 · balík na pôvodnom Macu

[Postup importu strechy a odvodnenia](odvodnenie-strechy.md) vychádza z kópie R26. Pri obnove hotovej mapy R27 z editovateľného archívu už tento import neopakujte.

Podpísaná aplikácia je v `output/unreal/dom-dazd-20261221-final/package/Mac/BreziTwin.app`. [Overenie inštalácie](dom-macos-app.md#obnova-aktuálnej-zostavy-s-oboma-rozloženiami) skontroluje Dom v Aplikáciách. Kópia predchádzajúceho Domu je v `output/unreal/dom-dazd-20261221-final/installation-rollback/Dom.app`. Ak je potrebný návrat na R26, najprv ukončite Dom. Príkaz `DOM_VISUAL_OUTPUT=output/unreal/dom-dazd-20261221-final node scripts/unreal/visual-upgrade-promotion.mjs rollback` mení lokálnu inštaláciu. Výber vydania v Gite sa tým nezmení.

## Archív R26 · zdrojové podklady a opätovné zabalenie


[Import svetlíka](../scripts/unreal/dom-gable-import.py) pracuje s oddelenou kópiou mapy R25. [Geometriu O11](../lib/gable-window.ts) používa aj webové 3D. [Export do Unreal](../scripts/unreal/dom-gable-export.mjs) prevedie vrcholy do centimetrov. Pri samostatnom exporte geometrie R26 pridajte na koniec príkazu parameter `--r26`. Bez neho exportér zostaví geometriu R25.

Zmena sa týka 17 zo 6 843 objektov. Upravuje sklo, rám a nadväzujúcu omietku a obklad pri svetlíku. [Kontrola po otvorení scény](../scripts/unreal/dom-gable-validation.mjs) porovná zmeny s R25. Šikmý rám a podhľad majú spoločný sklon **35,02°**. Pás omietky medzi nimi má po celej dĺžke rovnakú šírku.

[Polohu ostení a hĺbku čiel](../lib/living-gable.ts) zdieľajú [presklenie hlavného návrhu](../lib/twin-active-house.ts), [televízna zostava](../lib/twin-living-layouts.ts) aj [murovaný komín](../lib/kylie-masonry.ts). [Rozmery kachlí](../lib/kylie-xtra.ts) sa oproti R25 nemenia. Nasledujúce súradnice sú v milimetroch.

| Prvok | Poloha v R26 |
| --- | --- |
| Pevné okno O8 a trojuholníkové okno O11 nad ním | Obe majú šírku 1 850 mm. Ľavé ostenie je na X 22 190 a pravé na X 24 040. |
| Svetlík O11 | Základňa leží 3 050 mm nad podlahou, pravý horný vrchol približne 4 346 mm. Stúpanie je 2 100 mm na vodorovnej dĺžke 2 997 mm. |
| Biely plášť K1 v izbe | X 21 543–22 190, Y 18 598–19 035. Hotová obostavba má 647 × 437 mm. |
| Teleso PLEWA M.KE 16 | Rozmer 400 × 400 mm, os X 21 743, Y 18 835. Prestup strechou aj čistiace dvierka zostávajú na mieste. |
| TV zostava | Skrinka pri okne siaha od X 24 040 po X 24 741. Výklenok pre televízor zostáva medzi X 24 741 a 27 041. Čelo zostavy aj čelo K1 ležia na Y 18 598. |
| Horné hrdlo kachlí pri murovanom komíne | X 21 853, Y 18 298. Os hrdla je 300 mm pred čelom obostavby. |
| Stred jedálenského stola | X 22 950, Y 16 363. Stôl, šesť stoličiek aj svietidlá nad stolom zostávajú v polohách z R25. |

Pri prepnutí na americký komín sa kachle s podložkou presunú o 322 mm od stola na Y 18 620 mm. Spolu s nimi sa presunú kolízny obal, zdroj svetla a bod ovládania ohniska. Pohľady na ohnisko a sokel zohľadňujú východiskovú polohu kachlí. Zmena svetlíka využíva pôvodný program z R25. Pri tomto importe zostáva kód C++ nezmenený.

Na opakovanie importu treba východiskovú inštaláciu, lokálny výber aj projekt R25 z revízie `c798ad9`. Použite skripty a podklady geometrie vydania R26. Pri príprave kópie ponechajte manifest R25. Zvoľte nový výstupný priečinok. Na bežné otvorenie hotovej R26 stačí obnova zo ZIP vyššie.

```sh
export DOM_VISUAL_OUTPUT=output/unreal/dom-okno-reproduction
node scripts/unreal/visual-upgrade.mjs prepare
node scripts/unreal/visual-upgrade.mjs audit --script scripts/unreal/dom-gable-import.py
node scripts/unreal/visual-upgrade.mjs import --script scripts/unreal/dom-gable-import.py
node scripts/unreal/visual-upgrade.mjs package
node scripts/unreal/dom-boiler-qa.mjs gable gableWide kylie american k1Switch plewaDoorOpen plewaWide living fire walkDefault walk controls
```

Skúšky `gable` a `gableWide` ukazujú sklon rámu O11 v detaile aj vo vzťahu k celej stene. Skúšky `kylie`, `plewaWide`, `living` a `fire` zachytia kachle, ich okolie, obývačku a detail dvierok. Skúška `american` otvorí rovnaký pohľad ako `kylie` s rovnou rúrou. Skúška `k1Switch` prepne variant cez panel. Skúška `plewaDoorOpen` postaví postavu na terasu, zameria dvierka a otvorí ich bežnou interakciou.

Kontrola `controls` preverí zmenu variantov, kolízie, pohyb dvierok, polohu ovládania a zhasnutie ohňa. Skúška `walkDefault` prechádza cez technickú miestnosť a bočné dvere EAST-03 v oboch smeroch v rozložení **Čelom k bojleru**. Skúška `walk` cestou prepne na **Pôvodné** a pri návrate overí obnovenie predvolenej voľby.

Zostavenie z uvedených zdrojov vytvorí a preverí samostatný balík. Nainštalovaný Dom zostane nezmenený. Presnú zhodu bajtov pôvodnej mapy a balíka zaručujú iba overené archívy vydania.

Po inštalácii R26 možno samostatne preveriť vydanie v `/Applications/Dom.app`. Voľba `controlsWithPhotos` pridáva k skúškam ovládania snímky spotrebičov a tečúcej sprchy.

```sh
DOM_VISUAL_OUTPUT=output/unreal/dom-okno-20261221-r26 \
  node scripts/unreal/dom-boiler-qa.mjs --installed gable gableWide kylie american k1Switch plewaDoorOpen plewaWide living fire walkDefault walk controlsWithPhotos
```

Na pôvodnom Macu je k dispozícii aj [samostatná skúška vstupu do pracovne](../output/unreal/final-20261221-r26-audit/office-walk.mjs). Pracuje s vydaním R26 v jeho pôvodnom priečinku. Z koreňa repozitára použite `DOM_VISUAL_OUTPUT=output/unreal/dom-okno-20261221-r26 node output/unreal/final-20261221-r26-audit/office-walk.mjs --plan` na zobrazenie trasy bez spustenia hry. Ak je v počítači nainštalované R26, parameter `--installed` namiesto `--plan` spustí samostatnú skúšku. Trasa vedie zo zádveria cez dvere DOOR-102-104 do pracovne a späť. Overuje zastavenie pred zatvoreným krídlom, otvorenie, zatvorenie a opätovné otvorenie cez vstupy Unreal Engine.

Ten istý skript s voľbou `--side` preverí bočný vstup. Z technickej miestnosti vedie cesta cez EAST-03 po chodníku, cez otvorenú bránku po miesto približne meter pred obrubníkom a späť. Skúška kontroluje prechod bránkou a dverami v oboch smeroch a uloží snímky troch miest. Pred inštaláciou vynechajte voľbu `--installed` a použite cestu k pôvodnému balíku R26.

```sh
DOM_VISUAL_OUTPUT=output/unreal/dom-okno-20261221-r26 \
  node output/unreal/final-20261221-r26-audit/office-walk.mjs --side --installed
```

Snímky ľanu s licenciou CC0 doplní `python3 scripts/unreal/fetch-photoreal-interior.py` z adries a kontrolných súčtov v [manifeste ľanu](../scripts/unreal/photoreal-interior-inputs.json). Autorské a licenčné podklady exteriéru opisuje [dokumentácia exteriéru](unreal-final-exterior.md).

Novú kópiu rovnakého archívu možno vytvoriť z overeného lokálneho adresára vydania. Cieľový súbor musí mať voľný názov.

```sh
python3 scripts/unreal/editable-source.py pack \
  output/unreal/dom-okno-20261221-r26 \
  output/unreal/source-backups/overena-kopia.zip
```

Príkaz overí obsah oproti údajom o skutočnom zostavení a vypíše SHA-256 archívu i zoznamu súborov. Kontrolné súčty vybraného vydania uchováva [Git manifest](../unreal/current-release.json).

## Archív R26 · obnova podpísaného balíka na pôvodnom Macu

Zbalený inštalačný balík a editovateľný projekt majú odlišný účel. ZIP v `package` uchováva presnú kópiu vydanej aplikácie. ZIP v `source-backups` slúži na prácu v editore. Pri bežnom spustení cez `npm run unreal:open` stačí nainštalovaný Dom a jeho overovacie súbory.

Pracovnú kópiu balíka R26 po čistení obnovte z lokálneho ZIP a [záznamu o overení](../output/unreal/final-20261221-r26-audit/final-package.json). ZIP má 2 318 616 275 bajtov. [Záznam o zostavení](../output/unreal/dom-okno-20261221-r26/visual-package.json) má SHA-256 `f9826ba092a40e6971b012f2c211320832c31501ce1ca952420f949ef7864110`.

Ak `package/Mac/BreziTwin.app` ešte existuje, postačí overenie cez `--verify-only`. Nasledujúce príkazy nemenia inštaláciu v `/Applications`.

```sh
(
  set -eu
  export DOM_VISUAL_OUTPUT=output/unreal/dom-okno-20261221-r26
  pkg="$DOM_VISUAL_OUTPUT/package"
  test ! -e "$pkg/Mac/BreziTwin.app"
  test ! -L "$pkg/Mac/BreziTwin.app"
  echo "96e03e3bfa2ad1e3726bb6202bfc2789872e7c0331ba3b1d27e4598da9ab266f  $pkg/dom-okno-20261221-r26.zip" | shasum -a 256 -c -
  ditto -x -k "$pkg/dom-okno-20261221-r26.zip" "$pkg/Mac"
  codesign --verify --deep --strict "$pkg/Mac/BreziTwin.app"
  node scripts/unreal/visual-upgrade-qa.mjs --verify-only
)
```

## Príprava návratu z R26 na R25

Pred návratom musí byť dostupná pracovná kópia balíka R26 z predchádzajúceho kroku. Pôvodný výber zostáva v súbore `installation-rollback/current-selection.json` vydania R26. Ak v rovnakom priečinku ešte existuje `Dom.app`, druhú kópiu nerozbaľujte. Inak použite uložený ZIP vydania R25. Obsahuje balík s názvom `BreziTwin.app`, ktorý sa pre návrat musí volať `Dom.app`.

```sh
(
  set -eu
  rollback=output/unreal/dom-okno-20261221-r26/installation-rollback
  zip=output/unreal/dom-rovina-20261221-r25/package/dom-rovina-20261221-r25.zip
  test -f "$rollback/current-selection.json"
  test ! -e "$rollback/Dom.app"
  test ! -L "$rollback/Dom.app"
  test ! -e "$rollback/BreziTwin.app"
  test ! -L "$rollback/BreziTwin.app"
  echo "8f019c15b43a4db2d8947564b1f979582fae3f6b1372f019adaebcfda786ad49  $zip" | shasum -a 256 -c -
  ditto -x -k "$zip" "$rollback"
  codesign --verify --deep --strict "$rollback/BreziTwin.app"
  mv "$rollback/BreziTwin.app" "$rollback/Dom.app"
)
```

Tým sa pripraví lokálna záloha. Samotný návrat spúšťa `DOM_VISUAL_OUTPUT=output/unreal/dom-okno-20261221-r26 node scripts/unreal/visual-upgrade-promotion.mjs rollback` pri zatvorenej aplikácii. Obnoví nainštalovaný balík a lokálny výber. Výber editovateľnej scény v Gite zostáva oddelený.

Pre prácu v editore s verziou R25 použite manifest z revízie `c798ad9` a [editovateľný projekt R25](../output/unreal/source-backups/dom-cbb-20261221-rovina-r25-editable.zip). Táto revízia obsahuje aj postup návratu na R24. Podpísané balíky [R25](../output/unreal/dom-rovina-20261221-r25/package/dom-rovina-20261221-r25.zip), [R24](../output/unreal/dom-plewa-20261221-r24/package/dom-plewa-20261221-r24.zip) a [R23](../output/unreal/dom-komin-20261220-r23/package/dom-komin-20261220-r23.zip) zostávajú v pôvodných priečinkoch.
