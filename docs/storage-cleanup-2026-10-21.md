# Čistenie disku — 21. 10. 2026

Odstránených bolo 140 overených generovaných adresárov a 18 596 súborov:

- Unreal `Intermediate`, `DerivedDataCache`, `Saved/Cooked`, `Saved/Temp` a `Saved/StagedBuilds`.
- Webový `dist`, `.next`, `.vinext` a sedem cache `node_modules/.vite*`.

Pri všetkých 21 odstránených `StagedBuilds` sa najprv overila úplná SHA-256 zhoda aplikácií s ponechanými kópiami v príslušnom `Project/Binaries`.

Odstránené súbory mali spolu **158,74 GB**. Dostupné fyzické miesto na APFS počas vykonania stúplo zo **117,94 GB na 263,27 GB**, teda o **145,32 GB**. Následné `diskutil` meranie uviedlo **263,25 GB** voľného miesta. Projekt podľa `du` klesol približne z **492,29 GB na 333,60 GB**; toto číslo zahŕňa aj referencie na zdieľané APFS bloky a nevyjadruje výlučnú fyzickú alokáciu.

Zachované zostali zdroje, 335 pôvodných rozpracovaných zmien, historické návrhy vrátane `versions/v1` a `versions/v2`, assety, dokumenty, snímky, logy, balíky a rollbacky. Aktuálny výber `output/unreal/dom-app-current.json` naďalej ukazuje `performance-runtime-20261018-r2`; jeho zdrojová mapa, balík, rollback aj `/Applications/Dom.app` zostali zachované.

Overenie: 2 334 chránených SHA-256 súčtov bez zmeny, 208 452 ponechaných súborov bez chýbajúcej položky, nezmenený pôvodný Git status/index/HEAD pred týmto dokumentačným commitom, 27 safety testov existujúceho cleanup helpera a platný `codesign --verify --deep --strict` aplikácie Dom. Natívne zostavenie ani webový build sa pri tomto čistení nespúšťali.

Podrobné lokálne záznamy sú v ignorovanom `output/storage-cleanup-20261021-r1/`: `unreal-candidates.json`, `source-before.json`, `verification.json` a `caches-all/{audit,dry-run,execute,protected,retained-files}.json`. Ďalšie čistenie vyžaduje nový audit aktívnych ciest a procesov; tento zoznam zachytáva stav k uvedenému dátumu.
