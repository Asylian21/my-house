# Living room window study

The archive at `/archiv/3d/obyvacka?variant=c&heating=b&living=b` compares the approved C/B/B room and seventeen proposed changes. Nothing in this directory writes into the active house, the document library or Unreal.

## Model

`export.mjs` reads the house geometry and the installed design's K1 and Kylie meshes. It converts the plan to a local frame in millimetres. X starts at the west interior wall, Y at the front of the chimney enclosure and TV cabinet, and Z at finished floor level. The Blender model uses metres. Furnishings, fabrics, lights and planting illustrate the proposals. Solar exposure and construction details require separate verification.

The source of the variants is [geometry.json](../../../app/archiv/3d/obyvacka/geometry.json). The sixteen wall treatments and eight window arrangements are independent. On built-in benches the masonry and cap span the 1850 mm opening. The 910 mm mineral end is measured from the left jamb. The pad stops 8 mm short of the right jamb. A raised 500 mm rear sill still has a 390 mm base and 60 mm cushion in front. These dimensions describe a layout for review. Refer to the product data and verification notes in the study before construction.

The second series adds a removable circular reveal (`mesiac`), a writing counter with a retractable landscape in front of the television (`krajina`) and a restrained hanging chair below a sculpted timber canopy (`hniezdo`). The fixed O8 stays rectangular in each case. The chair and stool use the deck and pad dimensions for their own seats. The full-height glazing behind them starts at the floor. In the interactive viewer, the `art` mesh covers the TV and the `cassette` mesh provides the roller hardware on walls that lack a built-in mechanism. The query options `tv=1` and `tv=0` share the uncovered and covered states respectively.

Proposal 12 (`citanie-lamely`) pairs the lit reading tower and linen window seat of 05 with the oak gable of 07. The tower is a shared node in both renderers. Only 07 uses a reeded door below the gable.

Proposals 13–17 keep the same linen bench. The narrow oak gable (`os`), short frieze (`pas`) and plaster-coloured ribs (`relief`) use two, one and three open shelves respectively. The side-facing case (`ostenie`) opens toward the bench. Its solo detail camera `bok` looks into the case. Comparisons use the standard `detail` camera on both sides. The short gallery (`polica`) spans only the window. Each new wall includes its own cabinet geometry, independent of the shared tower in 05 and 12.

## Rebuild from the repository root

The committed assets are ready for a normal website build. For an offline rebuild, use Blender 5.3 with Cycles, the project dependencies including `tsx` and `sharp`, and the existing [ArchViz assets](../assets.lock.json). If the local plant library is absent, use `npm run archviz:assets` first. The metal option selects Apple GPU rendering and can be omitted on a CPU.

```sh
study=scripts/archviz/obyvacka
blender=/Applications/Blender.app/Contents/MacOS/Blender
node "$study/export.mjs"
"$blender" --background --factory-startup --python-exit-code 1 --python "$study/studio.py" -- --metal --garden --width 2560 --samples 18
"$blender" --background --factory-startup --python-exit-code 1 --python "$study/studio.py" -- --web
"$blender" --background --factory-startup --python-exit-code 1 --python "$study/studio.py" -- --metal --designs all --views all --width 1920 --samples 40
"$blender" --background --factory-startup --python-exit-code 1 --python "$study/studio.py" -- --metal --designs krajina --uncover --views all --width 1920 --samples 48
node "$study/publish.mjs"
npm run test:unit -- tests/living-window-study.test.ts
```

The intermediate images and glTF stay in `output/archviz/obyvacka`. Publishing writes responsive stills (WebP for 00–08, AVIF for 09–17), WebP thumbnails and a gzip-compressed, self-contained glTF 2.0 scene into `public/studie/obyvacka`. The real-time model uses the same dimensions, with vertex shading, simplified bevels and a panorama for the distant garden. The deck, portal, glazing, interior and seating remain geometry. Only the interactive view loads Babylon and the model. The static stills include a separate evening lighting setup.

For a quick check, use `--designs citanie,obluk --views detail --width 960 --samples 8 --suffix=-check`. The suffix keeps previews separate from the images used by the web build. To replace only the embedded model after regenerating it, use `node "$study/publish.mjs" --model-only`.

The original 00–08 full-size WebPs are encoded from the 1920 × 1200 PNGs at quality 85 to keep the expanded Sites package within 256 MiB. Do not transcode previously compressed images.

To refresh just the five new proposals, regenerate the web model as above and use these commands for the stills and publication. The side detail is included in `--views all`.

```sh
designs=os,pas,ostenie,polica,relief
"$blender" --background --factory-startup --python-exit-code 1 --python "$study/studio.py" -- --metal --designs "$designs" --views all --width 1920 --samples 40
node "$study/publish.mjs" --designs="$designs"
```
