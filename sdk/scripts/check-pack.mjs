// Checks what `npm publish` would upload. Fails when a required file is missing or a source file would leak.
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';

const raw = execSync('npm pack --dry-run --json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const [pack] = JSON.parse(raw.slice(raw.indexOf('[')));
const paths = pack.files.map((f) => f.path);

const required = [
  'package.json',
  'README.md',
  'LICENSE',
  'NOTICE',
  'CHANGELOG.md',
  'dist/esm/index.js',
  'dist/esm/index.d.ts',
  'dist/cjs/index.js',
  'dist/cjs/index.d.ts',
  'dist/cjs/package.json',
];
for (const file of required) assert.ok(paths.includes(file), `package is missing ${file}`);

const unwanted = paths.filter((p) => /^(src|scripts)\//.test(p) || /^tsconfig/.test(p) || p.endsWith('.tsbuildinfo') || p.includes('.env'));
assert.deepEqual(unwanted, [], `package would include files that should not ship: ${unwanted.join(', ')}`);

console.log(`${pack.name}@${pack.version}: ${paths.length} files, ${pack.size} bytes packed, ${pack.unpackedSize} unpacked`);
for (const p of paths.sort()) console.log(`  ${p}`);
console.log('Package contents look right.');
