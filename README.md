# apbassi.com

My personal homepage, and my music journal at `/music/`. Built with Astro and published to
GitHub Pages by `.github/workflows/deploy.yml` on every push to `main` and every night.

- **Homepage:** `src/pages/index.astro`, one page with its styles and scripts inline.
  The images, video and icons it uses live in `public/`.
- **Music journal:** posts are `src/content/posts/YYYY-MM-DD-slug.md`, served at
  `/music/YYYY/MM/slug/`. Images are in `src/assets/media/`; Astro resizes them to WebP at build time.
- **Write a post:** add a Markdown file to `src/content/posts/` (Claude can do this; see `CLAUDE.md`)
  and push to `main`, which republishes the site.
- **Tracks played each month:** `scripts/scrobbles.mjs` runs before each build and saves the last
  12 months of Last.fm play counts to `src/data/scrobbles.json`. It needs the `LASTFM_API_KEY`
  repository secret, and the nightly build keeps the homepage chart current. The committed file holds
  sample numbers for local previews; the live homepage hides the chart until real numbers arrive.

## Run it locally

Needs Node 24 (see `.nvmrc`).

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # writes dist/
```

To fetch real Last.fm numbers locally, run `LASTFM_API_KEY=… npm run scrobbles`.
