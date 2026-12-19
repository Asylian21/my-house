# Obnova hlavnej scény Unreal

Hlavnú scénu **C/B/B** určuje [unreal/current-release.json](../unreal/current-release.json). Obsahuje identifikátor vydania, SHA-256 uloženej mapy a názov aj kontrolné súčty editovateľného archívu. Vo vydaní **dom-door-20261219-r7** sa bočné dvere `EAST-03` aj obe vonkajšie klimatizačné jednotky posunuli o 150 mm smerom ku kuchyni. V predvolenom rozložení **V rade** zostal závesný bojler so spodnými prípojkami. Spodná hrana jeho plášťa je 1 200 mm nad podlahou. Pri dverách je voľný priestor. Kláves **K** prepne miestnosť na rozloženie **Pôvodné** s roletovou skriňou a regálom širokým 600 mm. Obidve možnosti používajú posunutý vstup v jednej mape.

Git obsahuje výber vydania, kontrolné súčty, nástroj na obnovu a autorské skripty. Na presnú obnovu po čistom klone potrebujete aj **lokálny ZIP s editovateľným projektom**. Editor z neho dostane uloženú mapu, meshe, materiály, textúry, údaje chôdze a kamier, zdrojový kód C++, konfiguráciu aj podklady pre zostavenie. Súčasťou scény je aj licencovaný model duba English Oak. Archív je uložený lokálne podľa rozhodnutia vlastníka projektu.

## Obnovenie z čistého klonu

Z koreňa repozitára použite Python 3.9 alebo novší. Predvolený príkaz hľadá archív v `output/unreal/source-backups/dom-cbb-20261219-door-r7-editable.zip` a obnoví ho do nového adresára `output/unreal/restored-main/Project/BreziTwin`.

```sh
python3 scripts/unreal/editable-source.py restore
```

Pri obnove z iného disku alebo do iného umiestnenia zadajte obe cesty podľa potreby.

```sh
python3 scripts/unreal/editable-source.py restore \
  --archive "/Volumes/Zaloha/dom-cbb-20261219-door-r7-editable.zip" \
  --destination "$PWD/output/unreal/obnova/BreziTwin"
```

Nástroj skontroluje dĺžku a SHA-256 celého archívu, identitu vydania aj SHA-256 každého zo **6 153 súborov**. Projekt sprístupní až po úspešnej kontrole všetkých súborov. Vytlačí cestu k `BreziTwin.uproject`.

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

Editor UE **5.8.2, build 56702186** pri [opätovnom otvorení mapy R7](../output/unreal/dom-door-20261219-r7/visual-import-report.json) zaznamenal všetkých 6 864 objektov pôvodnej scény. Zostalo aj 44 pohľadov. Pohľad `boiler-cabinet` má nový názov **Priestor pri bočných dverách**. Na overenie presnej obnovy použite kontrolný súčet pred prvým uložením mapy.

```sh
sha=$(python3 -c 'import json; print(json.load(open("unreal/current-release.json"))["sourceMapSha256"])')
echo "$sha  output/unreal/restored-main/Project/BreziTwin/Content/Brezi/Maps/Brezi.umap" | shasum -a 256 -c -
```

## Zdrojové podklady a opätovné zabalenie

Na otvorenie uloženej scény stačí archív. [Importér R7](../scripts/unreal/dom-door-import.py) vychádza z kópie vydania R6. Posúva otvor, dvere a klimatizácie a upravuje podklady pre chôdzu a ovládanie vybavenia. [Zostavenie C++](../scripts/unreal/dom2-runtime.mjs) zohľadňuje nové umiestnenie pántov a priestor, v ktorom sa pri vstupe zobrazí ovládanie miestnosti. Hotová mapa R7 už tieto úpravy obsahuje.

Pri reprodukcii zo zdrojov potrebujete pôvodný Mac s nainštalovaným Domom R6, jeho lokálnym výberom a projektom. Použite nové výstupné umiestnenie. Skripty, zdrojové súbory C++ a [rozmery vybavenia](../lib/technical-equipment.json) musia zodpovedať R7. V okamihu vytvárania kópie musí `unreal/current-release.json` ešte označovať R6. Zostavenie kontroluje zhodu tohto manifestu s východiskovou inštaláciou. V revízii `36bc3ab02cc88bffa2bd706320077831869e824f` je manifest R6, vtedajší súbor rozmerov aj všetkých 21 skriptov s [kontrolnými súčtami importu R6](../output/unreal/dom-dhw-20261219-r6/visual-import-report.json).

```sh
export DOM_VISUAL_OUTPUT=output/unreal/dom-door-reproduction
node scripts/unreal/visual-upgrade.mjs prepare
node scripts/unreal/dom2-runtime.mjs build
node scripts/unreal/visual-upgrade.mjs audit --script scripts/unreal/dom-door-import.py
node scripts/unreal/visual-upgrade.mjs import --script scripts/unreal/dom-door-import.py
node scripts/unreal/visual-upgrade.mjs package
node scripts/unreal/dom-boiler-qa.mjs walkDefault walk controls cabinet shelf entry originalEntry facade climate service row
```

Skúška `walkDefault` prechádza cez otvor v oboch smeroch v rozložení **V rade**. Skúška `walk` cestou prepne na **Pôvodné** a pri návrate overí obnovenie predvolenej voľby.

Tento postup vytvorí a preverí samostatný balík. Nainštalovaný Dom zostane nezmenený. Presnú zhodu bajtov pôvodnej mapy a balíka zaručujú iba overené archívy vydania.

Snímky ľanu s licenciou CC0 doplní `python3 scripts/unreal/fetch-photoreal-interior.py` z adries a kontrolných súčtov v [manifeste ľanu](../scripts/unreal/photoreal-interior-inputs.json). Autorské a licenčné podklady exteriéru opisuje [dokumentácia exteriéru](unreal-final-exterior.md).

Novú kópiu rovnakého archívu možno vytvoriť z overeného lokálneho adresára vydania. Cieľový súbor musí mať voľný názov.

```sh
python3 scripts/unreal/editable-source.py pack \
  output/unreal/dom-door-20261219-r7 \
  output/unreal/source-backups/overena-kopia.zip
```

Príkaz overí obsah oproti údajom o skutočnom zostavení a vypíše SHA-256 archívu i zoznamu súborov. Kontrolné súčty vybraného vydania uchováva [Git manifest](../unreal/current-release.json).

## Obnova podpísaného balíka na pôvodnom Macu

Zbalený inštalačný balík a editovateľný projekt majú odlišný účel. ZIP v `package` uchováva presnú kópiu vydanej aplikácie. ZIP v `source-backups` slúži na prácu v editore. Pri bežnom spustení cez `npm run unreal:open` stačí nainštalovaný Dom a jeho overovacie súbory.

Pracovnú kópiu balíka R7 po čistení obnovte z lokálneho ZIP a [záznamu o overení](../output/unreal/final-20261219-r7-audit/final-package.json). Ak `package/Mac/BreziTwin.app` ešte existuje, postačí overenie cez `--verify-only`. Nasledujúce príkazy nemenia inštaláciu v `/Applications`.

```sh
(
  set -eu
  export DOM_VISUAL_OUTPUT=output/unreal/dom-door-20261219-r7
  pkg="$DOM_VISUAL_OUTPUT/package"
  test ! -e "$pkg/Mac/BreziTwin.app"
  test ! -L "$pkg/Mac/BreziTwin.app"
  echo "1a6e86a65c030630f01af7714aa5a56d6ad895dd5f0188db733d2d26402f0440  $pkg/dom-door-20261219-r7.zip" | shasum -a 256 -c -
  ditto -x -k "$pkg/dom-door-20261219-r7.zip" "$pkg/Mac"
  codesign --verify --deep --strict "$pkg/Mac/BreziTwin.app"
  node scripts/unreal/visual-upgrade-qa.mjs --verify-only
)
```

## Príprava návratu z R7 na R6

Pred návratom musí byť dostupná pracovná kópia balíka R7 z predchádzajúceho kroku. Pôvodný výber zostáva v súbore `installation-rollback/current-selection.json` vydania R7. Ak v rovnakom priečinku ešte existuje `Dom.app`, druhú kópiu nerozbaľujte. Inak použite uložený ZIP vydania R6. Obsahuje balík s názvom `BreziTwin.app`, ktorý sa pre návrat musí volať `Dom.app`.

```sh
(
  set -eu
  rollback=output/unreal/dom-door-20261219-r7/installation-rollback
  zip=output/unreal/dom-dhw-20261219-r6/package/dom-dhw-20261219-r6.zip
  test -f "$rollback/current-selection.json"
  test ! -e "$rollback/Dom.app"
  test ! -L "$rollback/Dom.app"
  test ! -e "$rollback/BreziTwin.app"
  test ! -L "$rollback/BreziTwin.app"
  echo "6aa9e71670ce90a45736869883d47290feecbc18f8cd8113bb30574d38a4592f  $zip" | shasum -a 256 -c -
  ditto -x -k "$zip" "$rollback"
  codesign --verify --deep --strict "$rollback/BreziTwin.app"
  mv "$rollback/BreziTwin.app" "$rollback/Dom.app"
)
```

Tým sa pripraví lokálna záloha. Samotný návrat spúšťa `DOM_VISUAL_OUTPUT=output/unreal/dom-door-20261219-r7 node scripts/unreal/visual-upgrade-promotion.mjs rollback` pri zatvorenej aplikácii. Obnoví nainštalovaný balík a lokálny výber. Výber editovateľnej scény v Gite zostáva oddelený.

Pre prácu v editore s verziou R6 použite manifest R6 z uvedenej revízie a archív `dom-cbb-20261219-dhw-r6-editable.zip`. Tá istá revízia obsahuje aj postup obnovy R5 v súbore `docs/unreal-main-recovery.md`. [Starší archív R5](../output/unreal/dom-core-20261219-r5/package/dom-core-20261219-r5.zip) aj [záloha R4](../output/unreal/dom-core-20261219-r5/installation-rollback/dom-boiler-20261218-r4.zip) zostávajú pri vydaní R5.
