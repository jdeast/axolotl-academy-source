/// <reference types="node" />
// Drafts a decodable Pip story with Gemini for a grown-up to review (X-04).
//   npm run draft-story -- <group> "<story idea>"      e.g. npm run draft-story -- mdgock "Pip loses a sock"
// Every word is checked against the letters taught through <group> (plus tricky words). Words she cannot read yet go
// back to the model, up to 4 tries. The result is written to tools/drafts/<id>.json in the shape of DECODABLES in
// tools/decodables.ts. Nothing reaches the app until a grown-up reads it, edits it, and adds it there.
import { mkdirSync, writeFileSync } from 'node:fs';
import { generate } from './gemini';
import { offenders, parseDraft, storyPrompt } from './storyCheck';

const [group, idea] = process.argv.slice(2);
if (!group || !idea) {
  console.error('Usage: npm run draft-story -- <group> "<story idea>"   (groups: satpin mdgock eurhb fljvw xyzqu ck-sh-ch-th ng-ee-oo-ai)');
  process.exit(1);
}

let avoid: string[] = [];
for (let attempt = 1; attempt <= 4; attempt++) {
  const { system, user } = storyPrompt(group, idea, avoid);
  const { text, model } = await generate(system, user, { json: true });
  const parsed = parseDraft(text, group);
  if ('error' in parsed) {
    console.log(`try ${attempt} (${model}): ${parsed.error}`);
    continue;
  }
  const d = parsed.draft;
  const bad = offenders([d.title, ...d.pages.map((p) => p.text)], group);
  if (bad.length) {
    console.log(`try ${attempt} (${model}): cannot read yet: ${bad.join(', ')}`);
    avoid = [...new Set([...avoid, ...bad])];
    continue;
  }
  const dir = new URL('../drafts/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL(`${d.id}.json`, dir), JSON.stringify(d, null, 2) + '\n');
  console.log(`\n${d.title}  (${model}, group ${group}${d.tricky.length ? `, tricky: ${d.tricky.join(' ')}` : ''})\n`);
  d.pages.forEach((p, i) => console.log(`  ${i + 1}. ${p.text}  ${p.props.join('')}`));
  console.log(`\nSaved tools/drafts/${d.id}.json. Read it, fix anything, then add it to DECODABLES in tools/decodables.ts and run npm run decodables.`);
  process.exit(0);
}
console.error('No fully decodable draft after 4 tries. Try a simpler idea or a later group.');
process.exit(2);
