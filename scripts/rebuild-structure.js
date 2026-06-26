/**
 * Remove obsolete root-level clutter after frontend/ + backend/ layout migration.
 * Run from repo root: node scripts/rebuild-structure.js
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const keepRoot = new Set([
  'backend',
  'frontend',
  'scripts',
  'Dockerfile',
  'railway.toml',
  '.env',
  '.env.example',
  '.env.development',
  '.env.production',
  '.gitignore',
  'README.md',
  'node_modules',
  '.git',
  '.cursor',
]);

const junkPatterns = [
  /^index-[A-Za-z0-9]+\.js$/,
  /^RECORD_\d+$/,
  /^main_\d+\.py$/,
  /^smoke_test_.*\.py$/,
];

let removed = 0;
for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
  if (keepRoot.has(entry.name)) continue;
  if (entry.isFile() && !junkPatterns.some((re) => re.test(entry.name))) continue;
  const full = path.join(root, entry.name);
  fs.rmSync(full, { recursive: true, force: true });
  removed += 1;
  console.log(`removed ${entry.name}`);
}

console.log(`Removed ${removed} root clutter entries.`);
