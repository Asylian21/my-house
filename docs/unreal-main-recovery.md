# Obnova hlavnej scény Unreal

Hlavnú scénu **C/B/B** identifikuje [unreal/current-release.json](../unreal/current-release.json). Vydanie **dom-boiler-20261218-r4** z 18. decembra 2026 má 40 pohľadov. Zachováva ovládanie domu, záhrady a počasia. V technickej miestnosti 1.07 sa dá prepínať medzi novým rozložením **Pri stene** a pôvodným stavom pred otočením kotla. Uložená mapa pre Unreal Engine 5.8.2 má SHA-256 `0749fcba40b2661d1d27675d6f5274f580ac3851e58a73470e939879f0fea234`.

Git obsahuje výber vydania, kontrolné súčty, nástroj na obnovu a autorské skripty. Na presnú obnovu po čistom klone potrebujete aj **lokálny ZIP s editovateľným projektom**. Editor z neho dostane uloženú mapu, meshe, materiály, textúry, údaje chôdze a kamier, zdrojový kód C++, konfiguráciu aj podklady pre zostavenie. Súčasťou scény je aj licencovaný model duba English Oak. Archív je uložený lokálne podľa rozhodnutia vlastníka projektu.

## Obnovenie z čistého klonu

Z koreňa repozitára použite Python 3.9 alebo novší. Predvolený príkaz hľadá archív v `output/unreal/source-backups/dom-cbb-20261218-boiler-r4-editable.zip` a obnoví ho do nového adresára `output/unreal/restored-main/Project/BreziTwin`.

```sh
python3 scripts/unreal/editable-source.py restore
```

Pri obnove z iného disku alebo do iného umiestnenia zadajte obe cesty podľa potreby.

```sh
python3 scripts/unreal/editable-source.py restore \
  --archive "/Volumes/Zaloha/dom-cbb-20261218-boiler-r4-editable.zip" \
  --destination "$PWD/output/unreal/obnova/BreziTwin"
```

Nástroj skontroluje dĺžku a SHA-256 celého archívu, identitu vydania aj SHA-256 každého zo **6 125 súborov**. Projekt sprístupní až po úspešnej kontrole všetkých súborov. Vytlačí cestu k `BreziTwin.uproject`.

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

Editor UE **5.8.2, build 56702186** po zostavení opäť otvoril mapu a zaznamenal 6 854 aktérov vrátane všetkých 6 845 z predchádzajúceho vydania. Samostatná skúška obnovy R4 po inštalácii overila všetkých 6 125 súborov a zhodu SHA-256 mapy s vydaním. Podrobnosti sú v [zázname o overení](dom-overenie.md).

## Zdrojové podklady a opätovné zabalenie

Na otvorenie uloženej scény stačí archív. Pri opakovaní samotného importu sú potrebné aj pôvodné podklady danej fázy. Snímky ľanu s licenciou CC0 doplní `python3 scripts/unreal/fetch-photoreal-interior.py` z adries a kontrolných súčtov v [manifeste ľanu](../scripts/unreal/photoreal-interior-inputs.json). Autorské a licenčné podklady exteriéru opisuje [dokumentácia exteriéru](unreal-final-exterior.md).

Novú kópiu rovnakého archívu možno vytvoriť z overeného lokálneho adresára vydania. Cieľový súbor musí mať voľný názov.

```sh
python3 scripts/unreal/editable-source.py pack \
  output/unreal/dom-boiler-20261218-r4 \
  output/unreal/source-backups/overena-kopia.zip
```

Príkaz overí obsah oproti údajom o skutočnom zostavení a vypíše SHA-256 archívu i zoznamu súborov. Kontrolné súčty vybraného vydania uchováva [Git manifest](../unreal/current-release.json).

## Obnova podpísaného balíka na pôvodnom Macu

Zbalený inštalačný balík a editovateľný projekt majú odlišný účel. ZIP v `package` uchováva presnú kópiu vydanej aplikácie. ZIP v `source-backups` slúži na prácu v editore. Pri bežnom spustení cez `npm run unreal:open` stačí nainštalovaný Dom a jeho overovacie súbory.

Na obnovenie pracovnej kópie balíka R4 po čistení použite nasledujúci postup. Cieľová aplikácia v `package/Mac` musí byť pred rozbalením neprítomná. Príkazy nemenia inštaláciu v `/Applications`.

```sh
(
  set -eu
  export DOM_VISUAL_OUTPUT=output/unreal/dom-boiler-20261218-r4
  pkg="$DOM_VISUAL_OUTPUT/package"
  test ! -e "$pkg/Mac/BreziTwin.app"
  echo "bde1fa8a1b540a40f284b296a62fe5e1cfc1d0da316bd3c3dcde592f72f95dd0  $pkg/dom-boiler-20261218-r4.zip" | shasum -a 256 -c -
  ditto -x -k "$pkg/dom-boiler-20261218-r4.zip" "$pkg/Mac"
  codesign --verify --deep --strict "$pkg/Mac/BreziTwin.app"
  node scripts/unreal/visual-upgrade-qa.mjs --verify-only
)
```

Ak je pri obnove potrebný aj predchádzajúci Dom z 12. decembra, jeho archív `dom-weather-20261212-r3.zip` a pôvodný výber `current-selection.json` sú v priečinku `installation-rollback` vydania R4. Pred použitím funkcie `rollback` treba obnoviť pracovnú kópiu R4 vyššie aj rozbaliť tento ZIP pomocou `ditto -x -k` do rovnakého priečinka `installation-rollback`. Výsledným názvom musí byť `Dom.app`. Samotné prepínanie rozloženia pomocou **K** funguje bez obnovy archívov.
