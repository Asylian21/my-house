# Obnova hlavnej scény Unreal

Hlavnú scénu **C/B/B** určuje [unreal/current-release.json](../unreal/current-release.json). Obsahuje identifikátor vydania, SHA-256 uloženej mapy a názov aj kontrolné súčty editovateľného archívu. Vydanie **dom-reading-20261219-r14** dopĺňa pracovňu **1.04** o ušiak s podnožkou. V kúpeľni **1.05** je [sprchová súprava](../lib/shower-column.json) na stene pri technickej miestnosti. Batéria, hlavica a prúd vody sú na tej istej strane kúta.

[Ušiak a podnožka](../lib/reading-corner.json) sú natočené o 12° smerom k čelnému oknu FRONT-07. Kreslo má šírku 880 mm, výšku 1 080 mm a sedadlo vo výške 450 mm. Podnožka má rozmery 540 × 440 mm a výšku 410 mm. Na [plnej východnej stene pracovne](../lib/office-comfort.json) zostáva klimatizácia Daikin Stylish FTXA20CW.

Kuchyňa a obývacia zóna si zachovávajú [vybavenie z R12](../lib/kitchen-air.json). Odťah digestora Miele DA 2698 prechádza cez technickú miestnosť a ústi na východnej fasáde nad klimatizáciami. Na kuchynskej strane nad vnútornými dverami ostáva Daikin Stylish FTXA50CW.

Vybavenie technickej miestnosti zostáva na miestach z R11. Na priečke s WC visí bojler Dražice OKH 125 NTR/DV medzi akumulačnou nádržou a rekuperáciou DEFRO Air DRX 300 V. Medzi pôdorysnými obálkami ostáva na každej strane bojlera **210 mm**. Na strane elektroniky rekuperácie tak do [odporúčaného servisného priestoru 400 mm](active-design.md) chýba **190 mm**. Pred montážou treba vyriešiť prístup k riadiacemu modulu.

V predvolenom rozložení **V rade** zostáva kotol pri východnej fasáde a zásobník peliet medzi kotlom a akumulačnou nádržou. Pod rekuperáciou stojí regál široký 600 mm. Kláves **K** prepína na rozloženie **Pôvodné** s pôvodnou polohou nádrže, roletovou skriňou a regálom širokým 450 mm. V oboch rozloženiach zostávajú bočné dvere EAST-03 aj vonkajšie klimatizácie na miestach z R10.

Git obsahuje výber vydania, kontrolné súčty, nástroj na obnovu a autorské skripty. Na presnú obnovu po čistom klone potrebujete aj **lokálny ZIP s editovateľným projektom**. Editor z neho dostane uloženú mapu, meshe, materiály, textúry, údaje chôdze a kamier, zdrojový kód C++, konfiguráciu aj podklady pre zostavenie. Súčasťou scény je aj licencovaný model duba English Oak. Archív je uložený lokálne podľa rozhodnutia vlastníka projektu.

## Obnovenie z čistého klonu

Z koreňa repozitára použite Python 3.9 alebo novší. Predvolený príkaz hľadá archív v `output/unreal/source-backups/dom-cbb-20261219-reading-r14-editable.zip` a obnoví ho do nového adresára `output/unreal/restored-main/Project/BreziTwin`.

```sh
python3 scripts/unreal/editable-source.py restore
```

Pri obnove z iného disku alebo do iného umiestnenia zadajte obe cesty podľa potreby.

```sh
python3 scripts/unreal/editable-source.py restore \
  --archive "/Volumes/Zaloha/dom-cbb-20261219-reading-r14-editable.zip" \
  --destination "$PWD/output/unreal/obnova/BreziTwin"
```

Editovateľný archív R14 má 2 188 193 672 bajtov a SHA-256 `562d50f62b8bf8bef42aacf2c52ca5a01ea9b09f5620172113871d5b1af24008`. Nástroj skontroluje dĺžku a SHA-256 archívu, identitu vydania aj SHA-256 každého zo **6 206 súborov**. Projekt sprístupní až po úspešnej kontrole všetkých súborov. Vytlačí cestu k `BreziTwin.uproject`.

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

Pri [opätovnom otvorení mapy R14](../output/unreal/dom-reading-20261219-r14/visual-import-report.json) v editore UE **5.8.2, build 56702186** sa kontroluje 6 828 objektov. Scéna má 50 pohľadov. Oproti R13 sa zmenil pohľad do pracovne a pribudol detail sprchy.

| Pohľad v Dome | Identifikátor | Skúška | Skratka na pôvodnom Macu |
| --- | --- | --- | --- |
| Ušiak a podnožka v pracovni | `office-comfort` | `officeComfort` | [Otvorit-pracovnu.command](../output/unreal/dom-reading-20261219-r14/Otvorit-pracovnu.command) |
| Sprcha pri technickej miestnosti | `shower-fixture` | `showerFixture` | [Otvorit-sprchu.command](../output/unreal/dom-reading-20261219-r14/Otvorit-sprchu.command) |
| Kúpeľňa a práčovňa po posune priečky | `core-laundry` | `laundry` | [Otvorit-kupelnu.command](../output/unreal/dom-reading-20261219-r14/Otvorit-kupelnu.command) |
| Bočná fasáda pracovne | `office-east` | `officeEast` | [Otvorit-pracovnu-zvonka.command](../output/unreal/dom-reading-20261219-r14/Otvorit-pracovnu-zvonka.command) |
| Klimatizácia nad dverami | `kitchen-air` | `kitchenAir` | [Otvorit-klimu.command](../output/unreal/dom-reading-20261219-r14/Otvorit-klimu.command) |
| Odťah v technickej miestnosti | `hood-duct` | `hoodDuct` | [Otvorit-odtah.command](../output/unreal/dom-reading-20261219-r14/Otvorit-odtah.command) |
| Vyústenie digestora na fasáde | `hood-outlet` | `hoodOutlet` | [Otvorit-vyustku.command](../output/unreal/dom-reading-20261219-r14/Otvorit-vyustku.command) |

Na overenie presnej obnovy použite kontrolný súčet pred prvým uložením mapy.

```sh
sha=$(python3 -c 'import json; print(json.load(open("unreal/current-release.json"))["sourceMapSha256"])')
echo "$sha  output/unreal/restored-main/Project/BreziTwin/Content/Brezi/Maps/Brezi.umap" | shasum -a 256 -c -
```

## Zdrojové podklady a opätovné zabalenie

Na otvorenie uloženej scény stačí archív. [Importér R14](../scripts/unreal/dom-reading-import.py) vychádza z kópie vydania R13. Odstráni štyri viditeľné časti pôvodného kresla, prispôsobí jeho kolíznu obálku rozmerom ušiaka a pridá samostatnú obálku podnožky. Ušiak aj podnožku prevezme zo [spoločného modelu pre web a Unreal](../lib/babylon-office-comfort.ts). [Exportér](../scripts/unreal/dom-reading-export.mjs) uloží geometriu do súboru `reading-corner.json` vo výstupnom priečinku. [Import nábytku](../scripts/unreal/dom_reading_corner.py) zoskupí časti podľa materiálu. [Import sprchy](../scripts/unreal/dom_shower_fixture.py) otočí tyč, rameno, hlavicu aj batériu a pridá uchytenie na stenu. V priečinku `/Game/Brezi/VisualUpgrade/Dom2/Reading` pribudne päť modelov a súbor s nastaveniami importu. Z existujúcich súborov v `Content` sa zmení iba mapa a zoznam pohľadov `Data/viewpoints.json`.

[Kontrola scény](../scripts/unreal/dom-reading-validation.mjs) po opätovnom otvorení mapy overí tieto zmeny aj zachovanie všetkých ostatných objektov. R14 potrebuje nové zostavenie editora aj hry Shipping. Súbor [BreziHomeInventory.cpp](../unreal/BreziTwin/Source/BreziTwin/BreziHomeInventory.cpp) určuje nový bod ovládania sprchy a začiatok prúdu vody. Súbor [BreziHomeQA.cpp](../unreal/BreziTwin/Source/BreziTwin/BreziHomeQA.cpp) nasmeruje skúšobnú kameru na novú polohu. Ostatné zdrojové súbory C++ ostávajú z R13.

Pri reprodukcii zo zdrojov potrebujete pôvodný Mac s nainštalovaným Domom R13, jeho lokálnym výberom a projektom. Použite nové výstupné umiestnenie. Skripty, zdrojové súbory C++ a rozmery vybavenia [čitateľského kúta](../lib/reading-corner.json), [pracovne](../lib/office-comfort.json), [kuchyne](../lib/kitchen-air.json), [sprchy](../lib/shower-column.json) aj [technickej miestnosti](../lib/technical-equipment.json) musia zodpovedať R14. Pri vytváraní kópie musí `unreal/current-release.json` ešte označovať R13. Zostavenie kontroluje zhodu tohto manifestu s východiskovou inštaláciou. V revízii `9535a986a79a4e733f71599eb3a710b99084471e` je manifest R13, vtedajšie súbory rozmerov aj všetkých 26 autorských vstupov s [kontrolnými súčtami importu R13](../output/unreal/dom-office-20261219-r13/visual-import-report.json).

```sh
export DOM_VISUAL_OUTPUT=output/unreal/dom-reading-reproduction
node scripts/unreal/visual-upgrade.mjs prepare
node scripts/unreal/dom2-runtime.mjs build
node scripts/unreal/visual-upgrade.mjs audit --script scripts/unreal/dom-reading-import.py
node scripts/unreal/dom-reading-export.mjs "$DOM_VISUAL_OUTPUT/reading-corner.json"
node scripts/unreal/visual-upgrade.mjs import --script scripts/unreal/dom-reading-import.py
node scripts/unreal/visual-upgrade.mjs package
node scripts/unreal/dom-boiler-qa.mjs officeComfort showerFixture officeEast laundry kitchenAir entry originalEntry walkDefault walk controls
```

Skúška `walkDefault` prechádza cez technickú miestnosť a bočné dvere EAST-03 v oboch smeroch v rozložení **V rade**. Skúška `walk` cestou prepne na **Pôvodné** a pri návrate overí obnovenie predvolenej voľby.

Zostavenie z uvedených zdrojov vytvorí a preverí samostatný balík. Nainštalovaný Dom zostane nezmenený. Presnú zhodu bajtov pôvodnej mapy a balíka zaručujú iba overené archívy vydania.

Po inštalácii R14 možno samostatne preveriť vydanie v `/Applications/Dom.app`. Voľba `controlsWithPhotos` pridáva k skúškam ovládania snímky spotrebičov a tečúcej sprchy.

```sh
DOM_VISUAL_OUTPUT=output/unreal/dom-reading-20261219-r14 \
  node scripts/unreal/dom-boiler-qa.mjs --installed officeComfort showerFixture officeEast laundry kitchenAir entry originalEntry walkDefault walk controlsWithPhotos
```

Na pôvodnom Macu je k dispozícii aj [samostatná skúška vstupu do pracovne](../output/unreal/final-20261219-r14-audit/office-walk.mjs). Pracuje s vydaním R14 v jeho pôvodnom priečinku. Z koreňa repozitára použite `DOM_VISUAL_OUTPUT=output/unreal/dom-reading-20261219-r14 node output/unreal/final-20261219-r14-audit/office-walk.mjs --plan` na zobrazenie trasy bez spustenia hry. Ak je v počítači nainštalované R14, parameter `--installed` namiesto `--plan` spustí samostatnú skúšku. Trasa vedie zo zádveria cez dvere DOOR-102-104 do pracovne a späť. Overuje zastavenie pred zatvoreným krídlom, otvorenie, zatvorenie a opätovné otvorenie cez vstupy Unreal Engine.

Snímky ľanu s licenciou CC0 doplní `python3 scripts/unreal/fetch-photoreal-interior.py` z adries a kontrolných súčtov v [manifeste ľanu](../scripts/unreal/photoreal-interior-inputs.json). Autorské a licenčné podklady exteriéru opisuje [dokumentácia exteriéru](unreal-final-exterior.md).

Novú kópiu rovnakého archívu možno vytvoriť z overeného lokálneho adresára vydania. Cieľový súbor musí mať voľný názov.

```sh
python3 scripts/unreal/editable-source.py pack \
  output/unreal/dom-reading-20261219-r14 \
  output/unreal/source-backups/overena-kopia.zip
```

Príkaz overí obsah oproti údajom o skutočnom zostavení a vypíše SHA-256 archívu i zoznamu súborov. Kontrolné súčty vybraného vydania uchováva [Git manifest](../unreal/current-release.json).

## Obnova podpísaného balíka na pôvodnom Macu

Zbalený inštalačný balík a editovateľný projekt majú odlišný účel. ZIP v `package` uchováva presnú kópiu vydanej aplikácie. ZIP v `source-backups` slúži na prácu v editore. Pri bežnom spustení cez `npm run unreal:open` stačí nainštalovaný Dom a jeho overovacie súbory.

Pracovnú kópiu balíka R14 po čistení obnovte z lokálneho ZIP a [záznamu o overení](../output/unreal/final-20261219-r14-audit/final-package.json). ZIP má 2 313 919 100 bajtov. [Záznam o zostavení](../output/unreal/dom-reading-20261219-r14/visual-package.json) má SHA-256 `f7fac7e5b31040a9d238c805eedded97e172c8d3eb7c582378d29b5e19c606d4`.

Ak `package/Mac/BreziTwin.app` ešte existuje, postačí overenie cez `--verify-only`. Nasledujúce príkazy nemenia inštaláciu v `/Applications`.

```sh
(
  set -eu
  export DOM_VISUAL_OUTPUT=output/unreal/dom-reading-20261219-r14
  pkg="$DOM_VISUAL_OUTPUT/package"
  test ! -e "$pkg/Mac/BreziTwin.app"
  test ! -L "$pkg/Mac/BreziTwin.app"
  echo "40e8cbbe15439a946c184e16b24ea4817948501991584068a90608785b684960  $pkg/dom-reading-20261219-r14.zip" | shasum -a 256 -c -
  ditto -x -k "$pkg/dom-reading-20261219-r14.zip" "$pkg/Mac"
  codesign --verify --deep --strict "$pkg/Mac/BreziTwin.app"
  node scripts/unreal/visual-upgrade-qa.mjs --verify-only
)
```

## Príprava návratu z R14 na R13

Pred návratom musí byť dostupná pracovná kópia balíka R14 z predchádzajúceho kroku. Pôvodný výber zostáva v súbore `installation-rollback/current-selection.json` vydania R14. Ak v rovnakom priečinku ešte existuje `Dom.app`, druhú kópiu nerozbaľujte. Inak použite uložený ZIP vydania R13. Obsahuje balík s názvom `BreziTwin.app`, ktorý sa pre návrat musí volať `Dom.app`.

```sh
(
  set -eu
  rollback=output/unreal/dom-reading-20261219-r14/installation-rollback
  zip=output/unreal/dom-office-20261219-r13/package/dom-office-20261219-r13.zip
  test -f "$rollback/current-selection.json"
  test ! -e "$rollback/Dom.app"
  test ! -L "$rollback/Dom.app"
  test ! -e "$rollback/BreziTwin.app"
  test ! -L "$rollback/BreziTwin.app"
  echo "86c47e406bb77fd0c17099ce3faebc1de31fa1918d30ab8e258f336eea3f6450  $zip" | shasum -a 256 -c -
  ditto -x -k "$zip" "$rollback"
  codesign --verify --deep --strict "$rollback/BreziTwin.app"
  mv "$rollback/BreziTwin.app" "$rollback/Dom.app"
)
```

Tým sa pripraví lokálna záloha. Samotný návrat spúšťa `DOM_VISUAL_OUTPUT=output/unreal/dom-reading-20261219-r14 node scripts/unreal/visual-upgrade-promotion.mjs rollback` pri zatvorenej aplikácii. Obnoví nainštalovaný balík a lokálny výber. Výber editovateľnej scény v Gite zostáva oddelený.

Pre prácu v editore s verziou R13 použite manifest R13 z uvedenej revízie a archív `dom-cbb-20261219-office-r13-editable.zip`. Tá istá revízia obsahuje aj postup obnovy R12 v súbore `docs/unreal-main-recovery.md`. [Starší archív R12](../output/unreal/dom-kitchen-20261219-r12/package/dom-kitchen-20261219-r12.zip) a predchádzajúce zálohy zostávajú v pôvodných priečinkoch.
