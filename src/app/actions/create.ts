"use server";
import { db } from "@/lib/supabase";
import { insertFields, insertFriends, newModeratorCode, validateDraw } from "@/lib/draws";
import { createModSession } from "@/lib/session";
import type { DrawInput, FriendInput, Group } from "@/lib/types";

/** Creates the lucky draw and signs the creator in as its moderator (cookie). The moderator code is shown on the dashboard. */
export async function createLuckyDraw(input: { name: string; friends: (FriendInput & { key: string })[]; draw: DrawInput }):
  Promise<{ ok?: boolean; error?: string }> {
  const name = input.name.trim();
  const friends = input.friends.filter((f) => f.name.trim());
  if (!name) return { error: "Give your lucky draw a name." };
  if (friends.length > 300) return { error: "Too many friends (max 300)." };
  if (friends.some((f) => !f.nationality)) return { error: "Pick a nationality for every friend." };
  const check = validateDraw(input.draw, friends.map((f) => f.key));
  if (!check.ok) return { error: check.messages[0] ?? "These options don't work." };

  let group: Group | null = null;
  for (let attempt = 0; attempt < 4 && !group; attempt++) {
    const { data, error } = await db.from("groups").insert({ name, moderator_code: newModeratorCode() }).select().single();
    if (data) group = data as Group;
    else if (error?.code !== "23505") return { error: error?.message ?? "Could not create." };
  }
  if (!group) return { error: "Could not generate a moderator code, please try again." };
  try {
    const created = await insertFriends(group.id, friends);
    const keyToId = Object.fromEntries(friends.map((f, i) => [f.key, created[i].id]));
    const { data: draw } = await db.from("draws").insert({ group_id: group.id, name: input.draw.name.trim() || "Draw 1" }).select().single();
    await insertFields(draw!.id, input.draw, keyToId);
  } catch (e) {
    await db.from("groups").delete().eq("id", group.id);
    return { error: (e as Error).message };
  }
  await createModSession(group);
  return { ok: true };
}
