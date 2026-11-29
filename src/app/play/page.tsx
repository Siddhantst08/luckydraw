import { requireFriend } from "@/lib/session";
import { db } from "@/lib/supabase";
import { humorFor } from "@/lib/humor";
import { flagEmoji, themeFor } from "@/lib/themes";
import { SpinPanel } from "@/components/SpinPanel";
import { logout } from "@/app/actions/auth";
import { SoundToggle } from "@/components/SoundToggle";
import type { Draw, DrawOption, DrawResult, Friend } from "@/lib/types";

export const metadata = { title: "Your lucky draw" };

export default async function PlayPage() {
  const me = await requireFriend();
  const t = themeFor(me.nationality);

  const [{ data: dr }, { data: fr }, humor] = await Promise.all([
    db.from("draws").select("*").eq("group_id", me.group_id).order("created_at", { ascending: false }),
    db.from("friends").select("*").eq("group_id", me.group_id),
    humorFor(me.nationality),
  ]);
  const draws = (dr as Draw[]) ?? [], friends = (fr as Friend[]) ?? [];
  const ids = draws.map((d) => d.id);
  const [{ data: op }, { data: rs }] = ids.length ? await Promise.all([
    db.from("draw_options").select("*").in("draw_id", ids).order("sort"),
    db.from("draw_results").select("*").in("draw_id", ids),
  ]) : [{ data: [] }, { data: [] }];
  const options = (op as DrawOption[]) ?? [], results = (rs as DrawResult[]) ?? [];
  const colors = [t.primary, t.secondary, t.accent, darken(t.primary)].map(readable);

  return (
    <main className="min-h-screen text-neutral-900" style={{
      background: `color-mix(in srgb, ${t.primary} 7%, #fff)`,
      ["--primary" as string]: readable(t.primary),
    }}>
      <header className="relative overflow-hidden text-white" style={{ background: `linear-gradient(135deg, ${t.primary}, ${t.accent})` }}>
        <div aria-hidden className="absolute inset-0 select-none break-all text-6xl leading-[1.6] tracking-[1.5rem] opacity-10">
          {Array.from({ length: 40 }, (_, i) => t.motif[i % t.motif.length]).join(" ")}
        </div>
        <div className="relative mx-auto flex max-w-4xl items-center justify-between gap-4 px-6 py-12">
          <div>
            <h1 className="text-4xl font-extrabold sm:text-5xl">{t.greeting}, {me.name}! {t.flag}</h1>
            <p className="mt-2 opacity-90">Representing {t.country}</p>
          </div>
          <div className="flex items-center gap-2"><SoundToggle /><form action={logout}><button className="rounded-full bg-white/20 px-4 py-1.5 text-sm backdrop-blur hover:bg-white/30">Log out</button></form></div>
        </div>
        <div className="h-2" style={{ background: `linear-gradient(90deg, ${t.primary}, ${t.secondary}, ${t.accent})` }} />
      </header>

      <div className="mx-auto max-w-4xl space-y-14 px-6 py-12">
        {draws.length === 0 && <p className="text-center opacity-60">No draws yet — check back soon.</p>}
        {draws.map((d, idx) => {
          const mine = results.find((r) => r.draw_id === d.id && r.friend_id === me.id);
          const all = results.filter((r) => r.draw_id === d.id);
          const spunIds = new Set(all.filter((r) => r.spun_at).map((r) => r.friend_id));
          const remaining = friends.filter((f) => !spunIds.has(f.id));
          const everyoneSpun = remaining.length === 0;
          const opts = options.filter((o) => o.draw_id === d.id);
          return (
            <section key={d.id} className="space-y-6">
              <h2 className="text-center text-2xl font-bold">
                {d.name} {idx === 0 ? <span className="ml-2 rounded-full px-3 py-0.5 text-xs text-white" style={{ background: "var(--primary)" }}>latest</span> : <span className="text-sm font-normal opacity-50">past</span>}
              </h2>
              <SpinPanel drawId={d.id} motif={t.motif} colors={colors}
                cuisines={opts.filter((o) => o.kind === "cuisine")} cities={opts.filter((o) => o.kind === "city")}
                existing={mine?.spun_at ? { cuisine: mine.cuisine, city: mine.city } : null}>
                {everyoneSpun ? (
                  <div className="mx-auto max-w-md rounded-2xl bg-white p-4 shadow">
                    <h3 className="mb-2 text-center text-sm font-bold uppercase tracking-wide opacity-60">Everyone’s results</h3>
                    <ul className="divide-y text-sm">
                      {friends.map((f) => {
                        const r = all.find((x) => x.friend_id === f.id)!;
                        return <li key={f.id} className="flex gap-2 py-2"><span>{flagEmoji(f.nationality)}</span><b className="w-28">{f.name}</b><span>{r.cuisine} × {r.city}</span></li>;
                      })}
                    </ul>
                  </div>
                ) : (
                  <p className="text-center text-sm opacity-70" data-testid="remaining">
                    <b>{remaining.length} out of {friends.length}</b> friends still {remaining.length === 1 ? "has" : "have"} to spin
                    {remaining.length > 0 && <>: {remaining.map((f) => f.name).join(", ")}</>}
                  </p>
                )}
              </SpinPanel>
            </section>
          );
        })}

        {(humor.joke || humor.memes.length > 0 || humor.gifs.length > 0) && (
          <section className="space-y-4">
            <h2 className="text-center text-xl font-bold">😂 Because you’re from {t.country}</h2>
            {humor.joke && <p className="mx-auto max-w-xl rounded-2xl bg-white p-4 text-center italic shadow">“{humor.joke}”</p>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[...humor.memes.map((m) => m.url), ...humor.gifs].map((u) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={u} src={u} alt="" loading="lazy" referrerPolicy="no-referrer" className="aspect-square w-full rounded-2xl bg-white object-cover shadow" />
              ))}
            </div>
            {(humor.memes.length > 0 || humor.gifs.length > 0) && <p className="text-center text-xs opacity-40">Powered by humorapi.com</p>}
          </section>
        )}
      </div>
    </main>
  );
}

function hex(c: string) { const m = /^#?([0-9a-f]{6})$/i.exec(c); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
const toHex = (v: number[]) => `#${v.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")}`;
function darken(c: string) { const v = hex(c); return v ? toHex(v.map((x) => x * 0.6)) : c; }
/** Keep colours dark enough for white text. */
function readable(c: string) { const v = hex(c); if (!v) return c; const l = (0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]) / 255; return l > 0.62 ? toHex(v.map((x) => x * 0.6)) : c; }
