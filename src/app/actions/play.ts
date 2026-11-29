"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { requireFriend } from "@/lib/session";
import { ensureAssigned } from "@/lib/draws";
import type { Pick } from "@/lib/types";

export type SpinPick = { fieldId: string; label: string };

/** One spin per friend per draw. The result was fixed when the draw was generated; this reveals it. */
export async function spin(drawId: string): Promise<{ picks?: SpinPick[]; error?: string }> {
  const me = await requireFriend();
  const { data: draw } = await db.from("draws").select("id").eq("id", drawId).eq("group_id", me.group_id).maybeSingle();
  if (!draw) return { error: "Draw not found" };
  try { await ensureAssigned(drawId, me.id); } catch (e) { return { error: (e as Error).message }; }

  const { data: res } = await db.from("draw_results").select("id").eq("draw_id", drawId).eq("friend_id", me.id).maybeSingle();
  if (!res) return { error: "You're not part of this draw." };
  await db.from("draw_results").update({ spun_at: new Date().toISOString() }).eq("id", res.id).is("spun_at", null); // no-op if already spun
  const { data: picks } = await db.from("draw_picks").select("*").eq("result_id", res.id);
  revalidatePath("/play");
  return { picks: ((picks as Pick[]) ?? []).map((p) => ({ fieldId: p.field_id, label: p.label })) };
}
