import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'posts'>;

/** Files are named YYYY-MM-DD-slug.md; the URL is /music/YYYY/MM/slug/ from the post's date. */
export function postPath(post: Post): string {
  const d = post.data.date;
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const slug = post.id.replace(/^\d{4}-\d{2}-\d{2}-/, '');
  return `/music/${year}/${month}/${slug}/`;
}

export function formatDate(d: Date): string {
  return d.toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });
}

/** Newest first. */
export async function allPosts(): Promise<Post[]> {
  const posts = await getCollection('posts');
  return posts.sort((a, b) => b.data.date.getTime() - a.data.date.getTime() || b.id.localeCompare(a.id));
}

export function postYear(post: Post): number {
  return post.data.date.getUTCFullYear();
}

/**
 * The title without its trailing year, for places that already show the year:
 * "Top Albums: Fall 2026" becomes "Top Albums: Fall". Only a year right after a
 * word is dropped, so "Top Artists: 2025—2026" keeps its range.
 */
export function shortTitle(post: Post): string {
  return post.data.title.replace(new RegExp(`(?<=\\p{L})\\s+${postYear(post)}$`, 'u'), '');
}

/**
 * A short label for a cover on the homepage, where the year is already shown:
 * "Top Albums: Fall 2026" is just "Fall", "Top Artists: 2025—2026" is
 * "Top Artists", and anything else is its short title.
 */
export function coverLabel(post: Post): string {
  const title = post.data.title;
  const albums = title.match(/^Top Albums: (.+?) \d{4}$/);
  if (albums) return albums[1];
  if (title.startsWith('Top Artists:')) return 'Top Artists';
  return shortTitle(post).replace(/,\s*\d{4}\s*[-–—]\s*\d{4}$/, '');
}

/**
 * The view-transition name a post's cover carries on every page, so moving
 * between pages carries the cover from one spot to the other. Set as
 * data-vt and applied by Base only while the cover is on screen.
 */
export function coverTransition(post: Post): string {
  return `cover-${post.id}`;
}

/**
 * A line for search results and link previews: the post's own description if
 * it has one, else one made from the title ("My favorite albums of spring 2026.",
 * "My most-played artists from May 2025 to May 2026."), else the first
 * paragraph, cut to fit.
 */
export function postDescription(post: Post): string {
  if (post.data.description) return post.data.description;
  const title = post.data.title;
  const albums = title.match(/^Top Albums: (Winter|Spring|Summer|Fall) (\d{4})$/);
  if (albums) return `My favorite albums of ${albums[1].toLowerCase()} ${albums[2]}.`;
  const artists = title.match(/^Top Artists: (\d{4})\s*[-–—]\s*(\d{4})$/);
  if (artists) return `My most-played artists from May ${artists[1]} to May ${artists[2]}.`;
  const para = (post.body ?? '').split(/\n\s*\n/).find((p) => /\w/.test(p) && !/^\s*(#|---|!\[)/.test(p)) ?? '';
  const text = para.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`\\]/g, '').replace(/\s+/g, ' ').trim();
  return text.length <= 160 ? text : `${text.slice(0, 157).replace(/\s+\S*$/, '')}…`;
}

/** Month and day only, e.g. "December 16", for lists grouped by year. */
export function formatMonthDay(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/** Posts grouped by year, newest year first; each year's posts oldest first, so they read Winter to Fall. */
export async function postsByYear(): Promise<[number, Post[]][]> {
  const years = new Map<number, Post[]>();
  for (const post of await allPosts()) {
    const y = postYear(post);
    years.set(y, [post, ...(years.get(y) ?? [])]);
  }
  return [...years];
}
