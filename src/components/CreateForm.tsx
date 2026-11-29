"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { COUNTRIES, flagEmoji } from "@/lib/themes";
import { createLuckyDraw } from "@/app/actions/create";
import { analyze } from "@/lib/assign";
import { FieldsEditor } from "./FieldsEditor";
import { blankField } from "@/lib/fields";
import type { DrawInput } from "@/lib/types";

const input = "rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-violet-600";
type Row = { key: string; name: string; nationality: string };
let rowSeq = 0; // stable per-row keys (used for React keys and for "own value" lookups)
const blank = (): Row => ({ key: `k${rowSeq++}`, name: "", nationality: "" });

export function CreateForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [friends, setFriends] = useState<Row[]>(() => [blank(), blank(), blank()]);
  const [draw, setDraw] = useState<DrawInput>({ name: "Draw 1", fields: [blankField()] });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const named = friends.filter((f) => f.name.trim());
  const a = analyze({
    friends: named.map((f) => ({ id: f.key })),
    fields: draw.fields.map((f) => ({ name: f.name, allowDuplicates: f.allowDuplicates, excludeOwn: f.excludeOwn, options: f.options, own: f.own })),
  });
  const ok = !!name.trim() && named.every((f) => f.nationality) && a.ok;
  const setF = (key: string, p: Partial<Row>) => setFriends((fs) => fs.map((f) => (f.key === key ? { ...f, ...p } : f)));

  async function submit() {
    setBusy(true); setError(undefined);
    const r = await createLuckyDraw({ name, friends: named, draw });
    if (r.ok) router.push("/manage");
    else { setError(r.error); setBusy(false); }
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold">1. Name your lucky draw</h2>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Friends Europe Trip, Office Secret Santa" className={`${input} w-full`} />
      </section>

      <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <div><h2 className="text-lg font-bold">2. Who’s playing?</h2>
          <p className="text-sm text-neutral-500">Add yourself too. Nationality styles each friend’s page with their flag, colours and jokes.</p></div>
        {friends.map((f) => (
          <div key={f.key} className="flex flex-wrap gap-2">
            <input value={f.name} onChange={(e) => setF(f.key, { name: e.target.value })} placeholder="Name" className={`${input} min-w-32 flex-1`} />
            <select value={f.nationality} className={input} onChange={(e) => setF(f.key, { nationality: e.target.value })}>
              <option value="">Nationality…</option>
              {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{flagEmoji(c.code)} {c.country}</option>)}
            </select>
            <button type="button" aria-label="Remove friend" className="px-2 text-neutral-400 hover:text-red-600"
              onClick={() => setFriends((fs) => fs.filter((x) => x.key !== f.key))}>✕</button>
          </div>
        ))}
        <button type="button" onClick={() => setFriends([...friends, blank()])} className="text-sm font-semibold text-violet-700 hover:underline">+ Add friend</button>
      </section>

      <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <div><h2 className="text-lg font-bold">3. Design your wheels</h2>
          <p className="text-sm text-neutral-500">Create up to 7 wheels with any names you like. Each friend spins once and gets one pick from every wheel; nobody shares a pick on the same wheel.</p></div>
        <FieldsEditor value={draw} onChange={setDraw} friends={named} />
      </section>

      {error && <p className="text-sm text-red-600">{error}</p>}
      <button onClick={submit} disabled={!ok || busy}
        className="w-full rounded-xl bg-violet-700 py-3.5 text-lg font-bold text-white shadow hover:bg-violet-800 disabled:opacity-40">
        {busy ? "Creating…" : "Create lucky draw & get login codes"}
      </button>
    </div>
  );
}
