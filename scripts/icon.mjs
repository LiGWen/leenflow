import sharp from "sharp";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const png = await sharp(
  fileURLToPath(new URL("../build/icon.svg", import.meta.url)),
)
  .resize(256, 256)
  .png()
  .toBuffer();
// Windows ICO container with a 256px PNG image.
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);
header.writeUInt16LE(1, 10);
header.writeUInt16LE(32, 12);
header.writeUInt32LE(png.length, 14);
header.writeUInt32LE(22, 18);
await writeFile(
  new URL("../build/icon.ico", import.meta.url),
  Buffer.concat([header, png]),
);
await writeFile(new URL("../build/icon.png", import.meta.url), png);
console.log("Generated build/icon.ico and build/icon.png");
