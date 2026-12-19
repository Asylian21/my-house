# Obnova hlavnej scény Unreal

Hlavnú scénu **C/B/B** určuje [unreal/current-release.json](../unreal/current-release.json). Obsahuje identifikátor vydania, SHA-256 uloženej mapy a názov aj kontrolné súčty editovateľného archívu. Vydanie **dom-office-20261219-r13** mení pracovňu **1.04**. V mieste bočného okna EAST-01 je plná stena. Čelné okno FRONT-07 zostáva bez zmeny.

Na vnútornej strane východnej steny visí **Daikin Stylish FTXA20CW** so spodnou hranou vo výške 2 200 mm. Pod jednotkou stojí čalúnené kreslo široké 860 mm so sedadlom vo výške 430 mm. [Rozmery a polohu v pracovni](../lib/office-comfort.json) používajú web aj Unreal.

Kuchyňa a obývacia zóna si zachovávajú [vybavenie z R12](../lib/kitchen-air.json). Odťah digestora Miele DA 2698 prechádza cez technickú miestnosť a ústi na východnej fasáde nad klimatizáciami. Na kuchynskej strane nad vnútornými dverami ostáva Daikin Stylish FTXA50CW.

Vybavenie technickej miestnosti zostáva na miestach z R11. Na priečke s WC visí bojler Dražice OKH 125 NTR/DV medzi akumulačnou nádržou a rekuperáciou DEFRO Air DRX 300 V. Medzi pôdorysnými obálkami ostáva na každej strane bojlera **210 mm**. Na strane elektroniky rekuperácie tak do [odporúčaného servisného priestoru 400 mm](active-design.md) chýba **190 mm**. Pred montážou treba vyriešiť prístup k riadiacemu modulu.

V predvolenom rozložení **V rade** zostáva kotol pri východnej fasáde a zásobník peliet medzi kotlom a akumulačnou nádržou. Pod rekuperáciou stojí regál široký 600 mm. Kláves **K** prepína na rozloženie **Pôvodné** s pôvodnou polohou nádrže, roletovou skriňou a regálom širokým 450 mm. V oboch rozloženiach zostávajú bočné dvere EAST-03 aj vonkajšie klimatizácie na miestach z R10.

Git obsahuje výber vydania, kontrolné súčty, nástroj na obnovu a autorské skripty. Na presnú obnovu po čistom klone potrebujete aj **lokálny ZIP s editovateľným projektom**. Editor z neho dostane uloženú mapu, meshe, materiály, textúry, údaje chôdze a kamier, zdrojový kód C++, konfiguráciu aj podklady pre zostavenie. Súčasťou scény je aj licencovaný model duba English Oak. Archív je uložený lokálne podľa rozhodnutia vlastníka projektu.

## Obnovenie z čistého klonu

Z koreňa repozitára použite Python 3.9 alebo novší. Predvolený príkaz hľadá archív v `output/unreal/source-backups/dom-cbb-20261219-office-r13-editable.zip` a obnoví ho do nového adresára `output/unreal/restored-main/Project/BreziTwin`.

```sh
python3 scripts/unreal/editable-source.py restore
```

Pri obnove z iného disku alebo do iného umiestnenia zadajte obe cesty podľa potreby.

```sh
python3 scripts/unreal/editable-source.py restore \
  --archive "/Volumes/Zaloha/dom-cbb-20261219-office-r13-editable.zip" \
  --destination "$PWD/output/unreal/obnova/BreziTwin"
```

Editovateľný archív R13 má 2 187 061 050 bajtov a SHA-256 `c22d86a6b67e0ae5f749857a085af7a463a59512328756943632b90d2f1872b8`. Nástroj skontroluje dĺžku a SHA-256 archívu, identitu vydania aj SHA-256 každého zo **6 200 súborov**. Projekt sprístupní až po úspešnej kontrole všetkých súborov. Vytlačí cestu k `BreziTwin.uproject`.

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

Pri [opätovnom otvorení mapy R13](../output/unreal/dom-office-20261219-r13/visual-import-report.json) v editore UE **5.8.2, build 56702186** sa kontroluje 6 826 objektov. Scéna má 49 pohľadov. K pôvodným 47 pribudli dva pohľady na pracovňu.

| Pohľad v Dome | Identifikátor | Skúška | Skratka na pôvodnom Macu |
| --- | --- | --- | --- |
| Kreslo a klimatizácia v pracovni | `office-comfort` | `officeComfort` | [Otvorit-pracovnu.command](../output/unreal/dom-office-20261219-r13/Otvorit-pracovnu.command) |
| Bočná fasáda pracovne | `office-east` | `officeEast` | [Otvorit-pracovnu-zvonka.command](../output/unreal/dom-office-20261219-r13/Otvorit-pracovnu-zvonka.command) |
| Klimatizácia nad dverami | `kitchen-air` | `kitchenAir` | [Otvorit-klimu.command](../output/unreal/dom-office-20261219-r13/Otvorit-klimu.command) |
| Odťah v technickej miestnosti | `hood-duct` | `hoodDuct` | [Otvorit-odtah.command](../output/unreal/dom-office-20261219-r13/Otvorit-odtah.command) |
| Vyústenie digestora na fasáde | `hood-outlet` | `hoodOutlet` | [Otvorit-vyustku.command](../output/unreal/dom-office-20261219-r13/Otvorit-vyustku.command) |

Na overenie presnej obnovy použite kontrolný súčet pred prvým uložením mapy.

```sh
sha=$(python3 -c 'import json; print(json.load(open("unreal/current-release.json"))["sourceMapSha256"])')
echo "$sha  output/unreal/restored-main/Project/BreziTwin/Content/Brezi/Maps/Brezi.umap" | shasum -a 256 -c -
```

## Zdrojové podklady a opätovné zabalenie

Na otvorenie uloženej scény stačí archív. [Importér R13](../scripts/unreal/dom-office-import.py) vychádza z kópie vydania R12. Zostavu bočného okna EAST-01 vrátane parapetov, tienenia, závesov a odrazu tvorilo 52 objektov. Importér ich odstráni a štyri časti steny predĺži až po nadpražie. V priečinku `/Game/Brezi/VisualUpgrade/Dom2/Office` pribudnú tri časti klimatizačnej jednotky, štyri časti kresla a súbor s nastaveniami importu. Kreslo má v mape aj vlastnú kolíznu obálku.

Z existujúcich súborov v `Content` sa mení mapa a tri súbory v priečinku `Data`. V `dom-fittings.json` ubudnú tri ovládacie prvky bočného okna. V `walking.json` sa upravia prekážky pre chôdzu pri plnej stene. V `viewpoints.json` pribudnú dva pohľady. [Kontrola scény](../scripts/unreal/dom-office-validation.mjs) po opätovnom otvorení mapy overí tieto zmeny aj zachovanie všetkých ostatných objektov vrátane 41 prvkov čelného okna FRONT-07. R13 používa zostavenie Shipping z R12 bez zmeny zdrojových súborov C++.

Pri reprodukcii zo zdrojov potrebujete pôvodný Mac s nainštalovaným Domom R12, jeho lokálnym výberom a projektom. Použite nové výstupné umiestnenie. Skripty, zdrojové súbory C++ a rozmery vybavenia [pracovne](../lib/office-comfort.json), [kuchyne](../lib/kitchen-air.json) aj [technickej miestnosti](../lib/technical-equipment.json) musia zodpovedať R13. Pri vytváraní kópie musí `unreal/current-release.json` ešte označovať R12. Zostavenie kontroluje zhodu tohto manifestu s východiskovou inštaláciou. V revízii `8388e3abae1f5a53112ab7d84bcc0e833d0374b9` je manifest R12, vtedajšie súbory rozmerov aj všetkých 24 autorských vstupov s [kontrolnými súčtami importu R12](../output/unreal/dom-kitchen-20261219-r12/visual-import-report.json).

```sh
export DOM_VISUAL_OUTPUT=output/unreal/dom-office-reproduction
node scripts/unreal/visual-upgrade.mjs prepare
node scripts/unreal/visual-upgrade.mjs audit --script scripts/unreal/dom-office-import.py
node scripts/unreal/visual-upgrade.mjs import --script scripts/unreal/dom-office-import.py
node scripts/unreal/visual-upgrade.mjs package
node scripts/unreal/dom-boiler-qa.mjs officeComfort officeEast kitchenAir hoodDuct hoodOutlet service air cabinet originalService shelf walkDefault walk controls entry originalEntry facade climate row heatingWall
```

Skúška `walkDefault` prechádza cez technickú miestnosť a bočné dvere EAST-03 v oboch smeroch v rozložení **V rade**. Skúška `walk` cestou prepne na **Pôvodné** a pri návrate overí obnovenie predvolenej voľby.

Zostavenie z uvedených zdrojov vytvorí a preverí samostatný balík. Nainštalovaný Dom zostane nezmenený. Presnú zhodu bajtov pôvodnej mapy a balíka zaručujú iba overené archívy vydania.

Na pôvodnom Macu je k dispozícii aj [samostatná skúška vstupu do pracovne](../output/unreal/final-20261219-r13-audit/office-walk.mjs). Pracuje s vydaním R13 v jeho pôvodnom priečinku. Z koreňa repozitára použite `DOM_VISUAL_OUTPUT=output/unreal/dom-office-20261219-r13 node output/unreal/final-20261219-r13-audit/office-walk.mjs --plan` na zobrazenie trasy bez spustenia hry. Ak je v počítači nainštalované R13, parameter `--installed` namiesto `--plan` spustí samostatnú skúšku. Trasa vedie zo zádveria cez dvere DOOR-102-104 do pracovne a späť. Overuje zastavenie pred zatvoreným krídlom, otvorenie, zatvorenie a opätovné otvorenie cez vstupy Unreal Engine.

Snímky ľanu s licenciou CC0 doplní `python3 scripts/unreal/fetch-photoreal-interior.py` z adries a kontrolných súčtov v [manifeste ľanu](../scripts/unreal/photoreal-interior-inputs.json). Autorské a licenčné podklady exteriéru opisuje [dokumentácia exteriéru](unreal-final-exterior.md).

Novú kópiu rovnakého archívu možno vytvoriť z overeného lokálneho adresára vydania. Cieľový súbor musí mať voľný názov.

```sh
python3 scripts/unreal/editable-source.py pack \
  output/unreal/dom-office-20261219-r13 \
  output/unreal/source-backups/overena-kopia.zip
```

Príkaz overí obsah oproti údajom o skutočnom zostavení a vypíše SHA-256 archívu i zoznamu súborov. Kontrolné súčty vybraného vydania uchováva [Git manifest](../unreal/current-release.json).

## Obnova podpísaného balíka na pôvodnom Macu

Zbalený inštalačný balík a editovateľný projekt majú odlišný účel. ZIP v `package` uchováva presnú kópiu vydanej aplikácie. ZIP v `source-backups` slúži na prácu v editore. Pri bežnom spustení cez `npm run unreal:open` stačí nainštalovaný Dom a jeho overovacie súbory.

Pracovnú kópiu balíka R13 po čistení obnovte z lokálneho ZIP a [záznamu o overení](../output/unreal/final-20261219-r13-audit/final-package.json). ZIP má 2 311 247 704 bajtov. [Záznam o zostavení](../output/unreal/dom-office-20261219-r13/visual-package.json) má SHA-256 `65b8fc988b33f6791ca54b023bd9b5b7e97a0347e7bfd81590ee38ae61587799`.

Ak `package/Mac/BreziTwin.app` ešte existuje, postačí overenie cez `--verify-only`. Nasledujúce príkazy nemenia inštaláciu v `/Applications`.

```sh
(
  set -eu
  export DOM_VISUAL_OUTPUT=output/unreal/dom-office-20261219-r13
  pkg="$DOM_VISUAL_OUTPUT/package"
  test ! -e "$pkg/Mac/BreziTwin.app"
  test ! -L "$pkg/Mac/BreziTwin.app"
  echo "86c47e406bb77fd0c17099ce3faebc1de31fa1918d30ab8e258f336eea3f6450  $pkg/dom-office-20261219-r13.zip" | shasum -a 256 -c -
  ditto -x -k "$pkg/dom-office-20261219-r13.zip" "$pkg/Mac"
  codesign --verify --deep --strict "$pkg/Mac/BreziTwin.app"
  node scripts/unreal/visual-upgrade-qa.mjs --verify-only
)
```

## Príprava návratu z R13 na R12

Pred návratom musí byť dostupná pracovná kópia balíka R13 z predchádzajúceho kroku. Pôvodný výber zostáva v súbore `installation-rollback/current-selection.json` vydania R13. Ak v rovnakom priečinku ešte existuje `Dom.app`, druhú kópiu nerozbaľujte. Inak použite uložený ZIP vydania R12. Obsahuje balík s názvom `BreziTwin.app`, ktorý sa pre návrat musí volať `Dom.app`.

```sh
(
  set -eu
  rollback=output/unreal/dom-office-20261219-r13/installation-rollback
  zip=output/unreal/dom-kitchen-20261219-r12/package/dom-kitchen-20261219-r12.zip
  test -f "$rollback/current-selection.json"
  test ! -e "$rollback/Dom.app"
  test ! -L "$rollback/Dom.app"
  test ! -e "$rollback/BreziTwin.app"
  test ! -L "$rollback/BreziTwin.app"
  echo "2d394c91a518cac27931863c28da4d27a43c7d29bc5b2dc91583415818cde309  $zip" | shasum -a 256 -c -
  ditto -x -k "$zip" "$rollback"
  codesign --verify --deep --strict "$rollback/BreziTwin.app"
  mv "$rollback/BreziTwin.app" "$rollback/Dom.app"
)
```

Tým sa pripraví lokálna záloha. Samotný návrat spúšťa `DOM_VISUAL_OUTPUT=output/unreal/dom-office-20261219-r13 node scripts/unreal/visual-upgrade-promotion.mjs rollback` pri zatvorenej aplikácii. Obnoví nainštalovaný balík a lokálny výber. Výber editovateľnej scény v Gite zostáva oddelený.

Pre prácu v editore s verziou R12 použite manifest R12 z uvedenej revízie a archív `dom-cbb-20261219-kitchen-r12-editable.zip`. Tá istá revízia obsahuje aj postup obnovy R11 v súbore `docs/unreal-main-recovery.md`. [Starší archív R11](../output/unreal/dom-centered-20261219-r11/package/dom-centered-20261219-r11.zip) a predchádzajúce zálohy zostávajú v pôvodných priečinkoch.
