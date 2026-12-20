# apbassi.com

Astro site: the homepage (`src/pages/index.astro`) and the music journal at `/music/`.
Pushing to `main` builds and publishes it through `.github/workflows/deploy.yml`.

## Writing a music journal post

- Create `src/content/posts/YYYY-MM-DD-slug.md`. The slug is the title in lowercase words
  joined by hyphens, so the URL matches the title: "Top Albums: Winter 2027" is
  `2027-03-20-top-albums-winter-2027.md`, "Top Artists: 2026—2027" is
  `2027-05-13-top-artists-2026-2027.md`. The post is served at `/music/YYYY/MM/slug/`.
- Front matter:
  ```yaml
  ---
  title: "Top Albums: Winter 2027"
  date: 2027-03-20
  cover: ../../assets/media/2027/03/cover.jpg   # optional
  description: "One line for search results"     # optional
  ---
  ```
- Images go in `src/assets/media/YYYY/MM/` and are referenced from the post with a relative
  path (`../../assets/media/YYYY/MM/name.jpg`). Astro converts them to WebP at build time.
- Write the body in my own voice from what I give you; don't invent opinions or listening
  history. The seasonal lists follow the format of the existing posts: numbered bold
  `**N. Album - Artist**` lines, a short note under some of them (end the bold line with `\`
  so the note sits right under it), then an **Honorable Mentions** list.
- Check it with `npm run build` (Node 24, see `.nvmrc`) or preview with `npm run dev`
  before committing.
