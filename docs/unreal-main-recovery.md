# Obnova hlavnej scény Unreal

Hlavnú scénu **C/B/B** určuje [unreal/current-release.json](../unreal/current-release.json). Obsahuje identifikátor vydania, SHA-256 uloženej mapy a názov aj kontrolné súčty editovateľného archívu. Vo vydaní **dom-pult-20261220-r18** siaha drevník od rohu po bočnú bránku. Na každom ramene klesá pultová strecha od otvoreného okraja o 75 mm k plotu. Obe roviny sa v rohu spájajú po uhlopriečke. Pod nimi a okolo kláta je veľkoformátová betónová dlažba. Pri dome zostáva 450 mm široký štrkový pás. Polohu určuje [spoločný model pozemku](../lib/twin-active-site.ts).

Aj v tomto vydaní si môžete sadnúť do ušiaka v pracovni **1.04** a vyložiť si nohy na podnožku. V režime chôdze sa postavte k ušiaku, namierte naň a stlačte **E**. Pri sadnutí sa nohy automaticky oprú o podnožku. Ďalším stlačením **E** vstanete.

Pri technickej miestnosti **1.07** vedie [chodník od bočnej bránky](../lib/side-access.json) priamo k dverám EAST-03 po osi Y 9 750 mm. Dlhé rameno drevníka meria 5 870 × 970 mm, kratšie ho predlžuje v rohu o 1 450 × 485 mm. Strecha na Y 8 950 mm končí 80 mm pred stĺpikom. Z chodníka širokého 1 800 mm zostáva pri drevníku voľných 1 700 mm a medzi stĺpikmi je 1 200 mm. Rozmery sú z modelu. Požiarne odstupy od komína a odvodnenie treba posúdiť osobitne.

[Ušiak a podnožka](../lib/reading-corner.json) sú natočené o 12° smerom k čelnému oknu FRONT-07. Kreslo má šírku 880 mm, výšku 1 080 mm a sedadlo vo výške 450 mm. Podnožka má rozmery 540 × 440 mm a výšku 410 mm. Na [plnej východnej stene pracovne](../lib/office-comfort.json) zostáva klimatizácia Daikin Stylish FTXA20CW.

Kuchyňa a obývacia zóna si zachovávajú [vybavenie z R12](../lib/kitchen-air.json). Odťah digestora Miele DA 2698 prechádza cez technickú miestnosť a ústi na východnej fasáde nad klimatizáciami. Na kuchynskej strane nad vnútornými dverami ostáva Daikin Stylish FTXA50CW.

Vybavenie technickej miestnosti zostáva na miestach z R11. Na priečke s WC visí bojler Dražice OKH 125 NTR/DV medzi akumulačnou nádržou a rekuperáciou DEFRO Air DRX 300 V. Medzi pôdorysnými obálkami ostáva na každej strane bojlera **210 mm**. Na strane elektroniky rekuperácie tak do [odporúčaného servisného priestoru 400 mm](active-design.md) chýba **190 mm**. Pred montážou treba vyriešiť prístup k riadiacemu modulu.

V predvolenom rozložení **V rade** zostáva kotol pri východnej fasáde a zásobník peliet medzi kotlom a akumulačnou nádržou. Pod rekuperáciou stojí regál široký 600 mm. Kláves **K** prepína na rozloženie **Pôvodné** s pôvodnou polohou nádrže, roletovou skriňou a regálom širokým 450 mm. V oboch rozloženiach zostávajú bočné dvere EAST-03 aj vonkajšie klimatizácie na miestach z R10.

Git obsahuje výber vydania, kontrolné súčty, nástroj na obnovu a autorské skripty. Na presnú obnovu po čistom klone potrebujete aj **lokálny ZIP s editovateľným projektom**. Editor z neho dostane uloženú mapu, meshe, materiály, textúry, údaje chôdze a kamier, zdrojový kód C++, konfiguráciu aj podklady pre zostavenie. Súčasťou scény je aj licencovaný model duba English Oak. Archív je uložený lokálne podľa rozhodnutia vlastníka projektu.

## Obnovenie z čistého klonu

Z koreňa repozitára použite Python 3.9 alebo novší. Predvolený príkaz hľadá archív v `output/unreal/source-backups/dom-cbb-20261220-pult-r18-editable.zip` a obnoví ho do nového adresára `output/unreal/restored-main/Project/BreziTwin`.

```sh
python3 scripts/unreal/editable-source.py restore
```

Pri obnove z iného disku alebo do iného umiestnenia zadajte obe cesty podľa potreby.

```sh
python3 scripts/unreal/editable-source.py restore \
  --archive "/Volumes/Zaloha/dom-cbb-20261220-pult-r18-editable.zip" \
  --destination "$PWD/output/unreal/obnova/BreziTwin"
```

Editovateľný archív R18 má 2 189 884 472 bajtov a SHA-256 `36f39a9c6d2cb9e93a9eea28897ed8b524b1c8befb0ba64ac6929494888548aa`. Nástroj skontroluje dĺžku a SHA-256 archívu, identitu vydania aj SHA-256 každého zo **6 240 súborov**. Projekt sprístupní až po úspešnej kontrole všetkých súborov. Vytlačí cestu k `BreziTwin.uproject`.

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

Pri [opätovnom otvorení mapy R18](../output/unreal/dom-pult-20261220-r18/visual-import-report.json) v editore UE **5.8.2, build 56702186** sa kontroluje 6 834 objektov. Scéna má 56 pohľadov vrátane pohľadu na strechu drevníka a dlažbu zhora.

| Pohľad v Dome | Identifikátor | Skúška | Skratka na pôvodnom Macu |
| --- | --- | --- | --- |
| Od bránky k technickej miestnosti | `side-entry` | `sideEntry` | [Otvorit-branku.command](../output/unreal/dom-pult-20261220-r18/Otvorit-branku.command) |
| Obe ramená drevníka | `woodcourt` | `woodcourt` | [Otvorit-drevnik.command](../output/unreal/dom-pult-20261220-r18/Otvorit-drevnik.command) |
| Spojenie strechy a dlažba | `woodcourt-roof` | `roof` | [Otvorit-strechu-drevnika.command](../output/unreal/dom-pult-20261220-r18/Otvorit-strechu-drevnika.command) |
| Klát so sekerou | `chopping-block` | `axe` | [Otvorit-klat.command](../output/unreal/dom-pult-20261220-r18/Otvorit-klat.command) |
| Plný plot z ulice | `front-privacy` | `privacy` | [Otvorit-plny-plot.command](../output/unreal/dom-pult-20261220-r18/Otvorit-plny-plot.command) |
| Drevník pri komíne | `shortened-rack` | `shortenedRack` | [Otvorit-drevnik-od-komina.command](../output/unreal/dom-pult-20261220-r18/Otvorit-drevnik-od-komina.command) |
| Ušiak a podnožka v pracovni | `office-comfort` | `officeComfort` | [Otvorit-pracovnu.command](../output/unreal/dom-pult-20261220-r18/Otvorit-pracovnu.command) |
| Sprcha pri technickej miestnosti | `shower-fixture` | `showerFixture` | [Otvorit-sprchu.command](../output/unreal/dom-pult-20261220-r18/Otvorit-sprchu.command) |
| Kúpeľňa a práčovňa po posune priečky | `core-laundry` | `laundry` | [Otvorit-kupelnu.command](../output/unreal/dom-pult-20261220-r18/Otvorit-kupelnu.command) |
| Bočná fasáda pracovne | `office-east` | `officeEast` | [Otvorit-pracovnu-zvonka.command](../output/unreal/dom-pult-20261220-r18/Otvorit-pracovnu-zvonka.command) |
| Klimatizácia nad dverami | `kitchen-air` | `kitchenAir` | [Otvorit-klimu.command](../output/unreal/dom-pult-20261220-r18/Otvorit-klimu.command) |
| Odťah v technickej miestnosti | `hood-duct` | `hoodDuct` | [Otvorit-odtah.command](../output/unreal/dom-pult-20261220-r18/Otvorit-odtah.command) |
| Vyústenie digestora na fasáde | `hood-outlet` | `hoodOutlet` | [Otvorit-vyustku.command](../output/unreal/dom-pult-20261220-r18/Otvorit-vyustku.command) |

Na overenie presnej obnovy použite kontrolný súčet pred prvým uložením mapy.

```sh
sha=$(python3 -c 'import json; print(json.load(open("unreal/current-release.json"))["sourceMapSha256"])')
echo "$sha  output/unreal/restored-main/Project/BreziTwin/Content/Brezi/Maps/Brezi.umap" | shasum -a 256 -c -
```

## Zdrojové podklady a opätovné zabalenie

[Import R18](../scripts/unreal/dom-pult-import.py) použije samostatnú kópiu mapy R17. Zo [spoločného exportu pre drevník](../scripts/unreal/dom-drevnik-export.mjs) preberie iba strechu. V mape nahradí pôvodnú geometriu súborom `/Game/Brezi/VisualUpgrade/Dom2/Pult/SM_Roof` a ponechá antracitový materiál. Ostatných 6 833 objektov, všetky kamery aj ovládanie ostanú zachované.

[Kontrola scény](../scripts/unreal/dom-pult-validation.mjs) po uložení a otvorení porovná orientáciu a polohu všetkých 392 trojuholníkov s webovým modelom. Skontroluje uzavretie plášťa, zhodu hrán oboch rovín, pôvodný materiál a zachovanie ďalších objektov. Kód C++ ani binárne súbory hry a editora sa oproti R17 nezmenili.

Na zopakovanie importu treba východiskovú inštaláciu, lokálny výber aj projekt R17. Manifest `unreal/current-release.json` musí pri vytváraní kópie zodpovedať R17 z revízie `022dce7`. Podklady geometrie pre R18 sú v revízii `67e19f0`. Na skúšky použite skripty vydanej R18 vrátane kontroly polohy bránky, ušiaka a okien pre mapu odvodenú z R17. Zvoľte nové výstupné umiestnenie. Ak potrebujete editovať už vydanú R18, použite priamo obnovu zo ZIP uvedenú vyššie.

```sh
export DOM_VISUAL_OUTPUT=output/unreal/dom-pult-reproduction
node scripts/unreal/visual-upgrade.mjs prepare
node scripts/unreal/visual-upgrade.mjs audit --script scripts/unreal/dom-pult-import.py
node scripts/unreal/visual-upgrade.mjs import --script scripts/unreal/dom-pult-import.py
node scripts/unreal/visual-upgrade.mjs package
node scripts/unreal/dom-boiler-qa.mjs woodcourt roof axe privacy reading161 reading198 officeComfort showerFixture sideEntry shortenedRack entry originalEntry walkDefault walk controls
```

Skúšky `reading161` a `reading198` preveria sadnutie a vstávanie pri výške postavy 161 a 198 cm. Skúška `walkDefault` prechádza cez technickú miestnosť a bočné dvere EAST-03 v oboch smeroch v rozložení **V rade**. Skúška `walk` cestou prepne na **Pôvodné** a pri návrate overí obnovenie predvolenej voľby.

Zostavenie z uvedených zdrojov vytvorí a preverí samostatný balík. Nainštalovaný Dom zostane nezmenený. Presnú zhodu bajtov pôvodnej mapy a balíka zaručujú iba overené archívy vydania.

Po inštalácii R18 možno samostatne preveriť vydanie v `/Applications/Dom.app`. Voľba `controlsWithPhotos` pridáva k skúškam ovládania snímky spotrebičov a tečúcej sprchy.

```sh
DOM_VISUAL_OUTPUT=output/unreal/dom-pult-20261220-r18 \
  node scripts/unreal/dom-boiler-qa.mjs --installed woodcourt roof axe privacy reading161 reading198 officeComfort showerFixture sideEntry shortenedRack entry originalEntry walkDefault walk controlsWithPhotos
```

Na pôvodnom Macu je k dispozícii aj [samostatná skúška vstupu do pracovne](../output/unreal/final-20261220-r18-audit/office-walk.mjs). Pracuje s vydaním R18 v jeho pôvodnom priečinku. Z koreňa repozitára použite `DOM_VISUAL_OUTPUT=output/unreal/dom-pult-20261220-r18 node output/unreal/final-20261220-r18-audit/office-walk.mjs --plan` na zobrazenie trasy bez spustenia hry. Ak je v počítači nainštalované R18, parameter `--installed` namiesto `--plan` spustí samostatnú skúšku. Trasa vedie zo zádveria cez dvere DOOR-102-104 do pracovne a späť. Overuje zastavenie pred zatvoreným krídlom, otvorenie, zatvorenie a opätovné otvorenie cez vstupy Unreal Engine.

Ten istý skript s voľbou `--side` preverí bočný vstup. Z technickej miestnosti vedie cesta cez EAST-03 po chodníku, cez otvorenú bránku po miesto približne meter pred obrubníkom a späť. Skúška kontroluje prechod bránkou a dverami v oboch smeroch a uloží snímky troch miest. Pred inštaláciou vynechajte voľbu `--installed` a použite cestu k pôvodnému balíku R18.

```sh
DOM_VISUAL_OUTPUT=output/unreal/dom-pult-20261220-r18 \
  node output/unreal/final-20261220-r18-audit/office-walk.mjs --side --installed
```

Snímky ľanu s licenciou CC0 doplní `python3 scripts/unreal/fetch-photoreal-interior.py` z adries a kontrolných súčtov v [manifeste ľanu](../scripts/unreal/photoreal-interior-inputs.json). Autorské a licenčné podklady exteriéru opisuje [dokumentácia exteriéru](unreal-final-exterior.md).

Novú kópiu rovnakého archívu možno vytvoriť z overeného lokálneho adresára vydania. Cieľový súbor musí mať voľný názov.

```sh
python3 scripts/unreal/editable-source.py pack \
  output/unreal/dom-pult-20261220-r18 \
  output/unreal/source-backups/overena-kopia.zip
```

Príkaz overí obsah oproti údajom o skutočnom zostavení a vypíše SHA-256 archívu i zoznamu súborov. Kontrolné súčty vybraného vydania uchováva [Git manifest](../unreal/current-release.json).

## Obnova podpísaného balíka na pôvodnom Macu

Zbalený inštalačný balík a editovateľný projekt majú odlišný účel. ZIP v `package` uchováva presnú kópiu vydanej aplikácie. ZIP v `source-backups` slúži na prácu v editore. Pri bežnom spustení cez `npm run unreal:open` stačí nainštalovaný Dom a jeho overovacie súbory.

Pracovnú kópiu balíka R18 po čistení obnovte z lokálneho ZIP a [záznamu o overení](../output/unreal/final-20261220-r18-audit/final-package.json). ZIP má 2 315 184 186 bajtov. [Záznam o zostavení](../output/unreal/dom-pult-20261220-r18/visual-package.json) má SHA-256 `e05072a294dcde585d24f4fedfc0231a317a044a856978f696d3e7edca64f45c`.

Ak `package/Mac/BreziTwin.app` ešte existuje, postačí overenie cez `--verify-only`. Nasledujúce príkazy nemenia inštaláciu v `/Applications`.

```sh
(
  set -eu
  export DOM_VISUAL_OUTPUT=output/unreal/dom-pult-20261220-r18
  pkg="$DOM_VISUAL_OUTPUT/package"
  test ! -e "$pkg/Mac/BreziTwin.app"
  test ! -L "$pkg/Mac/BreziTwin.app"
  echo "1977eb492e5de95496da8f83a8c7bba3f44a0953401299f5691c54428a67f2fb  $pkg/dom-pult-20261220-r18.zip" | shasum -a 256 -c -
  ditto -x -k "$pkg/dom-pult-20261220-r18.zip" "$pkg/Mac"
  codesign --verify --deep --strict "$pkg/Mac/BreziTwin.app"
  node scripts/unreal/visual-upgrade-qa.mjs --verify-only
)
```

## Príprava návratu z R18 na R17

Pred návratom musí byť dostupná pracovná kópia balíka R18 z predchádzajúceho kroku. Pôvodný výber zostáva v súbore `installation-rollback/current-selection.json` vydania R18. Ak v rovnakom priečinku ešte existuje `Dom.app`, druhú kópiu nerozbaľujte. Inak použite uložený ZIP vydania R17. Obsahuje balík s názvom `BreziTwin.app`, ktorý sa pre návrat musí volať `Dom.app`.

```sh
(
  set -eu
  rollback=output/unreal/dom-pult-20261220-r18/installation-rollback
  zip=output/unreal/dom-drevnik-20261220-r17/package/dom-drevnik-20261220-r17.zip
  test -f "$rollback/current-selection.json"
  test ! -e "$rollback/Dom.app"
  test ! -L "$rollback/Dom.app"
  test ! -e "$rollback/BreziTwin.app"
  test ! -L "$rollback/BreziTwin.app"
  echo "9a35f781054bd4833ecf6ec9f99cf0e68c8dacf04a8f1022addaf72fdd3ff990  $zip" | shasum -a 256 -c -
  ditto -x -k "$zip" "$rollback"
  codesign --verify --deep --strict "$rollback/BreziTwin.app"
  mv "$rollback/BreziTwin.app" "$rollback/Dom.app"
)
```

Tým sa pripraví lokálna záloha. Samotný návrat spúšťa `DOM_VISUAL_OUTPUT=output/unreal/dom-pult-20261220-r18 node scripts/unreal/visual-upgrade-promotion.mjs rollback` pri zatvorenej aplikácii. Obnoví nainštalovaný balík a lokálny výber. Výber editovateľnej scény v Gite zostáva oddelený.

Pre prácu v editore s verziou R17 použite manifest R17 z revízie `022dce7` a archív `dom-cbb-20261220-drevnik-r17-editable.zip`. Rovnaká revízia opisuje aj obnovu R16 v súbore `docs/unreal-main-recovery.md`. [Starší archív R16](../output/unreal/dom-woodcourt-20261220-r16/package/dom-woodcourt-20261220-r16.zip) a predchádzajúce zálohy zostávajú v pôvodných priečinkoch.
