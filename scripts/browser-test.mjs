// Real-browser end-to-end test (Chromium via Playwright). Needs the dev server running: npm run dev -- -p 3111
// Run: npm run test:browser   Creates a throwaway lucky draw and deletes it at the end.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const BASE = process.env.BASE ?? "http://localhost:3111", SHOTS = new URL("../test-shots/", import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });
const ok = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) process.exitCode = 1; };
const WHEEL = 'svg[viewBox="0 0 300 300"]';
const browser = await chromium.launch();
const FR = [["Siddhant", "IN", "Indian"], ["Zicheng", "CN", "Chinese"], ["Vishal", "PK", "Pakistani"], ["Ahmed", "EG", "Egyptian"]];
const slotsOK = (cc) => (cc.Cologne ?? 0) <= 1 && (cc.Brussels ?? 0) <= 1 && (cc.Amsterdam ?? 0) <= 2 && (cc.Paris ?? 0) <= 1;
let modCode;
const newPage = async (w = 900, h = 1500) => (await (await browser.newContext({ viewport: { width: w, height: h } })).newPage());
const login = async (p, code) => { await p.goto(BASE + "/login"); await p.locator('input[name="code"]').fill(code); await p.getByRole("button", { name: "Let me in" }).click(); await p.waitForURL("**/play"); };
const spinAndReveal = async (p) => {
  await p.getByRole("button", { name: /SPIN/ }).click();
  await p.locator(".reveal-pop").waitFor({ timeout: 15000 });
  const card = (await p.locator(".reveal-pop").innerText()).replace(/\s+/g, " ");
  const [, cuisine, city] = /Your lucky draw (.+?) in (.+)$/i.exec(card) ?? [];
  return { card, cuisine, city };
};
try {
  // ---------- 0. login page: readable title, Dashboard button top-right ----------
  const lp = await newPage(1100, 800);
  await lp.goto(BASE + "/login");
  const color = await lp.getByRole("heading", { name: "Lucky Draw" }).evaluate((e) => getComputedStyle(e).color);
  const nums = color.match(/-?[\d.]+/g).map(Number); // Chromium may report rgb(...) or lab(L a b)
  const dark = color.startsWith("lab") ? nums[0] < 30 : nums.slice(0, 3).every((n) => n < 80);
  ok(dark, `login title is dark on the white card (${color})`);
  const box = await lp.getByRole("link", { name: /Dashboard/ }).boundingBox();
  ok(box && box.x > 800 && box.y < 80, "Dashboard button is in the top-right corner");
  await lp.screenshot({ path: SHOTS + "0-login.png" });

  // ---------- 1. moderator creates the lucky draw ----------
  const mctx = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"], viewport: { width: 1100, height: 1400 } });
  const m = await mctx.newPage();
  await m.goto(BASE + "/login");
  await m.getByRole("link", { name: "Create lucky draw" }).click();
  await m.waitForURL("**/create");
  await m.getByPlaceholder("e.g. Friends Europe Trip").fill("Browser Test Trip");
  await m.getByRole("button", { name: "+ Add friend" }).click();
  for (const [i, [n, c]] of FR.entries()) { await m.getByPlaceholder("Name").nth(i).fill(n); await m.locator("select").nth(i).selectOption(c); }
  ok((await m.getByPlaceholder("Own cuisine").nth(1).inputValue()) === "Chinese", "nationality CN auto-fills own cuisine = Chinese");
  await m.getByRole("button", { name: /Add my friends’ cuisines/ }).click();
  await m.getByRole("button", { name: "+ Add", exact: true }).nth(0).click();
  await m.getByPlaceholder("e.g. Indian").last().fill("Lebanese"); // 5 cuisines for 4 friends (spare for the late friend)
  const cities = m.getByPlaceholder("e.g. Cologne");
  await m.getByRole("button", { name: "+ Add", exact: true }).nth(1).click();
  await m.getByRole("button", { name: "+ Add", exact: true }).nth(1).click();
  await m.getByRole("button", { name: "+ Add", exact: true }).nth(1).click(); // 5 city rows
  const submit = m.getByRole("button", { name: /Create lucky draw & get login codes/ });
  ok(await m.getByText(/at least one city/).isVisible() && await submit.isDisabled(), "no cities -> warning + create disabled");
  for (const [i, c] of ["Cologne", "Brussels", "Amsterdam"].entries()) await cities.nth(i).fill(c);
  ok(await m.getByText(/4 friends need 4 different cities \(each is used once\), but only 3 are listed/).isVisible() && await submit.isDisabled(), "3 cities for 4 friends -> exact warning + create disabled");
  for (const [i, c] of [["3", "Amsterdam"], ["4", "Paris"]]) await cities.nth(Number(i)).fill(c);
  ok(await submit.isEnabled(), "5 city slots (Amsterdam twice) -> create enabled");
  await m.screenshot({ path: SHOTS + "1-create-form.png", fullPage: true });
  await submit.click();
  await m.waitForURL("**/manage");
  modCode = (await m.getByTestId("moderator-code").innerText()).trim();
  ok(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(modCode), `creator lands on the dashboard and sees the moderator code (${modCode})`);
  const rows = await m.locator("main section").first().locator("li").evaluateAll((lis) => lis.map((l) => ({ name: l.querySelector("b").textContent, code: l.querySelector("code").textContent })));
  ok(rows.length === 4 && rows.every((x) => /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(x.code)), "dashboard lists 4 friends with login codes");
  await m.getByRole("button", { name: "Copy invite" }).first().click();
  const clip = await m.evaluate(() => navigator.clipboard.readText());
  ok(clip.includes(rows[0].code) && clip.includes(BASE + "/login"), "Copy invite = login link + friend's code");

  // ---------- 2. Dashboard button + moderator code ----------
  const d = await newPage(1100, 800);
  await d.goto(BASE + "/login");
  await d.getByRole("link", { name: /Dashboard/ }).click();
  await d.waitForURL("**/dashboard");
  await d.locator('input[name="code"]').fill("ZZZZ-ZZZZ");
  await d.getByRole("button", { name: "Open dashboard" }).click();
  await d.locator("form [role=alert]").waitFor();
  ok(/doesn't match any lucky draw/.test(await d.locator("form [role=alert]").innerText()), "wrong moderator code -> error");
  ok((await d.locator('input[name="code"]').inputValue()) === "ZZZZ-ZZZZ", "failed attempt keeps what was typed");
  await d.locator('input[name="code"]').fill(modCode.toLowerCase());
  await d.getByRole("button", { name: "Open dashboard" }).click();
  await d.waitForURL("**/manage");
  ok(await d.getByRole("heading", { name: "Browser Test Trip" }).isVisible(), "moderator code (lower-case) opens the dashboard");

  // ---------- 3. friends log in, spin, re-login ----------
  const seen = [];
  for (const [i, [name, , own]] of FR.entries()) {
    const p = await newPage();
    await login(p, rows[i].code.toLowerCase());
    const h1 = await p.getByRole("heading", { level: 1 }).innerText();
    ok(h1.includes(name) && h1.includes("!"), `${name}: header "${h1.replace(/\s+/g, " ")}"`);
    if (i === 0) ok(h1.startsWith("Namaste, Siddhant!"), "India page greets “Namaste, Siddhant!”");
    ok(await p.locator(WHEEL).count() === 2, `${name}: sees 2 wheels + spin button`);
    ok(await p.locator(WHEEL).nth(0).locator("path").count() === 5 && await p.locator(WHEEL).nth(1).locator("path").count() === 4,
      `${name}: wheels show every option once (5 cuisines, 4 cities — Amsterdam not repeated)`);
    const rem = (await p.getByTestId("remaining").innerText()).replace(/\s+/g, " ");
    ok(rem.includes(`${4 - i} out of 4`), `${name}: before spinning sees “${rem}”`);
    const before = await p.locator(WHEEL).first().evaluate((e) => e.style.transform);
    await p.getByRole("button", { name: /SPIN/ }).click();
    if (i === 1) {
      await p.waitForTimeout(1500);
      await p.screenshot({ path: SHOTS + "3-spinning.png" });
      const mid = await p.locator(WHEEL).first().evaluate((e) => e.style.transform);
      ok(mid !== before && /rotate\((\d{4,})/.test(mid), `wheel is spinning (${before} -> ${mid})`);
      ok(!(await p.locator(".reveal-pop").count()) && !(await p.getByTestId("remaining").count()), "no result / no progress info shown while spinning");
    }
    await p.locator(".reveal-pop").waitFor({ timeout: 15000 });
    const card = (await p.locator(".reveal-pop").innerText()).replace(/\s+/g, " ");
    const [, cuisine, city] = /Your lucky draw (.+?) in (.+)$/i.exec(card) ?? [];
    seen.push([cuisine, city]);
    ok(cuisine && cuisine.toLowerCase() !== own.toLowerCase(), `${name}: result "${cuisine} × ${city}" (not own cuisine ${own})`);
    ok(await p.locator(".confetti-bit").count() === 26, `${name}: confetti`);
    if (i === 1) { await p.waitForTimeout(1200); await p.screenshot({ path: SHOTS + "4-revealed.png" }); }
    if (i < 3) ok((await p.getByTestId("remaining").innerText()).includes(`${3 - i} out of 4`), `${name}: after reveal the count drops to ${3 - i} out of 4`);
    else ok(await p.getByRole("heading", { name: "Everyone’s results", exact: true }).isVisible(), "after the 4th spin everyone's results replace the count");

    const p2 = await newPage();
    await login(p2, rows[i].code);
    await p2.locator(".reveal-pop").waitFor();
    ok((await p2.locator(".reveal-pop").innerText()).replace(/\s+/g, " ") === card, `${name}: fresh login shows the same stored result`);
    ok(await p2.locator(WHEEL).count() === 0 && await p2.getByRole("button", { name: /SPIN/ }).count() === 0, `${name}: fresh login has no wheels / no spin button`);
    const anim = await p2.evaluate(() => document.getAnimations().map((a) => a.animationName));
    ok(anim.includes("reveal-pop") && anim.includes("confetti-fall"), `${name}: reveal animation + confetti replay on login`);
    if (i === 1) { await p2.waitForTimeout(700); await p2.screenshot({ path: SHOTS + "5-relogin-reveal.png" }); }
    if (i === 3) await p2.screenshot({ path: SHOTS + "6-everyone.png", fullPage: true });
  }
  ok(new Set(seen.map((s) => s[0])).size === 4, "4 different cuisines: " + seen.map((s) => s.join("×")).join(" | "));
  const cc = {}; seen.forEach((s) => (cc[s[1]] = (cc[s[1]] ?? 0) + 1));
  ok(slotsOK(cc), "city slots respected: " + JSON.stringify(cc));

  // ---------- 4. dashboard shows who drew what ----------
  await m.reload();
  const dash = (await m.locator("main").innerText()).replace(/\s+/g, " ");
  ok(FR.every(([n], i) => dash.includes(`${n} ${seen[i][0]} × ${seen[i][1]}`)), "dashboard lists every friend with what they drew");
  await m.screenshot({ path: SHOTS + "2-manage.png", fullPage: true });

  // ---------- 5. late friend: sees all options, gets only what's left ----------
  await m.getByPlaceholder("Name", { exact: true }).fill("Layla");
  await m.locator("select").first().selectOption("DE");
  await m.getByRole("button", { name: "Add friend" }).click();
  await m.getByText("Layla").first().waitFor();
  const layla = await m.locator("main section").first().locator("li", { hasText: "Layla" }).locator("code").innerText();
  const s0 = await newPage(); await login(s0, rows[0].code);
  const rem0 = (await s0.getByTestId("remaining").innerText()).replace(/\s+/g, " ");
  ok(/1 out of 5 friends still has to spin: Layla/.test(rem0) && !(await s0.getByRole("heading", { name: "Everyone’s results", exact: true }).count()), `adding a late friend re-hides everyone's results: “${rem0}”`);
  const lp2 = await newPage(); await login(lp2, layla);
  ok((await lp2.getByRole("heading", { level: 1 }).innerText()).startsWith("Hallo, Layla!"), "late friend (DE) sees “Hallo, Layla!”");
  ok(await lp2.locator(WHEEL).nth(0).locator("path").count() === 5 && await lp2.locator(WHEEL).nth(1).locator("path").count() === 4, "late friend still sees ALL options on both wheels");
  const lr = await spinAndReveal(lp2);
  ok(!seen.some((s) => s[0] === lr.cuisine), `late friend landed only on the remaining cuisine: ${lr.cuisine} × ${lr.city}`);
  seen.push([lr.cuisine, lr.city]);
  const cc2 = {}; seen.forEach((s) => (cc2[s[1]] = (cc2[s[1]] ?? 0) + 1));
  ok(slotsOK(cc2), "city slots still respected with 5 friends: " + JSON.stringify(cc2));
  ok(await lp2.getByRole("heading", { name: "Everyone’s results", exact: true }).isVisible(), "once Layla spun, everyone's results show again (5 rows)");
  await lp2.screenshot({ path: SHOTS + "7-late-friend.png", fullPage: true });

  // ---------- 6. no options left for another late friend -> moderator adds more ----------
  await m.getByPlaceholder("Name", { exact: true }).fill("Omar");
  await m.locator("select").first().selectOption("LB");
  await m.getByRole("button", { name: "Add friend" }).click();
  await m.getByText("Omar").first().waitFor();
  ok(await m.getByText(/added after the draw started \(Omar\)/).isVisible(), "dashboard warns that no unused options are left for Omar");
  const omar = await m.locator("main section").first().locator("li", { hasText: "Omar" }).locator("code").innerText();
  const op = await newPage(); await login(op, omar);
  await op.getByRole("button", { name: /SPIN/ }).click();
  await op.getByText(/options are left for you/).waitFor();
  ok(true, "Omar spins with nothing left -> clear message instead of a crash");
  await m.getByPlaceholder("New cuisine").fill("Greek"); await m.getByRole("button", { name: "Add cuisine" }).click();
  await m.getByPlaceholder("New city").fill("Rome"); await m.getByRole("button", { name: "Add city" }).click();
  await m.waitForTimeout(1500);
  await op.reload();
  const or = await spinAndReveal(op);
  ok(or.cuisine === "Greek" && or.city === "Rome", `after moderator adds options, Omar gets them: ${or.cuisine} × ${or.city}`);
} finally {
  if (modCode) {
    const h = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + process.env.SUPABASE_SERVICE_ROLE_KEY };
    const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/groups?moderator_code=eq.${modCode}`, { method: "DELETE", headers: h });
    console.log("cleanup", r.status);
  }
  await browser.close();
}
