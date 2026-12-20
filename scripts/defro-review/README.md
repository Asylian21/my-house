# TM-01 · Technická miestnosť 1.07

[Archívna štúdia](/archiv/podorys/technicka/defro) preberá celý pôdorys C/B/B. Len v jej vlastnej vrstve sa mení technika v 1.07 a komín K2. Pôvodný pôdorys sa dá zobraziť pri rovnakom priblížení. Spoločná geometria, hlavný výber aj 3D zostávajú pôvodné.

## Podklady na posúdenie

* [Výkres A3](../../public/studie/technicka-107/DEFRO-TM-01.pdf) obsahuje pôdorys, nádrž DEFRO DBO-S 800 l, kotol Firewood Duo Plus NZ 15 kW, komín, dvere a Dražice OKH 125 NTR/DV. Na liste 06 je formulár. Pri tlači na A3 bez prispôsobenia sa dá overiť kontrolná čiara 50 mm.
* [DXF](../../public/studie/technicka-107/DEFRO-TM-01.dxf) obsahuje 2D geometriu v modelovom priestore 1 : 1 v mm. Počiatok je na priesečníku hotových líc pri WC a sprche. X smeruje na dvor, Y ku kuchyni a Z sa meria od podlahy. Predbežné hrdlá a miesta na preverenie sú na samostatných vrstvách.
* [Text e-mailu](../../public/studie/technicka-107/sprievodny-email.txt) je pripravený na priloženie PDF a DXF.

Rozmery sú z modelu a citovaných listov výrobcov. Poloha techniky podľa náčrtu je návrh. V českom výkrese nádrže sú kóty A až K, v poľskom návode A až L. Prevod je na liste 02. Predpokladaný presah 180 mm používa iba štúdia. Dĺžku pripojenia K2, odstupy, dopravu, potrebný výkon aj zapojenie musí posúdiť odborne spôsobilý dodávateľ. Súbory slúžia na pripomienkovanie pred objednávkou.

## Obnovenie príloh

[Geometria a zdroje](../../lib/archive/defro-review.ts) sa načítavajú cez Node a tsx z projektových závislostí. Generátory používajú Python 3.12, reportlab 4.4.10 a ezdxf 1.4.3. Pre PDF sa používajú písma Arial a Arial Bold zo systému macOS. Premennou `DEFRO_FONT_DIR` možno zadať adresár so súbormi LiberationSans-Regular.ttf a LiberationSans-Bold.ttf.

```sh
python3 scripts/defro-review/draw.py
python3 scripts/defro-review/cad.py
npm run test:unit -- tests/defro-review.test.ts
```

SVG listy, formulár v PDF a súbor DXF sú uložené v `public/studie/technicka-107`. Zostavenie webu používa hotové prílohy. Pri novej revízii treba skontrolovať aj slovné poznámky, polohy kót, orientáciu dverí, hodnoty v tabuľkách, všetkých šesť listov po vykreslení a diakritiku po vyplnení formulára. Do verejných súborov nepatria odpovede ani súkromná korešpondencia dodávateľa.
