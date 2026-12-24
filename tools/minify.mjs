// Makes the deployed JavaScript small and hard to read (only the copy that goes live; the repository
// keeps the readable code). Run by the GitHub deploy after all tests pass:
//   node tools/minify.mjs <site folder>
// Each js/*.js is an ES module; sw.js is a classic service-worker script. Comments and spaces go,
// local names become one or two letters. Exported names, strings and HTML stay as they are, so the
// app behaves exactly the same; it also downloads about a third less.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { minify } from 'terser';

const root = process.argv[2] || '.';
const files = [...readdirSync(join(root, 'js')).filter((f) => f.endsWith('.js')).map((f) => ['js/' + f, true]), ['sw.js', false]];
let before = 0, after = 0, bad = 0;
for (const [f, module] of files) {
  const p = join(root, f);
  const code = readFileSync(p, 'utf8');
  try {
    const out = await minify(code, { module, ecma: 2020, compress: { passes: 2 }, mangle: true, format: { comments: false } });
    if (!out.code) throw new Error('empty result');
    writeFileSync(p, out.code);
    before += code.length; after += out.code.length;
  } catch (e) { bad++; console.log(`could not minify ${f}: ${e.message} (left as it is)`); }
}
console.log(`minified ${files.length - bad} files: ${Math.round(before / 1024)} KB -> ${Math.round(after / 1024)} KB`);
