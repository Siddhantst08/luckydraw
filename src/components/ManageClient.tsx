"use client";
import { useState, useTransition } from "react";
import { addDraw, addFriend, addOption, deleteDraw, regenerateCode, removeFriend, saveDraw, updateFriend } from "@/app/actions/manage";
import { COUNTRIES, cuisineFor, flagEmoji } from "@/lib/themes";
import { DrawFields } from "./DrawFields";
import type { FriendIn } from "@/lib/assign";
import type { DrawInput, FriendInput } from "@/lib/types";

const btn = "rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-neutral-700 disabled:opacity-40";
const input = "rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm";

function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const run = (fn: () => Promise<{ error?: string }>, after?: () => void) =>
    start(async () => { const r = await fn(); setError(r.error); if (!r.error) after?.(); });
  return { pending, error, run };
}

function AddOptions({ drawId }: { drawId: string }) {
  const [cu, setCu] = useState(""), [ci, setCi] = useState("");
  const { pending, error, run } = useAction();
  return (
    <div className="space-y-2 rounded-lg bg-neutral-50 p-3 text-sm">
      <p className="font-semibold">Add more options <span className="font-normal text-neutral-500">(existing ones stay locked; new ones are used by friends who haven’t spun yet)</span></p>
      <div className="flex flex-wrap gap-2">
        <input value={cu} onChange={(e) => setCu(e.target.value)} placeholder="New cuisine" className={input} />
        <button className={btn} disabled={pending || !cu.trim()} onClick={() => run(() => addOption(drawId, "cuisine", cu), () => setCu(""))}>Add cuisine</button>
        <input value={ci} onChange={(e) => setCi(e.target.value)} placeholder="New city" className={input} />
        <button className={btn} disabled={pending || !ci.trim()} onClick={() => run(() => addOption(drawId, "city", ci), () => setCi(""))}>Add city</button>
      </div>
      {error && <p className="text-red-600">{error}</p>}
    </div>
  );
}

export function DrawEditor({ drawId, initial, friends, locked }: {
  drawId?: string; initial: DrawInput; friends: FriendIn[]; locked?: boolean;
}) {
  const [v, setV] = useState(initial);
  const { pending, error, run } = useAction();
  const isNew = !drawId;
  return (
    <div className="space-y-3">
      {locked && <p className="rounded-lg bg-neutral-100 px-3 py-2 text-sm">🔒 Someone has already spun, so the existing options can’t change.</p>}
      <DrawFields value={v} onChange={setV} friends={friends} disabled={locked} />
      {locked && drawId && <AddOptions drawId={drawId} />}
      {!locked && (
        <div className="flex items-center gap-3">
          <button className={btn} disabled={pending}
            onClick={() => run(() => (isNew ? addDraw(v) : saveDraw(drawId!, v)), isNew ? () => setV({ ...initial, name: "" }) : undefined)}>
            {isNew ? "Create draw" : "Save changes"}
          </button>
          {!isNew && <button className="text-sm text-red-600 hover:underline" disabled={pending}
            onClick={() => confirm("Delete this draw?") && run(() => deleteDraw(drawId!))}>Delete draw</button>}
          {error && <span className="text-sm text-red-600">{error}</span>}
        </div>
      )}
    </div>
  );
}

function CountrySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <select value={value} className={input} onChange={(e) => onChange(e.target.value)}>
      <option value="">Nationality…</option>
      {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{flagEmoji(c.code)} {c.country}</option>)}
    </select>
  );
}

export function FriendActions({ friend }: { friend: { id: string; name: string; nationality: string; own_cuisine: string | null } }) {
  const { pending, error, run } = useAction();
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState<FriendInput>({ name: friend.name, nationality: friend.nationality, cuisine: friend.own_cuisine ?? "" });
  if (edit) return (
    <span className="flex w-full flex-wrap items-center gap-2">
      <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={input} aria-label="Name" />
      <CountrySelect value={f.nationality} onChange={(v) => setF({ ...f, nationality: v, cuisine: cuisineFor(v) || f.cuisine })} />
      <input value={f.cuisine} onChange={(e) => setF({ ...f, cuisine: e.target.value })} placeholder="Own cuisine" className={`${input} w-36`} />
      <button className={btn} disabled={pending} onClick={() => run(() => updateFriend(friend.id, f), () => setEdit(false))}>Save</button>
      <button className="text-xs text-neutral-500 hover:underline" onClick={() => setEdit(false)}>Cancel</button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
  return (
    <span className="inline-flex items-center gap-2 text-xs">
      <button disabled={pending} className="text-neutral-600 hover:underline" onClick={() => setEdit(true)}>Edit</button>
      <button disabled={pending} className="text-neutral-500 hover:underline"
        onClick={() => confirm("Generate a new code? The old one stops working.") && run(() => regenerateCode(friend.id))}>New code</button>
      <button disabled={pending} className="text-red-600 hover:underline"
        onClick={() => confirm(`Remove ${friend.name}? Any cuisine and city they drew becomes free again.`) && run(() => removeFriend(friend.id))}>Remove</button>
      {error && <span className="text-red-600">{error}</span>}
    </span>
  );
}

export function AddFriend({ afterSpin }: { afterSpin: boolean }) {
  const [f, setF] = useState<FriendInput>({ name: "", nationality: "", cuisine: "" });
  const { pending, error, run } = useAction();
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Name" className={input} />
        <CountrySelect value={f.nationality} onChange={(v) => setF({ ...f, nationality: v, cuisine: cuisineFor(v) })} />
        <input value={f.cuisine} onChange={(e) => setF({ ...f, cuisine: e.target.value })} placeholder="Own cuisine" className={`${input} w-36`} />
        <button className={btn} disabled={pending} onClick={() => run(() => addFriend(f), () => setF({ name: "", nationality: "", cuisine: "" }))}>Add friend</button>
        {error && <span className="text-sm text-red-600">{error}</span>}
      </div>
      {afterSpin && <p className="text-xs text-neutral-500">Draws have started: a new friend sees every option on the wheel but can only land on what’s left.</p>}
    </div>
  );
}
