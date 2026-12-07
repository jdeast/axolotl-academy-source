/// <reference types="node" />
// Makes the stock paint-by-numbers pictures drawn from Fluent Emoji 3D images (MIT, see THIRD_PARTY_NOTICES.md).
//   npm run pbn-emoji -- <fluent emoji checkout>
// The checkout needs each picture's 3D folder, e.g.
//   git -C <dir> sparse-checkout add '/assets/Cat face/3D/*'
// Writes content/paint-by-number/<id>.json. Small grids with few numbers first, then bigger ones.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { validatePbn } from '../src/modules/studio/pbn';
import { decodePng, toPicture } from './pbn-convert';

/** [id, title, Fluent folder, squares across, numbers]. */
export const EMOJI_PICTURES: [string, string, string, number, number][] = [
  ['strawberry', 'Strawberry', 'Strawberry', 16, 5],
  ['frog', 'Frog', 'Frog', 16, 6],
  ['ladybug', 'Ladybug', 'Lady beetle', 16, 6],
  ['cactus', 'Cactus', 'Cactus', 16, 6],
  ['watermelon', 'Watermelon', 'Watermelon', 16, 6],
  ['cat', 'Cat', 'Cat face', 24, 8],
  ['dog', 'Dog', 'Dog face', 24, 8],
  ['penguin', 'Penguin', 'Penguin', 24, 8],
  ['snail', 'Snail', 'Snail', 24, 8],
  ['rocket', 'Rocket', 'Rocket', 24, 8],
  ['unicorn', 'Unicorn', 'Unicorn', 32, 10],
  ['panda', 'Panda', 'Panda', 32, 10],
  ['octopus', 'Octopus', 'Octopus', 32, 14],
  ['butterfly', 'Butterfly', 'Butterfly', 32, 10],
  ['fox', 'Fox', 'Fox', 32, 10],
  ['owl', 'Owl', 'Owl', 32, 16],
  ['sunflower', 'Sunflower', 'Sunflower', 32, 12],
  ['koala', 'Koala', 'Koala', 32, 12],
  ['dinosaur', 'Dinosaur', 'T-Rex', 48, 16],
  ['whale', 'Whale', 'Spouting whale', 48, 16],
  ['dolphin', 'Dolphin', 'Dolphin', 48, 16],
  ['parrot', 'Parrot', 'Parrot', 48, 20],
  ['lion', 'Lion', 'Lion', 48, 20],
  ['ice-cream', 'Ice Cream', 'Soft ice cream', 48, 16],
  ['teddy-bear', 'Teddy Bear', 'Teddy bear', 48, 20],
];

const root = process.argv[2];
if (!root) {
  console.error('usage: npm run pbn-emoji -- <fluent emoji checkout>');
  process.exit(1);
}
for (const [id, title, folder, size, colors] of EMOJI_PICTURES) {
  const dir = `${root}/assets/${folder}/3D`;
  const png = readdirSync(dir).find((f) => f.endsWith('.png'));
  if (!png) throw new Error(`no PNG in ${dir}`);
  const pic = toPicture(decodePng(new Uint8Array(readFileSync(`${dir}/${png}`))), id, title, size, colors);
  const errs = validatePbn(pic);
  if (errs.length) throw new Error(`${id}: ${errs.join('; ')}`);
  writeFileSync(new URL(`../content/paint-by-number/${id}.json`, import.meta.url), JSON.stringify(pic) + '\n');
  console.log(`content/paint-by-number/${id}.json  ${pic.w}x${pic.h}, ${pic.palette.length} colors`);
}
