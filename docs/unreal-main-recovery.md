# Obnova hlavnej scény Unreal

Hlavnú scénu **C/B/B** určuje [unreal/current-release.json](../unreal/current-release.json). Obsahuje identifikátor vydania, SHA-256 uloženej mapy a názov aj kontrolné súčty editovateľného archívu. Vo vydaní **dom-vstup-20261220-r20** siaha drevník od rohu po bočnú bránku. Na každom ramene klesá pultová strecha od otvoreného okraja o 75 mm k plotu. Obe roviny sa v rohu spájajú po uhlopriečke. Pod nimi a okolo kláta je veľkoformátová betónová dlažba. Pri dome zostáva 450 mm široký štrkový pás. Polohu určuje [spoločný model pozemku](../lib/twin-active-site.ts).

Aj v tomto vydaní si môžete sadnúť do ušiaka v pracovni **1.04** a vyložiť si nohy na podnožku. V režime chôdze sa postavte k ušiaku, namierte naň a stlačte **E**. Pri sadnutí sa nohy automaticky oprú o podnožku. Ďalším stlačením **E** vstanete.

Pri technickej miestnosti **1.07** vedie [chodník od bočnej bránky](../lib/side-access.json) priamo k dverám EAST-03 po osi Y 9 950 mm. Dlhé rameno drevníka meria 6 070 × 970 mm, kratšie ho predlžuje v rohu o 1 450 × 485 mm. Strecha na Y 9 150 mm končí 80 mm pred stĺpikom. Chodník široký 1 600 mm lícuje s koncom drevníka aj dlažby. Medzi stĺpikmi je 1 200 mm. Bránka aj dvere sa otvárajú do dvora k obývačke. Klát sa od R19 posunul o 600 mm k ulici a 250 mm k bočnému plotu. Rozmery sú z modelu. Požiarne odstupy od komína a odvodnenie treba posúdiť osobitne.

[Ušiak a podnožka](../lib/reading-corner.json) sú natočené o 12° smerom k čelnému oknu FRONT-07. Kreslo má šírku 880 mm, výšku 1 080 mm a sedadlo vo výške 450 mm. Podnožka má rozmery 540 × 440 mm a výšku 410 mm. Na [plnej východnej stene pracovne](../lib/office-comfort.json) zostáva klimatizácia Daikin Stylish FTXA20CW.

Kuchyňa a obývacia zóna si zachovávajú [vybavenie z R12](../lib/kitchen-air.json). Odťah digestora Miele DA 2698 prechádza cez technickú miestnosť a ústi na východnej fasáde pri hornom rohu dverí. Vonkajšia jednotka obývačky je na konzolách 406 mm od dverí. Pri pracovni stojí druhá jednotka na pätkách priamo za vnútornou jednotkou. Na kuchynskej strane nad vnútornými dverami ostáva Daikin Stylish FTXA50CW.

V R20 má [technická miestnosť](active-design.md) 7,10 m², WC 3,54 m² a kúpeľňa 8,02 m². Bočné dvere, bránka a chodník sú o 200 mm bližšie k obývačke ako v R18. Pri priečke so sprchou sú v pôdoryse zľava nádrž, zásobník peliet a kotol. Na priečke s WC visí už iba bojler Dražice OKH 125 NTR/DV. Rekuperácia a malý regál sú odstránené. Výduch digestora má os Y 10 546 mm.

Pri vstupe do technickej miestnosti sa zobrazí rozloženie **V rade**. Kláves **K** prepína na **Pôvodné** rozloženie kúrenia so súčasnými priečkami. Model slúži na posúdenie priestoru. [Odstupy kotla](active-design.md) sú menšie ako minimá v návode DEFRO.

Git obsahuje výber vydania, kontrolné súčty, nástroj na obnovu a autorské skripty. Na presnú obnovu po čistom klone potrebujete aj **lokálny ZIP s editovateľným projektom**. Editor z neho dostane uloženú mapu, meshe, materiály, textúry, údaje chôdze a kamier, zdrojový kód C++, konfiguráciu aj podklady pre zostavenie. Súčasťou scény je aj licencovaný model duba English Oak. Archív je uložený lokálne podľa rozhodnutia vlastníka projektu.

## Obnovenie z čistého klonu

Z koreňa repozitára použite Python 3.9 alebo novší. Predvolený príkaz hľadá archív v `output/unreal/source-backups/dom-cbb-20261220-bocny-vstup-r20-editable.zip` a obnoví ho do nového adresára `output/unreal/restored-main/Project/BreziTwin`.

```sh
python3 scripts/unreal/editable-source.py restore
```

Pri obnove z iného disku alebo do iného umiestnenia zadajte obe cesty podľa potreby.

```sh
python3 scripts/unreal/editable-source.py restore \
  --archive "/Volumes/Zaloha/dom-cbb-20261220-bocny-vstup-r20-editable.zip" \
  --destination "$PWD/output/unreal/obnova/BreziTwin"
```

Editovateľný archív R20 má 2 192 511 249 bajtov a SHA-256 `b3a22b6a1fba6377a5892f9bd19bf4fa6b0cad64b150aea19a3f34e69cd4cd0b`. Nástroj skontroluje dĺžku a SHA-256 archívu, identitu vydania aj SHA-256 každého zo **6 304 súborov**. Projekt sprístupní až po úspešnej kontrole všetkých súborov. Vytlačí cestu k `BreziTwin.uproject`.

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

Pri [opätovnom otvorení mapy R20](../output/unreal/dom-vstup-20261220-r20/visual-import-report.json) v editore UE **5.8.2, build 56702186** sa kontroluje 6 832 objektov. Scéna má 56 pohľadov vrátane pohľadu na strechu drevníka a dlažbu zhora.

| Pohľad v Dome | Identifikátor | Skúška | Skratka na pôvodnom Macu |
| --- | --- | --- | --- |
| Od kuchynských dverí | `room-1-07` | `entry` | [Otvorit-technicku.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-technicku.command) |
| Bojler a nádrž | `core-service` | `service` | [Otvorit-bojler.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-bojler.command) |
| Detail zaveseného bojlera | `core-air` | `air` | [Otvorit-detail-bojlera.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-detail-bojlera.command) |
| Jednotka obývačky pri bočnom vstupe | `climate` | `climate` | [Otvorit-klimatizacie.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-klimatizacie.command) |
| Priestor pri bočných dverách | `boiler-cabinet` | `cabinet` | [Otvorit-priestor.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-priestor.command) |
| Od bránky k technickej miestnosti | `side-entry` | `sideEntry` | [Otvorit-branku.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-branku.command) |
| Obe ramená drevníka | `woodcourt` | `woodcourt` | [Otvorit-drevnik.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-drevnik.command) |
| Spojenie strechy a dlažba | `woodcourt-roof` | `roof` | [Otvorit-strechu-drevnika.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-strechu-drevnika.command) |
| Klát so sekerou | `chopping-block` | `axe` | [Otvorit-klat.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-klat.command) |
| Plný plot z ulice | `front-privacy` | `privacy` | [Otvorit-plny-plot.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-plny-plot.command) |
| Prestup komína cez fasádu | `boiler-facade` | `facade` | [Otvorit-komin.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-komin.command) |
| Komín pri odkvape | `boiler-stack` | `stack` | [Otvorit-dom-zboku.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-dom-zboku.command) |
| Drevník pri komíne | `shortened-rack` | `shortenedRack` | [Otvorit-drevnik-od-komina.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-drevnik-od-komina.command) |
| Ušiak a podnožka v pracovni | `office-comfort` | `officeComfort` | [Otvorit-pracovnu.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-pracovnu.command) |
| Sprcha pri technickej miestnosti | `shower-fixture` | `showerFixture` | [Otvorit-sprchu.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-sprchu.command) |
| WC s umývadlom | `core-wc` | `wc` | [Otvorit-wc.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-wc.command) |
| Kúpeľňa a práčovňa po posune priečky | `core-laundry` | `laundry` | [Otvorit-kupelnu.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-kupelnu.command) |
| Klát a jednotka na pätkách pri pracovni | `office-east` | `officeEast` | [Otvorit-pracovnu-zvonka.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-pracovnu-zvonka.command) |
| Klimatizácia nad dverami | `kitchen-air` | `kitchenAir` | [Otvorit-klimu.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-klimu.command) |
| Odťah v technickej miestnosti | `hood-duct` | `hoodDuct` | [Otvorit-odtah.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-odtah.command) |
| Vyústenie digestora na fasáde | `hood-outlet` | `hoodOutlet` | [Otvorit-vyustku.command](../output/unreal/dom-vstup-20261220-r20/Otvorit-vyustku.command) |

Na overenie presnej obnovy použite kontrolný súčet pred prvým uložením mapy.

```sh
sha=$(python3 -c 'import json; print(json.load(open("unreal/current-release.json"))["sourceMapSha256"])')
echo "$sha  output/unreal/restored-main/Project/BreziTwin/Content/Brezi/Maps/Brezi.umap" | shasum -a 256 -c -
```

## Zdrojové podklady a opätovné zabalenie

[Import R20](../scripts/unreal/dom-entrance-import.py) použije samostatnú kópiu mapy R19. [Súradnice vstupu](../scripts/unreal/dom_entrance.py) vychádzajú zo [spoločného návrhu](../lib/side-access.json), [vybavenia](../lib/technical-equipment.json) a [pracovne](../lib/office-comfort.json). Porovnávací základ poskytujú [vstup R19](../lib/archive/side-access-r19.json) a [vybavenie R19](../lib/archive/technical-equipment-r19.json). Model preberá sklon chodníka aj dlažby, polohu kláta, sekery, klimatizácií a kamier.

[Kontrola po otvorení scény](../scripts/unreal/dom-entrance-validation.mjs) preverí 26 upravených objektov a nový kolízny objem jednotky pracovne. Meria obidve jednotky samostatne, polohy kovania, kláta aj hrany spevnených plôch. Zmeny C++ otáčajú pánty a dráhy krídel dverí a bránky. Preto treba preložiť editor aj hru.

Na opakovanie importu treba východiskovú inštaláciu, lokálny výber aj projekt R19 z revízie `5207b91`. Použite skripty a podklady geometrie vydania R20, pri príprave kópie ponechajte manifest R19. Zvoľte nový výstupný priečinok. Na bežné otvorenie hotovej R20 stačí obnova zo ZIP vyššie.

```sh
export DOM_VISUAL_OUTPUT=output/unreal/dom-entrance-reproduction
node scripts/unreal/visual-upgrade.mjs prepare
node scripts/unreal/dom2-runtime.mjs build
node scripts/unreal/visual-upgrade.mjs audit --script scripts/unreal/dom-entrance-import.py
node scripts/unreal/visual-upgrade.mjs import --script scripts/unreal/dom-entrance-import.py
node scripts/unreal/visual-upgrade.mjs package
node scripts/unreal/dom-boiler-qa.mjs woodcourt roof axe privacy reading161 reading198 officeComfort officeEast showerFixture sideEntry shortenedRack entry originalEntry service air row laundry wc cabinet facade climate hoodDuct hoodOutlet originalService walkDefault walk controls
```

Skúšky `reading161` a `reading198` preveria sadnutie a vstávanie pri výške postavy 161 a 198 cm. Skúška `walkDefault` prechádza cez technickú miestnosť a bočné dvere EAST-03 v oboch smeroch v rozložení **V rade**. Skúška `walk` cestou prepne na **Pôvodné** a pri návrate overí obnovenie predvolenej voľby.

Zostavenie z uvedených zdrojov vytvorí a preverí samostatný balík. Nainštalovaný Dom zostane nezmenený. Presnú zhodu bajtov pôvodnej mapy a balíka zaručujú iba overené archívy vydania.

Po inštalácii R20 možno samostatne preveriť vydanie v `/Applications/Dom.app`. Voľba `controlsWithPhotos` pridáva k skúškam ovládania snímky spotrebičov a tečúcej sprchy.

```sh
DOM_VISUAL_OUTPUT=output/unreal/dom-vstup-20261220-r20 \
  node scripts/unreal/dom-boiler-qa.mjs --installed woodcourt roof axe privacy reading161 reading198 officeComfort officeEast showerFixture sideEntry shortenedRack entry originalEntry service air row laundry wc cabinet facade climate hoodDuct hoodOutlet originalService walkDefault walk controlsWithPhotos
```

Na pôvodnom Macu je k dispozícii aj [samostatná skúška vstupu do pracovne](../output/unreal/final-20261220-r20-audit/office-walk.mjs). Pracuje s vydaním R20 v jeho pôvodnom priečinku. Z koreňa repozitára použite `DOM_VISUAL_OUTPUT=output/unreal/dom-vstup-20261220-r20 node output/unreal/final-20261220-r20-audit/office-walk.mjs --plan` na zobrazenie trasy bez spustenia hry. Ak je v počítači nainštalované R20, parameter `--installed` namiesto `--plan` spustí samostatnú skúšku. Trasa vedie zo zádveria cez dvere DOOR-102-104 do pracovne a späť. Overuje zastavenie pred zatvoreným krídlom, otvorenie, zatvorenie a opätovné otvorenie cez vstupy Unreal Engine.

Ten istý skript s voľbou `--side` preverí bočný vstup. Z technickej miestnosti vedie cesta cez EAST-03 po chodníku, cez otvorenú bránku po miesto približne meter pred obrubníkom a späť. Skúška kontroluje prechod bránkou a dverami v oboch smeroch a uloží snímky troch miest. Pred inštaláciou vynechajte voľbu `--installed` a použite cestu k pôvodnému balíku R20.

```sh
DOM_VISUAL_OUTPUT=output/unreal/dom-vstup-20261220-r20 \
  node output/unreal/final-20261220-r20-audit/office-walk.mjs --side --installed
```

Snímky ľanu s licenciou CC0 doplní `python3 scripts/unreal/fetch-photoreal-interior.py` z adries a kontrolných súčtov v [manifeste ľanu](../scripts/unreal/photoreal-interior-inputs.json). Autorské a licenčné podklady exteriéru opisuje [dokumentácia exteriéru](unreal-final-exterior.md).

Novú kópiu rovnakého archívu možno vytvoriť z overeného lokálneho adresára vydania. Cieľový súbor musí mať voľný názov.

```sh
python3 scripts/unreal/editable-source.py pack \
  output/unreal/dom-vstup-20261220-r20 \
  output/unreal/source-backups/overena-kopia.zip
```

Príkaz overí obsah oproti údajom o skutočnom zostavení a vypíše SHA-256 archívu i zoznamu súborov. Kontrolné súčty vybraného vydania uchováva [Git manifest](../unreal/current-release.json).

## Obnova podpísaného balíka na pôvodnom Macu

Zbalený inštalačný balík a editovateľný projekt majú odlišný účel. ZIP v `package` uchováva presnú kópiu vydanej aplikácie. ZIP v `source-backups` slúži na prácu v editore. Pri bežnom spustení cez `npm run unreal:open` stačí nainštalovaný Dom a jeho overovacie súbory.

Pracovnú kópiu balíka R20 po čistení obnovte z lokálneho ZIP a [záznamu o overení](../output/unreal/final-20261220-r20-audit/final-package.json). ZIP má 2 318 895 788 bajtov. [Záznam o zostavení](../output/unreal/dom-vstup-20261220-r20/visual-package.json) má SHA-256 `586c5f162a7d4420d3bb07c5d514aab22838a66029ab2f83000f30f42bd4d90e`.

Ak `package/Mac/BreziTwin.app` ešte existuje, postačí overenie cez `--verify-only`. Nasledujúce príkazy nemenia inštaláciu v `/Applications`.

```sh
(
  set -eu
  export DOM_VISUAL_OUTPUT=output/unreal/dom-vstup-20261220-r20
  pkg="$DOM_VISUAL_OUTPUT/package"
  test ! -e "$pkg/Mac/BreziTwin.app"
  test ! -L "$pkg/Mac/BreziTwin.app"
  echo "a22d3bcb7acd0295ceffe6da2583b6b33b296ed00328b538c6d55c04bd24295e  $pkg/dom-vstup-20261220-r20.zip" | shasum -a 256 -c -
  ditto -x -k "$pkg/dom-vstup-20261220-r20.zip" "$pkg/Mac"
  codesign --verify --deep --strict "$pkg/Mac/BreziTwin.app"
  node scripts/unreal/visual-upgrade-qa.mjs --verify-only
)
```

## Príprava návratu z R20 na R19

Pred návratom musí byť dostupná pracovná kópia balíka R20 z predchádzajúceho kroku. Pôvodný výber zostáva v súbore `installation-rollback/current-selection.json` vydania R20. Ak v rovnakom priečinku ešte existuje `Dom.app`, druhú kópiu nerozbaľujte. Inak použite uložený ZIP vydania R19. Obsahuje balík s názvom `BreziTwin.app`, ktorý sa pre návrat musí volať `Dom.app`.

```sh
(
  set -eu
  rollback=output/unreal/dom-vstup-20261220-r20/installation-rollback
  zip=output/unreal/dom-technicka-20261220-r19/package/dom-technicka-20261220-r19.zip
  test -f "$rollback/current-selection.json"
  test ! -e "$rollback/Dom.app"
  test ! -L "$rollback/Dom.app"
  test ! -e "$rollback/BreziTwin.app"
  test ! -L "$rollback/BreziTwin.app"
  echo "f2eda2bb2069e154ba8c2cdae451bf1f94991abe78c9d96538d8e050ddf4fb7e  $zip" | shasum -a 256 -c -
  ditto -x -k "$zip" "$rollback"
  codesign --verify --deep --strict "$rollback/BreziTwin.app"
  mv "$rollback/BreziTwin.app" "$rollback/Dom.app"
)
```

Tým sa pripraví lokálna záloha. Samotný návrat spúšťa `DOM_VISUAL_OUTPUT=output/unreal/dom-vstup-20261220-r20 node scripts/unreal/visual-upgrade-promotion.mjs rollback` pri zatvorenej aplikácii. Obnoví nainštalovaný balík a lokálny výber. Výber editovateľnej scény v Gite zostáva oddelený.

Pre prácu v editore s verziou R19 použite manifest R19 z revízie `5207b91` a archív `dom-cbb-20261220-technicka-r19-editable.zip`. Rovnaká revízia opisuje obnovu R18 v súbore `docs/unreal-main-recovery.md`. [Starší archív R18](../output/unreal/dom-pult-20261220-r18/package/dom-pult-20261220-r18.zip) a predchádzajúce zálohy zostávajú v pôvodných priečinkoch.
