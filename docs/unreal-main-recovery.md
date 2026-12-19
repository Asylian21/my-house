# Obnova hlavnej scény Unreal

Hlavnú scénu **C/B/B** určuje [unreal/current-release.json](../unreal/current-release.json). Obsahuje identifikátor vydania, SHA-256 uloženej mapy a názov aj kontrolné súčty editovateľného archívu. Vo vydaní **dom-service-20261219-r8** sú bočné dvere `EAST-03` o ďalších 50 mm bližšie ku kuchyni. V pôdoryse je otvor medzi Y 9 200 a 10 100 mm. Obe vonkajšie klimatizačné jednotky sa posunuli spolu s dverami.

V predvolenom rozložení **V rade** visia zariadenia po stranách vnútorných dverí `DOOR-103-107`. Rekuperačná jednotka DEFRO Air DRX 300 V zaberá v pôdoryse úsek X 25 081 až 26 068 mm. Pod ňou je odsúvateľný regál široký 600 mm. Bojler Dražice OKH 125 NTR/DV zaberá úsek X 26 935,5 až 27 455,5 mm a podlaha pod ním je voľná. Kláves **K** prepne miestnosť na rozloženie **Pôvodné** s roletovou skriňou a regálom širokým 550 mm. Obidve možnosti používajú posunutý vstup v jednej mape.

Git obsahuje výber vydania, kontrolné súčty, nástroj na obnovu a autorské skripty. Na presnú obnovu po čistom klone potrebujete aj **lokálny ZIP s editovateľným projektom**. Editor z neho dostane uloženú mapu, meshe, materiály, textúry, údaje chôdze a kamier, zdrojový kód C++, konfiguráciu aj podklady pre zostavenie. Súčasťou scény je aj licencovaný model duba English Oak. Archív je uložený lokálne podľa rozhodnutia vlastníka projektu.

## Obnovenie z čistého klonu

Z koreňa repozitára použite Python 3.9 alebo novší. Predvolený príkaz hľadá archív v `output/unreal/source-backups/dom-cbb-20261219-service-r8-editable.zip` a obnoví ho do nového adresára `output/unreal/restored-main/Project/BreziTwin`.

```sh
python3 scripts/unreal/editable-source.py restore
```

Pri obnove z iného disku alebo do iného umiestnenia zadajte obe cesty podľa potreby.

```sh
python3 scripts/unreal/editable-source.py restore \
  --archive "/Volumes/Zaloha/dom-cbb-20261219-service-r8-editable.zip" \
  --destination "$PWD/output/unreal/obnova/BreziTwin"
```

Nástroj skontroluje dĺžku a SHA-256 celého archívu, identitu vydania aj SHA-256 každého zo **6 160 súborov**. Projekt sprístupní až po úspešnej kontrole všetkých súborov. Vytlačí cestu k `BreziTwin.uproject`.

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

Editor UE **5.8.2, build 56702186** pri [opätovnom otvorení mapy R8](../output/unreal/dom-service-20261219-r8/visual-import-report.json) zaznamenal všetkých 6 864 objektov pôvodnej scény. Zostalo aj 44 pohľadov. Polohu zariadení ukazuje pohľad **Rekuperácia, regál a bojler** (`core-service`), bočný vstup pohľad **Priestor pri bočných dverách** (`boiler-cabinet`). Na overenie presnej obnovy použite kontrolný súčet pred prvým uložením mapy.

```sh
sha=$(python3 -c 'import json; print(json.load(open("unreal/current-release.json"))["sourceMapSha256"])')
echo "$sha  output/unreal/restored-main/Project/BreziTwin/Content/Brezi/Maps/Brezi.umap" | shasum -a 256 -c -
```

## Zdrojové podklady a opätovné zabalenie

Na otvorenie uloženej scény stačí archív. [Importér R8](../scripts/unreal/dom-door-import.py) vychádza z kópie vydania R7. Upravuje otvor, dvere, klimatizácie a vybavenie pri kuchyni vrátane priestoru pre chôdzu. [Zostavenie C++](../scripts/unreal/dom2-runtime.mjs) zahŕňa zmeny v štyroch súboroch. `BreziDoors.cpp` a `BreziPlayerController.cpp` zohľadňujú presun pántov a priestor pri vstupe. `BreziHomeTechnical.cpp` a `BreziHomeQA.cpp` upravujú pôvodný regál a overenie oboch rozložení. Hotová mapa R8 už tieto úpravy obsahuje.

Pri reprodukcii zo zdrojov potrebujete pôvodný Mac s nainštalovaným Domom R7, jeho lokálnym výberom a projektom. Použite nové výstupné umiestnenie. Skripty, zdrojové súbory C++ a [rozmery vybavenia](../lib/technical-equipment.json) musia zodpovedať R8. V okamihu vytvárania kópie musí `unreal/current-release.json` ešte označovať R7. Zostavenie kontroluje zhodu tohto manifestu s východiskovou inštaláciou. V revízii `ca4fed5ddf85db579f7a9cb27cd54a25859e0793` je manifest R7, vtedajší súbor rozmerov aj všetkých 23 skriptov s [kontrolnými súčtami importu R7](../output/unreal/dom-door-20261219-r7/visual-import-report.json).

```sh
export DOM_VISUAL_OUTPUT=output/unreal/dom-service-reproduction
node scripts/unreal/visual-upgrade.mjs prepare
node scripts/unreal/dom2-runtime.mjs build
node scripts/unreal/visual-upgrade.mjs audit --script scripts/unreal/dom-door-import.py
node scripts/unreal/visual-upgrade.mjs import --script scripts/unreal/dom-door-import.py
node scripts/unreal/visual-upgrade.mjs package
node scripts/unreal/dom-boiler-qa.mjs walkDefault walk controls cabinet shelf entry originalEntry facade climate service row heatingWall
```

Skúška `walkDefault` prechádza cez otvor v oboch smeroch v rozložení **V rade**. Skúška `walk` cestou prepne na **Pôvodné** a pri návrate overí obnovenie predvolenej voľby.

Tento postup vytvorí a preverí samostatný balík. Nainštalovaný Dom zostane nezmenený. Presnú zhodu bajtov pôvodnej mapy a balíka zaručujú iba overené archívy vydania.

Snímky ľanu s licenciou CC0 doplní `python3 scripts/unreal/fetch-photoreal-interior.py` z adries a kontrolných súčtov v [manifeste ľanu](../scripts/unreal/photoreal-interior-inputs.json). Autorské a licenčné podklady exteriéru opisuje [dokumentácia exteriéru](unreal-final-exterior.md).

Novú kópiu rovnakého archívu možno vytvoriť z overeného lokálneho adresára vydania. Cieľový súbor musí mať voľný názov.

```sh
python3 scripts/unreal/editable-source.py pack \
  output/unreal/dom-service-20261219-r8 \
  output/unreal/source-backups/overena-kopia.zip
```

Príkaz overí obsah oproti údajom o skutočnom zostavení a vypíše SHA-256 archívu i zoznamu súborov. Kontrolné súčty vybraného vydania uchováva [Git manifest](../unreal/current-release.json).

## Obnova podpísaného balíka na pôvodnom Macu

Zbalený inštalačný balík a editovateľný projekt majú odlišný účel. ZIP v `package` uchováva presnú kópiu vydanej aplikácie. ZIP v `source-backups` slúži na prácu v editore. Pri bežnom spustení cez `npm run unreal:open` stačí nainštalovaný Dom a jeho overovacie súbory.

Pracovnú kópiu balíka R8 po čistení obnovte z lokálneho ZIP a [záznamu o overení](../output/unreal/final-20261219-r8-audit/final-package.json). Ak `package/Mac/BreziTwin.app` ešte existuje, postačí overenie cez `--verify-only`. Nasledujúce príkazy nemenia inštaláciu v `/Applications`.

```sh
(
  set -eu
  export DOM_VISUAL_OUTPUT=output/unreal/dom-service-20261219-r8
  pkg="$DOM_VISUAL_OUTPUT/package"
  test ! -e "$pkg/Mac/BreziTwin.app"
  test ! -L "$pkg/Mac/BreziTwin.app"
  echo "7aa27366e4fdfeb47bc6958a7900258fb743073248a34dfeb13083118c19eca4  $pkg/dom-service-20261219-r8.zip" | shasum -a 256 -c -
  ditto -x -k "$pkg/dom-service-20261219-r8.zip" "$pkg/Mac"
  codesign --verify --deep --strict "$pkg/Mac/BreziTwin.app"
  node scripts/unreal/visual-upgrade-qa.mjs --verify-only
)
```

## Príprava návratu z R8 na R7

Pred návratom musí byť dostupná pracovná kópia balíka R8 z predchádzajúceho kroku. Pôvodný výber zostáva v súbore `installation-rollback/current-selection.json` vydania R8. Ak v rovnakom priečinku ešte existuje `Dom.app`, druhú kópiu nerozbaľujte. Inak použite uložený ZIP vydania R7. Obsahuje balík s názvom `BreziTwin.app`, ktorý sa pre návrat musí volať `Dom.app`.

```sh
(
  set -eu
  rollback=output/unreal/dom-service-20261219-r8/installation-rollback
  zip=output/unreal/dom-door-20261219-r7/package/dom-door-20261219-r7.zip
  test -f "$rollback/current-selection.json"
  test ! -e "$rollback/Dom.app"
  test ! -L "$rollback/Dom.app"
  test ! -e "$rollback/BreziTwin.app"
  test ! -L "$rollback/BreziTwin.app"
  echo "1a6e86a65c030630f01af7714aa5a56d6ad895dd5f0188db733d2d26402f0440  $zip" | shasum -a 256 -c -
  ditto -x -k "$zip" "$rollback"
  codesign --verify --deep --strict "$rollback/BreziTwin.app"
  mv "$rollback/BreziTwin.app" "$rollback/Dom.app"
)
```

Tým sa pripraví lokálna záloha. Samotný návrat spúšťa `DOM_VISUAL_OUTPUT=output/unreal/dom-service-20261219-r8 node scripts/unreal/visual-upgrade-promotion.mjs rollback` pri zatvorenej aplikácii. Obnoví nainštalovaný balík a lokálny výber. Výber editovateľnej scény v Gite zostáva oddelený.

Pre prácu v editore s verziou R7 použite manifest R7 z uvedenej revízie a archív `dom-cbb-20261219-door-r7-editable.zip`. Tá istá revízia obsahuje aj postup obnovy R6 v súbore `docs/unreal-main-recovery.md`. [Starší archív R6](../output/unreal/dom-dhw-20261219-r6/package/dom-dhw-20261219-r6.zip), [archív R5](../output/unreal/dom-core-20261219-r5/package/dom-core-20261219-r5.zip) aj [záloha R4](../output/unreal/dom-core-20261219-r5/installation-rollback/dom-boiler-20261218-r4.zip) zostávajú v pôvodných priečinkoch.
