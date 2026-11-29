// End-to-end check against the real Supabase project. Creates a throwaway group and deletes it afterwards.
// Run: npx tsx --conditions react-server scripts/e2e.mts   (dev server on BASE, default http://localhost:3111)
import { readFileSync } from "node:fs";
for (const f of [".env.local", ".env"]) for (const l of readFileSync(f, "utf8").split("\n")) {
  const m = l.match(/^\s*([A-Za-z_]\w*)\s*=\s*"?(.*?)"?\s*$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
}
const { SignJWT } = await import("jose");
const { db } = await import("../src/lib/supabase");
const { insertFriends, insertFields, ensureAssigned, newModeratorCode } = await import("../src/lib/draws");
const ok = (c: unknown, msg: string) => { console.log(c ? "PASS" : "FAIL", msg); if (!c) process.exitCode = 1; };
const sign = (p: object) => new SignJWT(p as never).setProtectedHeader({ alg: "HS256" }).setExpirationTime("1h").sign(new TextEncoder().encode(process.env.SESSION_SECRET!));
const clean = (h: string) => h.replace(/<!-- -->/g, "");

const base = process.env.BASE ?? "http://localhost:3111";
const modCode = newModeratorCode();
const { data: g } = await db.from("groups").insert({ name: "E2E Test", moderator_code: modCode }).select().single();
try {
  const fr = await insertFriends(g.id, [
    { name: "Siddhant", nationality: "IN" }, { name: "Zicheng", nationality: "CN" },
    { name: "Vishal", nationality: "PK" }, { name: "Ahmed", nationality: "EG" },
  ]);
  const own = Object.fromEntries(fr.map((f, i) => [f.id, ["Indian", "Chinese", "Pakistani", "Egyptian"][i]]));
  const { data: d } = await db.from("draws").insert({ group_id: g.id, name: "Draw 1" }).select().single();
  // 3 custom wheels: Cuisine (unique + exclude own), City (duplicates allowed), Movie (unique)
  await insertFields(d.id, { name: "Draw 1", fields: [
    { name: "Cuisine", allowDuplicates: false, excludeOwn: true, options: ["Indian", "Egyptian", "Chinese", "Pakistani"], own },
    { name: "City", allowDuplicates: true, excludeOwn: false, options: ["Cologne", "Brussels", "Amsterdam", "Amsterdam"], own: {} },
    { name: "Movie", allowDuplicates: false, excludeOwn: false, options: ["Action", "Comedy", "Drama", "Horror"], own: {} },
  ] }, Object.fromEntries(fr.map((f) => [f.id, f.id])));
  const { data: fields } = await db.from("draw_fields").select("*").eq("draw_id", d.id).order("sort");
  const F = Object.fromEntries(fields!.map((f) => [f.name, f.id]));
  ok(fields!.length === 3, "3 custom wheels stored (Cuisine, City, Movie)");

  await Promise.all([ensureAssigned(d.id), ensureAssigned(d.id), ensureAssigned(d.id)]); // concurrent first spins
  const { data: rs } = await db.from("draw_results").select("*").eq("draw_id", d.id);
  const { data: picks } = await db.from("draw_picks").select("*").eq("draw_id", d.id);
  ok(rs!.length === 4 && picks!.length === 12, "4 results x 3 wheels = 12 picks, created once despite 3 concurrent first spins");
  for (const name of ["Cuisine", "City", "Movie"])
    ok(new Set(picks!.filter((p) => p.field_id === F[name]).map((p) => p.option_id)).size === 4, `${name}: every slot used at most once`);
  ok(new Set(picks!.filter((p) => p.field_id === F.Cuisine).map((p) => p.label)).size === 4, "Cuisine: 4 different cuisines");
  ok(picks!.filter((p) => p.field_id === F.City && p.label === "Amsterdam").length <= 2, "City: Amsterdam (2 slots) at most twice");
  ok(fr.every((f) => { const r = rs!.find((x) => x.friend_id === f.id)!; return picks!.find((p) => p.result_id === r.id && p.field_id === F.Cuisine)!.label !== own[f.id]; }), "nobody got their own cuisine");
  ok(rs!.every((r) => r.spun_at === null), "nothing revealed before spin");

  const zi = fr.find((f) => f.name === "Zicheng")!;
  const fjwt = await sign({ fid: zi.id, cv: zi.login_code });
  const play = async () => { const x = await fetch(base + "/play", { headers: { cookie: `ld_session=${fjwt}` } }); return { status: x.status, html: clean(await x.text()) }; };
  const first = await play(); let html = first.html;
  ok(first.status === 200 && html.includes("你好, Zicheng!") && html.includes("🇨🇳"), "/play greeting: “你好, Zicheng!” + 🇨🇳");
  ok(html.includes("SPIN!") && (html.match(/viewBox="0 0 300 300"/g) ?? []).length === 3, "unspun friend sees 3 wheels + SPIN button");
  ok(["Cuisine", "City", "Movie"].every((n) => html.includes(`>${n}</h3>`)), "wheel titles are the moderator's custom names");
  ok(html.includes("4 out of 4") && html.includes("Siddhant, Zicheng, Vishal, Ahmed"), "sees “4 out of 4 friends still have to spin” + names");
  ok((html.match(/>Amsterdam<\/text>/g) ?? []).length === 1, "city wheel shows Amsterdam once despite 2 slots");
  ok(!html.includes("Everyone’s results</h3>"), "others' results hidden");

  await db.from("draw_results").update({ spun_at: new Date().toISOString() }).eq("draw_id", d.id).eq("friend_id", zi.id);
  html = (await play()).html;
  ok(!html.includes("SPIN!") && !html.includes("viewBox=\"0 0 300 300\"") && html.includes("Movie"), "after spin: no wheels, result card lists all 3 wheels");
  ok(html.includes("3 out of 4"), "after spin: “3 out of 4 friends still have to spin”");
  await db.from("draw_results").update({ spun_at: new Date().toISOString() }).eq("draw_id", d.id);
  html = (await play()).html;
  ok(html.includes("Everyone’s results") && html.includes(" × "), "everyone's results replace the count once all 4 spun");

  // ---- late friend: sees all options, gets only what's left on EVERY wheel
  const [late] = await insertFriends(g.id, [{ name: "Layla", nationality: "DE" }]);
  let err = "";
  try { await ensureAssigned(d.id, late.id); } catch (e) { err = (e as Error).message; }
  ok(/No “Cuisine” options are left/.test(err), "late friend with nothing left -> clear error: " + err);
  const { data: lr0 } = await db.from("draw_results").select("id").eq("draw_id", d.id).eq("friend_id", late.id);
  ok(lr0!.length === 0, "failed late assignment leaves no half-written result");
  await db.from("draw_options").insert([
    { draw_id: d.id, field_id: F.Cuisine, label: "Lebanese", sort: 9 }, { draw_id: d.id, field_id: F.City, label: "Paris", sort: 9 }, { draw_id: d.id, field_id: F.Movie, label: "Thriller", sort: 9 }]);
  await ensureAssigned(d.id, late.id);
  const { data: lres } = await db.from("draw_results").select("id").eq("draw_id", d.id).eq("friend_id", late.id).single();
  const { data: lp } = await db.from("draw_picks").select("label, field_id").eq("result_id", lres!.id);
  ok(lp!.length === 3 && ["Lebanese", "Paris", "Thriller"].every((l) => lp!.some((p) => p.label === l)), "late friend got exactly what was left on all 3 wheels");
  const { data: all } = await db.from("draw_picks").select("field_id, option_id").eq("draw_id", d.id);
  ok(["Cuisine", "City", "Movie"].every((n) => new Set(all!.filter((p) => p.field_id === F[n]).map((p) => p.option_id)).size === 5), "still no shared slot on any wheel across 5 friends");

  // ---- moderator dashboard (cookie signed with the moderator code)
  const mjwt = await sign({ gid: g.id, mc: modCode });
  const mh = clean(await (await fetch(base + "/manage", { headers: { cookie: `ld_mod=${mjwt}` } })).text());
  ok(mh.includes(modCode) && mh.includes("Copy invite") && mh.includes("Who has drawn what") && mh.includes("3 wheels"), "/manage shows moderator code, invites, 3 wheels, who drew what");
  ok(/Cuisine: \w+ · City: \w+ · Movie: \w+/.test(mh), "dashboard lists drawn picks per wheel");
  const noCookie = await fetch(base + "/manage", { redirect: "manual" });
  ok(noCookie.status >= 300 && noCookie.status < 400 && (noCookie.headers.get("location") ?? "").includes("/dashboard"), "/manage without moderator code redirects to /dashboard");
  ok(html.includes("😂"), "funny section always renders (API content or built-in joke)");
} finally {
  await db.from("groups").delete().eq("id", g.id);
  console.log("cleaned up");
}
