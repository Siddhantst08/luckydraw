"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { normalizeCode } from "@/lib/codes";
import { createModSession, createSession, destroyModSession, destroySession } from "@/lib/session";
import type { Friend, Group } from "@/lib/types";

export async function login(_prev: { error?: string } | undefined, formData: FormData) {
  const code = normalizeCode(String(formData.get("code") ?? ""));
  if (!code) return { error: "Enter your login code." };
  const { data } = await db.from("friends").select("*").eq("login_code", code).maybeSingle();
  if (!data) return { error: "That code doesn't match anyone. Check it and try again." };
  await createSession(data as Friend);
  redirect("/play");
}
export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function moderatorLogin(_prev: { error?: string } | undefined, formData: FormData) {
  const code = normalizeCode(String(formData.get("code") ?? ""));
  if (!code) return { error: "Enter your moderator code." };
  const { data } = await db.from("groups").select("*").eq("moderator_code", code).maybeSingle();
  if (!data) return { error: "That moderator code doesn't match any lucky draw." };
  await createModSession(data as Group);
  redirect("/manage");
}
export async function moderatorLogout() {
  await destroyModSession();
  redirect("/login");
}
