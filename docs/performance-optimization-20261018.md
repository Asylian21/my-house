# Optimalizácia výkonu — 18. 10. 2026

**Stav: R2 je nainštalovaný v `/Applications/Dom.app` a overený aj v skutočne nainštalovanej kópii. Prešlo deväť natívnych behov, nezávislá kontrola všetkých deviatich pôvodných PNG aj ručné ovládanie. Aktuálna predvoľba je Automaticky.** Prvá tabuľka patrí pôvodnej nainštalovanej aplikácii a dočasným nastaveniam. Aktuálne výsledky R2 sú uvedené samostatne; R1 zostáva historickým prieskumným kandidátom.

Zachováva sa hlavný návrh **C/B/B**, oba odstupy **3 000 mm**, opravené povrchy a pôvodné kolízie. Externý monitor je odpojený; nové fyzické overenie ultrawide monitora sa týmto záznamom netvrdí.

## Čo ukázalo natívne meranie

Meralo sa na **Apple M5 Pro, 20 jadier GPU, 48 GB RAM**, v Shipping aplikácii cez bežné otvorenie okna. Všetkých deväť behov malo výstup **1 920 × 1 080**, 240 zahrievacích a 300 meraných snímok. Aplikácia, okno aj klávesnicový fokus scény boli aktívne počas **300/300 vzoriek**. FPS sa počíta z reálneho intervalu medzi snímkami enginu; nejde o meranie fyzického zobrazovania na displeji.

V kuchyni/obývacej zóne aj pri pohľade na vinohrad je hlavnou nameranou hranicou vykresľovanie na GPU. Aktívna práca hlavného vlákna CPU mala v priemere približne **0,55–0,92 ms**, renderovacieho vlákna **2,16–3,17 ms**, zatiaľ čo intervaly snímok boli približne **24–44 ms**. Spoľahlivé GPU agregáty sledovali dĺžku týchto intervalov. Rozdelenia CPU a GPU nie sú párované po jednotlivých snímkach a nesmú sa sčítať ani odčítať ako samostatné časti jednej snímky.

| Dočasné nastavenie | Interiér FPS | Vinohrad FPS | Rozhodnutie |
|---|---:|---:|---|
| Pôvodný Plný model | 33,21 | 22,95 | Referencia; ulica mala 31,53 FPS |
| Nižšie vzorkovanie odrazov | 35,83 | 22,84 | Pevná zmena sa nepreberá; v exteriéri nepomohla |
| Vzorkovanie 67 %, limit vykreslenia 900 namiesto 83 % / 1080 | 39,86 | 29,28 | Podklad pre priebežné prispôsobovanie ostrosti |
| Vypnuté tiene miestnych svetiel | 40,86 | 23,26 | Nepreberá sa; mení osvetlenie scény |

Každá kombinácia má zatiaľ **jeden beh**. Ide o pozorované rozdiely, bez opakovaných meraní a štatistického potvrdenia. Nízke rozlíšenie vzorkovania znížilo priemerný interval snímky približne o 17 % v interiéri a 22 % pri vinohrade, ale vyžaduje posúdenie výslednej ostrosti. Plošné vypínanie tieňov ani zhoršenie odrazov sa nepoužilo ako nová predvoľba.

Metal GPU časovač mal v referenčnom interiéri neplatný extrém, dlhší než celé merané okno. Jeho surové hodnoty zostali zachované, ale GPU agregát tohto behu sa odmietol. FPS a intervaly snímok ostávajú samostatným platným meraním. Presné súbory, hashe balíka a mapy, nastavenia, CPU/GPU agregáty a posúdenie časovania obsahuje [gpu-study-summary.json](../output/unreal/performance-20261018-r1/gpu-study-summary.json).

Vizuálne sa prezreli iba tieto pôvodné PNG: referenčný interiér a vinohrad, interiér s nižším vzorkovaním odrazov, vinohrad pri limite 900 a interiér s vypnutými miestnymi tieňmi. Ostatné snímky z merania sa v tomto zázname neoznačujú za vizuálne skontrolované. Nový kandidát musí prejsť vlastnou obrazovou kontrolou.

## Natívny kandidát R2 — aktuálne výsledky

R2 má vlastný úplný Shipping build, nezmenenú mapu a header automatickej politiky `533d803a…97d48c9` overený proti zdrojovej delte aj vstupom kompilácie. Päť sád obsahuje **deväť úspešných natívnych behov**. Každá meraná snímka mala aktívnu aplikáciu, okno aj klávesnicový fokus scény; všetky world contract kontroly prešli.

Hlavné porovnanie používa rovnaký R2 balík, kameru na vinohrad, nútený renderovací cieľ **3 840 × 2 160**, 1 200 zahrievacích a 600 meraných snímok pre každý profil:

| Profil R2, vinohrad 4K | FPS | Priemerný interval | p99 |
|---|---:|---:|---:|
| Plný model | 17,08 | 58,55 ms | 75,22 ms |
| Automaticky | 29,19 | 34,25 ms | 47,12 ms |

V tomto jednotlivom porovnanom páre vzrástlo FPS približne o **70,9 %**. Automatika dosiahla spodnú hranicu 50 % / 720 a posledný temporálny výstup 1080p, ktorý sa zväčší do 4K cieľa. Jemná tráva, textúra cesty a vzdialené hrany sú preto **viditeľne mäkšie** než v pevnom Plnom modeli. Záber, geometria, vegetácia, sklá, svetlá a tiene zostávajú zachované. Pevný Plný model je naďalej dostupný pre maximálnu ostrosť.

Ide o jeden pár na M5 Pro, bez riadenia teploty a opakovaných behov. Nútený 4K cieľ sa v týchto behoch líši od aktuálneho drawable okna; ide o meranie 4K scény v aktuálnom GUI, nie o test fyzického externého 4K monitora. Zvýšenie FPS sa nevzťahuje na všetky scény, stroje ani rovnakú úroveň detailu pri plnom natívnom 4K.

| Automaticky R2 pri 1 920 × 1 080 | FPS | p99 | Merané snímky |
|---|---:|---:|---:|
| Interiér cez deň | 29,88 | 48,52 ms | 600 |
| Ulica cez deň | 34,10 | 41,81 ms | 600 |
| Terasa cez deň | 33,10 | 42,85 ms | 600 |
| Vinohrad cez deň | 29,61 | 46,50 ms | 600 |
| Interiér v noci | 29,86 | 51,03 ms | 300 |
| Terasa v noci | 30,71 | 47,10 ms | 300 |
| Fyzická chôdza cez kuchyňu a obývaciu zónu | 34,00 | 52,02 ms | 1 020 |

Denné statické behy mali 1 200 zahrievacích snímok; nočné behy a chôdza mali 600. Tridsaťsekundová chôdza prešla približne **25,90 m**, dve obojsmerné kolá a 11 bodov trasy s bežným CharacterMovement a kolíziami. Počas merania sa neteleportovalo ani nemenil čas. Je to ohraničená kuchynská/obývacia ulička, nie celý dom. Všetky Retina behy vyplnili okno a ich cieľ zodpovedal drawable. V R2 sa nezistil neplatný GPU agregát podľa použitej kontroly časovania.

Všetkých deväť pôvodných PNG bolo nezávisle prezretých, oba 4K obrazy aj pri plnom rozlíšení. Nebola pozorovaná chýbajúca architektúra ani orezanie obrazu. Zamýšľaná mäkkosť pri spodnom rozpočte je prijatá ako kompromis výkonu a kvality. Zostávajúce zrno osvetlenia, veľmi jasné nočné okná a šum odrazov sa neoznačujú za opravené. Statické snímky nepotvrdzujú neprítomnosť časového blikania či duchov pri pohybe.

Podrobnosti a hashe: [R2 porovnanie](../output/unreal/performance-20261018-r1/r2-native-comparison.json), [nezávislé obrazové overenie](../output/unreal/performance-runtime-20261018-r2/independent-image-review.json). Prípadná referencia na 1080p Full meranie R1 je v reporte výslovne označená ako porovnanie rôznych buildov; hlavný doložený porovnávací pár je Full/Automatic 4K v tom istom R2.

## Prieskumný natívny kandidát R1

R1 obsahuje optimalizáciu dverí a automatické prispôsobovanie. Jeho pevný Plný model a automatický režim sa porovnali v tom istom Shipping balíku, na rovnakej mape a kamere, vždy s **1 200 zahrievacími a 600 meranými snímkami**. V každom behu bolo všetkých 600 vzoriek aktívnej aplikácie, okna aj klávesnicového fokusu scény.

| Scéna a výstup | Plný model FPS | Automaticky FPS | p99 Plný / Automaticky | Konečné automatické vzorkovanie |
|---|---:|---:|---:|---|
| Interiér, 1 920 × 1 080 | 27,69 | 32,97 | 52,96 / 44,99 ms | 78 %, rozpočet 1025, plný výstup |
| Vinohrad, 1 920 × 1 080 | 23,09 | 29,46 | 56,08 / 47,57 ms | 50 %, rozpočet 720, plný výstup |
| Vinohrad, 3 840 × 2 160 | 18,98 | 25,17 | 65,49 / 52,53 ms | 50 %, rozpočet 720, temporálny výstup 1440p |

Ide o jednotlivé porovnané behy, nie o garantované zlepšenie na každom počítači. Automatický režim znížil nameraný interval za cenu nižšieho vzorkovania. Pri 4K je jemná tráva, textúra cesty a strechy viditeľne mäkšia než v pevnom Plnom modeli; výstupný PNG má naďalej 3 840 × 2 160 a zachováva celý záber. Tento rozdiel sa neoznačuje za rovnakú kvalitu detailu pri natívnom 4K.

Ďalšie automatické denné behy pri 1 920 × 1 080 mali **34,43 FPS na ulici a 33,12 FPS na terase**. Nemajú porovnávací Full beh s rovnakým zahrievaním v R1. Nočný interiér a terasa mali **32,86 / 35,91 FPS**, ale používali 600 zahrievacích a 300 meraných snímok; tieto čísla sa neporovnávajú s dennými referenciami.

Skutočná 30-sekundová trasa cez kuchyňu a obývaciu zónu dosiahla **33,91 FPS**, 1 018 meraných snímok s úplným fokusom, dve obojsmerné kolá a približne **25,86 m**. Použila bežný CharacterMovement a kolízie, bez teleportov či zmeny času. World contract nemal chyby. Je to overenie tejto ohraničenej uličky, nie prechodu celým domom ani fyzických kláves v operačnom systéme.

Prezrelo sa všetkých 11 pôvodných PNG z R1: denné Full a Automatic pohľady, oba 4K obrazy, nočný interiér a terasa aj posledná snímka chôdze. V zobrazených záberoch nechýbala architektúra ani nebol orezaný obraz. Viditeľné zrno osvetlenia, jasné nočné okná a šum odrazov zostávajú obmedzením. Samostatné snímky nedokazujú odstránenie časového blikania či duchov pri pohybe. V automatickom 4K behu sa opäť odmietol chybný extrém GPU časovača; záver o FPS používa reálne intervaly snímok.

Presné runtime dáta, hashe pôvodných PNG, posúdenie fokusu, chôdza a tri porovnania sú v [R1 aggregate](../output/unreal/performance-20261018-r1/r1-native-comparison.json). Report sa viaže na zmrazený zdroj R1, jeho vlastný header, delta a build receipts. Neskoršia zmena kanonického zdroja na R2 nemení historické dôkazy R1.

## Automatické prispôsobovanie a oprava R2

Nová voľba **Automaticky · odporúčané** vychádza z presného existujúceho receptu Plný model revízie 6. Zachováva celý model, vegetáciu, sklá, odrazy, miestne svetlá a ich tiene. Pri dlhšej záťaži mení iba vzorkovanie obrazu v rozsahu **50–83 %** a zodpovedajúci pixelový rozpočet **720–1080**. Až pri pretrvávajúcej záťaži na spodnej hranici môže obmedziť temporálny výstup na pixelový rozpočet 1440p. R2 pridáva posledný stupeň 1080p, ak ani 1440p nestačí. Následné priestorové zväčšenie naďalej vyplní celé okno. Rozmer okna, UI, zorné pole ani pomer strán sa tým nemenia.

Ovládač používa skutočný monotónny čas. Ignoruje pauzu, stratu fokusu, načítavanie, veľké záseky, úmyselný limit pod 30 FPS a preťaženie hlavného vlákna CPU. Obnova kvality je pomalšia než jej zníženie, aby ostrosť zbytočne nekolísala. Ručne vybrané profily zostávajú pevné a uložené; explicitné nastavenia konzoly či spustenia majú prednosť. Predvolený vstup má rešpektovať uloženú voľbu a pri čistom spustení použiť automatický režim.

Pri kontrole najpomalšieho scenára sa našla chyba R1: **každý interval dlhší než 250 ms sa zahodil ako načítavací zásek**. Na stroji s trvalým výkonom približne 2–4 FPS by preto ovládač nemusel začať znižovať záťaž vôbec. Tento scenár sa odhalil v politike a deterministickom teste; nešlo o test na fyzickom slabom zariadení. R2 po troch po sebe idúcich oprávnených pomalých snímkach rozpozná trvalú záťaž a použije ohraničenú spätnú väzbu. Jednorazový veľký zásek zostáva vylúčený. Oprava prešla CPU regresiami a je preukázateľne súčasťou skompilovaného R2. Posledný stupeň 1080p sa použil aj v skutočnom R2 4K behu. Fyzické zariadenie s trvalým výkonom 2–4 FPS zatiaľ testované nebolo.

Predpoklad zlepšenia na slabšom GPU vyplýva zo zníženia pixelovej záťaže. **Funkčnosť ani konkrétne FPS na slabom stroji zatiaľ nie sú fyzicky overené.** Podrobná cena jednotlivých GPU priechodov tiež nebola týmto meraním nezávisle určená.

## Opravy zbytočnej práce CPU

Natívne dvere už nemusia robiť zložité testy viditeľnosti pre kandidáta, ktorý podľa nezmeneného skóre nemôže prekonať aktuálne vybrané viditeľné dvere. Identifikátory a texty výziev sa pripravia raz. Vzorka animácie sa vyhľadáva binárne pri zachovaní pôvodného intervalu aj na presných hraniciach. Kolízie, pózy a pravidlá výberu zostávajú zachované. Táto úprava zatiaľ nemá samostatne nameraný prírastok natívneho FPS.

Kontrola vegetácie nepotvrdila chybu v prepájaní profilov: **všetkých 651 viditeľných skupín drobných detailov, spolu 605 666 inštancií**, už podporuje znižovanie hustoty. Celkovo scéna vykresľuje 2 006 skupín s 633 805 inštanciami. Automatický režim hustotu neznižuje. Veľká časť trávy už nevstupuje do tieňov ani ray tracingu; ich plošné vypínanie by teda samo osebe neodstránilo hlavnú záťaž.

## Webová prezentácia

Presné párovanie 1 963 importovaných objektov so zdrojmi používa index podľa názvu a zachováva pôvodné kontroly duplicitných názvov. CPU mikrobenchmark znížil medián tejto časti načítania z **13,45 na 1,37 ms** pri zhodných výsledkoch. Statické transformácie sa cachujú; dvere, vozidlo, základy a animované objekty zostávajú pohyblivé. V skutočnom prehliadači bolo cachovaných 2 042 statických transformácií. Samotná úspora transformácií v oddelenom mikrobenchmarku bola malá: **0,0268 → 0,0092 ms/snímku**.

Odstránilo sa zbytočné nahrádzanie nezmeneného stavu ovládania dverí každých 200 ms. Opravila sa aj neplatná konštanta opakovania textúr dlažby. Chromium overil C/B/B, dokončené načítanie ArchViz, otvorenie dverí a prepínanie základov. Prešlo **86 cielených testov**, ESLint zmenených súborov a cielená typová kontrola ArchViz. Širšia typová kontrola naďalej hlási existujúce chyby v scene/avatar/baseline.

Ide o webové CPU úspory, nie o dôkaz zrýchlenia natívnej aplikácie alebo celej stránky o rovnaký pomer. Dôkazy: [web review](../output/web-performance-20261018/review.json), [CPU mikrobenchmark](../output/web-performance-20261018/cpu-benchmark.json).

## Pamäť na slabších strojoch

Kontrola zdroja a konfigurácie nenašla blokujúci únik pamäte ani natvrdo nastavený 2 GB pool. Zdedené `sg.TextureQuality=3` v UE 5.8 používa 1 000 MB streaming pool; automatický režim nemení kvalitu textúr. Bežné textúry majú mipmapy a streaming. Technické mapy terénu a presné masky môžu zámerne zostať bez streamovania; ich plošná zmena by mohla narušiť presnosť materiálov. Doplnkové obrazy skiel sú ohraničené šírkou 512 pixelov a pri dlhšej neviditeľnosti sa uvoľňujú. V jednom interiérovom reporte tvorilo päť aktívnych cieľov približne 5,63 MiB.

Jednorazové čítanie rezidentnej pamäte procesu kandidáta ukázalo približne **968 MiB RSS**. To nie je celá zdieľaná pamäť GPU, maximum počas behu ani test úniku. Runtime JSON zatiaľ nemá úplný GPU/unified-memory rozpočet, údaje o prekročení texture poolu, swape ani dlhodobý trend. **Spustiteľnosť a kvalita na 8 GB stroji zostávajú neoverené.**

## Dokončenie a overenie

Nové sady automatického režimu, jeho runtime kontraktu a bezpečného stagingu sú zaradené do `unreal:test`. Cielený beh nových troch sád prešiel **9/9 testov**. Politika R1 v rámci testov overila 22 926 podmienok v debug aj optimalizovanom zostavení. Rozšírená politika R2 má **34 480 podmienok** vrátane trvalých intervalov nad 250 ms a posledného stupňa 1080p. Tieto podmienky sa nepripočítavajú k počtu Node testov druhýkrát.

R1 zostáva prieskumným kandidátom a nebol prijatý na inštaláciu. **R2 je nainštalovaný a natívne overený.** Ručná kontrola kandidáta overila štart bez argumentov, pohyb W/S, kameru V, výber miestnosti a otvorenie aj zatvorenie dverí klávesom E. Ručne zvolený Plný model sa zachoval po reštarte; potom sa opäť vybral režim Automaticky. Natívny fullscreen a návrat do okna na internom displeji prešli bez pádu. Pôvodné snímky a pozorovania obsahuje [ručné overenie kandidáta](../output/unreal/performance-runtime-20261018-r2/native-interactive-review.json).

Skutočne nainštalovaný `/Applications/Dom.app` sa otvoril bez argumentov ako proces **68386**, v hlavnom návrhu C/B/B a režime chôdze. Pohyb W/S, kamera V, Escape aj menu reagovali; Atmosféra zobrazila uložený režim **Automaticky**. Aplikácia sa pred finálnym overením normálne ukončila. Úplný payload aj hlboký striktný podpis sú zhodné s prijatým archívom. Selektor `dom-app-current.json` ukazuje tento R2 balík a stav `dom-visual-upgrade-installed-native-verified`. Dôkazy: [overenie nainštalovanej aplikácie](../output/unreal/performance-runtime-20261018-r2/installed-native-review.json), [finálna kontrola integrity](../output/unreal/performance-runtime-20261018-r2/final-installed-verification.json), [inštalačný záznam](../output/unreal/performance-runtime-20261018-r2/visual-installation.json).

Prešlo **497 jednotkových testov v 63 súboroch, 595 Node testov a 163 Python testov**, spolu 1 255. Prešiel ESLint zmenených súborov aj kontrola whitespace diffu. Politické C++ podmienky sa k týmto počtom nepripočítavajú druhýkrát. Záznamy testov a presné väzby dôkazov sú v [completion.json](../output/unreal/performance-runtime-20261018-r2/completion.json).

Pôvodná aplikácia zostáva zachovaná v `output/unreal/performance-runtime-20261018-r2/installation-rollback/Dom.app` spolu s pôvodným selektorom. Historické prijatie používateľa sa neprenáša na nový balík. Nové overenie výkonu platí pre uvedené merania na M5 Pro; fyzický slabší stroj ani odpojený externý monitor neboli dodatočne testované.
