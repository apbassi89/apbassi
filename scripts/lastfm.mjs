// Refreshes the homepage's Last.fm data before each build (see package.json):
//
// - src/data/albums.json: five albums for the music block, one per time window
//   (past 3 months, 6 months, 18 months, 4 years, all time). Each window takes its
//   most-played album by an artist not already picked for an earlier window. Covers are
//   saved to public/img/albums/lastfm/ with a label color for the vinyl.
// - src/data/listening.json: how long I listened each month over the last 12 months,
//   worked out from each track's play count and length.
//
// Needs LASTFM_API_KEY, which the deploy workflow passes in from the repo's Actions
// secrets. Without a key, or if Last.fm is down, it leaves the saved files alone so
// the build still works.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const USER = process.env.LASTFM_USER || 'sandrob57';
const KEY = process.env.LASTFM_API_KEY;
const ALBUMS_FILE = new URL('../src/data/albums.json', import.meta.url);
const LISTENING_FILE = new URL('../src/data/listening.json', import.meta.url);
const COVERS_DIR = new URL('../public/img/albums/lastfm/', import.meta.url);
const COVERS_URL = '/img/albums/lastfm/';

/** Earlier windows win ties: an artist who tops two windows shows up in the first. */
const WINDOWS = [
  { label: 'past 3 months', period: '3month' },
  { label: 'past 6 months', period: '6month' },
  { label: 'past 18 months', months: 18 },
  { label: 'past 4 years', months: 48 },
  { label: 'all time', period: 'overall' },
];

/** Tracks without a length on Last.fm are looked up one by one, most-played first, up to this many. */
const MAX_TRACK_LOOKUPS = 300;

if (!KEY) {
  console.log('lastfm: no LASTFM_API_KEY, keeping the saved albums and listening time');
  process.exit(0);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = new Date();
const seconds = (ms) => String(Math.floor(ms / 1000));
const keyOf = (artist, name) => `${artist}\u0000${name}`.toLowerCase();

/** One Last.fm API call, with retries. Last.fm asks for no more than a few requests a second. */
async function api(method, params) {
  const url = new URL('https://ws.audioscrobbler.com/2.0/');
  url.search = new URLSearchParams({ method, user: USER, ...params, api_key: KEY, format: 'json' });
  for (let attempt = 1; ; attempt++) {
    await sleep(250);
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'apbassi.com build' } });
      const body = await res.json();
      if (!res.ok || body.error) throw new Error(`${method}: ${body.message || `HTTP ${res.status}`}`);
      return body;
    } catch (err) {
      if (attempt === 3) throw err;
      await sleep(1000 * attempt);
    }
  }
}

const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const artistName = (a) => (typeof a === 'string' ? a : a?.name ?? a?.['#text'] ?? '');

// ---------------------------------------------------------------------------
// Albums

/** The most-played albums in a window, most-played first: [{ artist, title, plays }]. */
async function topAlbums(win) {
  if (win.period) {
    const body = await api('user.gettopalbums', { period: win.period, limit: '100' });
    return list(body.topalbums?.album).map((a) => ({ artist: artistName(a.artist), title: a.name, plays: Number(a.playcount) }));
  }
  const from = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - win.months, now.getUTCDate());
  const body = await api('user.getweeklyalbumchart', { from: seconds(from), to: seconds(now.getTime()) });
  return list(body.weeklyalbumchart?.album)
    .map((a) => ({ artist: artistName(a.artist), title: a.name, plays: Number(a.playcount) }))
    .sort((a, b) => b.plays - a.plays);
}

/** A label color for the vinyl, picked from the cover. */
async function labelColor(image) {
  const size = 120;
  const { data } = await sharp(image).resize(size, size, { fit: 'cover' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = [];
  for (let i = 0; i < data.length; i += 3) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, l = (max + min) / 2, c = max - min;
    let h = 0;
    if (c) {
      const [rn, gn, bn] = [r / 255, g / 255, b / 255];
      h = max === rn ? ((gn - bn) / c + 6) % 6 : max === gn ? (bn - rn) / c + 2 : (rn - gn) / c + 4;
    }
    px.push({ r, g, b, h: h * 60, l, c });
  }
  // Group colorful pixels by hue and score each group by how vivid its strongest pixels are,
  // not by area, so a bright accent (a title, a stripe) can win over a big dull background.
  const groups = Array.from({ length: 18 }, () => []);
  for (const p of px) if (p.c > 0.25 && p.l > 0.2 && p.l < 0.8) groups[Math.floor(p.h / 20) % 18].push(p);
  const minCount = px.length * 0.002;
  let best = null, bestScore = 0;
  for (const g of groups) {
    if (g.length < minCount) continue;
    const top = g.sort((a, b) => b.c - a.c).slice(0, Math.max(12, Math.ceil(g.length * 0.2)));
    const score = top.reduce((sum, p) => sum + p.c, 0) / top.length;
    if (score > bestScore) { best = top; bestScore = score; }
  }
  const pool = best ?? (() => {
    // No real color: use the cover's light paper tone if it has one, else its average.
    const light = px.filter((p) => p.l > 0.7);
    return light.length >= px.length * 0.15 ? light : px;
  })();
  const avg = (k) => pool.reduce((sum, p) => sum + p[k], 0) / pool.length;
  return '#' + [avg('r'), avg('g'), avg('b')].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

/** Album page, cover and label color for one pick. */
async function dressAlbum(pick, index) {
  const body = await api('album.getinfo', { artist: pick.artist, album: pick.title, autocorrect: '1' });
  const info = body.album ?? {};
  const images = list(info.image).filter((i) => i['#text']);
  const art = images.at(-1)?.['#text'];
  const url = info.url || `https://www.last.fm/music/${encodeURIComponent(pick.artist)}/${encodeURIComponent(pick.title)}`;
  let cover;
  if (art) {
    // Last.fm serves bigger copies of the same image when asked for a bigger size in the path.
    for (const src of [art.replace(/\/i\/u\/[^/]+\//, '/i/u/600x600/'), art]) {
      const res = await fetch(src).catch(() => null);
      if (res?.ok) { cover = Buffer.from(await res.arrayBuffer()); break; }
    }
  }
  if (!cover) cover = await sharp({ create: { width: 600, height: 600, channels: 3, background: '#d9c6ab' } }).png().toBuffer();
  const file = `${index + 1}-${(pick.artist + '-' + pick.title).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)}.jpg`;
  await sharp(cover).resize(600, 600, { fit: 'cover' }).jpeg({ quality: 82, mozjpeg: true }).toFile(fileURLToPath(new URL(file, COVERS_DIR)));
  return { ...pick, url, image: COVERS_URL + file, color: await labelColor(cover) };
}

async function albums() {
  const picks = [];
  // One album per artist, so a second album by an artist already picked is skipped too.
  const takenArtists = new Set();
  for (const win of WINDOWS) {
    const ranked = (await topAlbums(win)).filter((a) => a.title && a.artist);
    const pick = ranked.find((a) => !takenArtists.has(a.artist.toLowerCase()));
    if (!pick) throw new Error(`no new artist to pick for the ${win.label}`);
    takenArtists.add(pick.artist.toLowerCase());
    const skipped = ranked.indexOf(pick);
    console.log(`lastfm: ${win.label}: ${pick.artist} – ${pick.title} (${pick.plays} plays${skipped ? `, skipped ${skipped} by artists already picked` : ''})`);
    picks.push({ range: win.label, ...pick });
  }
  await mkdir(COVERS_DIR, { recursive: true });
  const dressed = [];
  for (const [i, pick] of picks.entries()) dressed.push(await dressAlbum(pick, i));
  await writeFile(ALBUMS_FILE, JSON.stringify({ user: USER, updated: now.toISOString(), picks: dressed }, null, 2) + '\n');
}

// ---------------------------------------------------------------------------
// Listening time

async function listening() {
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1);
    const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 1);
    const body = await api('user.getweeklytrackchart', { from: seconds(start), to: String(Math.floor(end / 1000) - 1) });
    const tracks = list(body.weeklytrackchart?.track).map((t) => ({ key: keyOf(artistName(t.artist), t.name), artist: artistName(t.artist), name: t.name, plays: Number(t.playcount) }));
    months.push({ month: new Date(start).toISOString().slice(0, 7), tracks });
  }

  // Track lengths, in seconds. Last.fm's own top-tracks list carries them for most tracks.
  const lengths = new Map();
  for (let page = 1, pages = 1; page <= pages && page <= 10; page++) {
    const body = await api('user.gettoptracks', { period: '12month', limit: '1000', page: String(page) });
    pages = Number(body.toptracks?.['@attr']?.totalPages ?? 1);
    for (const t of list(body.toptracks?.track)) {
      const secs = Number(t.duration);
      if (secs > 0) lengths.set(keyOf(artistName(t.artist), t.name), secs);
    }
  }

  // Look up the rest one by one, most-played first.
  const totals = new Map();
  for (const m of months) for (const t of m.tracks) {
    const seen = totals.get(t.key) ?? { ...t, plays: 0 };
    seen.plays += t.plays;
    totals.set(t.key, seen);
  }
  const missing = [...totals.values()].filter((t) => !lengths.has(t.key)).sort((a, b) => b.plays - a.plays);
  for (const t of missing.slice(0, MAX_TRACK_LOOKUPS)) {
    try {
      const body = await api('track.getinfo', { artist: t.artist, track: t.name, autocorrect: '1' });
      const ms = Number(body.track?.duration);
      if (ms > 0) lengths.set(t.key, ms / 1000);
    } catch { /* unknown track: it gets the average length below */ }
  }

  // Anything still unknown counts as the average length of what I played.
  let knownPlays = 0, knownSecs = 0, allPlays = 0;
  for (const t of totals.values()) {
    allPlays += t.plays;
    if (lengths.has(t.key)) { knownPlays += t.plays; knownSecs += t.plays * lengths.get(t.key); }
  }
  if (!knownPlays) throw new Error('no track lengths found');
  const average = knownSecs / knownPlays;

  const result = months.map((m) => {
    const plays = m.tracks.reduce((sum, t) => sum + t.plays, 0);
    const secs = m.tracks.reduce((sum, t) => sum + t.plays * (lengths.get(t.key) ?? average), 0);
    return { month: m.month, plays, minutes: Math.round(secs / 60) };
  });
  await writeFile(LISTENING_FILE, JSON.stringify({ user: USER, updated: now.toISOString(), months: result }, null, 2) + '\n');
  console.log(`lastfm: track lengths known for ${Math.round((knownPlays / allPlays) * 100)}% of plays; the rest count as ${Math.round(average)}s each`);
  console.log(`lastfm: listening ${result.map((m) => `${m.month}=${Math.round(m.minutes / 60)}h/${m.plays}`).join(' ')}`);
}

// ---------------------------------------------------------------------------

for (const [name, task, file] of [['albums', albums, ALBUMS_FILE], ['listening time', listening, LISTENING_FILE]]) {
  try {
    await task();
  } catch (err) {
    const saved = JSON.parse(await readFile(file, 'utf8').catch(() => '{}'));
    console.warn(`lastfm: couldn't update ${name} (${err.message}); keeping the saved copy from ${saved.updated ?? 'before'}`);
  }
}
