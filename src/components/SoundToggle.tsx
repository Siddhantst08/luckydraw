"use client";
import { useSyncExternalStore } from "react";
import { isMuted, setMuted, subscribe, unlockAudio } from "@/lib/sound";

/** 🔊/🔇 button; the choice is remembered in localStorage. */
export function SoundToggle() {
  const muted = useSyncExternalStore(subscribe, isMuted, () => false);
  return (
    <button type="button" aria-label={muted ? "Unmute sound" : "Mute sound"} title={muted ? "Sound off" : "Sound on"}
      onClick={() => { setMuted(!muted); if (muted) unlockAudio(); }}
      className="rounded-full bg-white/20 px-3 py-1.5 text-sm backdrop-blur hover:bg-white/30">
      {muted ? "🔇" : "🔊"}
    </button>
  );
}
