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
// Modern ICNS chunks contain PNGs at native and Retina resolutions.
const chunks = await Promise.all(
  [
    ["icp4", 16],
    ["icp5", 32],
    ["icp6", 64],
    ["ic07", 128],
    ["ic08", 256],
    ["ic09", 512],
    ["ic10", 1024],
  ].map(async ([type, size]) => {
    const image = await sharp(
      fileURLToPath(new URL("../build/icon.svg", import.meta.url)),
    )
      .resize(size, size)
      .png()
      .toBuffer();
    const chunkHeader = Buffer.alloc(8);
    chunkHeader.write(type, 0, 4, "ascii");
    chunkHeader.writeUInt32BE(image.length + 8, 4);
    return Buffer.concat([chunkHeader, image]);
  }),
);
const icnsHeader = Buffer.alloc(8);
icnsHeader.write("icns", 0, 4, "ascii");
icnsHeader.writeUInt32BE(
  8 + chunks.reduce((size, chunk) => size + chunk.length, 0),
  4,
);
await writeFile(
  new URL("../build/icon.icns", import.meta.url),
  Buffer.concat([icnsHeader, ...chunks]),
);
console.log("Generated build/icon.ico, build/icon.png and build/icon.icns");
