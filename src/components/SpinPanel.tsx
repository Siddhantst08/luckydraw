"use client";
import { useState, useTransition } from "react";
import { Wheel } from "./Wheel";
import { spin } from "@/app/actions/play";

type Opt = { id: string; label: string };

export function SpinPanel({
  drawId, cuisines, cities, existing, colors, open,
}: {
  drawId: string; cuisines: Opt[]; cities: Opt[];
  existing: { cuisineId: string | null; cityId: string | null; cuisine: string; city: string } | null;
  colors: string[]; open: boolean;
}) {
  const [target, setTarget] = useState<{ cu: string | null; ci: string | null } | null>(
    existing ? { cu: existing.cuisineId, ci: existing.cityId } : null);
  const [result, setResult] = useState<{ cuisine: string; city: string } | null>(
    existing ? { cuisine: existing.cuisine, city: existing.city } : null);
  const [reveal, setReveal] = useState(!!existing);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const go = () => start(async () => {
    setError(undefined);
    const r = await spin(drawId);
    if (r.error || !r.result) return setError(r.error ?? "Something went wrong");
    setResult({ cuisine: r.result.cuisine, city: r.result.city });
    setTarget({ cu: r.result.cuisine_option_id, ci: r.result.city_option_id });
  });

  const card = result && (
    <div className="rounded-2xl bg-white/80 px-8 py-5 text-center shadow-lg backdrop-blur"
      style={{ border: "3px solid var(--primary)" }}>
      <p className="text-xs uppercase tracking-widest opacity-60">Your lucky draw</p>
      <p className="text-3xl font-extrabold" style={{ color: "var(--primary)" }}>
        {result.cuisine} <span className="opacity-40">×</span> {result.city}
      </p>
    </div>
  );

  // Already spun in an earlier visit: result only, no wheels, no spin button.
  if (existing) return <div className="flex justify-center">{card}</div>;

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="flex flex-wrap justify-center gap-8">
        <Wheel title="Cuisine" options={cuisines} targetId={target?.cu ?? null} colors={colors} />
        <Wheel title="City" options={cities} targetId={target?.ci ?? null} colors={colors}
          durationMs={6000} onDone={() => setReveal(true)} />
      </div>

      {!result && (
        <button onClick={go} disabled={pending || !open}
          className="rounded-full px-10 py-4 text-lg font-bold text-white shadow-lg transition hover:scale-105 disabled:opacity-50"
          style={{ background: "var(--primary)" }}>
          {open ? (pending ? "Spinning…" : "SPIN!") : "Draw is closed"}
        </button>
      )}
      {error && <p className="text-red-600 text-sm">{error}</p>}
      {reveal && card}
    </div>
  );
}
