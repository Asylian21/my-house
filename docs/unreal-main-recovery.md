# Obnova hlavnej scény Unreal

Hlavnú scénu **C/B/B** určuje [unreal/current-release.json](../unreal/current-release.json). Obsahuje identifikátor vydania, SHA-256 uloženej mapy a názov aj kontrolné súčty editovateľného archívu. Vo vydaní **dom-centered-20261219-r11** je na priečke s WC bojler Dražice OKH 125 NTR/DV uprostred medzi akumulačnou nádržou a rekuperáciou DEFRO Air DRX 300 V. Os bojlera sa posunula o 190 mm ku kuchyni z Y 9 025 na **Y 9 215 mm**. Jeho spodná hrana zostáva vo výške 1 200 mm a podlaha pod ním je voľná.

Medzi pôdorysnými obálkami ostáva na každej strane bojlera **210 mm**. Na strane elektroniky rekuperácie tak do [odporúčaného servisného priestoru 400 mm](active-design.md) chýba **190 mm**. Pred montážou treba vyriešiť prístup k riadiacemu modulu.

V predvolenom rozložení **V rade** zostáva kotol pri východnej fasáde a zásobník peliet medzi kotlom a akumulačnou nádržou. Pod rekuperáciou stojí regál široký 600 mm. Kláves **K** prepína na rozloženie **Pôvodné** s pôvodnou polohou nádrže, roletovou skriňou a regálom širokým 450 mm. V oboch rozloženiach zostávajú bočné dvere EAST-03 aj vonkajšie klimatizácie na miestach z R10.

Git obsahuje výber vydania, kontrolné súčty, nástroj na obnovu a autorské skripty. Na presnú obnovu po čistom klone potrebujete aj **lokálny ZIP s editovateľným projektom**. Editor z neho dostane uloženú mapu, meshe, materiály, textúry, údaje chôdze a kamier, zdrojový kód C++, konfiguráciu aj podklady pre zostavenie. Súčasťou scény je aj licencovaný model duba English Oak. Archív je uložený lokálne podľa rozhodnutia vlastníka projektu.

## Obnovenie z čistého klonu

Z koreňa repozitára použite Python 3.9 alebo novší. Predvolený príkaz hľadá archív v `output/unreal/source-backups/dom-cbb-20261219-centered-r11-editable.zip` a obnoví ho do nového adresára `output/unreal/restored-main/Project/BreziTwin`.

```sh
python3 scripts/unreal/editable-source.py restore
```

Pri obnove z iného disku alebo do iného umiestnenia zadajte obe cesty podľa potreby.

```sh
python3 scripts/unreal/editable-source.py restore \
  --archive "/Volumes/Zaloha/dom-cbb-20261219-centered-r11-editable.zip" \
  --destination "$PWD/output/unreal/obnova/BreziTwin"
```

Editovateľný archív R11 má 2 186 190 482 bajtov a SHA-256 `07e949b4d2f60966f24b6082611c4a8d335c0dbd1bb8f804791c0ab3f5d0b0f8`. Nástroj skontroluje dĺžku a SHA-256 archívu, identitu vydania aj SHA-256 každého zo **6 185 súborov**. Projekt sprístupní až po úspešnej kontrole všetkých súborov. Vytlačí cestu k `BreziTwin.uproject`.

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

Editor UE **5.8.2, build 56702186** po [opätovnom otvorení mapy R11](../output/unreal/dom-centered-20261219-r11/visual-import-report.json) zaznamenal všetkých 6 864 objektov pôvodnej scény. Všetkých 44 pohľadov zostáva rovnakých ako v R10. Polohu bojlera ukazujú **Technológie pri priečke s WC** (`core-service`) a **Bojler a rekuperácia pri WC** (`core-air`). Na overenie presnej obnovy použite kontrolný súčet pred prvým uložením mapy.

```sh
sha=$(python3 -c 'import json; print(json.load(open("unreal/current-release.json"))["sourceMapSha256"])')
echo "$sha  output/unreal/restored-main/Project/BreziTwin/Content/Brezi/Maps/Brezi.umap" | shasum -a 256 -c -
```

## Zdrojové podklady a opätovné zabalenie

Na otvorenie uloženej scény stačí archív. [Importér R11](../scripts/unreal/dom-centered-import.py) vychádza z kópie vydania R10. Posúva bojler aj jeho kolízny objem o 19 cm v zápornom smere osi Y v Unreale. V priečinku `/Game/Brezi/VisualUpgrade/Dom2/Centered` pribudlo šesť modelov rozdelených podľa materiálu a súbor s nastaveniami importu. Z existujúcich súborov v `Content` sa zmenila iba mapa.

[Kontrola scény](../scripts/unreal/dom-centered-validation.mjs) po opätovnom otvorení mapy preveruje všetkých šesť modelov, polohu bojlera aj obe medzery 210 mm. R11 používa zostavenie Shipping z R10 bez zmeny zdrojových súborov C++.

Pri reprodukcii zo zdrojov potrebujete pôvodný Mac s nainštalovaným Domom R10, jeho lokálnym výberom a projektom. Použite nové výstupné umiestnenie. Skripty, zdrojové súbory C++ a [rozmery vybavenia](../lib/technical-equipment.json) musia zodpovedať R11. Pri vytváraní kópie musí `unreal/current-release.json` ešte označovať R10. Zostavenie kontroluje zhodu tohto manifestu s východiskovou inštaláciou. V revízii `39fba6a47c4b7b777e716cae0a453137a12acbcc` je manifest R10, vtedajší súbor rozmerov aj všetkých 25 autorských vstupov s [kontrolnými súčtami importu R10](../output/unreal/dom-facade-20261219-r10/visual-import-report.json).

```sh
export DOM_VISUAL_OUTPUT=output/unreal/dom-centered-reproduction
node scripts/unreal/visual-upgrade.mjs prepare
node scripts/unreal/visual-upgrade.mjs audit --script scripts/unreal/dom-centered-import.py
node scripts/unreal/visual-upgrade.mjs import --script scripts/unreal/dom-centered-import.py
node scripts/unreal/visual-upgrade.mjs package
node scripts/unreal/dom-boiler-qa.mjs service air cabinet originalService shelf walkDefault walk controls entry originalEntry facade climate row heatingWall
```

Skúška `walkDefault` prechádza cez otvor v oboch smeroch v rozložení **V rade**. Skúška `walk` cestou prepne na **Pôvodné** a pri návrate overí obnovenie predvolenej voľby.

Tento postup vytvorí a preverí samostatný balík. Nainštalovaný Dom zostane nezmenený. Presnú zhodu bajtov pôvodnej mapy a balíka zaručujú iba overené archívy vydania.

Snímky ľanu s licenciou CC0 doplní `python3 scripts/unreal/fetch-photoreal-interior.py` z adries a kontrolných súčtov v [manifeste ľanu](../scripts/unreal/photoreal-interior-inputs.json). Autorské a licenčné podklady exteriéru opisuje [dokumentácia exteriéru](unreal-final-exterior.md).

Novú kópiu rovnakého archívu možno vytvoriť z overeného lokálneho adresára vydania. Cieľový súbor musí mať voľný názov.

```sh
python3 scripts/unreal/editable-source.py pack \
  output/unreal/dom-centered-20261219-r11 \
  output/unreal/source-backups/overena-kopia.zip
```

Príkaz overí obsah oproti údajom o skutočnom zostavení a vypíše SHA-256 archívu i zoznamu súborov. Kontrolné súčty vybraného vydania uchováva [Git manifest](../unreal/current-release.json).

## Obnova podpísaného balíka na pôvodnom Macu

Zbalený inštalačný balík a editovateľný projekt majú odlišný účel. ZIP v `package` uchováva presnú kópiu vydanej aplikácie. ZIP v `source-backups` slúži na prácu v editore. Pri bežnom spustení cez `npm run unreal:open` stačí nainštalovaný Dom a jeho overovacie súbory.

Pracovnú kópiu balíka R11 po čistení obnovte z lokálneho ZIP a [záznamu o overení](../output/unreal/final-20261219-r11-audit/final-package.json). ZIP má 2 309 564 337 bajtov. [Záznam o zostavení](../output/unreal/dom-centered-20261219-r11/visual-package.json) má SHA-256 `a60f630416b9f75834cd3e3842adc01be2562be3b463bbaef028f63856747488`.

Ak `package/Mac/BreziTwin.app` ešte existuje, postačí overenie cez `--verify-only`. Nasledujúce príkazy nemenia inštaláciu v `/Applications`.

```sh
(
  set -eu
  export DOM_VISUAL_OUTPUT=output/unreal/dom-centered-20261219-r11
  pkg="$DOM_VISUAL_OUTPUT/package"
  test ! -e "$pkg/Mac/BreziTwin.app"
  test ! -L "$pkg/Mac/BreziTwin.app"
  echo "c2bbb1c2004b87f29f5ac0743243430f643b963a7a15a7df591c22fe91db9b2f  $pkg/dom-centered-20261219-r11.zip" | shasum -a 256 -c -
  ditto -x -k "$pkg/dom-centered-20261219-r11.zip" "$pkg/Mac"
  codesign --verify --deep --strict "$pkg/Mac/BreziTwin.app"
  node scripts/unreal/visual-upgrade-qa.mjs --verify-only
)
```

## Príprava návratu z R11 na R10

Pred návratom musí byť dostupná pracovná kópia balíka R11 z predchádzajúceho kroku. Pôvodný výber zostáva v súbore `installation-rollback/current-selection.json` vydania R11. Ak v rovnakom priečinku ešte existuje `Dom.app`, druhú kópiu nerozbaľujte. Inak použite uložený ZIP vydania R10. Obsahuje balík s názvom `BreziTwin.app`, ktorý sa pre návrat musí volať `Dom.app`.

```sh
(
  set -eu
  rollback=output/unreal/dom-centered-20261219-r11/installation-rollback
  zip=output/unreal/dom-facade-20261219-r10/package/dom-facade-20261219-r10.zip
  test -f "$rollback/current-selection.json"
  test ! -e "$rollback/Dom.app"
  test ! -L "$rollback/Dom.app"
  test ! -e "$rollback/BreziTwin.app"
  test ! -L "$rollback/BreziTwin.app"
  echo "ffccb0aa37dd3d494027e20fb64f7aee54420f71359799dced8022ac68988903  $zip" | shasum -a 256 -c -
  ditto -x -k "$zip" "$rollback"
  codesign --verify --deep --strict "$rollback/BreziTwin.app"
  mv "$rollback/BreziTwin.app" "$rollback/Dom.app"
)
```

Tým sa pripraví lokálna záloha. Samotný návrat spúšťa `DOM_VISUAL_OUTPUT=output/unreal/dom-centered-20261219-r11 node scripts/unreal/visual-upgrade-promotion.mjs rollback` pri zatvorenej aplikácii. Obnoví nainštalovaný balík a lokálny výber. Výber editovateľnej scény v Gite zostáva oddelený.

Pre prácu v editore s verziou R10 použite manifest R10 z uvedenej revízie a archív `dom-cbb-20261219-facade-r10-editable.zip`. Tá istá revízia obsahuje aj postup obnovy R9 v súbore `docs/unreal-main-recovery.md`. [Starší archív R9](../output/unreal/dom-west-20261219-r9/package/dom-west-20261219-r9.zip) a predchádzajúce zálohy zostávajú v pôvodných priečinkoch.
