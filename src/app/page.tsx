import { redirect } from "next/navigation";
import { getCurrentFriend } from "@/lib/session";

export default async function Home() {
  const f = await getCurrentFriend();
  redirect(f ? (f.is_admin ? "/admin" : "/play") : "/login");
}
