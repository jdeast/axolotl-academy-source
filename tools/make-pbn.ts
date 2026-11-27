/// <reference types="node" />
// Converts a PNG into a paint-by-numbers picture.
//   npm run pbn -- <image.png> <id> "<Title>" [size=16] [colors=6]
// Writes content/paint-by-number/<id>.json. Size is 8 to 200; height follows the image's shape.
import { readFileSync, writeFileSync } from 'node:fs';
import { MAX_SIZE, MIN_SIZE, validatePbn } from '../src/modules/studio/pbn';
import { decodePng, toPicture } from './pbn-convert';

const [file, id, title, sizeArg = '16', colorsArg = '6'] = process.argv.slice(2);
if (!file || !id || !title) {
  console.error('usage: npm run pbn -- <image.png> <id> "<Title>" [size] [colors]');
  process.exit(1);
}
const size = Number(sizeArg);
const colors = Number(colorsArg);
if (!Number.isInteger(size) || size < MIN_SIZE || size > MAX_SIZE) throw new Error(`size must be ${MIN_SIZE} to ${MAX_SIZE}`);
const pic = toPicture(decodePng(new Uint8Array(readFileSync(file))), id, title, size, colors);
const errs = validatePbn(pic);
if (errs.length) throw new Error(errs.join('; '));
const out = new URL(`../content/paint-by-number/${id}.json`, import.meta.url);
writeFileSync(out, JSON.stringify(pic, null, 0) + '\n');
console.log(`content/paint-by-number/${id}.json  ${pic.w}x${pic.h}, ${pic.palette.length} colors`);
