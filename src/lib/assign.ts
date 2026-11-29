// Pure assignment logic, shared by the create form (live warnings) and the server (real draw).
// A draw has 1..7 wheels ("fields"). Rule for every wheel: each option slot is given to at most ONE friend,
// so no two friends share a pick on the same wheel. A label listed twice (when the wheel allows duplicates)
// creates two slots, so two friends may get that label. With "exclude own", a friend can't receive the value
// listed as theirs. Wheels are independent. Excluding needs bipartite matching (greedy picks can dead-end);
// wheels without exclusion are a plain random draw of distinct slots.

export type Slot = { id: string; label: string };
export type FieldIn = { id: string; excludeOwn: boolean; slots: Slot[]; own: Record<string, string | undefined> };
export type Assignment = { friendId: string; picks: Record<string, Slot> }; // fieldId -> slot

const norm = (s: string) => s.trim().toLowerCase();
const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const shuffle = <T,>(xs: T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function matcher(N: number, P: number, allowed: (f: number, p: number) => boolean) {
  const adj = Array.from({ length: N }, (_, f) => { const out: number[] = []; for (let p = 0; p < P; p++) if (allowed(f, p)) out.push(p); return out; });
  const matchP = new Int32Array(P).fill(-1); // slot -> friend
  const matchF = new Int32Array(N).fill(-1); // friend -> slot
  const fixed = new Uint8Array(N);
  function aug(f: number, vis: Uint8Array): boolean {
    for (const p of adj[f]) {
      if (vis[p]) continue;
      vis[p] = 1;
      const h = matchP[p];
      if (h === -1 || (!fixed[h] && h !== f && aug(h, vis))) { matchP[p] = f; matchF[f] = p; return true; }
    }
    return false;
  }
  const maxMatching = () => { let n = 0; for (let f = 0; f < N; f++) if (aug(f, new Uint8Array(P))) n++; return n; };
  /** Lock friend f onto slot p if everyone else can still be matched. */
  function fix(f: number, p: number): boolean {
    if (matchF[f] === p) { fixed[f] = 1; return true; }
    const sP = matchP.slice(), sF = matchF.slice();
    const g = matchP[p], old = matchF[f];
    if (old !== -1) matchP[old] = -1;
    matchP[p] = f; matchF[f] = p; fixed[f] = 1;
    if (g !== -1) {
      matchF[g] = -1;
      if (!aug(g, new Uint8Array(P))) { matchP.set(sP); matchF.set(sF); fixed[f] = 0; return false; }
    }
    return true;
  }
  return { adj, matchP, matchF, fixed, maxMatching, fix };
}

const ownAllowed = (friendIds: string[], slots: Slot[], own: Record<string, string | undefined>, exclude: boolean) =>
  (f: number, p: number) => { const o = own[friendIds[f]]; return !(exclude && o && norm(o) === norm(slots[p].label)); };

export type AnalyzeField = { name: string; allowDuplicates: boolean; excludeOwn: boolean; options: string[]; own: Record<string, string> };
export type Analysis = { ok: boolean; messages: string[] };

/** Everything that could stop the draw from working, as readable messages (empty + ok when fine). */
export function analyze(a: { friends: { id: string }[]; fields: AnalyzeField[] }, maxFields = 7): Analysis {
  const N = a.friends.length, ids = a.friends.map((f) => f.id), messages: string[] = [];
  if (!N) messages.push("Add at least one friend.");
  if (!a.fields.length) messages.push("Add at least one wheel.");
  if (a.fields.length > maxFields) messages.push(`A draw can have at most ${maxFields} wheels.`);
  const names = new Set<string>();
  a.fields.forEach((f, i) => {
    const label = f.name.trim() ? `“${f.name.trim()}”` : `Wheel ${i + 1}`;
    if (!f.name.trim()) messages.push(`Give wheel ${i + 1} a name.`);
    else if (names.has(norm(f.name))) messages.push(`Two wheels are both called “${f.name.trim()}”. Use different names.`);
    names.add(norm(f.name));
    const opts = f.options.map((o) => o.trim()).filter(Boolean);
    if (!opts.length) { messages.push(`${label}: add at least one option.`); return; }
    if (!f.allowDuplicates) {
      const seen = new Set<string>(), dup = new Set<string>();
      for (const o of opts) { if (seen.has(norm(o))) dup.add(o); seen.add(norm(o)); }
      if (dup.size) messages.push(`${label}: “${[...dup].join("”, “")}” is listed more than once, but this wheel doesn't allow duplicates.`);
    }
    if (N && opts.length < N) {
      messages.push(`${label}: ${N} friends need ${N} different options (each is used once), but only ${opts.length} ${opts.length === 1 ? "is" : "are"} listed. Add ${N - opts.length} more.`);
    } else if (N && f.excludeOwn) {
      const slots = opts.map((l, k) => ({ id: String(k), label: l }));
      const m = matcher(N, slots.length, ownAllowed(ids, slots, f.own, true)).maxMatching();
      if (m < N) messages.push(`${label}: because nobody may get their own, only ${m} of ${N} friends can be given an option. Add more options or turn that rule off.`);
    }
  });
  return { ok: messages.length === 0, messages };
}

/** Random valid assignment or null if impossible. Takes slots (with ids) so callers can store the exact rows. */
export function assign(a: { friendIds: string[]; fields: FieldIn[] }): Assignment[] | null {
  const N = a.friendIds.length;
  if (!N || !a.fields.length) return null;
  const out: Assignment[] = a.friendIds.map((friendId) => ({ friendId, picks: {} }));
  for (const field of a.fields) {
    const P = field.slots.length;
    if (P < N) return null;
    if (!field.excludeOwn) {
      shuffle(field.slots).slice(0, N).forEach((slot, i) => { out[i].picks[field.id] = slot; });
      continue;
    }
    const m = matcher(N, P, ownAllowed(a.friendIds, field.slots, field.own, true));
    if (m.maxMatching() < N) return null;
    for (const f of shuffle(a.friendIds.map((_, i) => i))) {
      let cand = m.adj[f].filter((p) => m.matchP[p] === -1 || !m.fixed[m.matchP[p]]);
      let placed = false;
      while (cand.length && !placed) {
        const p = cand[Math.floor(rnd() * cand.length)];
        placed = m.fix(f, p);
        if (!placed) cand = cand.filter((x) => x !== p);
      }
      if (!placed) return null;
    }
    a.friendIds.forEach((_, i) => { out[i].picks[field.id] = field.slots[m.matchF[i]]; });
  }
  return out;
}
