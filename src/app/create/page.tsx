import Link from "next/link";
import { CreateForm } from "@/components/CreateForm";
import { DashboardLink } from "@/components/DashboardLink";

export const metadata = { title: "Create a lucky draw" };

export default function CreatePage() {
  return (
    <main className="relative min-h-screen bg-gradient-to-br from-violet-100 via-fuchsia-50 to-amber-50 p-6 text-neutral-900">
      <DashboardLink tone="dark" />
      <div className="mx-auto max-w-2xl space-y-6">
        <Link href="/login" className="text-sm text-neutral-500 hover:underline">← Back to login</Link>
        <h1 className="text-3xl font-extrabold">🎰 Create a lucky draw</h1>
        <CreateForm />
      </div>
    </main>
  );
}
