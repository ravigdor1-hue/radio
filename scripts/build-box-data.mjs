// The TV-box screen (box/) uses the same Israeli channels, Hebrew names and radio stations as the phone pages.
// This copies those lists out of tv/index.html, index.html and player/index.html into box/data.js.
// Run after changing one of them:  node scripts/build-box-data.mjs     (--check only reports whether data.js is up to date)
import { readFileSync, writeFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const grab = (file, name) => {
  const src = read(file), at = src.search(new RegExp('\\bconst ' + name + '\\s*='));
  if (at < 0) throw new Error(`${name} not found in ${file}`);
  const from = src.indexOf('=', at) + 1;
  // the shortest piece that ends with ; and is a whole expression
  for (let end = src.indexOf(';', from); end > 0; end = src.indexOf(';', end + 1)) {
    try { return new Function('return (' + src.slice(from, end) + ')')(); } catch (e) { if (!(e instanceof SyntaxError)) throw e; }
  }
  throw new Error(`${name} in ${file} is not a plain list`);
};
const PREFER = grab('tv/index.html', 'PREFER');
const data = {
  IL: grab('tv/index.html', 'IL'), CAT: grab('tv/index.html', 'CAT'), HEB: grab('tv/index.html', 'HEB'),
  EPG_HE: grab('tv/index.html', 'EPG_HE'), FREE_IDS: grab('tv/index.html', 'FREE_IDS'),
  PREFER: Object.fromEntries(Object.entries(PREFER).map(([k, r]) => [k, r.source])),
  RADIO: { il: grab('index.html', 'IL'), us: grab('index.html', 'US'), eu: grab('index.html', 'EU') },
  MU: grab('player/index.html', 'MU'),
};
const out = '// Made by scripts/build-box-data.mjs from the phone pages. Do not edit by hand.\nwindow.BOX=' + JSON.stringify(data) + ';\n';
if (process.argv.includes('--check')) { if (read('box/data.js') !== out) { console.error('box/data.js is out of date: run node scripts/build-box-data.mjs'); process.exit(1); } } else writeFileSync(new URL('../box/data.js', import.meta.url), out);
