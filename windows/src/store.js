// Small JSON files in the app's data folder, written safely (temp file + rename) so a power cut never leaves a broken one.
const fs = require('fs'), path = require('path');

module.exports = function store(file, fallback) {
  let data;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { data = fallback; }
  return {
    get: () => data,
    set(v) {
      data = v;
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file + '.tmp', JSON.stringify(v));
        fs.renameSync(file + '.tmp', file);
      } catch (e) { console.error('store', file, e.message); }
    },
  };
};
