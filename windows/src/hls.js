// Reading HLS playlists for the recorder. Pure text functions, no network.
const abs = (base, u) => { try { return new URL(u, base).toString(); } catch { return u; } };

/** NAME=value,NAME="quoted, value" → object */
function attrs(line) {
  const o = {};
  for (const m of line.slice(line.indexOf(':') + 1).matchAll(/([A-Z0-9-]+)=("([^"]*)"|[^,]*)/g)) o[m[1]] = m[3] !== undefined ? m[3] : m[2];
  return o;
}

const isMaster = t => t.includes('#EXT-X-STREAM-INF');

/** Best picture in a master playlist, plus its separate sound track when the channel sends one. */
function best(base, text) {
  const L = text.split(/\r?\n/).map(s => s.trim());
  let pick = null;
  L.forEach((l, i) => {
    if (!l.startsWith('#EXT-X-STREAM-INF')) return;
    const a = attrs(l), uri = L.slice(i + 1).find(x => x && !x.startsWith('#'));
    if (uri && (!pick || (+a.BANDWIDTH || 0) > pick.bw)) pick = { bw: +a.BANDWIDTH || 0, uri, audio: a.AUDIO };
  });
  if (!pick) return { video: base, audio: null };
  let audio = null;
  if (pick.audio) {
    const g = L.filter(l => l.startsWith('#EXT-X-MEDIA:')).map(attrs).filter(a => a.TYPE === 'AUDIO' && a['GROUP-ID'] === pick.audio);
    const a = g.find(x => x.DEFAULT === 'YES') || g[0];
    if (a && a.URI) audio = abs(base, a.URI);  // no URI = the sound is already inside the video
  }
  return { video: abs(base, pick.uri), audio };
}

/** Segments of a media playlist: {seq,url,range,key:{url,iv}|null,map:{url,range}|null} */
function media(base, text) {
  let seq = 0, key = null, map = null, range = null, off = 0, drm = false, target = 6, ended = false;
  const segs = [];
  const rng = (v, next) => { const [n, o] = v.split('@').map(Number); const s = Number.isFinite(o) ? o : next; return [s, s + n - 1]; };
  for (let l of text.split(/\r?\n/)) {
    l = l.trim();
    if (!l) continue;
    if (l.startsWith('#EXT-X-MEDIA-SEQUENCE:')) seq = parseInt(l.split(':')[1], 10) || 0;
    else if (l.startsWith('#EXT-X-TARGETDURATION:')) target = parseInt(l.split(':')[1], 10) || 6;
    else if (l.startsWith('#EXT-X-ENDLIST')) ended = true;
    else if (l.startsWith('#EXT-X-KEY')) {
      const a = attrs(l);
      if (a.METHOD === 'AES-128' && a.URI) key = { url: abs(base, a.URI), iv: a.IV || null };
      else { key = null; if (a.METHOD !== 'NONE') drm = true; }
    } else if (l.startsWith('#EXT-X-MAP')) { const a = attrs(l); map = { url: abs(base, a.URI), range: a.BYTERANGE ? rng(a.BYTERANGE, 0) : null }; }
    else if (l.startsWith('#EXT-X-BYTERANGE:')) { range = rng(l.slice(17), off); off = range[1] + 1; }
    else if (!l.startsWith('#')) { segs.push({ seq: seq++, url: abs(base, l), range, key, map }); if (!range) off = 0; range = null; }
  }
  return { segs, target, ended, drm };
}

/** 16-byte IV: the one in the playlist, or the segment number when there is none. */
function iv(k, seq) {
  if (k.iv) return Buffer.from(k.iv.replace(/^0x/i, '').padStart(32, '0'), 'hex');
  const b = Buffer.alloc(16); b.writeBigUInt64BE(BigInt(seq), 8); return b;
}

module.exports = { isMaster, best, media, iv };
