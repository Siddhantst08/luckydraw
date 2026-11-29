import { redirect } from "next/navigation";
import { getCurrentFriend } from "@/lib/session";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  const f = await getCurrentFriend();
  if (f) redirect(f.is_admin ? "/admin" : "/play");
  return (
    <main className="min-h-screen grid place-items-center bg-gradient-to-br from-violet-700 via-fuchsia-600 to-amber-400 p-6">
      <div className="w-full max-w-sm rounded-3xl bg-white/95 p-8 shadow-2xl">
        <div className="text-5xl text-center">🎰</div>
        <h1 className="mt-2 text-center text-2xl font-extrabold">Lucky Draw</h1>
        <p className="mb-6 text-center text-sm text-neutral-500">Enter the code your host shared with you.</p>
        <LoginForm />
      </div>
    </main>
  );
}
