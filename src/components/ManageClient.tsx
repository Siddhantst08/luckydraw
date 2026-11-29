"use client";
import { useState, useTransition } from "react";
import { addDraw, addFriend, deleteDraw, regenerateCode, removeFriend, saveDraw } from "@/app/actions/manage";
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

export function DrawEditor({ token, drawId, initial, friends, locked, existingResultsNote }: {
  token: string; drawId?: string; initial: DrawInput; friends: FriendIn[]; locked?: boolean; existingResultsNote?: string;
}) {
  const [v, setV] = useState(initial);
  const { pending, error, run } = useAction();
  const isNew = !drawId;
  return (
    <div className="space-y-3">
      {locked && <p className="rounded-lg bg-neutral-100 px-3 py-2 text-sm">🔒 {existingResultsNote ?? "Locked: someone has already spun."}</p>}
      <DrawFields value={v} onChange={setV} friends={friends} disabled={locked} />
      {!locked && (
        <div className="flex items-center gap-3">
          <button className={btn} disabled={pending}
            onClick={() => run(() => (isNew ? addDraw(token, v) : saveDraw(token, drawId!, v)),
              isNew ? () => setV({ ...initial, name: "" }) : undefined)}>
            {isNew ? "Create draw" : "Save changes"}
          </button>
          {!isNew && <button className="text-sm text-red-600 hover:underline" disabled={pending}
            onClick={() => confirm("Delete this draw?") && run(() => deleteDraw(token, drawId!))}>Delete draw</button>}
          {error && <span className="text-sm text-red-600">{error}</span>}
        </div>
      )}
    </div>
  );
}

export function FriendActions({ token, friendId, locked }: { token: string; friendId: string; locked: boolean }) {
  const { pending, error, run } = useAction();
  return (
    <span className="inline-flex items-center gap-2 text-xs">
      <button disabled={pending} className="text-neutral-500 hover:underline"
        onClick={() => confirm("Generate a new code? The old one stops working.") && run(() => regenerateCode(token, friendId))}>New code</button>
      {!locked && <button disabled={pending} className="text-red-600 hover:underline"
        onClick={() => confirm("Remove this friend?") && run(() => removeFriend(token, friendId))}>Remove</button>}
      {error && <span className="text-red-600">{error}</span>}
    </span>
  );
}

export function AddFriend({ token }: { token: string }) {
  const [f, setF] = useState<FriendInput>({ name: "", nationality: "", cuisine: "" });
  const { pending, error, run } = useAction();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Name" className={input} />
      <select value={f.nationality} className={input}
        onChange={(e) => setF({ ...f, nationality: e.target.value, cuisine: cuisineFor(e.target.value) })}>
        <option value="">Nationality…</option>
        {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{flagEmoji(c.code)} {c.country}</option>)}
      </select>
      <input value={f.cuisine} onChange={(e) => setF({ ...f, cuisine: e.target.value })} placeholder="Own cuisine" className={`${input} w-36`} />
      <button className={btn} disabled={pending} onClick={() => run(() => addFriend(token, f), () => setF({ name: "", nationality: "", cuisine: "" }))}>Add friend</button>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </div>
  );
}
