import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/supabase";
import { groupByToken } from "@/lib/draws";
import { flagEmoji, themeFor } from "@/lib/themes";
import { CopyAll, CopyLink, InviteButton } from "@/components/Share";
import { AddFriend, DrawEditor, FriendActions } from "@/components/ManageClient";
import type { Draw, DrawOption, DrawResult, Friend } from "@/lib/types";

export const metadata = { title: "Moderator · Lucky Draw" };

export default async function ManagePage({ params }: PageProps<"/manage/[token]">) {
  const { token } = await params;
  const g = await groupByToken(token);
  if (!g) notFound();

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
  const locked = draws.some((d) => d.assigned_at);
  const fin = friends.map((f) => ({ id: f.id, own: f.own_cuisine }));

  return (
    <main className="min-h-screen bg-neutral-50 text-neutral-900">
      <nav className="flex items-center gap-4 border-b bg-white px-6 py-3 text-sm">
        <Link href="/login" className="font-extrabold">🎰 Lucky Draw</Link>
        <span className="ml-auto text-neutral-500">Moderator view</span>
      </nav>
      <div className="mx-auto max-w-4xl space-y-10 p-6">
        <header className="space-y-2">
          <h1 className="text-3xl font-extrabold">{g.name}</h1>
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            🔑 Bookmark this page — this private link is your only way back as moderator. Don’t share it with friends.
          </p>
          <CopyLink path={`/manage/${token}`} label="Copy moderator link" />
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
                <FriendActions token={token} friendId={f.id} locked={locked} />
              </li>
            ))}
          </ul>
          {locked ? <p className="text-xs text-neutral-500">🔒 Friends can’t be added or removed once someone has spun.</p> : <AddFriend token={token} />}
        </section>

        <section className="space-y-6">
          <h2 className="text-xl font-bold">Draws</h2>
          {draws.map((d) => {
            const o = options.filter((x) => x.draw_id === d.id);
            const r = results.filter((x) => x.draw_id === d.id);
            const spun = r.filter((x) => x.spun_at);
            return (
              <article key={d.id} className="space-y-4 rounded-2xl border bg-white p-5">
                <h3 className="text-lg font-bold">{d.name} <span className="text-sm font-normal text-neutral-500">· {spun.length}/{friends.length} spun</span></h3>
                <DrawEditor token={token} drawId={d.id} friends={fin} locked={!!d.assigned_at}
                  initial={{ name: d.name, excludeOwn: d.exclude_own,
                    cuisines: o.filter((x) => x.kind === "cuisine").map((x) => x.label),
                    cities: o.filter((x) => x.kind === "city").map((x) => x.label) }} />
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
              </article>
            );
          })}
          <div className="space-y-3 rounded-2xl border border-dashed bg-white p-5">
            <h3 className="font-bold">➕ New draw for the same friends</h3>
            <DrawEditor token={token} friends={fin}
              initial={{ name: "", excludeOwn: true, cuisines: ["", ""], cities: ["", ""] }} />
          </div>
        </section>
      </div>
    </main>
  );
}
