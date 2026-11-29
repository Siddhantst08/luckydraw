"use client";
import { useState, useTransition, type ReactNode } from "react";
import { Wheel } from "./Wheel";
import { RevealCard } from "./RevealCard";
import { spin } from "@/app/actions/play";
import { playWhoosh, unlockAudio } from "@/lib/sound";

type Opt = { id: string; label: string };
type Res = { cuisine: string; city: string };
const key = (s: string) => s.trim().toLowerCase();

/** A wheel shows each label once, even if the moderator listed it twice (two slots). */
function distinct(opts: Opt[]): Opt[] {
  const seen = new Set<string>();
  return opts.filter((o) => (seen.has(key(o.label)) ? false : (seen.add(key(o.label)), true)));
}

export function SpinPanel({ drawId, cuisines, cities, existing, colors, motif, children }: {
  drawId: string; cuisines: Opt[]; cities: Opt[]; existing: Res | null; colors: string[]; motif: string[];
  /** Progress / everyone's results. Hidden only while the wheels are spinning (no spoilers mid-spin). */
  children?: ReactNode;
}) {
  const [target, setTarget] = useState<Res | null>(null);
  const [result, setResult] = useState<Res | null>(null);
  const [reveal, setReveal] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  // Already spun on an earlier visit: no wheels, no button; just replay the reveal.
  // (`!result`: right after spinning here, revalidation sets `existing` too, but we must keep animating.)
  if (existing && !result) return (
    <div className="space-y-6">
      <div className="flex justify-center"><RevealCard {...existing} motif={motif} /></div>
      {children}
    </div>
  );

  const wheelCu = distinct(cuisines), wheelCi = distinct(cities);
  const idFor = (list: Opt[], label?: string) => list.find((o) => key(o.label) === key(label ?? ""))?.id ?? null;

  const go = () => {
    unlockAudio(); // must happen synchronously in the click so the browser allows sound
    playWhoosh();
    start(async () => {
    setError(undefined);
    const r = await spin(drawId);
    if (r.error || !r.result) return setError(r.error ?? "Something went wrong");
    setResult({ cuisine: r.result.cuisine, city: r.result.city });
    setTarget({ cuisine: r.result.cuisine, city: r.result.city });
    });
  };

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="flex flex-wrap justify-center gap-8">
        <Wheel title="Cuisine" options={wheelCu} targetId={idFor(wheelCu, target?.cuisine)} colors={colors} />
        <Wheel title="City" options={wheelCi} targetId={idFor(wheelCi, target?.city)} colors={colors}
          durationMs={6000} tickPitch={0.8} onDone={() => setReveal(true)} />
      </div>
      {!result && (
        <button onClick={go} disabled={pending}
          className="rounded-full px-10 py-4 text-lg font-bold text-white shadow-lg transition hover:scale-105 disabled:opacity-50"
          style={{ background: "var(--primary)" }}>
          {pending ? "Spinning…" : "SPIN! (one chance only)"}
        </button>
      )}
      {error && <p className="max-w-md text-center text-sm text-red-600">{error}</p>}
      {result && reveal && <RevealCard {...result} motif={motif} />}
      {(!result || reveal) && children}
    </div>
  );
}
