import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentFriend } from "@/lib/session";
import { DashboardLink } from "@/components/DashboardLink";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  if (await getCurrentFriend()) redirect("/play");
  return (
    <main className="relative grid min-h-screen place-items-center bg-gradient-to-br from-violet-700 via-fuchsia-600 to-amber-400 p-6">
      <DashboardLink />
      {/* text-neutral-900 is explicit: the page inherits a light body colour in dark mode, which is invisible on this white card */}
      <div className="w-full max-w-sm space-y-5 rounded-3xl bg-white/95 p-8 text-neutral-900 shadow-2xl">
        <div className="text-center"><div className="text-5xl">🎰</div>
          <h1 className="mt-2 text-2xl font-extrabold text-neutral-900">Lucky Draw</h1></div>
        <section className="space-y-2">
          <h2 className="text-sm font-bold uppercase tracking-wide text-neutral-500">Use login code</h2>
          <LoginForm />
        </section>
        <div className="flex items-center gap-3 text-xs text-neutral-400"><hr className="flex-1" />or<hr className="flex-1" /></div>
        <Link href="/create" className="block rounded-xl border-2 border-violet-700 py-3 text-center font-bold text-violet-700 hover:bg-violet-50">
          Create lucky draw
        </Link>
      </div>
    </main>
  );
}
