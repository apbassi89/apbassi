import type { APIRoute } from 'astro';
import { allPosts, postPath } from '../posts';

/** Every page search engines should know about: the homepage, the music journal and each post. */
export const GET: APIRoute = async ({ site }) => {
  const posts = await allPosts();
  const url = (path: string, lastmod?: Date) =>
    `  <url><loc>${new URL(path, site)}</loc>${lastmod ? `<lastmod>${lastmod.toISOString().slice(0, 10)}</lastmod>` : ''}</url>`;
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    url('/'),
    url('/music/', posts[0]?.data.date),
    ...posts.map((p) => url(postPath(p), p.data.date)),
    '</urlset>',
    '',
  ].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
