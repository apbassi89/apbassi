# apbassi.com

My personal homepage, and my music journal at `/music/`. Built with Astro and published to
GitHub Pages by `.github/workflows/deploy.yml` on every push to `main` and every night.

- **Homepage:** `src/pages/index.astro`, one page with its styles and scripts inline.
  The images, video and icons it uses live in `public/`.
- **Music journal:** posts are `src/content/posts/YYYY-MM-DD-slug.md`, served at
  `/music/YYYY/MM/slug/`. Images are in `src/assets/media/`; Astro resizes them to WebP at build time.
- **Write a post:** add a Markdown file to `src/content/posts/` (Claude can do this; see `CLAUDE.md`)
  and push to `main`, which republishes the site.
- **Last.fm on the homepage:** `scripts/lastfm.mjs` runs before each build. It picks five albums
  (the top album of the past 3 months, 6 months, 18 months, 4 years and all time, never repeating
  an artist) and works out how long I listened each month over the past year from each track's play
  count and length. It needs the `LASTFM_API_KEY` repository secret; the nightly build keeps both
  current. The committed `src/data/` files hold my hand-picked albums and sample listening numbers
  for local previews; the live homepage hides the chart until real numbers arrive.

## Run it locally

Needs Node 24 (see `.nvmrc`).

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # writes dist/
```

To fetch real Last.fm data locally, run `LASTFM_API_KEY=… npm run lastfm`.
