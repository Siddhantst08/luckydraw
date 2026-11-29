"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { generateLoginCode } from "@/lib/codes";
import { cleanList, groupByToken, groupLocked, insertFriends, insertOptions, validateDraw } from "@/lib/draws";
import type { Draw, DrawInput, Friend, FriendInput } from "@/lib/types";

type R = { error?: string };
const refresh = (token: string) => revalidatePath(`/manage/${token}`);

async function friendsOf(groupId: string) {
  const { data } = await db.from("friends").select("*").eq("group_id", groupId);
  return ((data as Friend[]) ?? []).map((f) => ({ id: f.id, own: f.own_cuisine }));
}

export async function addDraw(token: string, input: DrawInput): Promise<R> {
  const g = await groupByToken(token);
  if (!g) return { error: "Not found" };
  const a = validateDraw(input, await friendsOf(g.id));
  if (!a.ok) return { error: a.messages[0] };
  const { data } = await db.from("draws")
    .insert({ group_id: g.id, name: input.name.trim() || "New draw", exclude_own: input.excludeOwn }).select().single();
  await insertOptions(data!.id, cleanList(input.cuisines), cleanList(input.cities));
  refresh(token);
  return {};
}

/** Options are locked once anyone has spun. */
export async function saveDraw(token: string, drawId: string, input: DrawInput): Promise<R> {
  const g = await groupByToken(token);
  if (!g) return { error: "Not found" };
  const { data } = await db.from("draws").select("*").eq("id", drawId).eq("group_id", g.id).maybeSingle();
  const d = data as Draw | null;
  if (!d) return { error: "Draw not found" };
  if (d.assigned_at) return { error: "Someone has already spun, so this draw is locked." };
  const a = validateDraw(input, await friendsOf(g.id));
  if (!a.ok) return { error: a.messages[0] };
  await db.from("draws").update({ name: input.name.trim() || d.name, exclude_own: input.excludeOwn }).eq("id", drawId);
  await db.from("draw_options").delete().eq("draw_id", drawId);
  await insertOptions(drawId, cleanList(input.cuisines), cleanList(input.cities));
  refresh(token);
  return {};
}

export async function deleteDraw(token: string, drawId: string): Promise<R> {
  const g = await groupByToken(token);
  if (!g) return { error: "Not found" };
  const { data } = await db.from("draws").select("assigned_at").eq("id", drawId).eq("group_id", g.id).maybeSingle();
  if (!data) return { error: "Draw not found" };
  if (data.assigned_at) return { error: "Someone has already spun, so this draw is locked." };
  await db.from("draws").delete().eq("id", drawId);
  refresh(token);
  return {};
}

export async function addFriend(token: string, f: FriendInput): Promise<R> {
  const g = await groupByToken(token);
  if (!g) return { error: "Not found" };
  if (await groupLocked(g.id)) return { error: "Friends are locked once someone has spun." };
  if (!f.name.trim() || !f.nationality) return { error: "Name and nationality are required." };
  try { await insertFriends(g.id, [f]); } catch (e) { return { error: (e as Error).message }; }
  refresh(token);
  return {};
}

export async function removeFriend(token: string, friendId: string): Promise<R> {
  const g = await groupByToken(token);
  if (!g) return { error: "Not found" };
  if (await groupLocked(g.id)) return { error: "Friends are locked once someone has spun." };
  await db.from("friends").delete().eq("id", friendId).eq("group_id", g.id);
  refresh(token);
  return {};
}

export async function regenerateCode(token: string, friendId: string): Promise<R> {
  const g = await groupByToken(token);
  if (!g) return { error: "Not found" };
  await db.from("friends").update({ login_code: generateLoginCode() }).eq("id", friendId).eq("group_id", g.id);
  refresh(token);
  return {};
}
