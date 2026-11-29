"use client";
import { analyze, type FriendIn } from "@/lib/assign";
import type { DrawInput } from "@/lib/types";

const input = "rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-violet-600 disabled:bg-neutral-100";

function ListEditor({ title, hint, items, onChange, placeholder, disabled }: {
  title: string; hint?: string; items: string[]; onChange: (v: string[]) => void; placeholder: string; disabled?: boolean;
}) {
  return (
    <div className="space-y-2">
      <div><h4 className="text-sm font-bold">{title}</h4>{hint && <p className="text-xs text-neutral-500">{hint}</p>}</div>
      {items.map((v, i) => (
        <div key={i} className="flex gap-2">
          <input value={v} disabled={disabled} placeholder={placeholder} className={`${input} flex-1`}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))} />
          {!disabled && <button type="button" aria-label="Remove" className="px-2 text-neutral-400 hover:text-red-600"
            onClick={() => onChange(items.filter((_, j) => j !== i))}>✕</button>}
        </div>
      ))}
      {!disabled && <button type="button" onClick={() => onChange([...items, ""])}
        className="text-sm font-semibold text-violet-700 hover:underline">+ Add</button>}
    </div>
  );
}

/** Editor for one draw's wheels, with live "can everyone get a unique pair?" warnings. */
export function DrawFields({ value, onChange, friends, disabled, showName = true }: {
  value: DrawInput; onChange: (v: DrawInput) => void; friends: FriendIn[]; disabled?: boolean; showName?: boolean;
}) {
  const a = analyze({ friends, cuisines: value.cuisines, cities: value.cities, excludeOwn: value.excludeOwn });
  return (
    <div className="space-y-4">
      {showName && <label className="block space-y-1 text-sm font-bold">Draw name
        <input value={value.name} disabled={disabled} onChange={(e) => onChange({ ...value, name: e.target.value })}
          placeholder="e.g. Summer trip" className={`${input} w-full font-normal`} /></label>}
      <div className="grid gap-6 sm:grid-cols-2">
        <ListEditor title="🍽️ Cuisine wheel" hint="Each cuisine goes to one friend only." items={value.cuisines} disabled={disabled} placeholder="e.g. Indian"
          onChange={(cuisines) => onChange({ ...value, cuisines })} />
        <ListEditor title="🏙️ City wheel" hint="Each city goes to one friend. List a city twice if two friends may get it." items={value.cities}
          disabled={disabled} placeholder="e.g. Cologne" onChange={(cities) => onChange({ ...value, cities })} />
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={value.excludeOwn} disabled={disabled} className="mt-1"
          onChange={(e) => onChange({ ...value, excludeOwn: e.target.checked })} />
        <span><b>Nobody can draw their own cuisine</b><br /><span className="text-neutral-500">e.g. a Chinese friend never gets Chinese.</span></span>
      </label>
      <div className={`rounded-lg px-3 py-2 text-sm ${a.ok ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
        {a.ok ? `✓ ${a.friends} friends, ${a.cuisines} cuisines, ${a.cities} cities — everyone gets their own cuisine and city.`
              : a.messages.map((m, i) => <p key={i}>⚠️ {m}</p>)}
      </div>
    </div>
  );
}
