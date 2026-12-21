// Convert only the study's own Cycles output. This is intentionally separate
// from the website build, so checkout and hosting require neither GPU nor UE.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { join } from "node:path";
import sharp from "sharp";
const config = JSON.parse(await readFile("app/archiv/3d/obyvacka/geometry.json", "utf8"));
const source = "output/archviz/obyvacka";
const target = "public/studie/obyvacka";
const modelOnly = process.argv.includes("--model-only");
await mkdir(target, { recursive: true });
for (const [name, { top }] of modelOnly ? [] : Object.entries(config.concepts)) {
  for (const shot of ["celok", "stit", "detail", "pohovka", "vecer"]) {
    for (const suffix of top === "platno" ? ["", "-tv"] : [""]) {
      const key = name + "-" + shot + suffix;
      const input = join(source, key + ".png");
      const image = sharp(input);
      const { width, height } = await image.metadata();
      if (width !== 1920 || height !== 1200) throw new Error("Unexpected render " + key);
      await image
        .clone()
        .webp({ quality: 91, effort: 5 })
        .toFile(join(target, key + ".webp"));
      await image
        .clone()
        .resize(880)
        .webp({ quality: 87, effort: 5 })
        .toFile(join(target, key + "-m.webp"));
      if (shot === "celok" && !suffix) {
        await image
          .clone()
          .resize(352)
          .webp({ quality: 85, effort: 5 })
          .toFile(join(target, name + "-mini.webp"));
      }
    }
  }
}
const glb = await readFile(join(source, "obyvacka.glb"));
if (glb.readUInt32LE(0) !== 0x46546c67 || glb.readUInt32LE(8) !== glb.length) throw Error("Incomplete glTF");
await writeFile(join(target, "izba.bin"), gzipSync(glb, { level: 9 }));
