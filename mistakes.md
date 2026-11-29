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

### 4. Picking each friend's result randomly, one spin at a time, can dead-end
With the own-cuisine rule, a late spinner can have no free pair even though a valid assignment existed.
- **Fix:** generate every friend's result at once on the first spin, using bipartite matching with a feasibility
  check on every pick (`src/lib/assign.ts`). The first spinner claims it atomically via `draws.assigned_at`.
- **Rule:** uniqueness constraints with exclusions need a matching check, not greedy picking.
- **Guard:** `npm run test:assign` (2,000 random draws, a tight 12-pair case, and 80 friends).

### 5. Fewer distinct pairs than friends is easy to miss
Repeating a city (Amsterdam twice) raises the odds but adds **no** new pair. Warnings and the create button must
count *distinct* pairs, not slots. A "1 city × 4 cuisines" setup for 4 friends is actually valid, so don't assume
"few cities" means invalid.

### 6. Options and friends must lock after the first spin
Editing options or adding friends after results exist would break uniqueness and matching.
Enforced in `actions/manage.ts` (`assigned_at` / `groupLocked`).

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
| "Too few options" test expected a warning but none appeared | 4 cuisines × 1 city is valid for 4 friends | Build negative cases from the actual math (pairs < friends) |
| Retry after a wrong code timed out | Filling the field before the previous action finished; also bug #3 | Wait for the error element before the next step |

---

## Known minor issues (not fixed)
- While the wheels are still spinning, the "Everyone’s results unlock once all N friends have spun (x/N so far)"
  line is already visible, because the page re-rendered after the server action. It does not reveal the result,
  but it appears slightly early.
- Wheel segment colours repeat every 4 options, so with 5, 9, … options the last and first segments share a colour.
