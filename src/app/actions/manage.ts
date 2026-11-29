"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { generateLoginCode } from "@/lib/codes";
import { getModGroup } from "@/lib/session";
import { cleanList, insertFriends, insertOptions, validateDraw } from "@/lib/draws";
import type { Draw, DrawInput, Friend, FriendInput } from "@/lib/types";

type R = { error?: string };
const refresh = () => revalidatePath("/manage");
const NOT_IN = { error: "Please sign in to the dashboard again." };

async function friendsOf(groupId: string) {
  const { data } = await db.from("friends").select("*").eq("group_id", groupId);
  return ((data as Friend[]) ?? []).map((f) => ({ id: f.id, own: f.own_cuisine }));
}

export async function addDraw(input: DrawInput): Promise<R> {
  const g = await getModGroup();
  if (!g) return NOT_IN;
  const a = validateDraw(input, await friendsOf(g.id));
  if (!a.ok) return { error: a.messages[0] };
  const { data } = await db.from("draws")
    .insert({ group_id: g.id, name: input.name.trim() || "New draw", exclude_own: input.excludeOwn }).select().single();
  await insertOptions(data!.id, cleanList(input.cuisines), cleanList(input.cities));
  refresh();
  return {};
}

/** Replacing options is only allowed before anyone has spun. */
export async function saveDraw(drawId: string, input: DrawInput): Promise<R> {
  const g = await getModGroup();
  if (!g) return NOT_IN;
  const { data } = await db.from("draws").select("*").eq("id", drawId).eq("group_id", g.id).maybeSingle();
  const d = data as Draw | null;
  if (!d) return { error: "Draw not found" };
  if (d.assigned_at) return { error: "Someone has already spun, so existing options are locked. You can still add new ones." };
  const a = validateDraw(input, await friendsOf(g.id));
  if (!a.ok) return { error: a.messages[0] };
  await db.from("draws").update({ name: input.name.trim() || d.name, exclude_own: input.excludeOwn }).eq("id", drawId);
  await db.from("draw_options").delete().eq("draw_id", drawId);
  await insertOptions(drawId, cleanList(input.cuisines), cleanList(input.cities));
  refresh();
  return {};
}

/** Adding a new option never changes what was already drawn, so it is allowed even after spins (e.g. for late friends). */
export async function addOption(drawId: string, kind: "cuisine" | "city", label: string): Promise<R> {
  const g = await getModGroup();
  if (!g) return NOT_IN;
  const l = label.trim();
  if (!l) return { error: "Type an option first." };
  const { data } = await db.from("draws").select("id").eq("id", drawId).eq("group_id", g.id).maybeSingle();
  if (!data) return { error: "Draw not found" };
  const { count } = await db.from("draw_options").select("*", { count: "exact", head: true }).eq("draw_id", drawId).eq("kind", kind);
  await db.from("draw_options").insert({ draw_id: drawId, kind, label: l, sort: count ?? 0 });
  refresh();
  return {};
}

export async function deleteDraw(drawId: string): Promise<R> {
  const g = await getModGroup();
  if (!g) return NOT_IN;
  const { data } = await db.from("draws").select("assigned_at").eq("id", drawId).eq("group_id", g.id).maybeSingle();
  if (!data) return { error: "Draw not found" };
  if (data.assigned_at) return { error: "Someone has already spun, so this draw can't be deleted." };
  await db.from("draws").delete().eq("id", drawId);
  refresh();
  return {};
}

/** Friends can be added any time; a late friend gets what's left when they spin. */
export async function addFriend(f: FriendInput): Promise<R> {
  const g = await getModGroup();
  if (!g) return NOT_IN;
  if (!f.name.trim() || !f.nationality) return { error: "Name and nationality are required." };
  try { await insertFriends(g.id, [f]); } catch (e) { return { error: (e as Error).message }; }
  refresh();
  return {};
}

export async function updateFriend(friendId: string, f: FriendInput): Promise<R> {
  const g = await getModGroup();
  if (!g) return NOT_IN;
  if (!f.name.trim() || !f.nationality) return { error: "Name and nationality are required." };
  await db.from("friends").update({ name: f.name.trim(), nationality: f.nationality.toUpperCase(), own_cuisine: f.cuisine.trim() || null })
    .eq("id", friendId).eq("group_id", g.id);
  refresh();
  return {};
}

/** Removing a friend frees the cuisine and city they drew. */
export async function removeFriend(friendId: string): Promise<R> {
  const g = await getModGroup();
  if (!g) return NOT_IN;
  await db.from("friends").delete().eq("id", friendId).eq("group_id", g.id);
  refresh();
  return {};
}

export async function regenerateCode(friendId: string): Promise<R> {
  const g = await getModGroup();
  if (!g) return NOT_IN;
  await db.from("friends").update({ login_code: generateLoginCode() }).eq("id", friendId).eq("group_id", g.id);
  refresh();
  return {};
}
