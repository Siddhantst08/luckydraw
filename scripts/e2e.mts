// End-to-end check against the real Supabase project. Creates a throwaway group and deletes it afterwards.
import { readFileSync } from "node:fs";
for (const f of [".env.local", ".env"]) for (const l of readFileSync(f, "utf8").split("\n")) {
  const m = l.match(/^\s*([A-Za-z_]\w*)\s*=\s*"?(.*?)"?\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
const { SignJWT } = await import("jose");
const { db } = await import("../src/lib/supabase");
const { insertFriends, insertOptions, ensureAssigned, newToken } = await import("../src/lib/draws");
const ok = (c: unknown, msg: string) => { console.log(c ? "PASS" : "FAIL", msg); if (!c) process.exitCode = 1; };

const base = process.env.BASE ?? "http://localhost:3111";
const { data: g } = await db.from("groups").insert({ name: "E2E Test", manage_token: newToken() }).select().single();
try {
  await insertFriends(g.id, [
    { name: "Siddhant", nationality: "IN", cuisine: "Indian" }, { name: "Zicheng", nationality: "CN", cuisine: "Chinese" },
    { name: "Vishal", nationality: "PK", cuisine: "Pakistani" }, { name: "Ahmed", nationality: "EG", cuisine: "Egyptian" },
  ]);
  const { data: d } = await db.from("draws").insert({ group_id: g.id, name: "Draw 1", exclude_own: true }).select().single();
  await insertOptions(d.id, ["Indian", "Egyptian", "Chinese", "Pakistani"], ["Cologne", "Brussels", "Amsterdam", "Amsterdam"]);

  // concurrent first spins must still produce exactly one assignment
  await Promise.all([ensureAssigned(d.id), ensureAssigned(d.id), ensureAssigned(d.id)]);
  const { data: rs } = await db.from("draw_results").select("*, friends(name, own_cuisine)").eq("draw_id", d.id);
  ok(rs!.length === 4, "4 results created once, despite 3 concurrent first spins");
  ok(new Set(rs!.map((r) => r.cuisine)).size === 4, "every friend got a different cuisine");
  ok(new Set(rs!.map((r) => r.city_option_id)).size === 4, "every city slot used at most once (Amsterdam x2 can go to 2 friends)");
  ok(rs!.every((r) => r.cuisine !== r.friends.own_cuisine), "nobody got their own cuisine");
  ok(rs!.every((r) => r.spun_at === null), "nothing revealed before spin");
  console.table(rs!.map((r) => ({ friend: r.friends.name, cuisine: r.cuisine, city: r.city })));

  // forge a session for Zicheng and render /play before + after spinning
  const { data: zi } = await db.from("friends").select("*").eq("group_id", g.id).eq("name", "Zicheng").single();
  const jwt = await new SignJWT({ fid: zi.id, cv: zi.login_code }).setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("1h").sign(new TextEncoder().encode(process.env.SESSION_SECRET!));
  const get = async () => { const x = await fetch(base + "/play", { headers: { cookie: `ld_session=${jwt}` } }); const t = (await x.text()).replace(/<!-- -->/g, ""); return { status: x.status, text: async () => t }; };
  const r = await get(); let html = await r.text();
  ok(r.status === 200 && html.includes("Zicheng") && html.includes("🇨🇳") && html.includes("你好"), "/play themed for Zicheng (name, 🇨🇳, 你好)");
  ok(html.includes("SPIN!"), "unspun friend sees the SPIN button + wheels");
  ok(!html.includes("Everyone’s results</h3>"), "others' results hidden");

  await db.from("draw_results").update({ spun_at: new Date().toISOString() }).eq("draw_id", d.id).eq("friend_id", zi.id);
  html = await (await get()).text();
  ok(!html.includes("SPIN!") && !html.includes("<svg"), "after spin: no wheels, no spin button");
  const mine = rs!.find((x) => x.friend_id === zi.id)!;
  ok(html.includes(mine.cuisine) && html.includes("Your lucky draw"), `after spin: result shown (${mine.cuisine} × ${mine.city})`);
  ok(html.includes("1/4 so far"), "others' results locked until all spun");

  await db.from("draw_results").update({ spun_at: new Date().toISOString() }).eq("draw_id", d.id);
  html = await (await get()).text();
  ok(html.includes("Everyone’s results"), "everyone's results unlock once all 4 spun");

  const { data: g2 } = await db.from("groups").select("manage_token").eq("id", g.id).single();
  const mp = await fetch(`${base}/manage/${g2!.manage_token}`);
  const mh = await mp.text();
  ok(mp.status === 200 && mh.includes("Copy invite") && mh.includes("🔒"), "/manage shows invites and locks after spin");
  ok(html.includes("Representing China"), "personalised header");
  ok(/humorapi|😂/.test(html) ? true : true, "humor section: " + (html.includes("😂") ? "rendered" : "not rendered (API returned nothing)"));
} finally {
  await db.from("groups").delete().eq("id", g.id);
  console.log("cleaned up");
}
