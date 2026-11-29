"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { generateLoginCode } from "@/lib/codes";
import { getModGroup } from "@/lib/session";
import { defaultOwn, insertFields, insertFriends, validateDraw } from "@/lib/draws";
import type { Draw, DrawInput, Field, Friend, FriendInput } from "@/lib/types";

type R = { error?: string };
const refresh = () => revalidatePath("/manage");
const NOT_IN = { error: "Please sign in to the dashboard again." };

async function friendIdsOf(groupId: string) {
  const { data } = await db.from("friends").select("id").eq("group_id", groupId);
  return ((data as { id: string }[]) ?? []).map((f) => f.id);
}
const identity = (ids: string[]) => Object.fromEntries(ids.map((i) => [i, i]));

export async function addDraw(input: DrawInput): Promise<R> {
  const g = await getModGroup();
  if (!g) return NOT_IN;
  const ids = await friendIdsOf(g.id);
  const a = validateDraw(input, ids);
  if (!a.ok) return { error: a.messages[0] };
  const { data } = await db.from("draws").insert({ group_id: g.id, name: input.name.trim() || "New draw" }).select().single();
  await insertFields(data!.id, input, identity(ids));
  refresh();
  return {};
}

/** Replacing wheels/options is only allowed before anyone has spun. */
export async function saveDraw(drawId: string, input: DrawInput): Promise<R> {
  const g = await getModGroup();
  if (!g) return NOT_IN;
  const { data } = await db.from("draws").select("*").eq("id", drawId).eq("group_id", g.id).maybeSingle();
  const d = data as Draw | null;
  if (!d) return { error: "Draw not found" };
  if (d.assigned_at) return { error: "Someone has already spun, so the existing wheels are locked. You can still add new options." };
  const ids = await friendIdsOf(g.id);
  const a = validateDraw(input, ids);
  if (!a.ok) return { error: a.messages[0] };
  await db.from("draws").update({ name: input.name.trim() || d.name }).eq("id", drawId);
  await db.from("draw_fields").delete().eq("draw_id", drawId); // cascades to options + own values
  await insertFields(drawId, input, identity(ids));
  refresh();
  return {};
}

/** Adding an option never changes what was already drawn, so it is allowed even after spins (e.g. for late friends). */
export async function addOption(fieldId: string, label: string): Promise<R> {
  const g = await getModGroup();
  if (!g) return NOT_IN;
  const l = label.trim();
  if (!l) return { error: "Type an option first." };
  const { data: f } = await db.from("draw_fields").select("*, draws!inner(group_id)").eq("id", fieldId).maybeSingle();
  if (!f || (f as unknown as { draws: { group_id: string } }).draws.group_id !== g.id) return { error: "Wheel not found" };
  const field = f as unknown as Field;
  const { data: existing } = await db.from("draw_options").select("label").eq("field_id", fieldId);
  const list = (existing as { label: string }[]) ?? [];
  if (!field.allow_duplicates && list.some((o) => o.label.trim().toLowerCase() === l.toLowerCase()))
    return { error: `“${l}” is already on this wheel, and “${field.name}” doesn't allow duplicates.` };
  await db.from("draw_options").insert({ draw_id: field.draw_id, field_id: fieldId, label: l, sort: list.length });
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
  let created: Friend;
  try { [created] = await insertFriends(g.id, [f]); } catch (e) { return { error: (e as Error).message }; }
  // keep "own cuisine"-style exclusion working for the newcomer on cuisine-like wheels
  const { data: fields } = await db.from("draw_fields").select("id, name, draws!inner(group_id)").eq("exclude_own", true).eq("draws.group_id", g.id);
  const own = ((fields as unknown as { id: string; name: string }[]) ?? [])
    .map((x) => ({ field_id: x.id, friend_id: created.id, value: defaultOwn(x.name, f.nationality) })).filter((x) => x.value);
  if (own.length) await db.from("field_own").insert(own);
  refresh();
  return {};
}

export async function updateFriend(friendId: string, f: FriendInput): Promise<R> {
  const g = await getModGroup();
  if (!g) return NOT_IN;
  if (!f.name.trim() || !f.nationality) return { error: "Name and nationality are required." };
  await db.from("friends").update({ name: f.name.trim(), nationality: f.nationality.toUpperCase() }).eq("id", friendId).eq("group_id", g.id);
  refresh();
  return {};
}

/** Removing a friend frees the picks they drew. */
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
