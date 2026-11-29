import "server-only";
import { db } from "./supabase";
import { generateLoginCode } from "./codes";
import { analyze, assign, type FieldIn } from "./assign";
import { cuisineFor } from "./themes";
import type { Draw, DrawInput, DrawOption, DrawResult, Field, FieldOwn, Friend, FriendInput, Pick } from "./types";

export const newModeratorCode = () => generateLoginCode();
const cleanList = (xs: string[]) => xs.map((x) => x.trim()).filter(Boolean);

/** Prefill for a wheel that looks like a cuisine wheel: a friend's own cuisine comes from their nationality. */
export const defaultOwn = (wheelName: string, nationality: string) => (/cuisine/i.test(wheelName) ? cuisineFor(nationality) : "");

export function validateDraw(d: DrawInput, friendKeys: string[]) {
  return analyze({
    friends: friendKeys.map((id) => ({ id })),
    fields: d.fields.map((f) => ({ name: f.name, allowDuplicates: f.allowDuplicates, excludeOwn: f.excludeOwn, options: f.options, own: f.own })),
  });
}

/** Inserts the friends and returns them in input order. */
export async function insertFriends(groupId: string, list: FriendInput[]): Promise<Friend[]> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const used = new Set<string>();
    const rows = list.map((f) => {
      let code = generateLoginCode();
      while (used.has(code)) code = generateLoginCode();
      used.add(code);
      return { group_id: groupId, name: f.name.trim(), nationality: f.nationality.toUpperCase(), login_code: code };
    });
    const { data, error } = await db.from("friends").insert(rows).select();
    if (!error) return (data as Friend[]) ?? [];
    if (error.code !== "23505") throw new Error(error.message); // only retry login-code collisions
  }
  throw new Error("Could not generate unique login codes, please try again.");
}

/** Stores a draw's wheels, options and own-values. `keyToFriendId` maps the editor's friend keys to real ids. */
export async function insertFields(drawId: string, input: DrawInput, keyToFriendId: Record<string, string>) {
  for (const [i, f] of input.fields.entries()) {
    const { data: field, error } = await db.from("draw_fields")
      .insert({ draw_id: drawId, name: f.name.trim(), allow_duplicates: f.allowDuplicates, exclude_own: f.excludeOwn, sort: i })
      .select().single();
    if (error || !field) throw new Error(error?.message ?? "Could not save a wheel");
    const opts = cleanList(f.options).map((label, sort) => ({ draw_id: drawId, field_id: field.id, label, sort }));
    if (opts.length) await db.from("draw_options").insert(opts);
    if (f.excludeOwn) {
      const own = Object.entries(f.own).filter(([k, v]) => v.trim() && keyToFriendId[k])
        .map(([k, v]) => ({ field_id: field.id, friend_id: keyToFriendId[k], value: v.trim() }));
      if (own.length) await db.from("field_own").insert(own);
    }
  }
}

/** Everything the pages need for a group's draws, in one place. */
export async function loadDraws(groupId: string) {
  const { data: dr } = await db.from("draws").select("*").eq("group_id", groupId).order("created_at", { ascending: false });
  const draws = (dr as Draw[]) ?? [];
  const ids = draws.map((d) => d.id);
  if (!ids.length) return { draws, fields: [] as Field[], options: [] as DrawOption[], own: [] as FieldOwn[], results: [] as DrawResult[], picks: [] as Pick[] };
  const [f, o, r, p] = await Promise.all([
    db.from("draw_fields").select("*").in("draw_id", ids).order("sort"),
    db.from("draw_options").select("*").in("draw_id", ids).order("sort"),
    db.from("draw_results").select("*").in("draw_id", ids),
    db.from("draw_picks").select("*").in("draw_id", ids),
  ]);
  const fields = (f.data as Field[]) ?? [];
  const { data: ow } = fields.length ? await db.from("field_own").select("*").in("field_id", fields.map((x) => x.id)) : { data: [] };
  return { draws, fields, options: (o.data as DrawOption[]) ?? [], own: (ow as FieldOwn[]) ?? [], results: (r.data as DrawResult[]) ?? [], picks: (p.data as Pick[]) ?? [] };
}

async function fieldsFor(drawId: string) {
  const [{ data: f }, { data: o }] = await Promise.all([
    db.from("draw_fields").select("*").eq("draw_id", drawId).order("sort"),
    db.from("draw_options").select("*").eq("draw_id", drawId).order("sort"),
  ]);
  const fields = (f as Field[]) ?? [], options = (o as DrawOption[]) ?? [];
  const { data: ow } = fields.length ? await db.from("field_own").select("*").in("field_id", fields.map((x) => x.id)) : { data: [] };
  return { fields, options, own: (ow as FieldOwn[]) ?? [] };
}

/** Generate every friend's result once, atomically claimed by whoever spins first. */
export async function ensureAssigned(drawId: string, friendId?: string): Promise<void> {
  const { data: draw } = await db.from("draws").select("*").eq("id", drawId).single();
  if (!draw) throw new Error("Draw not found");
  const d = draw as Draw;
  const { data: friends } = await db.from("friends").select("id").eq("group_id", d.group_id);
  const friendIds = ((friends as { id: string }[]) ?? []).map((f) => f.id);

  const { data: claimed } = await db.from("draws").update({ assigned_at: new Date().toISOString() })
    .eq("id", drawId).is("assigned_at", null).select("id").maybeSingle();

  if (!claimed) { // someone else is (or was) generating: wait until their picks exist
    for (let i = 0; i < 20; i++) {
      const { count } = await db.from("draw_picks").select("*", { count: "exact", head: true }).eq("draw_id", drawId);
      if ((count ?? 0) > 0) break;
      await new Promise((r) => setTimeout(r, 300));
    }
    if (friendId) await assignLate(d, friendId); // friend joined after the draw was generated: gets what's left
    return;
  }

  try {
    const { fields, options, own } = await fieldsFor(drawId);
    const fin: FieldIn[] = fields.map((f) => ({
      id: f.id, excludeOwn: f.exclude_own,
      slots: options.filter((o) => o.field_id === f.id).map((o) => ({ id: o.id, label: o.label })),
      own: Object.fromEntries(own.filter((x) => x.field_id === f.id).map((x) => [x.friend_id, x.value])),
    }));
    const result = assign({ friendIds, fields: fin });
    if (!result) throw new Error("This draw can't give every friend a unique pick on every wheel. Ask the moderator to add more options.");
    const { data: rows, error } = await db.from("draw_results")
      .insert(friendIds.map((id) => ({ draw_id: drawId, friend_id: id }))).select("id, friend_id");
    if (error || !rows) throw new Error(error?.message ?? "Could not create results");
    const byFriend = new Map((rows as { id: string; friend_id: string }[]).map((r) => [r.friend_id, r.id]));
    const picks = result.flatMap((a) => Object.entries(a.picks).map(([fieldId, slot]) => ({
      result_id: byFriend.get(a.friendId)!, draw_id: drawId, field_id: fieldId, option_id: slot.id, label: slot.label,
    })));
    const { error: pe } = await db.from("draw_picks").insert(picks);
    if (pe) throw new Error(pe.message);
  } catch (e) {
    await db.from("draw_results").delete().eq("draw_id", drawId); // cascades to picks
    await db.from("draws").update({ assigned_at: null }).eq("id", drawId); // release the claim
    throw e;
  }
}

/** A friend added after the draw was generated gets a random still-unused slot on every wheel. */
export async function assignLate(d: Draw, friendId: string): Promise<void> {
  const { data: mine } = await db.from("draw_results").select("id").eq("draw_id", d.id).eq("friend_id", friendId).maybeSingle();
  if (mine) return;

  for (let attempt = 0; attempt < 6; attempt++) { // retry if a concurrent spin grabbed the same slot
    const { fields, options, own } = await fieldsFor(d.id);
    const { data: used } = await db.from("draw_picks").select("option_id").eq("draw_id", d.id);
    const usedIds = new Set((used as Pick[]).map((p) => p.option_id));
    const chosen: { field: Field; option: DrawOption }[] = [];
    for (const f of fields) {
      const mineOwn = own.find((x) => x.field_id === f.id && x.friend_id === friendId)?.value.trim().toLowerCase();
      const free = options.filter((o) => o.field_id === f.id && !usedIds.has(o.id) &&
        !(f.exclude_own && mineOwn && o.label.trim().toLowerCase() === mineOwn));
      if (!free.length) throw new Error(`No “${f.name}” options are left for you in this draw. Ask the moderator to add more.`);
      chosen.push({ field: f, option: free[Math.floor(Math.random() * free.length)] });
    }
    const { data: res, error } = await db.from("draw_results").insert({ draw_id: d.id, friend_id: friendId }).select("id").single();
    if (error) { if (error.code === "23505") return; throw new Error(error.message); }
    const { error: pe } = await db.from("draw_picks").insert(chosen.map((c) => ({
      result_id: res.id, draw_id: d.id, field_id: c.field.id, option_id: c.option.id, label: c.option.label,
    })));
    if (!pe) return;
    await db.from("draw_results").delete().eq("id", res.id); // roll back, then retry with fresh data
    if (pe.code !== "23505") throw new Error(pe.message);
  }
  throw new Error("Could not assign your result, please try again.");
}
