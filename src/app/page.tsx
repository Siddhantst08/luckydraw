import { redirect } from "next/navigation";
import { getCurrentFriend } from "@/lib/session";

export default async function Home() {
  redirect((await getCurrentFriend()) ? "/play" : "/login");
}
