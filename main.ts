// The World in One Picture — Sunday 29 November 2026 (v2)
// Entry program for the make.fun bounty news-image-20261129
// (Node 22, standard library only, no network).
//
// The repository holds the finished poster as entry.png. Running this
// program checks the poster against the contest gate — the PNG
// signature, the 1 MiB size cap and the 1024x1024 IHDR dimensions —
// then writes it unchanged to $MAKEFUN_OUTPUT_DIR/entry.png (default
// /output) and proves the copy is exact by length, SHA-256 and a full
// byte comparison.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SIZE_CAP = 1024 * 1024; // the gate's 1 MiB cap
const SIDE = 1024; // poster is square: 1024x1024
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function die(reason: string): never {
  console.error(`entry.png rejected: ${reason}`);
  process.exit(1);
}

const repoDir = dirname(fileURLToPath(import.meta.url));
const poster = readFileSync(join(repoDir, "entry.png"));

// The gate tells a PNG from a JPEG by its first bytes, so check the
// eight-byte signature before anything else.
if (poster.length < SIGNATURE.length || !poster.subarray(0, 8).equals(SIGNATURE)) {
  die("missing PNG signature");
}

// Whole file, at most 1 MiB.
if (poster.length > SIZE_CAP) {
  die(`${poster.length} bytes is over the 1 MiB cap`);
}

// The first chunk starts at byte 8: four bytes of length, four of type,
// then the chunk data. IHDR data is always 13 bytes, so the length field
// must read 13 before the type is trusted. The data itself opens with
// width and height as big-endian uint32s, at offsets 16 and 20.
if (poster.readUInt32BE(8) !== 13) {
  die("first chunk length is not the IHDR 13");
}
if (poster.toString("ascii", 12, 16) !== "IHDR") {
  die("first chunk is not IHDR");
}
const width = poster.readUInt32BE(16);
const height = poster.readUInt32BE(20);
if (width !== SIDE || height !== SIDE) {
  die(`poster is ${width}x${height}, not 1024x1024`);
}

// The IHDR data continues with the bit depth (offset 24) and the colour
// type (offset 25). Both must be values the PNG specification allows —
// depths 1, 2, 4, 8 or 16 and colour types 0, 2, 3, 4 or 6 — otherwise
// the header is corrupt even when the dimensions read correctly.
const bitDepth = poster[24];
const colourType = poster[25];
if (![1, 2, 4, 8, 16].includes(bitDepth)) {
  die(`IHDR bit depth ${bitDepth} is not a legal PNG value`);
}
if (![0, 2, 3, 4, 6].includes(colourType)) {
  die(`IHDR colour type ${colourType} is not a legal PNG value`);
}

// Deliver the poster byte-for-byte.
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
const target = join(outDir, "entry.png");
writeFileSync(target, poster);

// Prove the delivery: re-read what was written and compare length,
// SHA-256 and every byte against the repository poster.
const written = readFileSync(target);
const digest = createHash("sha256").update(written).digest("hex");
if (written.length !== poster.length || !written.equals(poster)) {
  die("written file differs from the repository poster");
}

console.log(`OK entry.png ${written.length} bytes 1024x1024 sha256 ${digest}`);
