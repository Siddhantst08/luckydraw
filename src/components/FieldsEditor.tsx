"use client";
import { analyze } from "@/lib/assign";
import { cuisineFor } from "@/lib/themes";
import { MAX_FIELDS, type DrawInput, type FieldInput } from "@/lib/types";
import { TRIP_TEMPLATE, blankField } from "@/lib/fields";

const input = "rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-violet-600 disabled:bg-neutral-100";
export type EditorFriend = { key: string; name: string; nationality: string };

/** Cuisine-like wheels prefill each friend's own value from their nationality. */
const prefillOwn = (name: string, friends: EditorFriend[], own: Record<string, string>) =>
  Object.fromEntries(friends.map((f) => [f.key, own[f.key] ?? (/cuisine/i.test(name) ? cuisineFor(f.nationality) : "")]));

function OptionList({ items, onChange, disabled }: { items: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  return (
    <div className="space-y-2">
      {items.map((v, i) => (
        <div key={i} className="flex gap-2">
          <input value={v} disabled={disabled} placeholder="Option" aria-label="Option" className={`${input} flex-1`}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} />
          {!disabled && <button type="button" aria-label="Remove option" className="px-2 text-neutral-400 hover:text-red-600"
            onClick={() => onChange(items.filter((_, j) => j !== i))}>✕</button>}
        </div>
      ))}
      {!disabled && <button type="button" onClick={() => onChange([...items, ""])}
        className="text-sm font-semibold text-violet-700 hover:underline">+ Add option</button>}
    </div>
  );
}

/** Editor for one draw: 1..7 custom wheels, each with its own options, duplicate rule and own-value exclusion. */
export function FieldsEditor({ value, onChange, friends, disabled, showName = true }: {
  value: DrawInput; onChange: (v: DrawInput) => void; friends: EditorFriend[]; disabled?: boolean; showName?: boolean;
}) {
  const a = analyze({
    friends: friends.map((f) => ({ id: f.key })),
    fields: value.fields.map((f) => ({ name: f.name, allowDuplicates: f.allowDuplicates, excludeOwn: f.excludeOwn, options: f.options, own: f.own })),
  }, MAX_FIELDS);
  const setField = (i: number, p: Partial<FieldInput>) =>
    onChange({ ...value, fields: value.fields.map((f, j) => (j === i ? { ...f, ...p } : f)) });

  return (
    <div className="space-y-4">
      {showName && <label className="block space-y-1 text-sm font-bold">Draw name
        <input value={value.name} disabled={disabled} onChange={(e) => onChange({ ...value, name: e.target.value })}
          placeholder="e.g. Summer trip" className={`${input} w-full font-normal`} /></label>}

      {value.fields.map((f, i) => (
        <div key={i} className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-violet-700 px-2.5 py-0.5 text-xs font-bold text-white">Wheel {i + 1}</span>
            <input value={f.name} disabled={disabled} placeholder="Wheel name, e.g. Movie, Snack, Gift, City…" aria-label={`Wheel ${i + 1} name`}
              onChange={(e) => setField(i, { name: e.target.value })} className={`${input} flex-1 font-semibold`} />
            {!disabled && value.fields.length > 1 && (
              <button type="button" aria-label={`Remove wheel ${i + 1}`} className="px-2 text-neutral-400 hover:text-red-600"
                onClick={() => onChange({ ...value, fields: value.fields.filter((_, j) => j !== i) })}>🗑</button>
            )}
          </div>
          <OptionList items={f.options} disabled={disabled} onChange={(options) => setField(i, { options })} />
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={f.allowDuplicates} disabled={disabled}
              onChange={(e) => setField(i, { allowDuplicates: e.target.checked })} />
            <span><b>Duplicates allowed</b><br /><span className="text-neutral-500">
              {f.allowDuplicates ? "List an option twice and two friends can get it (it still shows once on the wheel)."
                : "Every option can go to only one friend, and can be listed only once."}</span></span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={f.excludeOwn} disabled={disabled}
              onChange={(e) => setField(i, { excludeOwn: e.target.checked, own: e.target.checked ? prefillOwn(f.name, friends, f.own) : f.own })} />
            <span><b>Nobody can get their own</b><br /><span className="text-neutral-500">e.g. a Chinese friend never gets Chinese. You set each friend’s own value below.</span></span>
          </label>
          {f.excludeOwn && friends.length > 0 && (
            <div className="grid gap-2 rounded-lg bg-white p-3 sm:grid-cols-2">
              {friends.map((fr) => (
                <label key={fr.key} className="flex items-center gap-2 text-sm">
                  <span className="w-24 truncate font-semibold">{fr.name || "Friend"}</span>
                  <input value={f.own[fr.key] ?? ""} disabled={disabled} placeholder="their own (blank = none)"
                    aria-label={`${fr.name} own value for ${f.name || `wheel ${i + 1}`}`} className={`${input} flex-1 py-1.5`}
                    onChange={(e) => setField(i, { own: { ...f.own, [fr.key]: e.target.value } })} />
                </label>
              ))}
            </div>
          )}
        </div>
      ))}

      {!disabled && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={value.fields.length >= MAX_FIELDS}
            onClick={() => onChange({ ...value, fields: [...value.fields, blankField()] })}
            className="rounded-lg border-2 border-dashed border-violet-400 px-4 py-2 text-sm font-bold text-violet-700 hover:bg-violet-50 disabled:opacity-40">
            + Add wheel ({value.fields.length}/{MAX_FIELDS})
          </button>
          {value.fields.every((f) => !f.name.trim() && f.options.every((o) => !o.trim())) && (
            <button type="button" className="text-xs text-neutral-500 underline"
              onClick={() => onChange({ ...value, fields: TRIP_TEMPLATE().map((f) => ({ ...f, own: f.excludeOwn ? prefillOwn(f.name, friends, {}) : {} })) })}>
              Start from a “Cuisine + City” example
            </button>
          )}
        </div>
      )}

      <div className={`rounded-lg px-3 py-2 text-sm ${a.ok ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
        {a.ok ? `✓ ${friends.length} friends, ${value.fields.length} wheel${value.fields.length > 1 ? "s" : ""} — every friend gets one unique pick on each wheel.`
              : a.messages.map((m, i) => <p key={i}>⚠️ {m}</p>)}
      </div>
    </div>
  );
}
