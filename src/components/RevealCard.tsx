"use client";
import { useEffect } from "react";
import { playFanfare } from "@/lib/sound";

export type ResultPick = { field: string; label: string };

/** Result card with a celebratory pop + falling confetti. Plays on every mount (i.e. every login/visit). */
export function RevealCard({ picks, motif }: { picks: ResultPick[]; motif: string[] }) {
  useEffect(() => { playFanfare(); }, []);
  const big = picks.length <= 3;
  return (
    <div className="relative w-full max-w-md overflow-hidden rounded-3xl py-10">
      {Array.from({ length: 26 }, (_, i) => (
        <span key={i} aria-hidden className="confetti-bit text-2xl"
          style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 7) * 0.18}s`, animationDuration: `${2.6 + (i % 5) * 0.45}s` }}>
          {motif[i % motif.length]}
        </span>
      ))}
      <div className="reveal-pop relative mx-auto rounded-2xl bg-white/90 px-8 py-6 text-center shadow-xl backdrop-blur"
        style={{ border: "3px solid var(--primary)" }}>
        <p className="text-xs uppercase tracking-widest opacity-60">Your lucky draw</p>
        <ul className="mt-2 space-y-2">
          {picks.map((p) => (
            <li key={p.field}>
              <span className="block text-xs uppercase tracking-wider opacity-50">{p.field}</span>
              <span className={`font-extrabold ${big ? "text-3xl" : "text-xl"}`} style={{ color: "var(--primary)" }}>{p.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
