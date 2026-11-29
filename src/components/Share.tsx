"use client";
import { useState } from "react";

function inviteText(group: string, name: string, code: string) {
  const link = `${window.location.origin}/login`;
  return `Hi ${name}! 🎰 You're in the "${group}" lucky draw.\nOpen: ${link}\nYour login code: ${code}`;
}
async function copy(text: string) { await navigator.clipboard.writeText(text); }

export function InviteButton({ group, name, code }: { group: string; name: string; code: string }) {
  const [ok, setOk] = useState<string>();
  const flash = (m: string) => { setOk(m); setTimeout(() => setOk(undefined), 1500); };
  return (
    <span className="inline-flex gap-2">
      <button type="button" className="rounded-lg bg-violet-700 px-3 py-1 text-xs font-semibold text-white hover:bg-violet-800"
        onClick={async () => { await copy(inviteText(group, name, code)); flash("Invite copied ✓"); }}>
        {ok ?? "Copy invite"}
      </button>
      <button type="button" className="rounded-lg border px-2 py-1 text-xs hover:bg-neutral-100"
        onClick={async () => { await copy(code); flash("Code copied ✓"); }}>Code only</button>
      {typeof navigator !== "undefined" && "share" in navigator && (
        <button type="button" className="rounded-lg border px-2 py-1 text-xs hover:bg-neutral-100"
          onClick={() => navigator.share({ text: inviteText(group, name, code) }).catch(() => {})}>Share…</button>
      )}
    </span>
  );
}

export function CopyAll({ group, friends }: { group: string; friends: { name: string; code: string }[] }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className="rounded-lg border px-3 py-1.5 text-sm font-semibold hover:bg-neutral-100"
      onClick={async () => {
        const link = `${window.location.origin}/login`;
        await copy(`🎰 ${group}\nLogin: ${link}\n\n` + friends.map((f) => `${f.name}: ${f.code}`).join("\n"));
        setOk(true); setTimeout(() => setOk(false), 1500);
      }}>{ok ? "Copied ✓" : "Copy all codes"}</button>
  );
}

export function CopyLink({ path, label }: { path: string; label: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className="rounded-lg border px-3 py-1.5 text-sm font-semibold hover:bg-neutral-100"
      onClick={async () => { await copy(window.location.origin + path); setOk(true); setTimeout(() => setOk(false), 1500); }}>
      {ok ? "Copied ✓" : label}
    </button>
  );
}
