# Obnova hlavnej scény Unreal

Hlavnú scénu **C/B/B** určuje [unreal/current-release.json](../unreal/current-release.json). Obsahuje identifikátor vydania, SHA-256 uloženej mapy a názov aj kontrolné súčty editovateľného archívu. Vydanie **dom-kitchen-20261219-r12** dopĺňa odťah digestora cez východnú fasádu a vnútornú klimatizačnú jednotku pre obývaciu zónu.

Potrubie digestora **Miele DA 2698** má priemer 150 mm. Z kuchyne prechádza cez stenu do technickej miestnosti. Pod stropom sa stáča na východ a pokračuje ponad vnútorné dvere k fasáde. Výustka je nad vonkajšími jednotkami klimatizácie na osi Y 10 450 mm vo výške 2 377 mm.

Vnútorná jednotka **Daikin Stylish FTXA50CW** je na kuchynskej strane steny nad dverami do technickej miestnosti. Spodná hrana je vo výške 2 620 mm. Rozmery a polohu v modeli určuje [spoločný súbor pre web a Unreal](../lib/kitchen-air.json).

Vybavenie technickej miestnosti zostáva na miestach z R11. Na priečke s WC visí bojler Dražice OKH 125 NTR/DV medzi akumulačnou nádržou a rekuperáciou DEFRO Air DRX 300 V. Medzi pôdorysnými obálkami ostáva na každej strane bojlera **210 mm**. Na strane elektroniky rekuperácie tak do [odporúčaného servisného priestoru 400 mm](active-design.md) chýba **190 mm**. Pred montážou treba vyriešiť prístup k riadiacemu modulu.

V predvolenom rozložení **V rade** zostáva kotol pri východnej fasáde a zásobník peliet medzi kotlom a akumulačnou nádržou. Pod rekuperáciou stojí regál široký 600 mm. Kláves **K** prepína na rozloženie **Pôvodné** s pôvodnou polohou nádrže, roletovou skriňou a regálom širokým 450 mm. V oboch rozloženiach zostávajú bočné dvere EAST-03 aj vonkajšie klimatizácie na miestach z R10.

Git obsahuje výber vydania, kontrolné súčty, nástroj na obnovu a autorské skripty. Na presnú obnovu po čistom klone potrebujete aj **lokálny ZIP s editovateľným projektom**. Editor z neho dostane uloženú mapu, meshe, materiály, textúry, údaje chôdze a kamier, zdrojový kód C++, konfiguráciu aj podklady pre zostavenie. Súčasťou scény je aj licencovaný model duba English Oak. Archív je uložený lokálne podľa rozhodnutia vlastníka projektu.

## Obnovenie z čistého klonu

Z koreňa repozitára použite Python 3.9 alebo novší. Predvolený príkaz hľadá archív v `output/unreal/source-backups/dom-cbb-20261219-kitchen-r12-editable.zip` a obnoví ho do nového adresára `output/unreal/restored-main/Project/BreziTwin`.

```sh
python3 scripts/unreal/editable-source.py restore
```

Pri obnove z iného disku alebo do iného umiestnenia zadajte obe cesty podľa potreby.

```sh
python3 scripts/unreal/editable-source.py restore \
  --archive "/Volumes/Zaloha/dom-cbb-20261219-kitchen-r12-editable.zip" \
  --destination "$PWD/output/unreal/obnova/BreziTwin"
```

Editovateľný archív R12 má 2 186 538 666 bajtov a SHA-256 `a732becdbde713e2168898cc462a8551d401e8a0fc3533175228ed3aed93a3c4`. Nástroj skontroluje dĺžku a SHA-256 archívu, identitu vydania aj SHA-256 každého zo **6 192 súborov**. Projekt sprístupní až po úspešnej kontrole všetkých súborov. Vytlačí cestu k `BreziTwin.uproject`.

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

Pri [opätovnom otvorení mapy R12](../output/unreal/dom-kitchen-20261219-r12/visual-import-report.json) v editore UE **5.8.2, build 56702186** sa kontroluje 6 870 objektov. Scéna má 47 pohľadov. K pôvodným 44 pribudli tri pohľady na nové vybavenie.

| Pohľad v Dome | Identifikátor | Skúška | Skratka na pôvodnom Macu |
| --- | --- | --- | --- |
| Klimatizácia nad dverami | `kitchen-air` | `kitchenAir` | [Otvorit-klimu.command](../output/unreal/dom-kitchen-20261219-r12/Otvorit-klimu.command) |
| Odťah v technickej miestnosti | `hood-duct` | `hoodDuct` | [Otvorit-odtah.command](../output/unreal/dom-kitchen-20261219-r12/Otvorit-odtah.command) |
| Vyústenie digestora na fasáde | `hood-outlet` | `hoodOutlet` | [Otvorit-vyustku.command](../output/unreal/dom-kitchen-20261219-r12/Otvorit-vyustku.command) |

Na overenie presnej obnovy použite kontrolný súčet pred prvým uložením mapy.

```sh
sha=$(python3 -c 'import json; print(json.load(open("unreal/current-release.json"))["sourceMapSha256"])')
echo "$sha  output/unreal/restored-main/Project/BreziTwin/Content/Brezi/Maps/Brezi.umap" | shasum -a 256 -c -
```

## Zdrojové podklady a opätovné zabalenie

Na otvorenie uloženej scény stačí archív. [Importér R12](../scripts/unreal/dom-kitchen-import.py) vychádza z kópie vydania R11. Skrýva pôvodnú recirkulačnú mriežku a jej deväť lamiel. Do priečinka `/Game/Brezi/VisualUpgrade/Dom2/Kitchen` pridáva šesť modelov klimatizácie a odťahu rozdelených podľa materiálu a súbor s nastaveniami importu. Z existujúcich súborov v `Content` sa mení mapa a zoznam pohľadov `Data/viewpoints.json`.

[Kontrola scény](../scripts/unreal/dom-kitchen-validation.mjs) po opätovnom otvorení mapy preveruje nové modely, zachovanie pôvodných objektov, pohľadov a údajov pre pohyb aj ovládanie. R12 používa zostavenie Shipping z R11 bez zmeny zdrojových súborov C++.

Pri reprodukcii zo zdrojov potrebujete pôvodný Mac s nainštalovaným Domom R11, jeho lokálnym výberom a projektom. Použite nové výstupné umiestnenie. Skripty, zdrojové súbory C++ a rozmery vybavenia [kuchyne](../lib/kitchen-air.json) aj [technickej miestnosti](../lib/technical-equipment.json) musia zodpovedať R12. Pri vytváraní kópie musí `unreal/current-release.json` ešte označovať R11. Zostavenie kontroluje zhodu tohto manifestu s východiskovou inštaláciou. V revízii `9298f96014cc6720fae432169c4152aba66603bd` je manifest R11, vtedajší súbor rozmerov aj všetkých 23 autorských vstupov s [kontrolnými súčtami importu R11](../output/unreal/dom-centered-20261219-r11/visual-import-report.json).

```sh
export DOM_VISUAL_OUTPUT=output/unreal/dom-kitchen-reproduction
node scripts/unreal/visual-upgrade.mjs prepare
node scripts/unreal/visual-upgrade.mjs audit --script scripts/unreal/dom-kitchen-import.py
node scripts/unreal/visual-upgrade.mjs import --script scripts/unreal/dom-kitchen-import.py
node scripts/unreal/visual-upgrade.mjs package
node scripts/unreal/dom-boiler-qa.mjs kitchenAir hoodDuct hoodOutlet service air cabinet originalService shelf walkDefault walk controls entry originalEntry facade climate row heatingWall
```

Skúška `walkDefault` prechádza cez otvor v oboch smeroch v rozložení **V rade**. Skúška `walk` cestou prepne na **Pôvodné** a pri návrate overí obnovenie predvolenej voľby.

Tento postup vytvorí a preverí samostatný balík. Nainštalovaný Dom zostane nezmenený. Presnú zhodu bajtov pôvodnej mapy a balíka zaručujú iba overené archívy vydania.

Snímky ľanu s licenciou CC0 doplní `python3 scripts/unreal/fetch-photoreal-interior.py` z adries a kontrolných súčtov v [manifeste ľanu](../scripts/unreal/photoreal-interior-inputs.json). Autorské a licenčné podklady exteriéru opisuje [dokumentácia exteriéru](unreal-final-exterior.md).

Novú kópiu rovnakého archívu možno vytvoriť z overeného lokálneho adresára vydania. Cieľový súbor musí mať voľný názov.

```sh
python3 scripts/unreal/editable-source.py pack \
  output/unreal/dom-kitchen-20261219-r12 \
  output/unreal/source-backups/overena-kopia.zip
```

Príkaz overí obsah oproti údajom o skutočnom zostavení a vypíše SHA-256 archívu i zoznamu súborov. Kontrolné súčty vybraného vydania uchováva [Git manifest](../unreal/current-release.json).

## Obnova podpísaného balíka na pôvodnom Macu

Zbalený inštalačný balík a editovateľný projekt majú odlišný účel. ZIP v `package` uchováva presnú kópiu vydanej aplikácie. ZIP v `source-backups` slúži na prácu v editore. Pri bežnom spustení cez `npm run unreal:open` stačí nainštalovaný Dom a jeho overovacie súbory.

Pracovnú kópiu balíka R12 po čistení obnovte z lokálneho ZIP a [záznamu o overení](../output/unreal/final-20261219-r12-audit/final-package.json). ZIP má 2 310 310 157 bajtov. [Záznam o zostavení](../output/unreal/dom-kitchen-20261219-r12/visual-package.json) má SHA-256 `4a4515b34ea657d71349c905e3c87ba969bfa20341e32e778ef211c5a862aa39`.

Ak `package/Mac/BreziTwin.app` ešte existuje, postačí overenie cez `--verify-only`. Nasledujúce príkazy nemenia inštaláciu v `/Applications`.

```sh
(
  set -eu
  export DOM_VISUAL_OUTPUT=output/unreal/dom-kitchen-20261219-r12
  pkg="$DOM_VISUAL_OUTPUT/package"
  test ! -e "$pkg/Mac/BreziTwin.app"
  test ! -L "$pkg/Mac/BreziTwin.app"
  echo "2d394c91a518cac27931863c28da4d27a43c7d29bc5b2dc91583415818cde309  $pkg/dom-kitchen-20261219-r12.zip" | shasum -a 256 -c -
  ditto -x -k "$pkg/dom-kitchen-20261219-r12.zip" "$pkg/Mac"
  codesign --verify --deep --strict "$pkg/Mac/BreziTwin.app"
  node scripts/unreal/visual-upgrade-qa.mjs --verify-only
)
```

## Príprava návratu z R12 na R11

Pred návratom musí byť dostupná pracovná kópia balíka R12 z predchádzajúceho kroku. Pôvodný výber zostáva v súbore `installation-rollback/current-selection.json` vydania R12. Ak v rovnakom priečinku ešte existuje `Dom.app`, druhú kópiu nerozbaľujte. Inak použite uložený ZIP vydania R11. Obsahuje balík s názvom `BreziTwin.app`, ktorý sa pre návrat musí volať `Dom.app`.

```sh
(
  set -eu
  rollback=output/unreal/dom-kitchen-20261219-r12/installation-rollback
  zip=output/unreal/dom-centered-20261219-r11/package/dom-centered-20261219-r11.zip
  test -f "$rollback/current-selection.json"
  test ! -e "$rollback/Dom.app"
  test ! -L "$rollback/Dom.app"
  test ! -e "$rollback/BreziTwin.app"
  test ! -L "$rollback/BreziTwin.app"
  echo "c2bbb1c2004b87f29f5ac0743243430f643b963a7a15a7df591c22fe91db9b2f  $zip" | shasum -a 256 -c -
  ditto -x -k "$zip" "$rollback"
  codesign --verify --deep --strict "$rollback/BreziTwin.app"
  mv "$rollback/BreziTwin.app" "$rollback/Dom.app"
)
```

Tým sa pripraví lokálna záloha. Samotný návrat spúšťa `DOM_VISUAL_OUTPUT=output/unreal/dom-kitchen-20261219-r12 node scripts/unreal/visual-upgrade-promotion.mjs rollback` pri zatvorenej aplikácii. Obnoví nainštalovaný balík a lokálny výber. Výber editovateľnej scény v Gite zostáva oddelený.

Pre prácu v editore s verziou R11 použite manifest R11 z uvedenej revízie a archív `dom-cbb-20261219-centered-r11-editable.zip`. Tá istá revízia obsahuje aj postup obnovy R10 v súbore `docs/unreal-main-recovery.md`. [Starší archív R10](../output/unreal/dom-facade-20261219-r10/package/dom-facade-20261219-r10.zip) a predchádzajúce zálohy zostávajú v pôvodných priečinkoch.
