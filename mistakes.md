# Mistakes log

Every mistake made while building this app, why it happened, and the rule that prevents it.
**Read this before changing the app.** Add a new entry whenever something breaks.

Guards: `npm run test:assign` (assignment engine), `npx tsx --conditions react-server scripts/e2e.mts`
(DB + rendered pages), `npm run test:browser` (real Chromium: create → login → spin → re-login).
Start `npm run dev -- -p 3111` first for the last two.

---

## A. Bugs found only by running the app in a real browser

### 1. Wheels never animated: the page swapped to "result only" the moment SPIN was clicked
- **Cause:** the `spin` server action calls `revalidatePath("/play")`. The page re-rendered with the friend's
  result, `existing` became non-null, and `SpinPanel` returned the result-only view, unmounting the wheels mid-spin.
- **Fix:** `if (existing && !result)` in `SpinPanel.tsx`. Once a spin starts in this session, local state wins.
- **Rule:** after a server action, a client component that is animating must not depend on props that the action
  itself changes. Local state is authoritative until the animation ends.
- **Guard:** browser test asserts the wheel `transform` changes to `rotate(2000+deg)` and the result card is not
  shown while spinning.

### 2. The result card never appeared after spinning
- **Cause:** `Wheel`'s effect depended on `options`. Revalidation passed a new array identity, which re-ran the
  effect. Its cleanup cleared the "animation finished" timer, and the early return (`targetId === lastTarget`)
  never rescheduled it.
- **Fix:** timer lives in a ref, is not cleared on re-render, and is cleared only on unmount.
- **Rule:** never put a one-shot timer in an effect whose dependencies can change identity on re-render. If the
  effect has an "already handled" guard, its cleanup must not undo the work the guard protects.
- **Guard:** browser test waits up to 15 s for `.reveal-pop` after clicking SPIN.

### 3. A failed login wiped the code the user had typed
- **Cause:** React 19 resets uncontrolled form fields after a form action completes.
- **Fix:** controlled input (`useState`) in `LoginForm.tsx`.
- **Rule:** any form using `useActionState` whose action can return an error must use controlled inputs.
- **Guard:** browser test asserts the input still holds `ZZZZ-ZZZZ` after a wrong code.

> Lesson for all three: HTTP-level tests and forged cookies passed while the real UI was broken. Test
> user-visible behaviour in a browser, and don't claim "tested" for flows that were only simulated.

---

## B. Design mistakes avoided or corrected

### 4. I built the wrong uniqueness rule (pairs instead of one-to-one) and had to redo it
- **What happened:** the request said a taken choice like (Arabic, Brussels) can't go to anyone else. I read it as
  "the *pair* must be unique" (cuisine × city), and built, tested and shipped that. The real intent: **each cuisine
  and each city is used at most once**, so nobody shares either one. The two readings give very different counts
  (4 cuisines × 3 cities = 12 pairs vs. only 4 usable cuisines), and I only discovered the gap when asked
  "4 cuisines and 4 cities, possible pairs are 4 only?".
- **Current rule (v3):** every option row is a *slot* given to at most one friend. Listing a city twice (Amsterdam ×2)
  gives two slots, so two friends may get Amsterdam. Cuisines never repeat unless listed twice. Enforced by unique
  indexes on `draw_results(draw_id, cuisine_option_id)` and `(draw_id, city_option_id)`.
- **Rule:** when a requirement can be read two ways, restate it with a concrete example ("if Zicheng gets
  (Arabic, Cologne), can Ahmed get Arabic with Brussels?") and get a yes/no **before** building the data model.
  Don't invent a rule from one example.
- **Guard:** `npm run test:assign` checks the exact Zicheng example (no shared cuisine or city), 12-friend tight cases
  and the warnings.

### 4b. Greedy per-friend random picking can dead-end with the own-cuisine rule
A late spinner can have no allowed cuisine left even though a valid assignment existed.
- **Fix:** generate every friend's result at once on the first spin, using bipartite matching with a feasibility
  check on every pick (`src/lib/assign.ts`). The first spinner claims it atomically via `draws.assigned_at`.
- **Rule:** uniqueness + exclusions need a matching check, not greedy picking.

### 5. Warnings must count what the rule actually consumes
Under the one-to-one rule N friends need ≥ N cuisine slots **and** ≥ N city slots (and enough non-own cuisines).
Don't show "possible pairs" any more; that number is meaningless for this rule. (Earlier versions wrongly
computed distinct pairs.)

### 6. Locking rules (updated: late friends are now allowed)
- Existing options **lock after the first spin**, because editing them would invalidate what's already drawn.
- **Adding** a new option and **adding a friend** are allowed any time: they don't change anything already drawn.
  A late friend sees every option on the wheel but is assigned only an unused slot (`assignLate` in `draws.ts`).
- The dashboard warns when late friends outnumber the unused cuisine/city slots, and the friend gets a clear
  "no options left, ask the moderator" message instead of an error.
- Earlier I locked friends completely; the requirement was "late friend gets the remaining". Lesson: lock only what
  the invariant needs, not everything that is convenient to lock.
- **Guard:** `scripts/e2e.mts` and `npm run test:browser` (late friend, nothing left, moderator adds options).

### 7. Never delete or overwrite data silently in migrations
`schema.sql` drops the old v1 tables only when it detects the v1 shape (no `groups.group_id`). Keep migrations
idempotent and say what they drop.

---

## C. Environment and tooling mistakes

### 8. `create-next-app` refuses a folder that already contains `.env`
Scaffold in a scratch dir and copy over without touching `.env` (then remove the stray `.git`).

### 9. Default Next 16 template settings broke the app
`cacheComponents: true` and `partialPrefetching: true` make cookie/DB reads fail unless wrapped in Suspense.
They were removed. **Do not also delete** the `turbopack.rules` entry: that is what wires Tailwind
(`@tailwindcss/turbopack`), and without it there are no styles.

### 10. Don't read secret files to "check" them
A command that grepped `.env` for credentials was blocked, correctly. Never print or grep secret values. To check
config, print only whether each key is set and its length (`awk` as used in the session), or run a script that
reads the file itself.

### 11. Empty placeholders in `.env.local` override real values in `.env`
I created `.env.local` with empty `NEXT_PUBLIC_SUPABASE_URL=` etc.; Next loads `.env.local` last, so the app threw
`supabaseUrl is required` and returned 500. **Never create env files containing empty keys.** Only write keys you have
a value for. `SESSION_SECRET` lives in `.env.local`; the rest in `.env`.

### 12. Supabase direct DB host (`db.<ref>.supabase.co`) is IPv6-only
`npm run db:migrate` failed with `ENOTFOUND` on IPv4-only networks. Use the **Session pooler** connection string for
`DATABASE_URL`.

### 13. PostgREST caches the schema
Right after migrating, the API returned `PGRST205 table not found`. `scripts/migrate.ts` now ends with
`notify pgrst, 'reload schema'`. Keep it.

### 14. Stale `.next/types` after deleting routes (or `rm -rf .next`)
`tsc` then fails with `Cannot find name 'PageProps'/'LayoutProps'` or missing old pages. Run `npx next typegen`
before `tsc`/`eslint`.

### 15. Server-only modules can't be imported by plain scripts
`import "server-only"` throws under plain Node/tsx. Install the `server-only` package and run scripts with
`tsx --conditions react-server`. Scripts that use top-level `await` must be `.mts`, not `.ts` (tsx compiles `.ts`
to CJS).

### 16. PL/pgSQL: `select a.*, b.* into row_a, row_b` does not work
It spreads all columns across the targets. Select scalar columns into scalar variables (v1 `spin()` had this bug;
caught in review before it ran).

### 17. React lint: don't write refs during render
`done.current = onDone` in the render body fails `react-hooks/refs`. Update refs inside an effect.

---

## D. Mistakes in my own tests (the app was right)

| Symptom | Real cause | Rule |
|---|---|---|
| `"1/4 so far"` / `"Representing China"` not found in HTML | React inserts `<!-- -->` between adjacent text nodes in SSR output | Strip `<!-- -->` before string-matching HTML |
| `getByRole("alert")` was empty | Matched Next's route announcer | Scope to `form [role=alert]` |
| "No wheels" check failed | `locator("svg")` also matched Next's dev-tools icon | Scope to `svg[viewBox="0 0 300 300"]` |
| "Hidden results" check failed | `getByText("Everyone’s results")` also matched the "…unlock once all 4…" caption | Match the heading with `exact: true` |
| "Too few options" test expected a warning but none appeared | under the old pair rule 4 cuisines × 1 city was valid for 4 friends | Build negative cases from the actual rule (slots < friends) |
| Retry after a wrong code timed out | Filling the field before the previous action finished; also bug #3 | Wait for the error element before the next step |

---

## E. Round 3 (moderator code, late friends, UI fixes)

### 18. Light text on a white card: the login title was invisible
`body` inherits `--foreground`, which is near-white under `prefers-color-scheme: dark`; the white login card had no
explicit text colour, so the "Lucky Draw" title vanished on dark-mode machines.
**Rule:** any surface with a fixed light background (cards, forms) must set its own text colour
(`text-neutral-900`). Never rely on the inherited body colour. **Guard:** browser test checks the title's computed colour.

### 19. Progress hint showed while the wheels were still spinning
The server re-rendered after the spin action, so the "x out of N still to spin" / "everyone's results" block appeared
early (and could have shown the user's own result in the table before the reveal). `SpinPanel` now takes it as
`children` and hides it while the wheels spin. **Rule:** anything derived from the just-created result is a spoiler
until the reveal animation ends. **Guard:** browser test asserts it is absent mid-spin.

### 20. A wheel showed the same label twice when a label had two slots
Duplicate entries are two *slots* (assignment) but must be one *segment* (display). `SpinPanel` dedupes by label and
maps the result back to the segment by label, not by option id. **Guard:** e2e + browser tests count wheel segments.

### 21. Moderator access redone: secret link -> moderator code
The first moderator design was a long private URL. The requirement was a short code entered via a **Dashboard**
button. Don't ship credentials as URLs when the user describes "a code": codes are typeable and shareable.
The code is stored in `groups.moderator_code`; a signed cookie (`ld_mod`) keeps the moderator signed in.

### 22. Test tooling traps
- Only **one `next dev` per project** can run (lock file). To test two env configs, run them one after the other.
- Chromium returns computed colours as `lab(L a b)`, not only `rgb()`. Parse both.
- Empty env var override: `HUMOR_API_KEY= npm run dev` disables the key for a test run without editing `.env`.

---

### 23. Wheel colours collided at the seam (fixed)
The palette has 4 colours; with 5, 9, … options the last segment reused the first colour and the two touched at the
top. `Wheel.tsx` now swaps the last segment's colour in that case. **Rule:** cyclic palettes on a circle need a
wrap-around check, not only `i % n`.

### 24. Sound effects: audio rules and a doubled fanfare
- Browsers block audio until a user gesture. `unlockAudio()` must run **synchronously inside the SPIN click**
  (before any `await`), otherwise the context stays suspended and everything is silently skipped.
- `play*` functions must be silent no-ops when muted or when the context isn't `running`; never schedule notes on a
  suspended context (they would all fire at once on the next click).
- Effects that trigger sound (`useEffect(() => playFanfare(), [])`) run twice in React dev StrictMode, which stacked
  two fanfares. Guard one-shot sounds with a short cooldown.
- The reveal replay on re-login is usually silent: that is a fresh page without a click. The animation still plays.
- **Guard:** `npm run test:sound` instruments Web Audio in Chromium (counts clicks, checks they slow down, whoosh once,
  fanfare once, mute = zero sounds, mute persists).

## F. Round 4 (custom wheels: generalising the draw)

### 25. A "client" file's exports can't be called from a server component
`blankField()` lived in `FieldsEditor.tsx` (`"use client"`); the server-rendered dashboard called it and Next threw
"Attempted to call blankField() from the server" (HTTP 500). **Rule:** helpers used by both sides go in a plain module
(`src/lib/fields.ts`). Only React components belong in `"use client"` files. **Guard:** e2e fetches `/manage`.

### 26. `cmd1 && sed ... && python3 - <<EOF` silently skips the python when sed fails
macOS `sed -i` needs `-i ''`. The failed sed aborted the chain, so the later patch never ran, yet the next commands
looked fine. **Rule:** run `tsc` after every multi-step edit, and don't chain edits with `&&` behind a command that can
fail quietly. Use `sed -i ''` on macOS.

### 27. Generalising a hard-coded model (cuisine/city -> any wheels) with a LIVE draw in the database
- The database held a real draw. The migration is **additive and idempotent**: new tables (`draw_fields`,
  `draw_picks`, `field_own`), legacy columns relaxed to nullable and kept, and a data step that converts existing
  `kind`-based options/results into "Cuisine"/"City" wheels. Re-running it converts anything the old app created later.
- **Rule:** before changing a schema, count the rows that exist, migrate them, and check the counts afterwards
  (1 draw, 2 wheels, 4 results x 2 = 8 picks). Never drop legacy columns in the same release.
- A result is now one row per friend + one pick per wheel, so the assignment waits for **picks** (not results) before
  the others continue (the results rows are written first).
- Failed late assignments must roll back the half-written result (`draw_results` row without picks).

### 28. Friend "own" values need stable keys while the form is being filled
Friends don't exist in the database yet when the moderator tags "own" values, so own values are keyed by a client row
key (`k0`, `k1`, …) and mapped to real ids on creation (`keyToFriendId`), or by friend id when editing.
Index-based keys would break as soon as a row is removed.

### 29. Tests that check for a server action's message must wait for it
`isVisible()` right after a click races the server action. Use `waitFor()` on the message first.
The 🔇 toggle also renders 🔊 on the server and flips after hydration (it reads localStorage), so wait for the muted label.

## Known minor issues (not fixed)
- Re-login reveal replay has no sound unless the browser already allows audio for the page (see #24).
