import Link from "next/link";
import { db } from "@/lib/supabase";
import { requireMod } from "@/lib/session";
import { flagEmoji, themeFor } from "@/lib/themes";
import { CopyAll, CopyText, InviteButton } from "@/components/Share";
import { AddFriend, DrawEditor, FriendActions } from "@/components/ManageClient";
import { moderatorLogout } from "@/app/actions/auth";
import type { Draw, DrawOption, DrawResult, Friend } from "@/lib/types";

export const metadata = { title: "Dashboard · Lucky Draw" };

export default async function ManagePage() {
  const g = await requireMod();

  const [{ data: fr }, { data: dr }] = await Promise.all([
    db.from("friends").select("*").eq("group_id", g.id).order("created_at"),
    db.from("draws").select("*").eq("group_id", g.id).order("created_at", { ascending: false }),
  ]);
  const friends = (fr as Friend[]) ?? [], draws = (dr as Draw[]) ?? [];
  const ids = draws.map((d) => d.id);
  const [{ data: op }, { data: rs }] = ids.length ? await Promise.all([
    db.from("draw_options").select("*").in("draw_id", ids).order("sort"),
    db.from("draw_results").select("*").in("draw_id", ids),
  ]) : [{ data: [] }, { data: [] }];
  const options = (op as DrawOption[]) ?? [], results = (rs as DrawResult[]) ?? [];
  const started = draws.some((d) => d.assigned_at);
  const fin = friends.map((f) => ({ id: f.id, own: f.own_cuisine }));

  return (
    <main className="min-h-screen bg-neutral-50 text-neutral-900">
      <nav className="flex items-center gap-4 border-b bg-white px-6 py-3 text-sm">
        <Link href="/login" className="font-extrabold">🎰 Lucky Draw</Link>
        <span className="ml-auto text-neutral-500">Moderator dashboard</span>
        <form action={moderatorLogout}><button className="text-neutral-600 hover:underline">Sign out</button></form>
      </nav>
      <div className="mx-auto max-w-4xl space-y-10 p-6">
        <header className="space-y-3">
          <h1 className="text-3xl font-extrabold">{g.name}</h1>
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-4 py-3 text-amber-950">
            <span className="text-sm">🔑 Your moderator code (use <b>Dashboard</b> on the login page):</span>
            <code data-testid="moderator-code" className="rounded bg-white px-3 py-1 font-mono text-lg font-bold">{g.moderator_code}</code>
            <CopyText text={g.moderator_code} label="Copy code" />
          </div>
          <p className="text-xs text-neutral-500">Keep it private: anyone with this code can edit this lucky draw. Friends use their own codes below.</p>
        </header>

        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-bold">Friends &amp; login codes</h2>
            <span className="ml-auto"><CopyAll group={g.name} friends={friends.map((f) => ({ name: f.name, code: f.login_code }))} /></span>
          </div>
          <ul className="divide-y rounded-xl border bg-white">
            {friends.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 p-4">
                <span className="text-2xl">{flagEmoji(f.nationality)}</span>
                <div><b>{f.name}</b><div className="text-xs text-neutral-500">{themeFor(f.nationality).country}{f.own_cuisine ? ` · ${f.own_cuisine}` : ""}</div></div>
                <code className="ml-auto rounded bg-neutral-100 px-2 py-1 font-mono text-sm">{f.login_code}</code>
                <InviteButton group={g.name} name={f.name} code={f.login_code} />
                <FriendActions friend={f} />
              </li>
            ))}
          </ul>
          <AddFriend afterSpin={started} />
        </section>

        <section className="space-y-6">
          <h2 className="text-xl font-bold">Draws</h2>
          {draws.map((d) => {
            const o = options.filter((x) => x.draw_id === d.id);
            const r = results.filter((x) => x.draw_id === d.id);
            const spun = r.filter((x) => x.spun_at);
            const waiting = friends.filter((f) => !r.some((x) => x.friend_id === f.id));
            const freeCu = o.filter((x) => x.kind === "cuisine").length - r.length;
            const freeCi = o.filter((x) => x.kind === "city").length - r.length;
            const short = d.assigned_at && waiting.length > 0 && (freeCu < waiting.length || freeCi < waiting.length);
            return (
              <article key={d.id} className="space-y-4 rounded-2xl border bg-white p-5">
                <h3 className="text-lg font-bold">{d.name} <span className="text-sm font-normal text-neutral-500">· {spun.length}/{friends.length} spun</span></h3>
                {short && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    ⚠️ {waiting.length} friend{waiting.length > 1 ? "s" : ""} added after the draw started ({waiting.map((f) => f.name).join(", ")}) —
                    only {Math.max(freeCu, 0)} unused cuisine{freeCu === 1 ? "" : "s"} and {Math.max(freeCi, 0)} unused cit{freeCi === 1 ? "y" : "ies"} are left. Add more options below.
                  </p>
                )}
                <DrawEditor drawId={d.id} friends={fin} locked={!!d.assigned_at}
                  initial={{ name: d.name, excludeOwn: d.exclude_own,
                    cuisines: o.filter((x) => x.kind === "cuisine").map((x) => x.label),
                    cities: o.filter((x) => x.kind === "city").map((x) => x.label) }} />
                <div>
                  <h4 className="mb-1 text-sm font-bold">Who has drawn what</h4>
                  <ul className="divide-y rounded-lg border text-sm">
                    {friends.map((f) => {
                      const x = spun.find((s) => s.friend_id === f.id);
                      return (
                        <li key={f.id} className="flex gap-3 p-2.5">
                          <span className="w-32 font-semibold">{f.name}</span>
                          {x ? <span>{x.cuisine} × {x.city}</span> : <span className="text-neutral-400">hasn’t spun yet</span>}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </article>
            );
          })}
          <div className="space-y-3 rounded-2xl border border-dashed bg-white p-5">
            <h3 className="font-bold">➕ New draw for the same friends</h3>
            <DrawEditor friends={fin} initial={{ name: "", excludeOwn: true, cuisines: ["", ""], cities: ["", ""] }} />
          </div>
        </section>
      </div>
    </main>
  );
}
