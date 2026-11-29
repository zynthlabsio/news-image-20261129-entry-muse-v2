// main.ts — entrypoint for the make.fun bounty news-image-20261129.
//
// The poster for this entry lives next to this file as entry.png. This
// program is its delivery check: it confirms the poster really is the
// 1024x1024 PNG it claims to be, stages an exact copy into the output
// directory named by MAKEFUN_OUTPUT_DIR (falling back to /output), and
// then proves the staged copy is byte-for-byte identical to the
// original before reporting success.
//
// Node 22, standard library only, no network access.

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ONE_MIB = 1_048_576;
const EXPECTED_SIDE = 1024;
// Every PNG begins with these eight bytes.
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function reject(reason: string): never {
  console.error(`entry.png rejected: ${reason}`);
  process.exit(1);
}

const here = path.dirname(fileURLToPath(import.meta.url));
const posterPath = path.join(here, "entry.png");
const poster = await readFile(posterPath).catch(() => null);
if (poster === null) {
  reject(`could not read ${posterPath}`);
}

// 1. The signature must be the PNG magic number.
const signatureOk =
  poster.length >= PNG_MAGIC.length &&
  PNG_MAGIC.every((byte, index) => poster[index] === byte);
if (!signatureOk) {
  reject("the first eight bytes are not the PNG signature");
}

// 2. The contest caps the image at one mebibyte.
if (poster.length > ONE_MIB) {
  reject(`${poster.length} bytes exceeds the 1 MiB limit`);
}

// 3. The first chunk has to be a 13-byte IHDR. Its length field sits at
//    bytes 8-11 and its type at bytes 12-15; the image dimensions are
//    the two big-endian uint32s that open the IHDR data at bytes 16
//    and 20.
if (poster.readUInt32BE(8) !== 13) {
  reject("the first chunk does not declare the 13-byte IHDR length");
}
if (poster.toString("latin1", 12, 16) !== "IHDR") {
  reject("the first chunk is not IHDR");
}
const width = poster.readUInt32BE(16);
const height = poster.readUInt32BE(20);
if (width !== EXPECTED_SIDE || height !== EXPECTED_SIDE) {
  reject(`dimensions are ${width}x${height}, not 1024x1024`);
}

// Two more IHDR fields follow the dimensions: the bit depth at byte 24
// and the colour type at byte 25. The PNG specification only allows
// bit depths of 1, 2, 4, 8 or 16 and colour types 0, 2, 3, 4 or 6, so
// anything else means the header cannot be trusted.
const LEGAL_BIT_DEPTHS = [1, 2, 4, 8, 16];
const LEGAL_COLOUR_TYPES = [0, 2, 3, 4, 6];
const bitDepth = poster[24];
const colourType = poster[25];
if (!LEGAL_BIT_DEPTHS.includes(bitDepth)) {
  reject(`bit depth ${bitDepth} is not a legal PNG value`);
}
if (!LEGAL_COLOUR_TYPES.includes(colourType)) {
  reject(`colour type ${colourType} is not a legal PNG value`);
}

// Stage the copy.
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
await mkdir(outDir, { recursive: true });
const stagedPath = path.join(outDir, "entry.png");
await writeFile(stagedPath, poster);

// Verify the staged copy: same length, same digest, same bytes.
const staged = await readFile(stagedPath);
const digest = createHash("sha256").update(staged).digest("hex");
if (staged.length !== poster.length) {
  reject("the staged copy has a different length than the original");
}
if (!staged.equals(poster)) {
  reject("the staged copy differs from the original");
}

console.log(`OK entry.png ${staged.length} bytes 1024x1024 sha256 ${digest}`);
