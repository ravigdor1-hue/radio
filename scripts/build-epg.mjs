// Builds tv/epg.json (now/next TV guide for Israeli channels) from freetv.tv's public programme API.
// Runs in GitHub Actions on a schedule; the app reads the file from the same site, so no CORS issues.
import { writeFileSync } from 'node:fs';
const CH = { // tvg-id in the channel list -> freetv.tv live id
  'Kan11.il@SD': 3370462, 'Keshet12.il@SD': 3340020, 'Channel13.il@SD': 3328044, 'Now14.il@SD': 3457869,
  'KnessetChannel.il@SD': 3362990, 'KanEducational.il@SD': 3370497, 'Makan33.il@SD': 3371021
};
const iso = d => d.toISOString().slice(0, 16) + 'Z';
const now = new Date(), since = new Date(now.getTime() - 6 * 3600e3), till = new Date(now.getTime() + 36 * 3600e3);
const out = { updated: now.toISOString(), channels: {} };
let ok = 0;
for (const [id, live] of Object.entries(CH)) {
  const url = `https://web.freetv.tv/api/products/lives/programmes?liveId[]=${live}&since=${encodeURIComponent(iso(since))}&till=${encodeURIComponent(iso(till))}&lang=HEB&platform=BROWSER`;
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0', accept: 'application/json' } });
    const items = await r.json();
    out.channels[id] = items.filter(i => i.since && i.till).map(i => ({ t: i.title, s: i.since, e: i.till, d: (i.description || i.lead || '').slice(0, 300) }))
      .sort((a, b) => Date.parse(a.s) - Date.parse(b.s));
    console.log(id, r.status, out.channels[id].length);
    if (out.channels[id].length) ok++;
  } catch (e) { console.log(id, 'failed', e.message); }
}
if (!ok) { console.log('no data, keeping previous file'); process.exit(0); }
writeFileSync('tv/epg.json', JSON.stringify(out));
