import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const BASE = process.env.BASE ?? "http://localhost:3111", SHOTS = new URL("../test-shots/", import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });
const ok = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) process.exitCode = 1; };
const browser = await chromium.launch();
const FR = [["Siddhant", "IN", "Indian"], ["Zicheng", "CN", "Chinese"], ["Vishal", "PK", "Pakistani"], ["Ahmed", "EG", "Egyptian"]];
let token;
try {
  // ---------- 1. moderator creates the lucky draw through the real form ----------
  const mctx = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"], viewport: { width: 1100, height: 1400 } });
  const m = await mctx.newPage();
  await m.goto(BASE + "/login");
  await m.getByRole("link", { name: "Create lucky draw" }).click();
  await m.waitForURL("**/create");
  await m.getByPlaceholder("e.g. Friends Europe Trip").fill("Browser Test Trip");
  await m.getByRole("button", { name: "+ Add friend" }).click(); // 3 default rows + 1
  for (const [i, [n, c]] of FR.entries()) {
    await m.getByPlaceholder("Name").nth(i).fill(n);
    await m.locator("select").nth(i).selectOption(c);
  }
  ok((await m.getByPlaceholder("Own cuisine").nth(1).inputValue()) === "Chinese", "nationality CN auto-fills own cuisine = Chinese");
  await m.getByRole("button", { name: /Add my friends’ cuisines/ }).click();
  const cityInputs = m.getByPlaceholder("e.g. Cologne");
  await m.getByRole("button", { name: "+ Add", exact: true }).nth(1).click();
  await m.getByRole("button", { name: "+ Add", exact: true }).nth(1).click();
  for (const [i, c] of ["Cologne", "Brussels", "Amsterdam", "Amsterdam"].entries()) await cityInputs.nth(i).fill(c);
  const submit = m.getByRole("button", { name: /Create lucky draw & get login codes/ });
  ok(await submit.isEnabled(), "create button enabled; warning says everyone can get a unique pair");
  // negative: remove cities -> warning + disabled
  for (let i = 0; i < 4; i++) await cityInputs.nth(i).fill("");
  ok(await m.getByText(/at least one city/).isVisible() && await submit.isDisabled(), "no cities -> warning shown and create disabled");
  // 4 friends but only 2 distinct pairs possible: 1 cuisine x 2 cities
  const cu = m.getByPlaceholder("e.g. Indian"); const n = await cu.count();
  for (let i = 1; i < n; i++) await cu.nth(i).fill("");
  await cityInputs.nth(0).fill("Cologne"); await cityInputs.nth(1).fill("Brussels");
  ok(await m.getByText(/need 4 different cuisines \(each is used once\), but only 1 is listed/).isVisible() && await submit.isDisabled(), "too few cuisines -> exact warning + create disabled");
  await m.getByRole("button", { name: /Add my friends’ cuisines/ }).click();
  for (let i = 0; i < 4; i++) await cityInputs.nth(i).fill("");
  for (const [i, c] of ["Cologne", "Brussels", "Amsterdam", "Amsterdam"].entries()) await cityInputs.nth(i).fill(c);
  await m.screenshot({ path: SHOTS + "1-create-form.png", fullPage: true });
  await submit.click();
  await m.waitForURL("**/manage/**");
  token = m.url().split("/manage/")[1];
  const rows = await m.locator("main section").first().locator("li").evaluateAll((lis) => lis.map((l) => ({ name: l.querySelector("b").textContent, code: l.querySelector("code").textContent })));
  ok(rows.length === 4 && rows.every((r) => /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(r.code)), "moderator page lists 4 friends with codes: " + rows.map((r) => r.name).join(", "));
  await m.getByRole("button", { name: "Copy invite" }).first().click();
  const clip = await m.evaluate(() => navigator.clipboard.readText());
  ok(clip.includes(rows[0].code) && clip.includes(BASE + "/login") && clip.includes("Siddhant"), "Copy invite puts login link + Siddhant's code on the clipboard");
  await m.screenshot({ path: SHOTS + "2-manage.png", fullPage: true });

  // ---------- 2. friends log in with codes and spin ----------
  const seen = [];
  for (const [i, [name, , own]] of FR.entries()) {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 1500 } });
    const p = await ctx.newPage();
    await p.goto(BASE + "/login");
    if (i === 1) { // wrong code first
      await p.locator('input[name="code"]').fill("ZZZZ-ZZZZ");
      await p.getByRole("button", { name: "Let me in" }).click();
      await p.locator("form [role=alert]").waitFor();
      const et = await p.locator("form [role=alert]").innerText(); ok(/match anyone/.test(et), "wrong code shows an error: " + JSON.stringify(et));
      ok((await p.locator('input[name="code"]').inputValue()) === "ZZZZ-ZZZZ", "failed attempt keeps what the user typed");
    }
    await p.locator('input[name="code"]').fill(rows[i].code.toLowerCase()); // lower-case to prove normalisation
    await p.getByRole("button", { name: "Let me in" }).click();
    await p.waitForURL("**/play");
    ok(await p.getByRole("heading", { level: 1 }).innerText().then((t) => t.includes(name)), `${name}: logged in, sees own name automatically`);
    const spinBtn = p.getByRole("button", { name: /SPIN/ });
    ok(await spinBtn.isVisible() && (await p.locator("svg[viewBox=\"0 0 300 300\"]").count()) === 2, `${name}: sees 2 wheels + spin button`);
    const W = (x) => x.locator("svg[viewBox=\"0 0 300 300\"]");
    const before = await W(p).first().evaluate((e) => e.style.transform);
    await spinBtn.click();
    if (i === 1) {
      await p.waitForTimeout(1500);
      await p.screenshot({ path: SHOTS + "3-spinning.png" });
      const mid = await W(p).first().evaluate((e) => e.style.transform);
      ok(mid !== before && /rotate\((\d{4,})/.test(mid), `wheel is spinning (transform ${before} -> ${mid})`);
      ok(!(await p.locator(".reveal-pop").count()), "result card NOT shown while wheels are still spinning");
    }
    await p.locator(".reveal-pop").waitFor({ timeout: 15000 });
    const card = (await p.locator(".reveal-pop").innerText()).replace(/\s+/g, " ");
    const [, cuisine, city] = /Your lucky draw (.+?) in (.+)$/i.exec(card) ?? [];
    seen.push([cuisine, city]);
    ok(cuisine && cuisine.toLowerCase() !== own.toLowerCase(), `${name}: result "${cuisine} × ${city}" is not own cuisine (${own})`);
    ok(await p.locator(".confetti-bit").count() === 26, `${name}: confetti rendered`);
    ok((await spinBtn.count()) === 0, `${name}: spin button gone after spinning`);
    if (i === 1) {
      await p.waitForTimeout(1200); await p.screenshot({ path: SHOTS + "4-revealed.png" });
      // wheel landed under pointer: segment label at top should equal result
    }
    // ---------- 3. login again later: result only + reveal animation, no wheels ----------
    const ctx2 = await browser.newContext({ viewport: { width: 900, height: 1500 } });
    const p2 = await ctx2.newPage();
    await p2.goto(BASE + "/login");
    await p2.locator('input[name="code"]').fill(rows[i].code);
    await p2.getByRole("button", { name: "Let me in" }).click();
    await p2.waitForURL("**/play");
    await p2.locator(".reveal-pop").waitFor();
    const again = (await p2.locator(".reveal-pop").innerText()).replace(/\s+/g, " ");
    ok(again === card, `${name}: fresh login shows the same stored result`);
    ok((await p2.locator("svg[viewBox=\"0 0 300 300\"]").count()) === 0 && (await p2.getByRole("button", { name: /SPIN/ }).count()) === 0, `${name}: fresh login has NO wheels and NO spin button`);
    const anim = await p2.evaluate(() => document.getAnimations().filter((a) => a.animationName === "reveal-pop" || a.animationName === "confetti-fall").map((a) => a.animationName + ":" + a.playState));
    ok(anim.some((a) => a.startsWith("reveal-pop")) && anim.some((a) => a.startsWith("confetti-fall")), `${name}: reveal animation + confetti play again on login (${[...new Set(anim)].join(", ")})`);
    if (i === 1) { await p2.waitForTimeout(700); await p2.screenshot({ path: SHOTS + "5-relogin-reveal.png" }); }
    if (i < 3) ok(!(await p2.getByRole("heading", { name: "Everyone’s results", exact: true }).count()), `${name}: others' results still hidden`);
    if (i === 3) { ok(await p2.getByRole("heading", { name: "Everyone’s results", exact: true }).isVisible(), "after the 4th spin, everyone's results unlock"); await p2.screenshot({ path: SHOTS + "6-everyone.png", fullPage: true }); }
    await ctx.close(); await ctx2.close();
  }
  ok(new Set(seen.map((s) => s[0])).size === 4, "4 different cuisines: " + seen.map((s) => s.join("×")).join(" | "));
  const cc = {}; seen.forEach((s) => (cc[s[1]] = (cc[s[1]] ?? 0) + 1));
  ok(cc.Cologne <= 1 && cc.Brussels <= 1 && (cc.Amsterdam ?? 0) <= 2, "cities used once each (Amsterdam at most twice): " + JSON.stringify(cc));
} finally {
  if (token) { // cleanup
    const h = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + process.env.SUPABASE_SERVICE_ROLE_KEY };
    const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/groups?manage_token=eq.${token}`, { method: "DELETE", headers: h });
    console.log("cleanup", r.status);
  }
  await browser.close();
}
