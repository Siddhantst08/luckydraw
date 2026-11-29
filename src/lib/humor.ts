import "server-only";
import { themeFor } from "./themes";
import { builtInJoke } from "./jokes";

// Humor API (https://humorapi.com, client repo ddsky/humor-api-clients). Server-side only so the key never
// reaches the browser. Without HUMOR_API_KEY the funny section is simply hidden.
const BASE = "https://api.humorapi.com";
export type Humor = { memes: { url: string; description?: string }[]; gifs: string[]; joke: string | null };

async function call<T>(path: string, params: Record<string, string | number>): Promise<T | null> {
  const key = process.env.HUMOR_API_KEY;
  if (!key) return null;
  const qs = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), "api-key": key });
  try {
    const res = await fetch(`${BASE}${path}?${qs}`, { next: { revalidate: 60 * 60 * 24 } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch { return null; }
}

/** Always returns something: API memes/GIFs/joke when available, otherwise a built-in joke for the country. */
export async function humorFor(nationality: string): Promise<Humor> {
  const { country } = themeFor(nationality);
  const fallback = builtInJoke(nationality);
  if (!process.env.HUMOR_API_KEY || country === "the world") return { memes: [], gifs: [], joke: fallback };
  const [memes, gifs, jokes] = await Promise.all([
    call<{ memes?: { url: string; description?: string; type?: string }[] }>("/memes/search", { keywords: country, "media-type": "image", number: 6, "min-rating": 5 }),
    call<{ images?: { url: string }[] }>("/gif/search", { query: `${country} funny`, number: 6 }),
    call<{ jokes?: { joke: string }[] }>("/jokes/search", { keywords: country, "exclude-tags": "nsfw,racist,sexist,dark,political,religious,jewish", number: 3, "max-length": 250 }),
  ]);
  return {
    memes: (memes?.memes ?? []).filter((m) => m.url && !/\.(mp4|webm)$/i.test(m.url)).slice(0, 6),
    gifs: (gifs?.images ?? []).map((g) => g.url).filter(Boolean).slice(0, 6),
    joke: jokes?.jokes?.[0]?.joke ?? fallback,
  };
}
