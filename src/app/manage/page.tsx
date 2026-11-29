import Link from "next/link";
import { db } from "@/lib/supabase";
import { loadDraws } from "@/lib/draws";
import { requireMod } from "@/lib/session";
import { flagEmoji, themeFor } from "@/lib/themes";
import { CopyAll, CopyText, InviteButton } from "@/components/Share";
import { AddFriend, DrawEditor, FriendActions } from "@/components/ManageClient";
import { blankField } from "@/lib/fields";
import { moderatorLogout } from "@/app/actions/auth";
import type { Friend } from "@/lib/types";

export const metadata = { title: "Dashboard · Lucky Draw" };

export default async function ManagePage() {
  const g = await requireMod();

  const [{ data: fr }, { draws, fields, options, own, results, picks }] = await Promise.all([
    db.from("friends").select("*").eq("group_id", g.id).order("created_at"),
    loadDraws(g.id),
  ]);
  const friends = (fr as Friend[]) ?? [];
  const started = draws.some((d) => d.assigned_at);
  const editorFriends = friends.map((f) => ({ key: f.id, name: f.name, nationality: f.nationality }));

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
                <div><b>{f.name}</b><div className="text-xs text-neutral-500">{themeFor(f.nationality).country}</div></div>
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
            const dFields = fields.filter((f) => f.draw_id === d.id);
            const r = results.filter((x) => x.draw_id === d.id);
            const spun = r.filter((x) => x.spun_at);
            const waiting = friends.filter((f) => !r.some((x) => x.friend_id === f.id));
            const dPicks = picks.filter((p) => p.draw_id === d.id);
            const shortOn = d.assigned_at && waiting.length > 0
              ? dFields.filter((f) => options.filter((o) => o.field_id === f.id).length - dPicks.filter((p) => p.field_id === f.id).length < waiting.length) : [];
            const valuesOf = (resultId: string) => dFields.map((f) => `${f.name}: ${picks.find((p) => p.result_id === resultId && p.field_id === f.id)?.label ?? "?"}`).join(" · ");
            return (
              <article key={d.id} className="space-y-4 rounded-2xl border bg-white p-5">
                <h3 className="text-lg font-bold">{d.name} <span className="text-sm font-normal text-neutral-500">· {spun.length}/{friends.length} spun · {dFields.length} wheel{dFields.length === 1 ? "" : "s"}</span></h3>
                {shortOn.length > 0 && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    ⚠️ {waiting.length} friend{waiting.length > 1 ? "s" : ""} added after the draw started ({waiting.map((f) => f.name).join(", ")}) —
                    not enough unused options are left on: {shortOn.map((f) => f.name).join(", ")}. Add more options below.
                  </p>
                )}
                <DrawEditor drawId={d.id} friends={editorFriends} locked={!!d.assigned_at} fields={dFields}
                  initial={{ name: d.name, fields: dFields.map((f) => ({
                    name: f.name, allowDuplicates: f.allow_duplicates, excludeOwn: f.exclude_own,
                    options: options.filter((o) => o.field_id === f.id).map((o) => o.label),
                    own: Object.fromEntries(own.filter((x) => x.field_id === f.id).map((x) => [x.friend_id, x.value])),
                  })) }} />
                <div>
                  <h4 className="mb-1 text-sm font-bold">Who has drawn what</h4>
                  <ul className="divide-y rounded-lg border text-sm">
                    {friends.map((f) => {
                      const x = spun.find((s) => s.friend_id === f.id);
                      return (
                        <li key={f.id} className="flex flex-wrap gap-3 p-2.5">
                          <span className="w-32 font-semibold">{f.name}</span>
                          {x ? <span>{valuesOf(x.id)}</span> : <span className="text-neutral-400">hasn’t spun yet</span>}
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
            <DrawEditor friends={editorFriends} initial={{ name: "", fields: [blankField()] }} />
          </div>
        </section>
      </div>
    </main>
  );
}
