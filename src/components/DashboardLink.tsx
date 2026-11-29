import Link from "next/link";

/** Top-right button that opens the moderator dashboard (asks for the moderator code). */
export function DashboardLink({ tone = "light" }: { tone?: "light" | "dark" }) {
  return (
    <Link href="/dashboard"
      className={`absolute right-4 top-4 z-10 rounded-full px-5 py-2 text-sm font-bold shadow-md transition hover:scale-105 ${
        tone === "light" ? "bg-white text-violet-800" : "bg-violet-700 text-white"}`}>
      📊 Dashboard
    </Link>
  );
}
