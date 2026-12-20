# Pracovňa 1.04 · C/B/B

## Kút na čítanie a chladenie · R15

V [pracovni v 3D](http://localhost:5173/3d?variant=c&heating=b&living=b&room=1.04) kliknite na kreslo alebo podnožku, prípadne zvoľte **Sadnúť si**. Postava si vyloží nohy na podnožku. Kláves **V** prepína medzi pohľadom z kresla a pohľadom na postavu. Tlačidlom **Vstať** sa vrátite na voľnú plochu pred podnožkou. Skratka na sadnutie a vstávanie je **C**.

V aplikácii [Dom pre macOS](dom-macos-app.md) príďte vedľa podnožky, namierte na ušiak a stlačte **E**. Opätovným stlačením vstanete. Pracovná stolička pri stole je samostatné miesto na sedenie.

Jediné okno je teraz na uličnej fasáde. Pevné zasklenie O4 (FRONT-07) má rozmer **2 000 × 1 600 mm** a parapet vo výške 900 mm. Ovládanie jeho tienenia zostáva v Dome. Východná stena je v celej pracovni plná vrátane úseku Y 5 212–6 212 mm, kde bolo otváravé bočné okno O5.

- **Svetlosivý ušiak** má vysoké operadlo s bočnými krídlami, kosoštvorcové prešitie v bedrovej časti, zaoblené podrúčky a krátke drevené nohy. V návrhu má šírku 880 mm, hĺbku 900 mm a výšku 1 080 mm. Sedák je vo výške 450 mm.
- **Podnožka** v rovnakom poťahu má rozmery 540 × 440 mm a výšku 410 mm. Medzi prednou hranou kresla a podnožkou je približne 200 mm. Obe časti sú pootočené o 12° k ulici. Rozmery sú odhadom podľa referenčnej fotografie. Pri používaní pravého konca tabule sa dá podnožka v miestnosti odsunúť.
- **Chladenie** je v osi bývalého okna Y 5 712 mm. Pre vnútornú jednotku [Daikin Stylish FTXA20CW](https://www.daikin.sk/sk_sk/Produkty/product.table.html/FTXA-CW.html) je v modeli vyhradených 798 × 295 × 189 mm. Spodná hrana je vo výške 2 200 mm, nad krytom zostáva 105 mm. Kreslo je pred pôdorysným priemetom jednotky. Prúd vzduchu treba pri nastavení viesť ponad sedenie a mimo pracovného miesta.
- **Vetranie** treba preveriť aj pri zatvorených dverách. [Bežná klimatizácia vzduch v miestnosti recirkuluje](https://www.daikin.sk/sk_sk/produktove-skupiny/vzduchotechnicke-jednotky/ventilation.html). Po zrušení rekuperácie v R19 treba pre pracovňu s pevným oknom navrhnúť samostatný prívod čerstvého vzduchu aj jeho odvod s ohľadom na akustiku pracovne.
- Pred realizáciou treba overiť denné osvetlenie, tepelnú záťaž, párovanie s vonkajšou jednotkou, servisný prístup, trasu potrubia a odvod kondenzátu. [Katalógový výkon 2 kW](https://www.daikin.sk/sk_sk/Produkty/product.table.html/FTXA-CW---RXA-A8.html) je predbežná voľba. V obývacej zóne zostáva FTXA50CW nad dverami do technickej miestnosti.

Pôdorys, webové 3D aj Dom preberajú kreslo a podnožku z `lib/reading-corner.json`. Klimatizácia vychádza z `lib/office-comfort.json`. Archívne štúdie zachovávajú pôvodný bočný otvor.

## Pracovný stôl · AlzaErgo Table ET1 NewGen

Používateľ 13. 9. 2026 vybral [čierny stôl ET1 NewGen s čiernou laminovanou doskou 140 × 80 cm](https://www.alza.cz/alzaergo-table-et1-newgen-cerny-deska-14080-cm-lamino-cerna-d13366453.htm), kód BUNAEY0806dq.

- Doska má **1 400 × 800 × 18 mm**. Hrúbku 18 mm uvádza [katalóg Alza pri tomto konkrétnom čiernom balíku](https://www.alza.cz/polohovaci-stoly-a-stanice/praha-7-holesovice/18868000-b0.htm).
- Čierna oceľová podnož má dva motory a dva trojsegmentové zdvíhacie stĺpy. Produkt uvádza rozsah nastavenia 620–1 280 mm. Horná plocha je v modeli vo výške 750 mm; model je zobrazený v tejto pevnej polohe.
- Pôdorys dosky: X **23 542–24 342 mm**, Y **3 704–5 104 mm**. Stôl je otočený na západ: šírka 1 400 mm prebieha v osi Y a hĺbka 800 mm v osi X.
- Zachovaná je os monitora a stoličky Y 4 404 mm, poloha pri západnej stene a výška monitora. Oproti pôvodnej šírke 1 800 mm ustúpili oba konce dosky o 200 mm. Od severného konca po začiatok vyhradeného vstupného pásu ostáva 296 mm; nejde o šírku priechodu miestnosťou.
- Rozmery dosky sú presné podľa katalógu. Rozstup a prierezy podnože, motory, pätky a ovládač sú vizuálne odvodené z fotografie; nejde o výrobný model ani vŕtaciu šablónu.

Rozmery výrobku sú v `lib/twin-office-desk.ts`; osadenie v `OFFICE_FITOUT` v `lib/twin-interior.ts`. Babylon, kolízny obrys, generovaný 2D plán a detail produktu používajú tieto údaje. Historické snímky a základný historický stôl 1 800 × 800 mm zostávajú zachované.

## Lokálne overenie 13. 9. 2026

- 18/18 testov pre stôl, aktuálnu pracovňu a aktívny interiér prešlo (`office-desk`, `office-acoustic-geometry`, `twin-interior-c`). Kontrolujú aj obrys, otváranie dverí, priechod a zhodu generovanej 2D dosky s Babylon geometriou.
- Cielený ESLint, `git diff --check` a produkčné zostavenie prešli. Širší existujúci `babylon-interior.test.ts` naďalej padá na očakávaní pántu `DOOR-102-109` (`-1` oproti aktuálnemu `1`); nejde o zmenu stola.
- V živom WebGL2 náhľade C/B/B má nová doska šírku 1 400 mm, hĺbku 800 mm, hrúbku 18 mm a hornú plochu 750 mm nad podlahou (odchýlka plávajúcej čiarky menšia než 0,00001 mm). Starý importovaný kancelársky stôl sa nevykresľuje.
- [Pôdorys s kótami](../output/playwright/office-desk-2d-top.png), [detail v 3D](../output/playwright/office-desk-3d-detail.png), [produktová referencia](../output/playwright/office-desk-product-reference.png).
- Overené lokálne; bez commitu a publikovania. Čistý náhľad používa port 5173 a samostatnú cache; existujúci server na porte 3000 mal pri 3D zastarané závislosti. Konzola nového náhľadu obsahuje iba existujúce 404 pre `favicon.ico`.
