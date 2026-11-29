import Link from "next/link";
import { redirect } from "next/navigation";
import { getModGroup } from "@/lib/session";
import { ModeratorForm } from "./ModeratorForm";

export const metadata = { title: "Moderator dashboard" };

export default async function DashboardPage() {
  if (await getModGroup()) redirect("/manage"); // already signed in as moderator on this browser
  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-br from-violet-700 via-fuchsia-600 to-amber-400 p-6">
      <div className="w-full max-w-sm space-y-5 rounded-3xl bg-white/95 p-8 text-neutral-900 shadow-2xl">
        <div className="text-center"><div className="text-5xl">📊</div>
          <h1 className="mt-2 text-2xl font-extrabold text-neutral-900">Moderator dashboard</h1>
          <p className="mt-1 text-sm text-neutral-500">Enter the moderator code you got when you created the lucky draw.</p></div>
        <ModeratorForm />
        <Link href="/login" className="block text-center text-sm text-neutral-500 hover:underline">← Back to login</Link>
      </div>
    </main>
  );
}
