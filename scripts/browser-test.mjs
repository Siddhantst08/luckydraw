// Real-browser end-to-end test (Chromium via Playwright). Needs the dev server running: npm run dev -- -p 3111
// Run: npm run test:browser   Creates a throwaway lucky draw and deletes it at the end.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const BASE = process.env.BASE ?? "http://localhost:3111", SHOTS = new URL("../test-shots/", import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });
const ok = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) process.exitCode = 1; };
const WHEEL = 'svg[viewBox="0 0 300 300"]';
const browser = await chromium.launch();
const FR = [["Siddhant", "IN"], ["Zicheng", "CN"], ["Vishal", "PK"], ["Ahmed", "EG"]];
const OWN = ["Indian", "Chinese", "Pakistani", "Egyptian"];
const CUISINES = ["Indian", "Egyptian", "Chinese", "Pakistani", "Lebanese"], CITIES = ["Cologne", "Brussels", "Amsterdam", "Amsterdam", "Paris"], MOVIES = ["Action", "Comedy", "Drama", "Horror", "Sci-fi"];
const slotsOK = (cc) => (cc.Cologne ?? 0) <= 1 && (cc.Brussels ?? 0) <= 1 && (cc.Amsterdam ?? 0) <= 2 && (cc.Paris ?? 0) <= 1;
let modCode;
const newPage = async (w = 900, h = 1700) => (await (await browser.newContext({ viewport: { width: w, height: h } })).newPage());
const login = async (p, code) => { await p.goto(BASE + "/login"); await p.locator('input[name="code"]').fill(code); await p.getByRole("button", { name: "Let me in" }).click(); await p.waitForURL("**/play"); };
/** "YOUR LUCKY DRAW CUISINE x CITY y MOVIE z" -> { Cuisine: x, City: y, Movie: z } */
const parseCard = (t) => { const m = /CUISINE\s+(.+?)\s+CITY\s+(.+?)\s+MOVIE\s+(.+)$/i.exec(t.replace(/\s+/g, " ")); return m ? { cuisine: m[1], city: m[2], movie: m[3] } : {}; };
const spinAndReveal = async (p) => {
  await p.getByRole("button", { name: /SPIN/ }).click();
  await p.locator(".reveal-pop").waitFor({ timeout: 20000 });
  return parseCard(await p.locator(".reveal-pop").innerText());
};
const card = (p, n) => p.locator("div.space-y-3.rounded-xl").filter({ has: p.getByLabel(`Wheel ${n} name`) });
async function fillOptions(c, labels) {
  while (await c.getByLabel("Option", { exact: true }).count() < labels.length) await c.getByRole("button", { name: "+ Add option" }).click();
  for (const [i, l] of labels.entries()) await c.getByLabel("Option", { exact: true }).nth(i).fill(l);
}
try {
  // ---------- 0. login page ----------
  const lp = await newPage(1100, 800);
  await lp.goto(BASE + "/login");
  const color = await lp.getByRole("heading", { name: "Lucky Draw" }).evaluate((e) => getComputedStyle(e).color);
  const nums = color.match(/-?[\d.]+/g).map(Number);
  ok(color.startsWith("lab") ? nums[0] < 30 : nums.slice(0, 3).every((n) => n < 80), `login title is dark on the white card (${color})`);
  const box = await lp.getByRole("link", { name: /Dashboard/ }).boundingBox();
  ok(box && box.x > 800 && box.y < 80, "Dashboard button is in the top-right corner");

  // ---------- 1. moderator designs the draw with custom wheels ----------
  const mctx = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"], viewport: { width: 1100, height: 2000 } });
  const m = await mctx.newPage();
  await m.goto(BASE + "/login");
  await m.getByRole("link", { name: "Create lucky draw" }).click();
  await m.waitForURL("**/create");
  await m.getByPlaceholder("e.g. Friends Europe Trip, Office Secret Santa").fill("Browser Test Trip");
  await m.getByRole("button", { name: "+ Add friend" }).click();
  for (const [i, [n, c]] of FR.entries()) { await m.getByPlaceholder("Name").nth(i).fill(n); await m.locator("select").nth(i).selectOption(c); }
  const submit = m.getByRole("button", { name: /Create lucky draw & get login codes/ });
  ok(await m.getByText(/Give wheel 1 a name/).isVisible() && await submit.isDisabled(), "blank wheel -> warning + create disabled");
  await m.getByRole("button", { name: /Start from a “Cuisine \+ City” example/ }).click();
  ok((await card(m, 1).getByLabel("Wheel 1 name").inputValue()) === "Cuisine" && (await card(m, 2).getByLabel("Wheel 2 name").inputValue()) === "City", "template creates the Cuisine and City wheels (they're just custom wheels)");
  ok((await m.getByLabel("Zicheng own value for Cuisine").inputValue()) === "Chinese", "'own' values prefilled from nationality on the Cuisine wheel");
  await m.getByRole("button", { name: /\+ Add wheel \(2\/7\)/ }).click();
  await card(m, 3).getByLabel("Wheel 3 name").fill("Movie");
  // negative: 3 cuisines for 4 friends
  await fillOptions(card(m, 1), CUISINES.slice(0, 3));
  await fillOptions(card(m, 2), CITIES);
  await fillOptions(card(m, 3), ["Action", "Action", "Drama", "Horror", "Comedy"]);
  ok(await m.getByText(/“Cuisine”: 4 friends need 4 different options \(each is used once\), but only 3 are listed/).isVisible() && await submit.isDisabled(), "3 cuisines for 4 friends -> exact warning + create disabled");
  ok(await m.getByText(/“Movie”: “Action” is listed more than once, but this wheel doesn't allow duplicates/).isVisible(), "duplicate on a no-duplicates wheel -> warning");
  ok(await card(m, 2).getByRole("checkbox", { name: /Duplicates allowed/ }).isChecked(), "City wheel has 'Duplicates allowed' on (Amsterdam twice is fine)");
  await fillOptions(card(m, 1), CUISINES);
  await fillOptions(card(m, 3), MOVIES);
  ok(await m.getByText(/every friend gets one unique pick on each wheel/).isVisible() && await submit.isEnabled(), "fixed -> green summary + create enabled");
  // wheel limit
  for (let n = 3; n < 7; n++) await m.getByRole("button", { name: new RegExp(`\\+ Add wheel \\(${n}/7\\)`) }).click();
  ok(await m.getByRole("button", { name: /\+ Add wheel \(7\/7\)/ }).isDisabled(), "wheel limit: 7 wheels max, add button disabled");
  for (let n = 7; n > 3; n--) await m.getByRole("button", { name: `Remove wheel ${n}` }).click();
  ok(await m.getByRole("button", { name: /\+ Add wheel \(3\/7\)/ }).isEnabled() && await submit.isEnabled(), "removed back to 3 wheels, still valid");
  await m.screenshot({ path: SHOTS + "1-create-form.png", fullPage: true });
  await submit.click();
  await m.waitForURL("**/manage");
  modCode = (await m.getByTestId("moderator-code").innerText()).trim();
  ok(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(modCode), `creator lands on the dashboard and sees the moderator code (${modCode})`);
  ok((await m.locator("main").innerText()).includes("3 wheels"), "dashboard shows the draw has 3 wheels");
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
  await d.locator('input[name="code"]').fill(modCode.toLowerCase());
  await d.getByRole("button", { name: "Open dashboard" }).click();
  await d.waitForURL("**/manage");
  ok(await d.getByRole("heading", { name: "Browser Test Trip" }).isVisible(), "moderator code (lower-case) opens the dashboard");

  // ---------- 3. friends log in, spin, re-login ----------
  const seen = [];
  for (const [i, [name]] of FR.entries()) {
    const p = await newPage();
    await login(p, rows[i].code.toLowerCase());
    const h1 = await p.getByRole("heading", { level: 1 }).innerText();
    ok(h1.includes(name) && h1.includes("!"), `${name}: header "${h1.replace(/\s+/g, " ")}"`);
    if (i === 0) ok(h1.startsWith("Namaste, Siddhant!"), "India page greets “Namaste, Siddhant!”");
    ok(await p.locator(WHEEL).count() === 3, `${name}: sees 3 wheels + spin button`);
    const titles = await p.locator(WHEEL).evaluateAll((els) => els.map((e) => e.parentElement.parentElement.querySelector("h3").textContent));
    ok(titles.join(",") === "Cuisine,City,Movie", `${name}: wheel titles are the moderator's names (${titles})`);
    const segs = await Promise.all([0, 1, 2].map((k) => p.locator(WHEEL).nth(k).locator("path").count()));
    ok(segs.join() === "5,4,5", `${name}: wheels show every option once (${segs}; Amsterdam not repeated)`);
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
    await p.locator(".reveal-pop").waitFor({ timeout: 20000 });
    const card1 = (await p.locator(".reveal-pop").innerText()).replace(/\s+/g, " ");
    const got = parseCard(card1);
    seen.push(got);
    ok(got.cuisine && got.cuisine !== OWN[i], `${name}: result ${got.cuisine} / ${got.city} / ${got.movie} (not own cuisine ${OWN[i]})`);
    ok(await p.locator(".confetti-bit").count() === 26, `${name}: confetti`);
    ok(await p.locator(WHEEL).count() === 0 && (await p.getByRole("button", { name: /SPIN/ }).count()) === 0, `${name}: wheels are gone once the result is revealed`);
    if (i === 1) { await p.waitForTimeout(1200); await p.screenshot({ path: SHOTS + "4-revealed.png" }); }
    if (i < 3) ok((await p.getByTestId("remaining").innerText()).includes(`${3 - i} out of 4`), `${name}: after reveal the count drops to ${3 - i} out of 4`);
    else ok(await p.getByRole("heading", { name: "Everyone’s results", exact: true }).isVisible(), "after the 4th spin everyone's results replace the count");

    const p2 = await newPage();
    await login(p2, rows[i].code);
    await p2.locator(".reveal-pop").waitFor();
    ok((await p2.locator(".reveal-pop").innerText()).replace(/\s+/g, " ") === card1, `${name}: fresh login shows the same stored result`);
    ok(await p2.locator(WHEEL).count() === 0 && await p2.getByRole("button", { name: /SPIN/ }).count() === 0, `${name}: fresh login has no wheels / no spin button`);
    const anim = await p2.evaluate(() => document.getAnimations().map((a) => a.animationName));
    ok(anim.includes("reveal-pop") && anim.includes("confetti-fall"), `${name}: reveal animation + confetti replay on login`);
    if (i === 3) await p2.screenshot({ path: SHOTS + "6-everyone.png", fullPage: true });
  }
  const uniq = (k) => new Set(seen.map((s) => s[k])).size === seen.length;
  ok(uniq("cuisine") && uniq("movie"), "Cuisine and Movie: all 4 friends got different picks");
  const cc = {}; seen.forEach((s) => (cc[s.city] = (cc[s.city] ?? 0) + 1));
  ok(slotsOK(cc), "city slots respected (Amsterdam up to twice): " + JSON.stringify(cc));

  // ---------- 4. dashboard shows who drew what ----------
  await m.reload();
  const dash = (await m.locator("main").innerText()).replace(/\s+/g, " ");
  ok(FR.every(([n], i) => dash.includes(`${n} Cuisine: ${seen[i].cuisine} · City: ${seen[i].city} · Movie: ${seen[i].movie}`)), "dashboard lists every friend with their pick on every wheel");

  // ---------- 5. late friend: sees all options, gets only what's left on every wheel ----------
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
  const lsegs = await Promise.all([0, 1, 2].map((k) => lp2.locator(WHEEL).nth(k).locator("path").count()));
  ok(lsegs.join() === "5,4,5", "late friend still sees ALL options on every wheel");
  const lr = await spinAndReveal(lp2);
  ok(await lp2.locator(WHEEL).count() === 0, "late friend: wheels replaced by the result");
  ok(!seen.some((s) => s.cuisine === lr.cuisine) && !seen.some((s) => s.movie === lr.movie), `late friend landed only on what was left: ${lr.cuisine} / ${lr.city} / ${lr.movie}`);
  seen.push(lr);
  const cc2 = {}; seen.forEach((s) => (cc2[s.city] = (cc2[s.city] ?? 0) + 1));
  ok(slotsOK(cc2), "city slots still respected with 5 friends: " + JSON.stringify(cc2));
  ok(await lp2.getByRole("heading", { name: "Everyone’s results", exact: true }).isVisible(), "once Layla spun, everyone's results show again (5 rows)");
  await lp2.screenshot({ path: SHOTS + "7-late-friend.png", fullPage: true });

  // ---------- 6. nothing left for another late friend -> moderator adds options to each wheel ----------
  await m.getByPlaceholder("Name", { exact: true }).fill("Omar");
  await m.locator("select").first().selectOption("LB");
  await m.getByRole("button", { name: "Add friend" }).click();
  await m.getByText("Omar").first().waitFor();
  ok(await m.getByText(/added after the draw started \(Omar\).*not enough unused options are left on: Cuisine, City, Movie/).isVisible(), "dashboard warns which wheels have no unused options left for Omar");
  const omar = await m.locator("main section").first().locator("li", { hasText: "Omar" }).locator("code").innerText();
  const op = await newPage(); await login(op, omar);
  await op.getByRole("button", { name: /SPIN/ }).click();
  await op.getByText(/options are left for you/).waitFor();
  ok(true, "Omar spins with nothing left -> clear message instead of a crash");
  for (const [w, v] of [["Cuisine", "Greek"], ["City", "Rome"], ["Movie", "Western"]]) {
    await m.getByLabel(`New ${w} option`).first().fill(v);
    await m.getByRole("button", { name: `Add ${w} option` }).first().click();
    await m.waitForTimeout(700);
  }
  await m.getByLabel("New Cuisine option").first().fill("Greek");
  await m.getByRole("button", { name: "Add Cuisine option" }).first().click();
  await m.getByText(/“Greek” is already on this wheel/).waitFor({ timeout: 8000 });
  ok(/doesn't allow duplicates/.test(await m.getByText(/“Greek” is already on this wheel/).innerText()), "adding a duplicate to a no-duplicates wheel is rejected");
  await op.reload();
  const or = await spinAndReveal(op);
  ok(or.cuisine === "Greek" && or.city === "Rome" && or.movie === "Western", `after moderator adds options, Omar gets them: ${or.cuisine} / ${or.city} / ${or.movie}`);
} finally {
  if (modCode) {
    const h = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + process.env.SUPABASE_SERVICE_ROLE_KEY };
    const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/groups?moderator_code=eq.${modCode}`, { method: "DELETE", headers: h });
    console.log("cleanup", r.status);
  }
  await browser.close();
}
