"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { COUNTRIES, cuisineFor, flagEmoji } from "@/lib/themes";
import { createLuckyDraw } from "@/app/actions/create";
import { analyze } from "@/lib/assign";
import { DrawFields } from "./DrawFields";
import type { DrawInput, FriendInput } from "@/lib/types";

const input = "rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-violet-600";
const blank = (): FriendInput => ({ name: "", nationality: "", cuisine: "" });

export function CreateForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [friends, setFriends] = useState<FriendInput[]>([blank(), blank(), blank()]);
  const [draw, setDraw] = useState<DrawInput>({ name: "Draw 1", cuisines: ["", ""], cities: ["", ""], excludeOwn: true });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const named = friends.filter((f) => f.name.trim());
  const fin = named.map((f, i) => ({ id: String(i), own: f.cuisine.trim() || null }));
  const ok = !!name.trim() && named.every((f) => f.nationality) &&
    analyze({ friends: fin, cuisines: draw.cuisines, cities: draw.cities, excludeOwn: draw.excludeOwn }).ok;

  const setF = (i: number, p: Partial<FriendInput>) => setFriends((fs) => fs.map((f, j) => (j === i ? { ...f, ...p } : f)));

  async function submit() {
    setBusy(true); setError(undefined);
    const r = await createLuckyDraw({ name, friends: named, draw });
    if (r.token) router.push(`/manage/${r.token}`);
    else { setError(r.error); setBusy(false); }
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold">1. Name your lucky draw</h2>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Friends Europe Trip" className={`${input} w-full`} />
      </section>

      <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <div><h2 className="text-lg font-bold">2. Who’s playing?</h2>
          <p className="text-sm text-neutral-500">Add yourself too. Nationality styles each friend’s page and fills in their own cuisine.</p></div>
        {friends.map((f, i) => (
          <div key={i} className="flex flex-wrap gap-2">
            <input value={f.name} onChange={(e) => setF(i, { name: e.target.value })} placeholder="Name" className={`${input} min-w-32 flex-1`} />
            <select value={f.nationality} className={input}
              onChange={(e) => setF(i, { nationality: e.target.value, cuisine: cuisineFor(e.target.value) })}>
              <option value="">Nationality…</option>
              {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{flagEmoji(c.code)} {c.country}</option>)}
            </select>
            <input value={f.cuisine} onChange={(e) => setF(i, { cuisine: e.target.value })} placeholder="Own cuisine" className={`${input} w-36`} />
            <button type="button" aria-label="Remove" className="px-2 text-neutral-400 hover:text-red-600"
              onClick={() => setFriends((fs) => fs.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        <button type="button" onClick={() => setFriends([...friends, blank()])} className="text-sm font-semibold text-violet-700 hover:underline">+ Add friend</button>
      </section>

      <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold">3. First draw</h2>
        <DrawFields value={draw} onChange={setDraw} friends={fin} />
        <button type="button" className="text-xs text-neutral-500 underline"
          onClick={() => { const set = [...new Set(named.map((f) => f.cuisine.trim()).filter(Boolean))];
            setDraw({ ...draw, cuisines: [...new Set([...draw.cuisines.filter(Boolean), ...set])] }); }}>
          Add my friends’ cuisines to the cuisine wheel
        </button>
      </section>

      {error && <p className="text-sm text-red-600">{error}</p>}
      <button onClick={submit} disabled={!ok || busy}
        className="w-full rounded-xl bg-violet-700 py-3.5 text-lg font-bold text-white shadow hover:bg-violet-800 disabled:opacity-40">
        {busy ? "Creating…" : "Create lucky draw & get login codes"}
      </button>
    </div>
  );
}
