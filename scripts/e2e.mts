// End-to-end check against the real Supabase project. Creates a throwaway group and deletes it afterwards.
// Run: npx tsx --conditions react-server scripts/e2e.mts   (dev server on BASE, default http://localhost:3111)
import { readFileSync } from "node:fs";
for (const f of [".env.local", ".env"]) for (const l of readFileSync(f, "utf8").split("\n")) {
  const m = l.match(/^\s*([A-Za-z_]\w*)\s*=\s*"?(.*?)"?\s*$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
}
const { SignJWT } = await import("jose");
const { db } = await import("../src/lib/supabase");
const { insertFriends, insertOptions, ensureAssigned, newModeratorCode } = await import("../src/lib/draws");
const ok = (c: unknown, msg: string) => { console.log(c ? "PASS" : "FAIL", msg); if (!c) process.exitCode = 1; };
const sign = (p: object) => new SignJWT(p as never).setProtectedHeader({ alg: "HS256" }).setExpirationTime("1h").sign(new TextEncoder().encode(process.env.SESSION_SECRET!));
const clean = (h: string) => h.replace(/<!-- -->/g, "");

const base = process.env.BASE ?? "http://localhost:3111";
const modCode = newModeratorCode();
const { data: g } = await db.from("groups").insert({ name: "E2E Test", moderator_code: modCode }).select().single();
try {
  await insertFriends(g.id, [
    { name: "Siddhant", nationality: "IN", cuisine: "Indian" }, { name: "Zicheng", nationality: "CN", cuisine: "Chinese" },
    { name: "Vishal", nationality: "PK", cuisine: "Pakistani" }, { name: "Ahmed", nationality: "EG", cuisine: "Egyptian" },
  ]);
  const { data: d } = await db.from("draws").insert({ group_id: g.id, name: "Draw 1", exclude_own: true }).select().single();
  await insertOptions(d.id, ["Indian", "Egyptian", "Chinese", "Pakistani"], ["Cologne", "Brussels", "Amsterdam", "Amsterdam"]);

  await Promise.all([ensureAssigned(d.id), ensureAssigned(d.id), ensureAssigned(d.id)]); // concurrent first spins
  const { data: rs } = await db.from("draw_results").select("*, friends(name, own_cuisine)").eq("draw_id", d.id);
  ok(rs!.length === 4, "4 results created once, despite 3 concurrent first spins");
  ok(new Set(rs!.map((r) => r.cuisine)).size === 4, "every friend got a different cuisine");
  ok(new Set(rs!.map((r) => r.city_option_id)).size === 4, "every city slot used at most once (Amsterdam x2 can go to 2 friends)");
  ok(rs!.every((r) => r.cuisine !== r.friends.own_cuisine), "nobody got their own cuisine");
  ok(rs!.every((r) => r.spun_at === null), "nothing revealed before spin");

  const { data: zi } = await db.from("friends").select("*").eq("group_id", g.id).eq("name", "Zicheng").single();
  const fjwt = await sign({ fid: zi.id, cv: zi.login_code });
  const play = async () => { const x = await fetch(base + "/play", { headers: { cookie: `ld_session=${fjwt}` } }); return { status: x.status, html: clean(await x.text()) }; };
  const first = await play(); const status = first.status; let html = first.html;
  ok(status === 200 && html.includes("你好, Zicheng!") && html.includes("🇨🇳"), "/play greeting: “你好, Zicheng!” + 🇨🇳");
  ok(html.includes("SPIN!"), "unspun friend sees the SPIN button + wheels");
  ok(html.includes("4 out of 4") && html.includes("Siddhant, Zicheng, Vishal, Ahmed"), "unspun: sees “4 out of 4 friends still have to spin” + names");
  ok(!html.includes("Everyone’s results</h3>"), "others' results hidden");
  const cityLabels = [...html.matchAll(/>(Cologne|Brussels|Amsterdam|Paris)<\/text>/g)].map((m) => m[1]);
  ok(cityLabels.filter((c) => c === "Amsterdam").length === 1, "city wheel shows Amsterdam once despite 2 slots");

  await db.from("draw_results").update({ spun_at: new Date().toISOString() }).eq("draw_id", d.id).eq("friend_id", zi.id);
  html = (await play()).html;
  ok(!html.includes("SPIN!") && !html.includes("viewBox=\"0 0 300 300\""), "after spin: no wheels, no spin button");
  ok(html.includes("3 out of 4"), "after spin: “3 out of 4 friends still have to spin”");

  await db.from("draw_results").update({ spun_at: new Date().toISOString() }).eq("draw_id", d.id);
  html = (await play()).html;
  ok(html.includes("Everyone’s results"), "everyone's results replace the count once all 4 spun");

  // ---- late friend: sees all options, gets only what's left
  const { data: late } = await db.from("friends").insert({ group_id: g.id, name: "Layla", nationality: "DE", own_cuisine: "German", login_code: "LATE-0001" }).select().single();
  let err = "";
  try { await ensureAssigned(d.id, late.id); } catch (e) { err = (e as Error).message; }
  ok(/No cuisine options are left/.test(err), "late friend with nothing left -> clear error: " + err);
  await db.from("draw_options").insert([{ draw_id: d.id, kind: "cuisine", label: "Lebanese", sort: 9 }, { draw_id: d.id, kind: "city", label: "Paris", sort: 9 }]);
  await ensureAssigned(d.id, late.id);
  const { data: lr } = await db.from("draw_results").select("*").eq("draw_id", d.id).eq("friend_id", late.id).single();
  ok(lr!.cuisine === "Lebanese" && lr!.city === "Paris", `late friend got only what was left (${lr!.cuisine} × ${lr!.city})`);
  const { data: all } = await db.from("draw_results").select("cuisine, city_option_id").eq("draw_id", d.id);
  ok(new Set(all!.map((r) => r.cuisine)).size === 5 && new Set(all!.map((r) => r.city_option_id)).size === 5, "still no shared cuisine / city slot across 5 friends");

  // ---- moderator dashboard (cookie signed with the moderator code)
  const mjwt = await sign({ gid: g.id, mc: modCode });
  const mh = clean(await (await fetch(base + "/manage", { headers: { cookie: `ld_mod=${mjwt}` } })).text());
  ok(mh.includes(modCode) && mh.includes("Copy invite") && mh.includes("Who has drawn what"), "/manage shows moderator code, invites, who drew what");
  ok(mh.includes(rs![0].cuisine), "dashboard lists drawn results");
  const noCookie = await fetch(base + "/manage", { redirect: "manual" });
  ok(noCookie.status >= 300 && noCookie.status < 400 && (noCookie.headers.get("location") ?? "").includes("/dashboard"), "/manage without moderator code redirects to /dashboard");

  ok(html.includes("😂") || (await play()).html.includes("😂"), "funny section always renders (API content or built-in joke)");
} finally {
  await db.from("groups").delete().eq("id", g.id);
  console.log("cleaned up");
}
