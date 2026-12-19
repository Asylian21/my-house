# Obnova hlavnej scény Unreal

Hlavnú scénu **C/B/B** určuje [unreal/current-release.json](../unreal/current-release.json). Obsahuje identifikátor vydania, SHA-256 uloženej mapy a názov aj kontrolné súčty editovateľného archívu. Vo vydaní **dom-facade-20261219-r10** sú bojler Dražice OKH 125 NTR/DV, rekuperačná jednotka DEFRO Air DRX 300 V a malý regál na západnej priečke s WC. Čelá zariadení smerujú do technickej miestnosti v smere +X.

V predvolenom rozložení **V rade** je kotol pri východnej fasáde a zásobník peliet medzi kotlom a akumulačnou nádržou. Nádrž zostáva na osi Y 8 266 mm. Vedľa nej visí bojler vo výške 1 200 mm nad podlahou. Pod ním je voľné miesto. Pod rekuperáciou stojí odsúvateľný regál široký 600 mm. [Priestorová štúdia](active-design.md) uvádza aj obmedzenia odstupov a dymovodu, ktoré treba vyriešiť pred montážou.

Kláves **K** prepína na rozloženie **Pôvodné** s pôvodnou polohou nádrže, roletovou skriňou a regálom širokým 450 mm. V oboch rozloženiach sa bočné dvere EAST-03 aj dve vonkajšie klimatizačné jednotky posunuli o ďalších 100 mm ku kuchyni. Otvor je na Y 9 300 až 10 200 mm a os klimatizácií na Y 10 690 mm.

Git obsahuje výber vydania, kontrolné súčty, nástroj na obnovu a autorské skripty. Na presnú obnovu po čistom klone potrebujete aj **lokálny ZIP s editovateľným projektom**. Editor z neho dostane uloženú mapu, meshe, materiály, textúry, údaje chôdze a kamier, zdrojový kód C++, konfiguráciu aj podklady pre zostavenie. Súčasťou scény je aj licencovaný model duba English Oak. Archív je uložený lokálne podľa rozhodnutia vlastníka projektu.

## Obnovenie z čistého klonu

Z koreňa repozitára použite Python 3.9 alebo novší. Predvolený príkaz hľadá archív v `output/unreal/source-backups/dom-cbb-20261219-facade-r10-editable.zip` a obnoví ho do nového adresára `output/unreal/restored-main/Project/BreziTwin`.

```sh
python3 scripts/unreal/editable-source.py restore
```

Pri obnove z iného disku alebo do iného umiestnenia zadajte obe cesty podľa potreby.

```sh
python3 scripts/unreal/editable-source.py restore \
  --archive "/Volumes/Zaloha/dom-cbb-20261219-facade-r10-editable.zip" \
  --destination "$PWD/output/unreal/obnova/BreziTwin"
```

Editovateľný archív R10 má 2 185 898 987 bajtov a SHA-256 `c064130b9a5f5cc35772f15b0f8912c3162f039669b241855b7f0c82b12a96ca`. Nástroj skontroluje dĺžku a SHA-256 archívu, identitu vydania aj SHA-256 každého zo **6 178 súborov**. Projekt sprístupní až po úspešnej kontrole všetkých súborov. Vytlačí cestu k `BreziTwin.uproject`.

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

Editor UE **5.8.2, build 56702186** po [opätovnom otvorení mapy R10](../output/unreal/dom-facade-20261219-r10/visual-import-report.json) zaznamenal všetkých 6 864 objektov pôvodnej scény. Zo 44 pohľadov sa zmenil iba **1.07 · Technická miestnosť** (`room-1-07`). Pohľady **Technológie pri priečke s WC** (`core-service`) a **Bojler a rekuperácia pri WC** (`core-air`) zostávajú rovnaké ako v R9. Na overenie presnej obnovy použite kontrolný súčet pred prvým uložením mapy.

```sh
sha=$(python3 -c 'import json; print(json.load(open("unreal/current-release.json"))["sourceMapSha256"])')
echo "$sha  output/unreal/restored-main/Project/BreziTwin/Content/Brezi/Maps/Brezi.umap" | shasum -a 256 -c -
```

## Zdrojové podklady a opätovné zabalenie

Na otvorenie uloženej scény stačí archív. [Importér R10](../scripts/unreal/dom-door-import.py) vychádza z kópie vydania R9. Upravuje 105 objektov vrátane dverí, pôvodného regálu, klimatizácií a vykurovacej zostavy. Šesť nových modelov v `/Game/Brezi/VisualUpgrade/Dom2/Facade` obsahuje aj upravené napojenie dymovodu. [Kontrola scény](../scripts/unreal/dom-door-validation.mjs) porovnáva hranice troch prekážok vykurovacej zostavy a jedenástich prekážok pri dverách so skutočnou polohou objektov v znovu otvorenej mape.

[Zostavenie C++](../scripts/unreal/dom2-runtime.mjs) zahŕňa päť zmenených súborov. `BreziDoors.cpp` a `BreziPlayerController.cpp` zohľadňujú presun pántov a priestor pri vstupe. `BreziHomeInventory.cpp` presúva ovládací bod regulátora ku kotlu. `BreziHomeTechnical.cpp` a `BreziHomeQA.cpp` upravujú pôvodný regál a overenie oboch rozložení.

Pri reprodukcii zo zdrojov potrebujete pôvodný Mac s nainštalovaným Domom R9, jeho lokálnym výberom a projektom. Použite nové výstupné umiestnenie. Skripty, zdrojové súbory C++ a [rozmery vybavenia](../lib/technical-equipment.json) musia zodpovedať R10. Pri vytváraní kópie musí `unreal/current-release.json` ešte označovať R9. Zostavenie kontroluje zhodu tohto manifestu s východiskovou inštaláciou. V revízii `9b51ea5baaa16121c7ec64675cec64efd14a01a1` je manifest R9, vtedajší súbor rozmerov aj všetkých 23 autorských vstupov s [kontrolnými súčtami importu R9](../output/unreal/dom-west-20261219-r9/visual-import-report.json).

```sh
export DOM_VISUAL_OUTPUT=output/unreal/dom-facade-reproduction
node scripts/unreal/visual-upgrade.mjs prepare
node scripts/unreal/dom2-runtime.mjs build
node scripts/unreal/visual-upgrade.mjs audit --script scripts/unreal/dom-door-import.py
node scripts/unreal/visual-upgrade.mjs import --script scripts/unreal/dom-door-import.py
node scripts/unreal/visual-upgrade.mjs package
node scripts/unreal/dom-boiler-qa.mjs service air cabinet originalService shelf walkDefault walk controls entry originalEntry facade climate row heatingWall
```

Skúška `walkDefault` prechádza cez otvor v oboch smeroch v rozložení **V rade**. Skúška `walk` cestou prepne na **Pôvodné** a pri návrate overí obnovenie predvolenej voľby.

Tento postup vytvorí a preverí samostatný balík. Nainštalovaný Dom zostane nezmenený. Presnú zhodu bajtov pôvodnej mapy a balíka zaručujú iba overené archívy vydania.

Snímky ľanu s licenciou CC0 doplní `python3 scripts/unreal/fetch-photoreal-interior.py` z adries a kontrolných súčtov v [manifeste ľanu](../scripts/unreal/photoreal-interior-inputs.json). Autorské a licenčné podklady exteriéru opisuje [dokumentácia exteriéru](unreal-final-exterior.md).

Novú kópiu rovnakého archívu možno vytvoriť z overeného lokálneho adresára vydania. Cieľový súbor musí mať voľný názov.

```sh
python3 scripts/unreal/editable-source.py pack \
  output/unreal/dom-facade-20261219-r10 \
  output/unreal/source-backups/overena-kopia.zip
```

Príkaz overí obsah oproti údajom o skutočnom zostavení a vypíše SHA-256 archívu i zoznamu súborov. Kontrolné súčty vybraného vydania uchováva [Git manifest](../unreal/current-release.json).

## Obnova podpísaného balíka na pôvodnom Macu

Zbalený inštalačný balík a editovateľný projekt majú odlišný účel. ZIP v `package` uchováva presnú kópiu vydanej aplikácie. ZIP v `source-backups` slúži na prácu v editore. Pri bežnom spustení cez `npm run unreal:open` stačí nainštalovaný Dom a jeho overovacie súbory.

Pracovnú kópiu balíka R10 po čistení obnovte z lokálneho ZIP a [záznamu o overení](../output/unreal/final-20261219-r10-audit/final-package.json). ZIP má 2 308 918 006 bajtov. [Záznam o zostavení](../output/unreal/dom-facade-20261219-r10/visual-package.json) má SHA-256 `24fe8e90d4161a7169a91ea380c8b08efd5034f3fadc5210466b9394606c14c4`.

Ak `package/Mac/BreziTwin.app` ešte existuje, postačí overenie cez `--verify-only`. Nasledujúce príkazy nemenia inštaláciu v `/Applications`.

```sh
(
  set -eu
  export DOM_VISUAL_OUTPUT=output/unreal/dom-facade-20261219-r10
  pkg="$DOM_VISUAL_OUTPUT/package"
  test ! -e "$pkg/Mac/BreziTwin.app"
  test ! -L "$pkg/Mac/BreziTwin.app"
  echo "ffccb0aa37dd3d494027e20fb64f7aee54420f71359799dced8022ac68988903  $pkg/dom-facade-20261219-r10.zip" | shasum -a 256 -c -
  ditto -x -k "$pkg/dom-facade-20261219-r10.zip" "$pkg/Mac"
  codesign --verify --deep --strict "$pkg/Mac/BreziTwin.app"
  node scripts/unreal/visual-upgrade-qa.mjs --verify-only
)
```

## Príprava návratu z R10 na R9

Pred návratom musí byť dostupná pracovná kópia balíka R10 z predchádzajúceho kroku. Pôvodný výber zostáva v súbore `installation-rollback/current-selection.json` vydania R10. Ak v rovnakom priečinku ešte existuje `Dom.app`, druhú kópiu nerozbaľujte. Inak použite uložený ZIP vydania R9. Obsahuje balík s názvom `BreziTwin.app`, ktorý sa pre návrat musí volať `Dom.app`.

```sh
(
  set -eu
  rollback=output/unreal/dom-facade-20261219-r10/installation-rollback
  zip=output/unreal/dom-west-20261219-r9/package/dom-west-20261219-r9.zip
  test -f "$rollback/current-selection.json"
  test ! -e "$rollback/Dom.app"
  test ! -L "$rollback/Dom.app"
  test ! -e "$rollback/BreziTwin.app"
  test ! -L "$rollback/BreziTwin.app"
  echo "c3cf729b0900f8baa9d7f88d15f339208a54cd1bc647180808f9fcb1426aa474  $zip" | shasum -a 256 -c -
  ditto -x -k "$zip" "$rollback"
  codesign --verify --deep --strict "$rollback/BreziTwin.app"
  mv "$rollback/BreziTwin.app" "$rollback/Dom.app"
)
```

Tým sa pripraví lokálna záloha. Samotný návrat spúšťa `DOM_VISUAL_OUTPUT=output/unreal/dom-facade-20261219-r10 node scripts/unreal/visual-upgrade-promotion.mjs rollback` pri zatvorenej aplikácii. Obnoví nainštalovaný balík a lokálny výber. Výber editovateľnej scény v Gite zostáva oddelený.

Pre prácu v editore s verziou R9 použite manifest R9 z uvedenej revízie a archív `dom-cbb-20261219-west-r9-editable.zip`. Tá istá revízia obsahuje aj postup obnovy R8 v súbore `docs/unreal-main-recovery.md`. [Starší archív R8](../output/unreal/dom-service-20261219-r8/package/dom-service-20261219-r8.zip) a predchádzajúce zálohy zostávajú v pôvodných priečinkoch.
