#!/usr/bin/env node
// Block mode: has this block already got a story? Prints where it is and when it was written, or
// "none". Run it first: one story per block (update it rather than write a second one).
// Usage: node story-status.mjs --block <name>
import { existsSync, readFileSync, statSync } from 'node:fs';
import { opts, storyFile } from './lib.mjs';

const o = opts(process.argv.slice(2));
const block = (o.get('block') || '').trim().toLowerCase().replace(/\s+/g, '-');
if (!block) { console.error('Usage: --block <name>'); process.exit(1); }
const file = storyFile(block);
if (!existsSync(file)) {
  console.log(`none: no story yet for ${block} (write it to ${file})`);
} else {
  const title = readFileSync(file, 'utf8').split('\n').find((l) => l.startsWith('## ')) || '';
  console.log(`EXISTS: ${file} (written ${statSync(file).mtime.toISOString().slice(0, 16).replace('T', ' ')} UTC) ${title}`);
}
