"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { requireFriend } from "@/lib/session";
import { ensureAssigned } from "@/lib/draws";
import type { DrawResult } from "@/lib/types";

/** One spin per friend per draw. The result was fixed when the draw was generated; this reveals it. */
export async function spin(drawId: string): Promise<{ result?: DrawResult; error?: string }> {
  const me = await requireFriend();
  const { data: draw } = await db.from("draws").select("id").eq("id", drawId).eq("group_id", me.group_id).maybeSingle();
  if (!draw) return { error: "Draw not found" };
  try { await ensureAssigned(drawId, me.id); } catch (e) { return { error: (e as Error).message }; }

  await db.from("draw_results").update({ spun_at: new Date().toISOString() })
    .eq("draw_id", drawId).eq("friend_id", me.id).is("spun_at", null); // no-op if already spun
  const { data } = await db.from("draw_results").select("*").eq("draw_id", drawId).eq("friend_id", me.id).maybeSingle();
  if (!data) return { error: "You're not part of this draw." };
  revalidatePath("/play");
  return { result: data as DrawResult };
}
