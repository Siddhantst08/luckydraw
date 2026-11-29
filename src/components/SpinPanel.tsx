"use client";
import { useState, useTransition } from "react";
import { Wheel } from "./Wheel";
import { RevealCard } from "./RevealCard";
import { spin } from "@/app/actions/play";

type Opt = { id: string; label: string };
type Res = { cuisine: string; city: string };

export function SpinPanel({ drawId, cuisines, cities, existing, colors, motif }: {
  drawId: string; cuisines: Opt[]; cities: Opt[]; existing: Res | null; colors: string[]; motif: string[];
}) {
  const [target, setTarget] = useState<{ cu: string | null; ci: string | null } | null>(null);
  const [result, setResult] = useState<Res | null>(null);
  const [reveal, setReveal] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  // Already spun on an earlier visit: no wheels, no button; just replay the reveal.
  // (`!result`: right after spinning here, revalidation sets `existing` too, but we must keep animating.)
  if (existing && !result) return <div className="flex justify-center"><RevealCard {...existing} motif={motif} /></div>;

  const go = () => start(async () => {
    setError(undefined);
    const r = await spin(drawId);
    if (r.error || !r.result) return setError(r.error ?? "Something went wrong");
    setResult({ cuisine: r.result.cuisine, city: r.result.city });
    setTarget({ cu: r.result.cuisine_option_id, ci: r.result.city_option_id });
  });

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="flex flex-wrap justify-center gap-8">
        <Wheel title="Cuisine" options={cuisines} targetId={target?.cu ?? null} colors={colors} />
        <Wheel title="City" options={cities} targetId={target?.ci ?? null} colors={colors}
          durationMs={6000} onDone={() => setReveal(true)} />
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
    </div>
  );
}
