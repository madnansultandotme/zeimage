// The package is "type": "module", so Node would read dist/cjs/*.js as ES modules.
// This marker makes that folder CommonJS, so require('zeimage') works.
import { mkdirSync, writeFileSync } from 'node:fs';

mkdirSync('dist/cjs', { recursive: true });
writeFileSync('dist/cjs/package.json', `${JSON.stringify({ type: 'commonjs' }, null, 2)}\n`);
console.log('Wrote dist/cjs/package.json');
