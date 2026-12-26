// A small live channel made with ffmpeg, served over http, in the shapes real channels come in.
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), crypto = require('crypto'), { execFileSync, spawn } = require('child_process');
const ffmpeg = process.env.MC_FFMPEG || require('ffmpeg-static');  // MC_FFMPEG: the Linux build in that package crashes on .ts files
const SRC = ['-re', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100'];
const ENC = ['-c:v', 'libx264', '-preset', 'ultrafast', '-g', '25', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '64k'];

function channel(kind) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-hls-')), hls = ['-f', 'hls', '-hls_time', '1', '-hls_list_size', '6', '-hls_flags', 'delete_segments'];
  let args;
  if (kind === 'aes') {
    fs.writeFileSync(path.join(dir, 'k.bin'), crypto.randomBytes(16)); fs.writeFileSync(path.join(dir, 'k.info'), `k.bin\n${path.join(dir, 'k.bin')}\n`);
    args = [...SRC, ...ENC, ...hls, '-hls_key_info_file', path.join(dir, 'k.info'), 'live.m3u8'];
  } else if (kind === 'split') args = [...SRC, '-map', '0:v', '-map', '1:a', ...ENC, ...hls, '-hls_segment_type', 'fmp4', '-master_pl_name', 'live.m3u8', '-var_stream_map', 'a:0,agroup:snd,default:yes v:0,agroup:snd', 'v%v.m3u8'];
  else args = [...SRC, ...ENC, ...hls, 'live.m3u8'];
  const p = spawn(ffmpeg, ['-loglevel', 'error', ...args], { cwd: dir, stdio: ['ignore', 'ignore', 'inherit'] });
  process.on('exit', () => p.kill());
  const srv = http.createServer((q, r) => {
    const f = path.join(dir, path.basename(new URL(q.url, 'http://x').pathname));
    fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'Access-Control-Allow-Origin': '*', 'Content-Type': f.endsWith('m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t' }); r.end(b); });
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', async () => {
    const need = kind === 'split' ? 'v1.m3u8' : 'live.m3u8';
    while (!fs.existsSync(path.join(dir, need)) || !fs.existsSync(path.join(dir, 'live.m3u8'))) await new Promise(r => setTimeout(r, 200));
    ok({ url: `http://127.0.0.1:${srv.address().port}/live.m3u8`, stop() { p.kill(); srv.close(); srv.closeAllConnections(); setTimeout(() => fs.rmSync(dir, { recursive: true, force: true }), 500).unref(); } });
  }));
}
/** What ffmpeg says is in a file. */
function info(f) { try { execFileSync(ffmpeg, ['-hide_banner', '-i', f], { stdio: 'pipe' }); } catch (e) { return String(e.stderr); } return ''; }
/** Decodes the whole file; returns the errors. */
function errors(f) { const r = require('child_process').spawnSync(ffmpeg, ['-v', 'error', '-i', f, '-f', 'null', '-']); return String(r.stderr); }
module.exports = { channel, info, errors, ffmpeg };
