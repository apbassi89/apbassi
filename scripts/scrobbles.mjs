// Fetches how many tracks I played each month for the last 12 months from Last.fm,
// and saves them to src/data/scrobbles.json for the homepage chart.
//
// Runs before every build (see package.json). Needs LASTFM_API_KEY, which the deploy
// workflow passes in from the repo's Actions secrets. Without a key, or if Last.fm is
// down, it leaves the saved file alone so the build still works.

import { readFile, writeFile } from 'node:fs/promises';

const FILE = new URL('../src/data/scrobbles.json', import.meta.url);
const USER = process.env.LASTFM_USER || 'sandrob57';
const KEY = process.env.LASTFM_API_KEY;
const MONTHS = 12;

if (!KEY) {
  console.log('scrobbles: no LASTFM_API_KEY, keeping the saved numbers');
  process.exit(0);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Tracks played from `from` up to (not including) `to`. Last.fm reports the total for the range. */
async function plays(from, to) {
  const url = new URL('https://ws.audioscrobbler.com/2.0/');
  url.search = new URLSearchParams({
    method: 'user.getrecenttracks',
    user: USER,
    from: String(Math.floor(from / 1000)),
    to: String(Math.floor(to / 1000) - 1),
    limit: '1',
    api_key: KEY,
    format: 'json',
  });
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'apbassi.com build' } });
      const body = await res.json();
      if (!res.ok || body.error) throw new Error(body.message || `HTTP ${res.status}`);
      return Number(body.recenttracks['@attr'].total);
    } catch (err) {
      if (attempt === 3) throw err;
      await sleep(1000 * attempt);
    }
  }
}

try {
  const now = new Date();
  const months = [];
  for (let i = MONTHS - 1; i >= 0; i--) {
    const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1);
    const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 1);
    const month = new Date(start).toISOString().slice(0, 7);
    months.push({ month, plays: await plays(start, end) });
    await sleep(250); // Last.fm asks for no more than a few requests a second
  }
  const data = { user: USER, updated: now.toISOString(), months };
  await writeFile(FILE, JSON.stringify(data, null, 2) + '\n');
  console.log(`scrobbles: saved ${months.map((m) => `${m.month}=${m.plays}`).join(' ')}`);
} catch (err) {
  const saved = JSON.parse(await readFile(FILE, 'utf8').catch(() => '{}'));
  console.warn(`scrobbles: couldn't reach Last.fm (${err.message}); keeping the numbers from ${saved.updated ?? 'before'}`);
}
