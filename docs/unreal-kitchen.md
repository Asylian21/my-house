# Kuchyňa v Unreal — otvorené dvere, revízia R2 z 22. 9. 2026

Aktuálny lokálny balík `output/unreal/kitchen-archviz-20260922-r2` prenáša
rovnakú kuchyňu C/B/B ako web. Horný rad má päť dubových čiel a končí
nad hlavnou linkou: X 22 791–26 001 mm, výška 2 258–2 700 mm. Premostenie
nad technickými dverami a vysoká koncová skriňa nad bočnou doskou boli
odstránené. Pri dverách a okne zostáva voľná stena; plávajúca polica nie
je súčasťou návrhu. Bočná nízka linka má pôvodnú kamennú zástenu.

Viditeľný čierny digestor s oceľovým obvodom a filtrami zostáva pod
hornou nikou vo výške 1 520–1 600 mm. Fotografický dub zachováva metrický
UV priebeh a mierku 1/1,83 bez otočenia o 90°. Archviz vrstva dopĺňa
drsnosť, normály a vnútorné svetlá. Rozmery a vzduchovú trasu opisuje
[detail kuchyne](kitchen-island.md).

## Spustenie a dôkazy

Bežný výber `output/unreal/model-refresh-current.json` ukazuje na R2.
Kuchyňa sa otvorí príkazom:

```sh
npm run unreal:open -- interior
```

- [Čelný pohľad 4K](../output/playwright/kitchen-open-doorway-unreal-4k.png)
  zobrazuje aktuálny balík cez skutočný natívny Metal renderer.
- [Vizuálny review](../output/unreal/kitchen-archviz-20260922-r2/kitchen-visual-review.json)
  viaže manifest, balík, import, materiály, snímku a dodatočnú kontrolu Editor súborov.
- [Natívny capture report](../output/unreal/kitchen-archviz-20260922-r2/qa/kitchen-native-4k-14840a6e-bbbe-41ad-8c44-c8c8b4e69161/qa.json)
  potvrdzuje rozlíšenie 3 840 × 2 160, renderovanie 100 %, TSR históriu 200 %,
  aktuálny zdrojový svet a nezmenený obsah balíka pred aj po zachytení.
- [Spustenie cez bežný príkaz](../output/unreal/kitchen-archviz-20260922-r2/kitchen-handoff.json)
  zaznamenáva aktuálny výber a proces aplikácie.

SHA-256 manifestu je
`60e22aec5eca9ef6d7981d3338743f83574c44661a4200c083015fd0357e88ef`;
reportu balíka
`51050d9aac0536cd4acb369c7ac01476ab04d8446b78d6c3d9bd63e441481b86`.

Import, uloženie a opätovné načítanie overili 2 023 objektov a materiálových
väzieb s maximálnou odchýlkou bounds 0,0098 mm. Nový Metal cook, podpis
aj kontrola obsahu balíka prešli. Pred povýšením boli opätovne prepočítané
hash hodnoty všetkých 60 zdrojových súborov a 2 615 vstupov balíka.

C++ sa pri R2 nemenil: Editor a Game používajú overené zhodné binárne
súbory z R1, bez novej kompilácie. Report rozlišuje nula nových kompilačných
krokov od 37 krokov pôvodného Game buildu. [Dodatočný záznam](../output/unreal/kitchen-archviz-20260922-r2/editor-reuse-equivalence.json)
overuje zhodu Editor knižnice, modulov a receipt súboru v čase po importe
a cooku; ide o následnú kontrolu, nie o dodatočne vytvorené predimportné hash väzby.

Snímka slúži na vizuálne posúdenie, nie ako prísľub interaktívneho výkonu
v 4K. Táto revízia neopakovala celú prehliadku domu ani manuálne WASD
ovládanie. Existujúca postava a herné ovládanie používajú nezmenené zdroje.

Predchádzajúce balíky `kitchen-archviz-20260922` (R1 so súvislým horným
rámom) a `archviz-game-20260922` zostávajú zachované. Predošlý aktuálny
výber je uložený v R2 ako `previous-current-selection.json`.

## Dosadenie linky na stenu · 18. 10. 2026

Revízia `kitchen-wall-fit-20261018-r1` odstraňuje skutočnú 97 mm medzeru
medzi zadnou kuchynskou zostavou a stenou WC / technickej miestnosti.
Zadná linka, spotrebiče, horné skrinky a pracovné svetlo sa posúvajú
k stene; pravé rameno sa predlžuje k rovnakému lícu. Ostrovček zostáva
na svojom mieste. Pracovná ulička medzi doskami má 1 247 mm a bočný
priechod 900 mm, rovnako ako vo webovom modeli.

Základom je aktuálna aplikácia `avatar-height-20261017-r7`. Cielená oprava
mení transformácie 97 zdrojových komponentov, 22 fotorealistických kópií,
13 zaoblených detailov a jednej kolíznej obálky. Obnovujú sa aj dáta chôdze,
kolízií, svetiel a dverí. Pôvodné siete, materiály, textúry a herný kód
zostávajú bitovo zhodné s týmto základom.

Uloženie a nové načítanie natívnej mapy, Metal cook, podpis a samostatné
zábery kuchyne, ulice a terasy prešli. Dôkazy sú v
`output/unreal/kitchen-wall-fit-20261018-r1/`, najmä
`kitchen-wall-fit-plan.json`, `kitchen-wall-fit-native-report.json`
a `visual-authoring-validation.json`; natívne snímky sú v `qa/`.
Postup je v `scripts/unreal/kitchen-wall-fit.mjs` a jeho regresné testy
v `tests/unreal-kitchen-wall-fit.test.mjs`.

## Spoj parapetu pri kuchynskom okne EAST-04 · 18. 10. 2026

Vnútorný parapet `DOM_00405` a pracovná doska pravého ramena `DOM_00770`
mali spoločnú hornú plochu vo výške 900 mm. Ich presah 71 × 1 080 mm
spôsoboval súboj hĺbky pri vykresľovaní. Predná hrana parapetu teraz končí
2 mm za zadnou hranou pracovnej dosky. Otvor, výška parapetu, rám aj
celá pracovná doska zostávajú na mieste; ostatných osem parapetov sa nemení.

Web vytvára tento spoj priamo cez `interiorSillFrontMm` v
`lib/babylon-openings.ts`. Natívna revízia používa jednu orezanú vizuálnu
kópiu v `/Game/Brezi/VisualUpgrade/WindowSill`; pôvodný zdrojový parapet
je skrytý. Pôvodné siete, materiály, navigácia a dáta chôdze zostávajú
zachované. Import a nové načítanie mapy overili práve jednu viditeľnú
reprezentáciu parapetu a presný rozmer spoja. Zmenili sa iba mapa a
jeden nový vizuálny asset.

Podklady sú v `output/unreal/display-sill-repair-20261018-r1/`:
`kitchen-sill-repair-plan.json`, `visual-import-report.json` a
`visual-authoring-validation.json`. Postup spravujú
`scripts/unreal/kitchen-sill-repair.mjs` a
`scripts/unreal/kitchen-sill-repair-import.py`; vonkajšie diagnostické
pozície pre dva pohľady pripravuje `scripts/unreal/kitchen-sill-fixture.mjs`.
Tento zápis potvrdzuje zdrojovú geometriu a natívny import; samotné
zostavenie balíka, inštalácia a vizuálna kontrola pohybu kamery majú
samostatné dôkazy.
