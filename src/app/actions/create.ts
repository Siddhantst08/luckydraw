"use server";
import { db } from "@/lib/supabase";
import { cleanList, insertFriends, insertOptions, newToken, validateDraw } from "@/lib/draws";
import type { DrawInput, FriendInput } from "@/lib/types";

export async function createLuckyDraw(input: { name: string; friends: FriendInput[]; draw: DrawInput }):
  Promise<{ token?: string; error?: string }> {
  const name = input.name.trim();
  const friends = input.friends.filter((f) => f.name.trim());
  if (!name) return { error: "Give your lucky draw a name." };
  if (friends.length > 300) return { error: "Too many friends (max 300)." };
  if (friends.some((f) => !f.nationality)) return { error: "Pick a nationality for every friend." };
  const check = validateDraw(input.draw, friends.map((f, i) => ({ id: String(i), own: f.cuisine.trim() || null })));
  if (!check.ok) return { error: check.messages[0] ?? "These options don't work." };

  const token = newToken();
  const { data: group, error } = await db.from("groups").insert({ name, manage_token: token }).select().single();
  if (error || !group) return { error: error?.message ?? "Could not create." };
  try {
    await insertFriends(group.id, friends);
    const { data: draw } = await db.from("draws")
      .insert({ group_id: group.id, name: input.draw.name.trim() || "Draw 1", exclude_own: input.draw.excludeOwn })
      .select().single();
    await insertOptions(draw!.id, cleanList(input.draw.cuisines), cleanList(input.draw.cities));
  } catch (e) {
    await db.from("groups").delete().eq("id", group.id);
    return { error: (e as Error).message };
  }
  return { token };
}
