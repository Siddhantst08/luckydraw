// Verifies the spin sound effects in real Chromium by instrumenting the Web Audio API (we can't hear audio in CI).
// Needs the dev server: npm run dev -- -p 3111      Run: npm run test:sound
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
const BASE = process.env.BASE ?? "http://localhost:3111";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const ok = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) process.exitCode = 1; };
const rc = () => Array.from({ length: 8 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]).join("");
const codes = [rc(), rc(), rc()].map((c) => `${c.slice(0, 4)}-${c.slice(4)}`);

// Counts every sound the page creates, with timestamps. No autoplay flag: the real browser policy applies.
const INSTRUMENT = () => {
  window.__snd = { osc: [], noise: 0, ctxStates: [] };
  const AC = window.AudioContext;
  const co = AC.prototype.createOscillator, cb = AC.prototype.createBufferSource;
  AC.prototype.createOscillator = function () { const o = co.call(this); const t = () => performance.now(); const st = o.start.bind(o);
    window.__snd.osc.push({ type: o.type, at: t() }); const rec = window.__snd.osc[window.__snd.osc.length - 1];
    Object.defineProperty(o, "type", { set(v) { rec.type = v; Object.getPrototypeOf(o).__lookupSetter__("type").call(o, v); }, get() { return rec.type; } });
    o.start = (...a) => st(...a); return o; };
  AC.prototype.createBufferSource = function () { window.__snd.noise++; return cb.call(this); };
};

const { data: g } = await db.from("groups").insert({ name: "Sound Test", moderator_code: rc().replace(/(....)(....)/, "$1-$2") }).select().single();
const browser = await chromium.launch(); // note: no --autoplay-policy flag
try {
  await db.from("friends").insert([
    { group_id: g.id, name: "Ahmed", nationality: "EG", login_code: codes[0] },
    { group_id: g.id, name: "Vishal", nationality: "PK", login_code: codes[1] },
    { group_id: g.id, name: "Zicheng", nationality: "CN", login_code: codes[2] },
  ]);
  const { data: d } = await db.from("draws").insert({ group_id: g.id, name: "Sound Draw" }).select().single();
  for (const [sort, [name, labels]] of [["Cuisine", ["Indian", "Egyptian", "Chinese", "Pakistani", "Greek"]], ["City", ["Cologne", "Brussels", "Amsterdam", "Paris", "Rome"]], ["Movie", ["Action", "Comedy", "Drama", "Horror", "Sci-fi"]]].entries()) {
    const { data: f } = await db.from("draw_fields").insert({ draw_id: d.id, name, sort }).select().single();
    await db.from("draw_options").insert(labels.map((label, i) => ({ draw_id: d.id, field_id: f.id, label, sort: i })));
  }
  const open = async (code) => {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 1400 } });
    await ctx.addInitScript(INSTRUMENT);
    const p = await ctx.newPage();
    await p.goto(BASE + "/login"); await p.locator('input[name="code"]').fill(code);
    await p.getByRole("button", { name: "Let me in" }).click(); await p.waitForURL("**/play");
    return p;
  };
  const snd = (p) => p.evaluate(() => window.__snd);

  // ---- 1. sound ON: whoosh at start, ticks while spinning (slowing down), fanfare at reveal
  const a = await open(codes[0]);
  ok(await a.getByRole("button", { name: "Mute sound" }).isVisible(), "sound toggle visible, default ON (🔊)");
  ok((await snd(a)).osc.length === 0, "silent before spinning (no sound on page load)");
  await a.getByRole("button", { name: /SPIN/ }).click();
  const t0 = Date.now();
  await a.locator(".reveal-pop").waitFor({ timeout: 15000 });
  const s = await snd(a);
  const ticks = s.osc.filter((o) => o.type === "square").map((o) => o.at);
  const fan = s.osc.filter((o) => o.type !== "square");
  ok(s.noise === 1, "whoosh played once when SPIN was pressed");
  ok(ticks.length >= 20, `wheel ticks while spinning (${ticks.length} clicks across both wheels)`);
  const gaps = ticks.slice(1).map((t, i) => t - ticks[i]).filter((g) => g > 5);
  const avg = (xs) => xs.reduce((x, y) => x + y, 0) / xs.length;
  const k = Math.min(6, Math.floor(gaps.length / 2));
  ok(avg(gaps.slice(-k)) > avg(gaps.slice(0, k)), `ticks slow down with the wheel (early gap ${avg(gaps.slice(0, k)).toFixed(0)} ms -> late gap ${avg(gaps.slice(-k)).toFixed(0)} ms)`);
  ok(ticks.length > 0 && Math.max(...ticks) <= Math.min(...fan.map((o) => o.at)) + 400, "ticks stop before the fanfare starts");
  ok(fan.filter((o) => o.type === "triangle").length >= 8 && fan.filter((o) => o.type === "sine").length >= 5, `fanfare + sparkles on reveal (${fan.length} notes)`);
  const spent = Date.now() - t0;
  ok(spent > 5500, `sound lasted the full spin (${(spent / 1000).toFixed(1)} s)`);

  // ---- 2. mute: silent, remembered after reload
  const b = await open(codes[1]);
  await b.getByRole("button", { name: "Mute sound" }).click();
  ok(await b.getByRole("button", { name: "Unmute sound" }).isVisible(), "toggle switches to 🔇");
  ok((await b.evaluate(() => localStorage.getItem("ld_muted"))) === "1", "mute choice stored in localStorage");
  await b.getByRole("button", { name: /SPIN/ }).click();
  await b.locator(".reveal-pop").waitFor({ timeout: 15000 });
  const sb = await snd(b);
  ok(sb.osc.length === 0 && sb.noise === 0, "muted: not a single sound is created during the whole spin + reveal");
  await b.reload();
  await b.getByRole("button", { name: "Unmute sound" }).waitFor({ timeout: 8000 }); // server renders 🔊, then hydration reads localStorage
  ok(true, "mute persists after reload");
  await b.getByRole("button", { name: "Unmute sound" }).click();
  ok(await b.getByRole("button", { name: "Mute sound" }).isVisible(), "can unmute again");

  // ---- 3. re-login (reveal replay): informational, browsers may block audio without a fresh click
  const c1 = await open(codes[2]);
  await c1.getByRole("button", { name: /SPIN/ }).click(); await c1.locator(".reveal-pop").waitFor({ timeout: 15000 });
  const c2 = await open(codes[2]);
  await c2.locator(".reveal-pop").waitFor(); await c2.waitForTimeout(800);
  console.log("INFO  re-login reveal replay produced", (await snd(c2)).osc.length, "sound notes (0 = browser blocked audio until a click; the animation still plays)");
} finally {
  await db.from("groups").delete().eq("id", g.id);
  await browser.close();
  console.log("cleanup done");
}
