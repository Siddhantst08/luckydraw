"use client";
import { useEffect, useRef, useState } from "react";

type Opt = { id: string; label: string };

/** SVG wheel. When `targetId` is set it spins and lands that option under the top pointer. */
export function Wheel({
  title, options, targetId, colors, durationMs = 4500, onDone,
}: {
  title: string; options: Opt[]; targetId: string | null;
  colors: string[]; durationMs?: number; onDone?: () => void;
}) {
  const n = Math.max(options.length, 1);
  const seg = 360 / n;
  const [rot, setRot] = useState(0);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  const lastTarget = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!targetId || targetId === lastTarget.current) return;
    lastTarget.current = targetId;
    const i = Math.max(options.findIndex((o) => o.id === targetId), 0);
    const landing = 360 - (i + 0.5) * seg; // angle that puts segment i at the pointer
    setRot((r) => r + 360 * 6 + ((landing - (r % 360)) + 360) % 360);
    // Not cleared on re-render (the parent may re-render with new `options` mid-spin); only on unmount.
    timer.current = setTimeout(() => done.current?.(), durationMs + 100);
  }, [targetId, options, seg, durationMs]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // Cycle the palette, but never let the last segment match the first (they touch at the top).
  const colorFor = (i: number) =>
    i === n - 1 && n > 1 && i % colors.length === 0 ? colors[1 % colors.length] : colors[i % colors.length];

  const R = 140;
  const pt = (deg: number, r = R) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return [150 + r * Math.cos(a), 150 + r * Math.sin(a)];
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <h3 className="text-sm font-semibold uppercase tracking-widest opacity-70">{title}</h3>
      <div className="relative w-[280px] h-[280px] sm:w-[320px] sm:h-[320px]">
        <div className="absolute left-1/2 -top-1 z-10 -translate-x-1/2 text-3xl drop-shadow">▼</div>
        <svg viewBox="0 0 300 300" className="w-full h-full drop-shadow-xl"
          style={{ transform: `rotate(${rot}deg)`, transition: `transform ${durationMs}ms cubic-bezier(.12,.7,.1,1)` }}>
          {options.map((o, i) => {
            const [x1, y1] = pt(i * seg), [x2, y2] = pt((i + 1) * seg);
            const mid = (i + 0.5) * seg;
            const [tx, ty] = pt(mid, R * 0.62);
            const d = n === 1 ? `M150 10 A140 140 0 1 1 149.9 10 Z`
              : `M150 150 L${x1} ${y1} A${R} ${R} 0 ${seg > 180 ? 1 : 0} 1 ${x2} ${y2} Z`;
            return (
              <g key={o.id}>
                <path d={d} fill={colorFor(i)} stroke="#fff" strokeWidth="2" />
                <text x={tx} y={ty} fill="#fff" fontSize={n > 6 ? 11 : 14} fontWeight="700"
                  textAnchor="middle" dominantBaseline="middle"
                  transform={`rotate(${mid} ${tx} ${ty})`}
                  style={{ paintOrder: "stroke", stroke: "rgba(0,0,0,.35)", strokeWidth: 2 }}>
                  {o.label}
                </text>
              </g>
            );
          })}
          <circle cx="150" cy="150" r="16" fill="#fff" stroke="rgba(0,0,0,.2)" />
        </svg>
      </div>
    </div>
  );
}
