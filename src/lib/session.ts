import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { db } from "./supabase";
import type { Friend } from "./types";

const COOKIE = "ld_session";
const key = () => new TextEncoder().encode(process.env.SESSION_SECRET!);

export async function createSession(friend: Friend) {
  const token = await new SignJWT({ fid: friend.id, cv: friend.login_code })
    .setProtectedHeader({ alg: "HS256" }).setExpirationTime("30d").sign(key());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
    path: "/", maxAge: 60 * 60 * 24 * 30,
  });
}
export async function destroySession() { (await cookies()).delete(COOKIE); }

export async function getCurrentFriend(): Promise<Friend | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    const { data } = await db.from("friends").select("*").eq("id", payload.fid as string).maybeSingle();
    return data && data.login_code === payload.cv ? (data as Friend) : null;
  } catch { return null; }
}
export async function requireFriend() {
  const f = await getCurrentFriend();
  if (!f) redirect("/login");
  return f;
}
