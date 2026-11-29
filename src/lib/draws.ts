import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "./supabase";
import { generateLoginCode } from "./codes";
import { analyze, assign } from "./assign";
import type { Draw, DrawInput, DrawOption, Friend, Group } from "./types";

export const newToken = () => randomBytes(24).toString("base64url");

export async function groupByToken(token: string): Promise<Group | null> {
  const { data } = await db.from("groups").select("*").eq("manage_token", token).maybeSingle();
  return (data as Group) ?? null;
}

export function cleanList(xs: string[]) { return xs.map((x) => x.trim()).filter(Boolean); }

export function validateDraw(d: DrawInput, friends: { id: string; own: string | null }[]) {
  const a = analyze({ friends, cuisines: d.cuisines, cities: d.cities, excludeOwn: d.excludeOwn });
  return a;
}

export async function insertOptions(drawId: string, cuisines: string[], cities: string[]) {
  const rows = [
    ...cleanList(cuisines).map((label, sort) => ({ draw_id: drawId, kind: "cuisine", label, sort })),
    ...cleanList(cities).map((label, sort) => ({ draw_id: drawId, kind: "city", label, sort })),
  ];
  if (rows.length) await db.from("draw_options").insert(rows);
}

export async function insertFriends(groupId: string, list: { name: string; nationality: string; cuisine: string }[]) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const used = new Set<string>();
    const rows = list.map((f) => {
      let code = generateLoginCode();
      while (used.has(code)) code = generateLoginCode();
      used.add(code);
      return { group_id: groupId, name: f.name.trim(), nationality: f.nationality.toUpperCase(),
               own_cuisine: f.cuisine.trim() || null, login_code: code };
    });
    const { error } = await db.from("friends").insert(rows);
    if (!error) return;
    if (error.code !== "23505") throw new Error(error.message); // only retry code collisions
  }
  throw new Error("Could not generate unique login codes, please try again.");
}

/** Generate every friend's result once, atomically claimed by whoever spins first. */
export async function ensureAssigned(drawId: string): Promise<void> {
  const { data: draw } = await db.from("draws").select("*").eq("id", drawId).single();
  if (!draw) throw new Error("Draw not found");
  const d = draw as Draw;
  const { data: friends } = await db.from("friends").select("*").eq("group_id", d.group_id);
  const fr = (friends as Friend[]) ?? [];

  const { data: claimed } = await db.from("draws").update({ assigned_at: new Date().toISOString() })
    .eq("id", drawId).is("assigned_at", null).select("id").maybeSingle();

  if (!claimed) { // someone else is (or was) generating: wait until all rows exist
    for (let i = 0; i < 20; i++) {
      const { count } = await db.from("draw_results").select("*", { count: "exact", head: true }).eq("draw_id", drawId);
      if ((count ?? 0) >= fr.length) return;
      await new Promise((r) => setTimeout(r, 300));
    }
    throw new Error("The draw is still being prepared, try again in a moment.");
  }

  try {
    const { data: options } = await db.from("draw_options").select("*").eq("draw_id", drawId);
    const opts = (options as DrawOption[]) ?? [];
    const pick = (kind: string, label: string) => {
      const m = opts.filter((o) => o.kind === kind && o.label.trim().toLowerCase() === label.trim().toLowerCase());
      return m[Math.floor(Math.random() * m.length)]?.id ?? null;
    };
    const result = assign({
      friends: fr.map((f) => ({ id: f.id, own: f.own_cuisine })),
      cuisines: opts.filter((o) => o.kind === "cuisine").map((o) => o.label),
      cities: opts.filter((o) => o.kind === "city").map((o) => o.label),
      excludeOwn: d.exclude_own,
    });
    if (!result) throw new Error("This draw can't give everyone a unique pair. Ask the moderator to add more options.");
    const { error } = await db.from("draw_results").insert(result.map((r) => ({
      draw_id: drawId, friend_id: r.friendId, cuisine: r.cuisine, city: r.city,
      cuisine_option_id: pick("cuisine", r.cuisine), city_option_id: pick("city", r.city),
    })));
    if (error) throw new Error(error.message);
  } catch (e) {
    await db.from("draws").update({ assigned_at: null }).eq("id", drawId); // release the claim
    throw e;
  }
}

export async function groupLocked(groupId: string) {
  const { count } = await db.from("draws").select("*", { count: "exact", head: true })
    .eq("group_id", groupId).not("assigned_at", "is", null);
  return (count ?? 0) > 0;
}
