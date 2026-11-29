"use client";
import { useActionState } from "react";
import { login } from "@/app/actions/auth";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input name="code" autoFocus autoComplete="off" placeholder="XXXX-XXXX"
        className="rounded-xl border border-neutral-300 px-4 py-3 text-center text-xl font-mono tracking-widest uppercase outline-none focus:border-violet-600" />
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button disabled={pending} className="rounded-xl bg-violet-700 py-3 font-bold text-white hover:bg-violet-800 disabled:opacity-60">
        {pending ? "Checking…" : "Let me in"}
      </button>
    </form>
  );
}
