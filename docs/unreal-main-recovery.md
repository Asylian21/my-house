# Obnova hlavnej scény Unreal

Hlavnú scénu **C/B/B** identifikuje [unreal/current-release.json](../unreal/current-release.json). Verzia z 12. decembra 2026 obsahuje interaktívne vybavenie domu aj záhrady, pohyb postavy, ovládanie času a počasia, väčší drevník, dve vonkajšie klimatizačné jednotky a 36 pohľadov. Uložená mapa pre Unreal Engine 5.8.2 má SHA-256 `4b0b189ae682e110d08ea113208637f3e82e3125cd0baeadbfb2c813bd6a3ee7`.

Git obsahuje výber vydania, kontrolné súčty, nástroj na obnovu a autorské skripty. Na presnú obnovu po čistom klone potrebujete aj **lokálny ZIP s editovateľným projektom**. Editor z neho dostane uloženú mapu, meshe, materiály, textúry, údaje chôdze a kamier, zdrojový kód C++, konfiguráciu aj podklady pre zostavenie. Súčasťou scény je aj licencovaný model duba English Oak. Archív je uložený lokálne podľa rozhodnutia vlastníka projektu.

## Obnovenie z čistého klonu

Z koreňa repozitára použite Python 3.9 alebo novší. Predvolený príkaz hľadá archív v `output/unreal/source-backups/dom-cbb-20261212-weather-r3-editable.zip` a obnoví ho do nového adresára `output/unreal/restored-main/Project/BreziTwin`.

```sh
python3 scripts/unreal/editable-source.py restore
```

Pri obnove z iného disku alebo do iného umiestnenia zadajte obe cesty podľa potreby.

```sh
python3 scripts/unreal/editable-source.py restore \
  --archive "/Volumes/Zaloha/dom-cbb-20261212-weather-r3-editable.zip" \
  --destination "$PWD/output/unreal/obnova/BreziTwin"
```

Nástroj skontroluje dĺžku a SHA-256 celého archívu, identitu vydania aj SHA-256 každého zo **6 110 súborov**. Projekt sprístupní až po úspešnej kontrole všetkých súborov. Vytlačí cestu k `BreziTwin.uproject`.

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

Pri zostavovaní vydania editor UE **5.8.2, build 56702186** opätovne otvoril uloženú mapu a našiel 6 845 aktérov vrátane všetkých 6 833 z predchádzajúceho vydania. Po inštalácii prebehla samostatná skúška obnovy do `output/unreal/dom-weather-20261212-r3/restore-test/Project/BreziTwin`. Overila archív a všetkých 6 110 obnovených súborov. [Postup a výsledky kontroly](dom-overenie.md).

## Zdrojové podklady a opätovné zabalenie

Na otvorenie uloženej scény stačí archív. Pri opakovaní samotného importu sú potrebné aj pôvodné podklady danej fázy. Snímky ľanu s licenciou CC0 doplní `python3 scripts/unreal/fetch-photoreal-interior.py` z adries a kontrolných súčtov v [manifeste ľanu](../scripts/unreal/photoreal-interior-inputs.json). Autorské a licenčné podklady exteriéru opisuje [dokumentácia exteriéru](unreal-final-exterior.md).

Novú kópiu rovnakého archívu možno vytvoriť z overeného lokálneho adresára vydania. Cieľový súbor musí mať voľný názov.

```sh
python3 scripts/unreal/editable-source.py pack \
  output/unreal/dom-weather-20261212-r3 \
  output/unreal/source-backups/overena-kopia.zip
```

Príkaz overí obsah oproti údajom o skutočnom zostavení a vypíše SHA-256 archívu i zoznamu súborov. Kontrolné súčty vybraného vydania uchováva [Git manifest](../unreal/current-release.json).
