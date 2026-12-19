# Obnova hlavnej scény Unreal

Hlavnú scénu **C/B/B** určuje [unreal/current-release.json](../unreal/current-release.json). Obsahuje identifikátor vydania, SHA-256 uloženej mapy a názov aj kontrolné súčty editovateľného archívu. Vo vydaní **dom-west-20261219-r9** sú bojler Dražice OKH 125 NTR/DV, rekuperačná jednotka DEFRO Air DRX 300 V a malý regál na západnej priečke s WC. Čelá zariadení smerujú do technickej miestnosti v smere +X.

V predvolenom rozložení **V rade** je os akumulačnej nádrže na Y 8 266 mm, o 64 mm bližšie k sprche ako v R8. Vedľa nádrže visí bojler so spodnou hranou vo výške 1 200 mm. Podlaha pod ním zostáva voľná. Ďalej ku kuchyni je rekuperácia s odsúvateľným regálom širokým 600 mm. Kláves **K** prepne miestnosť na rozloženie **Pôvodné** s pôvodnou polohou nádrže, roletovou skriňou a regálom širokým 550 mm. Dvere, vonkajšie klimatizácie, kotol, priečky aj osvetlenie zostali na miestach z R8.

Git obsahuje výber vydania, kontrolné súčty, nástroj na obnovu a autorské skripty. Na presnú obnovu po čistom klone potrebujete aj **lokálny ZIP s editovateľným projektom**. Editor z neho dostane uloženú mapu, meshe, materiály, textúry, údaje chôdze a kamier, zdrojový kód C++, konfiguráciu aj podklady pre zostavenie. Súčasťou scény je aj licencovaný model duba English Oak. Archív je uložený lokálne podľa rozhodnutia vlastníka projektu.

## Obnovenie z čistého klonu

Z koreňa repozitára použite Python 3.9 alebo novší. Predvolený príkaz hľadá archív v `output/unreal/source-backups/dom-cbb-20261219-west-r9-editable.zip` a obnoví ho do nového adresára `output/unreal/restored-main/Project/BreziTwin`.

```sh
python3 scripts/unreal/editable-source.py restore
```

Pri obnove z iného disku alebo do iného umiestnenia zadajte obe cesty podľa potreby.

```sh
python3 scripts/unreal/editable-source.py restore \
  --archive "/Volumes/Zaloha/dom-cbb-20261219-west-r9-editable.zip" \
  --destination "$PWD/output/unreal/obnova/BreziTwin"
```

Editovateľný archív R9 má 2 185 507 716 bajtov a SHA-256 `af76f4e2a9dea1576309f9887499acb5b699018ed87615f923404cb7fb36cd0f`. Nástroj skontroluje dĺžku a SHA-256 archívu, identitu vydania aj SHA-256 každého zo **6 171 súborov**. Projekt sprístupní až po úspešnej kontrole všetkých súborov. Vytlačí cestu k `BreziTwin.uproject`.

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

Editor UE **5.8.2, build 56702186** po [opätovnom otvorení mapy R9](../output/unreal/dom-west-20261219-r9/visual-import-report.json) zaznamenal všetkých 6 864 objektov pôvodnej scény. Zo 44 pohľadov sa zmenili dva. Polohu zariadení ukazujú **Technológie pri priečke s WC** (`core-service`) a **Bojler a rekuperácia pri WC** (`core-air`). Na overenie presnej obnovy použite kontrolný súčet pred prvým uložením mapy.

```sh
sha=$(python3 -c 'import json; print(json.load(open("unreal/current-release.json"))["sourceMapSha256"])')
echo "$sha  output/unreal/restored-main/Project/BreziTwin/Content/Brezi/Maps/Brezi.umap" | shasum -a 256 -c -
```

## Zdrojové podklady a opätovné zabalenie

Na otvorenie uloženej scény stačí archív. [Importér R9](../scripts/unreal/dom-door-import.py) vychádza z kópie vydania R8. Premiestňuje tri zariadenia aj ich kolízne objemy. V priečinku `/Game/Brezi/VisualUpgrade/Dom2/West` je sedem modelov vybavenia a tri modely so zmenami detailov nádrže. Vydanie R9 používa zostavenie Shipping z R8 bez zmien C++.

Posun nádrže zahŕňa všetkých 13 objektov označených `BreziTechMove=Buffer`. Zmena Y z 8 330 na 8 266 mm v pôdoryse zodpovedá v Unreale posunu o +6,4 cm. V súbore `Data/walking.json` sa o tú istú vzdialenosť posunuli hranice prekážky `DOM_00826`. V rozložení **Pôvodné** sa obnovia pôvodné polohy objektov.

Pri reprodukcii zo zdrojov potrebujete pôvodný Mac s nainštalovaným Domom R8, jeho lokálnym výberom a projektom. Použite nové výstupné umiestnenie. Skripty a [rozmery vybavenia](../lib/technical-equipment.json) musia zodpovedať R9. Krok `prepare` načíta práve nainštalované vydanie. V revízii `7138978661da7f6a42080e7f0d4a13520b0c5514` je manifest R8, vtedajší súbor rozmerov aj všetkých 24 skriptov s [kontrolnými súčtami importu R8](../output/unreal/dom-service-20261219-r8/visual-import-report.json).

```sh
export DOM_VISUAL_OUTPUT=output/unreal/dom-west-reproduction
node scripts/unreal/visual-upgrade.mjs prepare
node scripts/unreal/visual-upgrade.mjs audit --script scripts/unreal/dom-door-import.py
node scripts/unreal/visual-upgrade.mjs import --script scripts/unreal/dom-door-import.py
node scripts/unreal/visual-upgrade.mjs package
node scripts/unreal/dom-boiler-qa.mjs walkDefault walk controls cabinet shelf entry originalEntry facade climate service air originalService row heatingWall
```

Skúška `walkDefault` prechádza cez otvor v oboch smeroch v rozložení **V rade**. Skúška `walk` cestou prepne na **Pôvodné** a pri návrate overí obnovenie predvolenej voľby.

Tento postup vytvorí a preverí samostatný balík. Nainštalovaný Dom zostane nezmenený. Presnú zhodu bajtov pôvodnej mapy a balíka zaručujú iba overené archívy vydania.

Snímky ľanu s licenciou CC0 doplní `python3 scripts/unreal/fetch-photoreal-interior.py` z adries a kontrolných súčtov v [manifeste ľanu](../scripts/unreal/photoreal-interior-inputs.json). Autorské a licenčné podklady exteriéru opisuje [dokumentácia exteriéru](unreal-final-exterior.md).

Novú kópiu rovnakého archívu možno vytvoriť z overeného lokálneho adresára vydania. Cieľový súbor musí mať voľný názov.

```sh
python3 scripts/unreal/editable-source.py pack \
  output/unreal/dom-west-20261219-r9 \
  output/unreal/source-backups/overena-kopia.zip
```

Príkaz overí obsah oproti údajom o skutočnom zostavení a vypíše SHA-256 archívu i zoznamu súborov. Kontrolné súčty vybraného vydania uchováva [Git manifest](../unreal/current-release.json).

## Obnova podpísaného balíka na pôvodnom Macu

Zbalený inštalačný balík a editovateľný projekt majú odlišný účel. ZIP v `package` uchováva presnú kópiu vydanej aplikácie. ZIP v `source-backups` slúži na prácu v editore. Pri bežnom spustení cez `npm run unreal:open` stačí nainštalovaný Dom a jeho overovacie súbory.

Pracovnú kópiu balíka R9 po čistení obnovte z lokálneho ZIP a [záznamu o overení](../output/unreal/final-20261219-r9-audit/final-package.json). Ak `package/Mac/BreziTwin.app` ešte existuje, postačí overenie cez `--verify-only`. Nasledujúce príkazy nemenia inštaláciu v `/Applications`.

```sh
(
  set -eu
  export DOM_VISUAL_OUTPUT=output/unreal/dom-west-20261219-r9
  pkg="$DOM_VISUAL_OUTPUT/package"
  test ! -e "$pkg/Mac/BreziTwin.app"
  test ! -L "$pkg/Mac/BreziTwin.app"
  echo "c3cf729b0900f8baa9d7f88d15f339208a54cd1bc647180808f9fcb1426aa474  $pkg/dom-west-20261219-r9.zip" | shasum -a 256 -c -
  ditto -x -k "$pkg/dom-west-20261219-r9.zip" "$pkg/Mac"
  codesign --verify --deep --strict "$pkg/Mac/BreziTwin.app"
  node scripts/unreal/visual-upgrade-qa.mjs --verify-only
)
```

## Príprava návratu z R9 na R8

Pred návratom musí byť dostupná pracovná kópia balíka R9 z predchádzajúceho kroku. Pôvodný výber zostáva v súbore `installation-rollback/current-selection.json` vydania R9. Ak v rovnakom priečinku ešte existuje `Dom.app`, druhú kópiu nerozbaľujte. Inak použite uložený ZIP vydania R8. Obsahuje balík s názvom `BreziTwin.app`, ktorý sa pre návrat musí volať `Dom.app`.

```sh
(
  set -eu
  rollback=output/unreal/dom-west-20261219-r9/installation-rollback
  zip=output/unreal/dom-service-20261219-r8/package/dom-service-20261219-r8.zip
  test -f "$rollback/current-selection.json"
  test ! -e "$rollback/Dom.app"
  test ! -L "$rollback/Dom.app"
  test ! -e "$rollback/BreziTwin.app"
  test ! -L "$rollback/BreziTwin.app"
  echo "7aa27366e4fdfeb47bc6958a7900258fb743073248a34dfeb13083118c19eca4  $zip" | shasum -a 256 -c -
  ditto -x -k "$zip" "$rollback"
  codesign --verify --deep --strict "$rollback/BreziTwin.app"
  mv "$rollback/BreziTwin.app" "$rollback/Dom.app"
)
```

Tým sa pripraví lokálna záloha. Samotný návrat spúšťa `DOM_VISUAL_OUTPUT=output/unreal/dom-west-20261219-r9 node scripts/unreal/visual-upgrade-promotion.mjs rollback` pri zatvorenej aplikácii. Obnoví nainštalovaný balík a lokálny výber. Výber editovateľnej scény v Gite zostáva oddelený.

Pre prácu v editore s verziou R8 použite manifest R8 z uvedenej revízie a archív `dom-cbb-20261219-service-r8-editable.zip`. Tá istá revízia obsahuje aj postup obnovy R7 v súbore `docs/unreal-main-recovery.md`. [Starší archív R7](../output/unreal/dom-door-20261219-r7/package/dom-door-20261219-r7.zip) a predchádzajúce zálohy zostávajú v pôvodných priečinkoch.
