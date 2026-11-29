"use client";
import { useEffect } from "react";
import { playFanfare } from "@/lib/sound";

/** Result card with a celebratory pop + falling confetti. Plays on every mount (i.e. every login/visit). */
export function RevealCard({ cuisine, city, motif }: { cuisine: string; city: string; motif: string[] }) {
  useEffect(() => { playFanfare(); }, []);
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
        <p className="mt-1 text-3xl font-extrabold" style={{ color: "var(--primary)" }}>{cuisine}</p>
        <p className="text-sm opacity-40">in</p>
        <p className="text-3xl font-extrabold" style={{ color: "var(--primary)" }}>{city}</p>
      </div>
    </div>
  );
}
