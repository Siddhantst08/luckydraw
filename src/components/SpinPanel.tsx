"use client";
import { useState, useTransition, type ReactNode } from "react";
import { Wheel } from "./Wheel";
import { RevealCard, type ResultPick } from "./RevealCard";
import { spin } from "@/app/actions/play";
import { playWhoosh, unlockAudio } from "@/lib/sound";

type Opt = { id: string; label: string };
export type WheelDef = { id: string; name: string; options: Opt[] };
const key = (s: string) => s.trim().toLowerCase();

/** A wheel shows each label once, even if the moderator listed it twice (two slots). */
function distinct(opts: Opt[]): Opt[] {
  const seen = new Set<string>();
  return opts.filter((o) => (seen.has(key(o.label)) ? false : (seen.add(key(o.label)), true)));
}

export function SpinPanel({ drawId, wheels, existing, colors, motif, children }: {
  drawId: string; wheels: WheelDef[]; existing: ResultPick[] | null; colors: string[]; motif: string[];
  /** Progress / everyone's results. Hidden only while the wheels are spinning (no spoilers mid-spin). */
  children?: ReactNode;
}) {
  const [target, setTarget] = useState<Record<string, string> | null>(null); // wheel id -> label to land on
  const [result, setResult] = useState<ResultPick[] | null>(null);
  const [leaving, setLeaving] = useState(false); // wheels fading out
  const [reveal, setReveal] = useState(false);   // wheels gone, result card shown
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  // Already spun on an earlier visit: no wheels, no button; just replay the reveal.
  // (`!result`: right after spinning here, revalidation sets `existing` too, but we must keep animating.)
  if (existing && !result) return (
    <div className="space-y-6">
      <div className="flex justify-center"><RevealCard picks={existing} motif={motif} /></div>
      {children}
    </div>
  );

  // Both/all wheels have stopped: wheels are removed and the result takes their place.
  if (result && reveal) return (
    <div className="flex flex-col items-center gap-6">
      <RevealCard picks={result} motif={motif} />
      {children}
    </div>
  );

  const n = wheels.length;
  const size = n <= 2 ? 320 : n <= 4 ? 260 : 210;
  const defs = wheels.map((w) => ({ ...w, shown: distinct(w.options) }));
  const idFor = (w: (typeof defs)[number]) => w.shown.find((o) => key(o.label) === key(target?.[w.id] ?? ""))?.id ?? null;

  const go = () => {
    unlockAudio(); // must happen synchronously in the click so the browser allows sound
    playWhoosh();
    start(async () => {
      setError(undefined);
      const r = await spin(drawId);
      if (r.error || !r.picks) return setError(r.error ?? "Something went wrong");
      setResult(wheels.map((w) => ({ field: w.name, label: r.picks!.find((p) => p.fieldId === w.id)?.label ?? "?" })));
      setTarget(Object.fromEntries(r.picks.map((p) => [p.fieldId, p.label])));
    });
  };

  return (
    <div className="flex flex-col items-center gap-6">
      <div className={`flex flex-wrap justify-center gap-8 ${leaving ? "wheel-out" : ""}`}>
        {defs.map((w, i) => (
          <Wheel key={w.id} title={w.name} options={w.shown} targetId={idFor(w)} colors={colors} size={size}
            durationMs={4500 + i * 500} tickPitch={Math.max(1 - i * 0.07, 0.5)} tickVolume={1 / Math.sqrt(n)}
            onDone={i === n - 1 ? () => { setLeaving(true); setTimeout(() => setReveal(true), 500); } : undefined} />
        ))}
      </div>
      {!result && (
        <button onClick={go} disabled={pending}
          className="rounded-full px-10 py-4 text-lg font-bold text-white shadow-lg transition hover:scale-105 disabled:opacity-50"
          style={{ background: "var(--primary)" }}>
          {pending ? "Spinning…" : "SPIN! (one chance only)"}
        </button>
      )}
      {error && <p className="max-w-md text-center text-sm text-red-600">{error}</p>}
      {!result && children}
    </div>
  );
}
