// Run before publishing: node tools/version.mjs
// Gives every file link a new number, so browsers never mix old saved files with new ones.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const v = Date.now().toString(36), files = ['index.html', 'play/index.html', ...['js', 'play'].flatMap(d => readdirSync(d).filter(f => f.endsWith('.js') && !['three.js', 'firebase.js'].includes(f)).map(f => `${d}/${f}`))];
for (const f of files) {
  const old = readFileSync(f, 'utf8');
  const s = f.endsWith('.html') ? old.replace(/((?:src|href)="(?!https?:|data:|#)[^"?]+\.(?:js|css))(?:\?v=\w+)?"/g, `$1?v=${v}"`)
    : old.replace(/((?:from |import\()'\.{1,2}\/[^'?]+\.js)(?:\?v=\w+)?'/g, `$1?v=${v}'`);
  if (s !== old) writeFileSync(f, s);
}
console.log('version', v);
