import "server-only";
import { db } from "./supabase";
import { generateLoginCode } from "./codes";
import { analyze, assign } from "./assign";
import type { Draw, DrawInput, DrawOption, DrawResult, Friend } from "./types";

export const newModeratorCode = () => generateLoginCode();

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
export async function ensureAssigned(drawId: string, friendId?: string): Promise<void> {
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
      if ((count ?? 0) > 0) break; // the first spinner has written the assignment
      await new Promise((r) => setTimeout(r, 300));
    }
    if (friendId) await assignLate(d, friendId); // friend joined after the draw was generated: gets what's left
    return;
  }

  try {
    const { data: options } = await db.from("draw_options").select("*").eq("draw_id", drawId);
    const opts = (options as DrawOption[]) ?? [];
    const result = assign({
      friends: fr.map((f) => ({ id: f.id, own: f.own_cuisine })),
      cuisines: opts.filter((o) => o.kind === "cuisine").map((o) => ({ id: o.id, label: o.label })),
      cities: opts.filter((o) => o.kind === "city").map((o) => ({ id: o.id, label: o.label })),
      excludeOwn: d.exclude_own,
    });
    if (!result) throw new Error("This draw can't give every friend their own cuisine and city. Ask the moderator to add more options.");
    const { error } = await db.from("draw_results").insert(result.map((r) => ({
      draw_id: drawId, friend_id: r.friendId, cuisine: r.cuisine.label, city: r.city.label,
      cuisine_option_id: r.cuisine.id, city_option_id: r.city.id,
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

/** A friend added after the draw was generated gets a random still-unused cuisine slot and city slot. */
export async function assignLate(d: Draw, friendId: string): Promise<void> {
  const { data: mine } = await db.from("draw_results").select("id").eq("draw_id", d.id).eq("friend_id", friendId).maybeSingle();
  if (mine) return;
  const { data: f } = await db.from("friends").select("*").eq("id", friendId).single();
  const own = (f as Friend).own_cuisine?.trim().toLowerCase();

  for (let attempt = 0; attempt < 6; attempt++) { // retry if a concurrent spin grabbed the same slot
    const [{ data: opts }, { data: used }] = await Promise.all([
      db.from("draw_options").select("*").eq("draw_id", d.id),
      db.from("draw_results").select("cuisine_option_id, city_option_id").eq("draw_id", d.id),
    ]);
    const usedCu = new Set((used as DrawResult[]).map((r) => r.cuisine_option_id));
    const usedCi = new Set((used as DrawResult[]).map((r) => r.city_option_id));
    const cu = (opts as DrawOption[]).filter((o) => o.kind === "cuisine" && !usedCu.has(o.id) &&
      !(d.exclude_own && own && o.label.trim().toLowerCase() === own));
    const ci = (opts as DrawOption[]).filter((o) => o.kind === "city" && !usedCi.has(o.id));
    if (!cu.length || !ci.length)
      throw new Error(`No ${!cu.length ? "cuisine" : "city"} options are left for you in this draw. Ask the moderator to add more.`);
    const c = cu[Math.floor(Math.random() * cu.length)], t = ci[Math.floor(Math.random() * ci.length)];
    const { error } = await db.from("draw_results").insert({
      draw_id: d.id, friend_id: friendId, cuisine: c.label, city: t.label, cuisine_option_id: c.id, city_option_id: t.id,
    });
    if (!error) return;
    if (error.code !== "23505") throw new Error(error.message);
  }
  throw new Error("Could not assign your result, please try again.");
}
