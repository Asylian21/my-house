# Obnova hlavnej scény Unreal

Hlavnú scénu **C/B/B** určuje [unreal/current-release.json](../unreal/current-release.json). Obsahuje identifikátor vydania, SHA-256 uloženej mapy a názov aj kontrolné súčty editovateľného archívu. Vo vydaní **dom-technicka-20261220-r19** siaha drevník od rohu po bočnú bránku. Na každom ramene klesá pultová strecha od otvoreného okraja o 75 mm k plotu. Obe roviny sa v rohu spájajú po uhlopriečke. Pod nimi a okolo kláta je veľkoformátová betónová dlažba. Pri dome zostáva 450 mm široký štrkový pás. Polohu určuje [spoločný model pozemku](../lib/twin-active-site.ts).

Aj v tomto vydaní si môžete sadnúť do ušiaka v pracovni **1.04** a vyložiť si nohy na podnožku. V režime chôdze sa postavte k ušiaku, namierte naň a stlačte **E**. Pri sadnutí sa nohy automaticky oprú o podnožku. Ďalším stlačením **E** vstanete.

Pri technickej miestnosti **1.07** vedie [chodník od bočnej bránky](../lib/side-access.json) priamo k dverám EAST-03 po osi Y 9 950 mm. Dlhé rameno drevníka meria 6 070 × 970 mm, kratšie ho predlžuje v rohu o 1 450 × 485 mm. Strecha na Y 9 150 mm končí 80 mm pred stĺpikom. Z chodníka širokého 1 800 mm zostáva pri drevníku voľných 1 700 mm a medzi stĺpikmi je 1 200 mm. Rozmery sú z modelu. Požiarne odstupy od komína a odvodnenie treba posúdiť osobitne.

[Ušiak a podnožka](../lib/reading-corner.json) sú natočené o 12° smerom k čelnému oknu FRONT-07. Kreslo má šírku 880 mm, výšku 1 080 mm a sedadlo vo výške 450 mm. Podnožka má rozmery 540 × 440 mm a výšku 410 mm. Na [plnej východnej stene pracovne](../lib/office-comfort.json) zostáva klimatizácia Daikin Stylish FTXA20CW.

Kuchyňa a obývacia zóna si zachovávajú [vybavenie z R12](../lib/kitchen-air.json). Odťah digestora Miele DA 2698 prechádza cez technickú miestnosť a ústi na východnej fasáde nad klimatizáciami. Na kuchynskej strane nad vnútornými dverami ostáva Daikin Stylish FTXA50CW.

V R19 má [technická miestnosť](active-design.md) 7,10 m², WC 3,54 m² a kúpeľňa 8,02 m². Bočné dvere, bránka a chodník sú o 200 mm bližšie k obývačke ako v R18. Pri priečke so sprchou sú v pôdoryse zľava nádrž, zásobník peliet a kotol. Na priečke s WC visí už iba bojler Dražice OKH 125 NTR/DV. Rekuperácia a malý regál sú odstránené. Výduch digestora má os Y 10 546 mm.

Pri vstupe do technickej miestnosti sa zobrazí rozloženie **V rade**. Kláves **K** prepína na **Pôvodné** rozloženie kúrenia so súčasnými priečkami. Model slúži na posúdenie priestoru. [Odstupy kotla](active-design.md) sú menšie ako minimá v návode DEFRO.

Git obsahuje výber vydania, kontrolné súčty, nástroj na obnovu a autorské skripty. Na presnú obnovu po čistom klone potrebujete aj **lokálny ZIP s editovateľným projektom**. Editor z neho dostane uloženú mapu, meshe, materiály, textúry, údaje chôdze a kamier, zdrojový kód C++, konfiguráciu aj podklady pre zostavenie. Súčasťou scény je aj licencovaný model duba English Oak. Archív je uložený lokálne podľa rozhodnutia vlastníka projektu.

## Obnovenie z čistého klonu

Z koreňa repozitára použite Python 3.9 alebo novší. Predvolený príkaz hľadá archív v `output/unreal/source-backups/dom-cbb-20261220-technicka-r19-editable.zip` a obnoví ho do nového adresára `output/unreal/restored-main/Project/BreziTwin`.

```sh
python3 scripts/unreal/editable-source.py restore
```

Pri obnove z iného disku alebo do iného umiestnenia zadajte obe cesty podľa potreby.

```sh
python3 scripts/unreal/editable-source.py restore \
  --archive "/Volumes/Zaloha/dom-cbb-20261220-technicka-r19-editable.zip" \
  --destination "$PWD/output/unreal/obnova/BreziTwin"
```

Editovateľný archív R19 má 2 191 748 427 bajtov a SHA-256 `9724e46d4a8340a5aee471ed050aa498cd467b594a070ac74b8d7b18e267839f`. Nástroj skontroluje dĺžku a SHA-256 archívu, identitu vydania aj SHA-256 každého zo **6 287 súborov**. Projekt sprístupní až po úspešnej kontrole všetkých súborov. Vytlačí cestu k `BreziTwin.uproject`.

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

Pri [opätovnom otvorení mapy R19](../output/unreal/dom-technicka-20261220-r19/visual-import-report.json) v editore UE **5.8.2, build 56702186** sa kontroluje 6 831 objektov. Scéna má 56 pohľadov vrátane pohľadu na strechu drevníka a dlažbu zhora.

| Pohľad v Dome | Identifikátor | Skúška | Skratka na pôvodnom Macu |
| --- | --- | --- | --- |
| Od kuchynských dverí | `room-1-07` | `entry` | [Otvorit-technicku.command](../output/unreal/dom-technicka-20261220-r19/Otvorit-technicku.command) |
| Bojler a nádrž | `core-service` | `service` | [Otvorit-bojler.command](../output/unreal/dom-technicka-20261220-r19/Otvorit-bojler.command) |
| Detail zaveseného bojlera | `core-air` | `air` | [Otvorit-detail-bojlera.command](../output/unreal/dom-technicka-20261220-r19/Otvorit-detail-bojlera.command) |
| Od bránky k technickej miestnosti | `side-entry` | `sideEntry` | [Otvorit-branku.command](../output/unreal/dom-technicka-20261220-r19/Otvorit-branku.command) |
| Obe ramená drevníka | `woodcourt` | `woodcourt` | [Otvorit-drevnik.command](../output/unreal/dom-technicka-20261220-r19/Otvorit-drevnik.command) |
| Spojenie strechy a dlažba | `woodcourt-roof` | `roof` | [Otvorit-strechu-drevnika.command](../output/unreal/dom-technicka-20261220-r19/Otvorit-strechu-drevnika.command) |
| Klát so sekerou | `chopping-block` | `axe` | [Otvorit-klat.command](../output/unreal/dom-technicka-20261220-r19/Otvorit-klat.command) |
| Plný plot z ulice | `front-privacy` | `privacy` | [Otvorit-plny-plot.command](../output/unreal/dom-technicka-20261220-r19/Otvorit-plny-plot.command) |
| Drevník pri komíne | `shortened-rack` | `shortenedRack` | [Otvorit-drevnik-od-komina.command](../output/unreal/dom-technicka-20261220-r19/Otvorit-drevnik-od-komina.command) |
| Ušiak a podnožka v pracovni | `office-comfort` | `officeComfort` | [Otvorit-pracovnu.command](../output/unreal/dom-technicka-20261220-r19/Otvorit-pracovnu.command) |
| Sprcha pri technickej miestnosti | `shower-fixture` | `showerFixture` | [Otvorit-sprchu.command](../output/unreal/dom-technicka-20261220-r19/Otvorit-sprchu.command) |
| Kúpeľňa a práčovňa po posune priečky | `core-laundry` | `laundry` | [Otvorit-kupelnu.command](../output/unreal/dom-technicka-20261220-r19/Otvorit-kupelnu.command) |
| Bočná fasáda pracovne | `office-east` | `officeEast` | [Otvorit-pracovnu-zvonka.command](../output/unreal/dom-technicka-20261220-r19/Otvorit-pracovnu-zvonka.command) |
| Klimatizácia nad dverami | `kitchen-air` | `kitchenAir` | [Otvorit-klimu.command](../output/unreal/dom-technicka-20261220-r19/Otvorit-klimu.command) |
| Odťah v technickej miestnosti | `hood-duct` | `hoodDuct` | [Otvorit-odtah.command](../output/unreal/dom-technicka-20261220-r19/Otvorit-odtah.command) |
| Vyústenie digestora na fasáde | `hood-outlet` | `hoodOutlet` | [Otvorit-vyustku.command](../output/unreal/dom-technicka-20261220-r19/Otvorit-vyustku.command) |

Na overenie presnej obnovy použite kontrolný súčet pred prvým uložením mapy.

```sh
sha=$(python3 -c 'import json; print(json.load(open("unreal/current-release.json"))["sourceMapSha256"])')
echo "$sha  output/unreal/restored-main/Project/BreziTwin/Content/Brezi/Maps/Brezi.umap" | shasum -a 256 -c -
```

## Zdrojové podklady a opätovné zabalenie

[Import R19](../scripts/unreal/dom-rooms-import.py) použije samostatnú kópiu mapy R18. [Súradnice miestností](../scripts/unreal/dom_rooms.py) vychádzajú zo [zostavy technickej](../lib/technical-equipment.json), [sprchy](../lib/shower-column.json) a [bočného vstupu](../lib/side-access.json). Import zachováva historickú geometriu v archíve. Pre novú scénu vypočíta aj polohy kamier, dverí, ovládačov a kolízií. [Export drevníka](../scripts/unreal/dom-drevnik-export.mjs) poskytne rám, strechu a dlažbu až k posunutej bránke.

[Kontrola po otvorení scény](../scripts/unreal/dom-rooms-validation.mjs) porovná zmeny 310 polôh a mierok, 46 geometrií a šiestich skupín dreva. Overí odstránenie troch objektov, polohu dverí a bránky, prípojky vybavenia a stavy oboch rozložení kúrenia. Nová zostava C++ mení ovládanie a pohyb cez miestnosti, preto treba preložiť editor aj hru.

Na opakovanie importu treba východiskovú inštaláciu, lokálny výber aj projekt R18 z revízie `e223ea8`. Použite skripty a podklady geometrie vydania R19, pri príprave kópie ponechajte manifest R18. Zvoľte nový výstupný priečinok. Na bežné otvorenie hotovej R19 stačí obnova zo ZIP vyššie.

```sh
export DOM_VISUAL_OUTPUT=output/unreal/dom-rooms-reproduction
node scripts/unreal/visual-upgrade.mjs prepare
node scripts/unreal/dom2-runtime.mjs build
node scripts/unreal/visual-upgrade.mjs audit --script scripts/unreal/dom-rooms-import.py
node scripts/unreal/visual-upgrade.mjs import --script scripts/unreal/dom-rooms-import.py
node scripts/unreal/visual-upgrade.mjs package
node scripts/unreal/dom-boiler-qa.mjs woodcourt roof axe privacy reading161 reading198 officeComfort showerFixture sideEntry shortenedRack entry originalEntry service air row laundry wc cabinet facade climate hoodDuct hoodOutlet originalService walkDefault walk controls
```

Skúšky `reading161` a `reading198` preveria sadnutie a vstávanie pri výške postavy 161 a 198 cm. Skúška `walkDefault` prechádza cez technickú miestnosť a bočné dvere EAST-03 v oboch smeroch v rozložení **V rade**. Skúška `walk` cestou prepne na **Pôvodné** a pri návrate overí obnovenie predvolenej voľby.

Zostavenie z uvedených zdrojov vytvorí a preverí samostatný balík. Nainštalovaný Dom zostane nezmenený. Presnú zhodu bajtov pôvodnej mapy a balíka zaručujú iba overené archívy vydania.

Po inštalácii R19 možno samostatne preveriť vydanie v `/Applications/Dom.app`. Voľba `controlsWithPhotos` pridáva k skúškam ovládania snímky spotrebičov a tečúcej sprchy.

```sh
DOM_VISUAL_OUTPUT=output/unreal/dom-technicka-20261220-r19 \
  node scripts/unreal/dom-boiler-qa.mjs --installed woodcourt roof axe privacy reading161 reading198 officeComfort showerFixture sideEntry shortenedRack entry originalEntry service air row laundry wc cabinet facade climate hoodDuct hoodOutlet originalService walkDefault walk controlsWithPhotos
```

Na pôvodnom Macu je k dispozícii aj [samostatná skúška vstupu do pracovne](../output/unreal/final-20261220-r19-audit/office-walk.mjs). Pracuje s vydaním R19 v jeho pôvodnom priečinku. Z koreňa repozitára použite `DOM_VISUAL_OUTPUT=output/unreal/dom-technicka-20261220-r19 node output/unreal/final-20261220-r19-audit/office-walk.mjs --plan` na zobrazenie trasy bez spustenia hry. Ak je v počítači nainštalované R19, parameter `--installed` namiesto `--plan` spustí samostatnú skúšku. Trasa vedie zo zádveria cez dvere DOOR-102-104 do pracovne a späť. Overuje zastavenie pred zatvoreným krídlom, otvorenie, zatvorenie a opätovné otvorenie cez vstupy Unreal Engine.

Ten istý skript s voľbou `--side` preverí bočný vstup. Z technickej miestnosti vedie cesta cez EAST-03 po chodníku, cez otvorenú bránku po miesto približne meter pred obrubníkom a späť. Skúška kontroluje prechod bránkou a dverami v oboch smeroch a uloží snímky troch miest. Pred inštaláciou vynechajte voľbu `--installed` a použite cestu k pôvodnému balíku R19.

```sh
DOM_VISUAL_OUTPUT=output/unreal/dom-technicka-20261220-r19 \
  node output/unreal/final-20261220-r19-audit/office-walk.mjs --side --installed
```

Snímky ľanu s licenciou CC0 doplní `python3 scripts/unreal/fetch-photoreal-interior.py` z adries a kontrolných súčtov v [manifeste ľanu](../scripts/unreal/photoreal-interior-inputs.json). Autorské a licenčné podklady exteriéru opisuje [dokumentácia exteriéru](unreal-final-exterior.md).

Novú kópiu rovnakého archívu možno vytvoriť z overeného lokálneho adresára vydania. Cieľový súbor musí mať voľný názov.

```sh
python3 scripts/unreal/editable-source.py pack \
  output/unreal/dom-technicka-20261220-r19 \
  output/unreal/source-backups/overena-kopia.zip
```

Príkaz overí obsah oproti údajom o skutočnom zostavení a vypíše SHA-256 archívu i zoznamu súborov. Kontrolné súčty vybraného vydania uchováva [Git manifest](../unreal/current-release.json).

## Obnova podpísaného balíka na pôvodnom Macu

Zbalený inštalačný balík a editovateľný projekt majú odlišný účel. ZIP v `package` uchováva presnú kópiu vydanej aplikácie. ZIP v `source-backups` slúži na prácu v editore. Pri bežnom spustení cez `npm run unreal:open` stačí nainštalovaný Dom a jeho overovacie súbory.

Pracovnú kópiu balíka R19 po čistení obnovte z lokálneho ZIP a [záznamu o overení](../output/unreal/final-20261220-r19-audit/final-package.json). ZIP má 2 317 747 237 bajtov. [Záznam o zostavení](../output/unreal/dom-technicka-20261220-r19/visual-package.json) má SHA-256 `78d4b08dc7871b99e4b5f5e73e9e888558bc2281f083662d2fe5d304901dfb55`.

Ak `package/Mac/BreziTwin.app` ešte existuje, postačí overenie cez `--verify-only`. Nasledujúce príkazy nemenia inštaláciu v `/Applications`.

```sh
(
  set -eu
  export DOM_VISUAL_OUTPUT=output/unreal/dom-technicka-20261220-r19
  pkg="$DOM_VISUAL_OUTPUT/package"
  test ! -e "$pkg/Mac/BreziTwin.app"
  test ! -L "$pkg/Mac/BreziTwin.app"
  echo "f2eda2bb2069e154ba8c2cdae451bf1f94991abe78c9d96538d8e050ddf4fb7e  $pkg/dom-technicka-20261220-r19.zip" | shasum -a 256 -c -
  ditto -x -k "$pkg/dom-technicka-20261220-r19.zip" "$pkg/Mac"
  codesign --verify --deep --strict "$pkg/Mac/BreziTwin.app"
  node scripts/unreal/visual-upgrade-qa.mjs --verify-only
)
```

## Príprava návratu z R19 na R18

Pred návratom musí byť dostupná pracovná kópia balíka R19 z predchádzajúceho kroku. Pôvodný výber zostáva v súbore `installation-rollback/current-selection.json` vydania R19. Ak v rovnakom priečinku ešte existuje `Dom.app`, druhú kópiu nerozbaľujte. Inak použite uložený ZIP vydania R18. Obsahuje balík s názvom `BreziTwin.app`, ktorý sa pre návrat musí volať `Dom.app`.

```sh
(
  set -eu
  rollback=output/unreal/dom-technicka-20261220-r19/installation-rollback
  zip=output/unreal/dom-pult-20261220-r18/package/dom-pult-20261220-r18.zip
  test -f "$rollback/current-selection.json"
  test ! -e "$rollback/Dom.app"
  test ! -L "$rollback/Dom.app"
  test ! -e "$rollback/BreziTwin.app"
  test ! -L "$rollback/BreziTwin.app"
  echo "1977eb492e5de95496da8f83a8c7bba3f44a0953401299f5691c54428a67f2fb  $zip" | shasum -a 256 -c -
  ditto -x -k "$zip" "$rollback"
  codesign --verify --deep --strict "$rollback/BreziTwin.app"
  mv "$rollback/BreziTwin.app" "$rollback/Dom.app"
)
```

Tým sa pripraví lokálna záloha. Samotný návrat spúšťa `DOM_VISUAL_OUTPUT=output/unreal/dom-technicka-20261220-r19 node scripts/unreal/visual-upgrade-promotion.mjs rollback` pri zatvorenej aplikácii. Obnoví nainštalovaný balík a lokálny výber. Výber editovateľnej scény v Gite zostáva oddelený.

Pre prácu v editore s verziou R18 použite manifest R18 z revízie `e223ea8` a archív `dom-cbb-20261220-pult-r18-editable.zip`. Rovnaká revízia opisuje obnovu R17 v súbore `docs/unreal-main-recovery.md`. [Starší archív R17](../output/unreal/dom-drevnik-20261220-r17/package/dom-drevnik-20261220-r17.zip) a predchádzajúce zálohy zostávajú v pôvodných priečinkoch.
