// Pure assignment logic, shared by the create form (live warnings) and the server (real draw).
// Rule: every cuisine slot and every city slot is given to at most ONE friend, so no two friends
// share a cuisine or a city. Listing a label twice creates two slots (that label can go to two friends).
// With "exclude own cuisine", a friend can't receive the cuisine matching their own.
// Cuisines are matched with bipartite matching (a greedy pick could dead-end because of the exclusion);
// cities have no constraint, so they are a plain random draw of distinct slots.

export type FriendIn = { id: string; own: string | null };
export type Slot = { id: string; label: string };
export type Assignment = { friendId: string; cuisine: Slot; city: Slot };

const norm = (s: string) => s.trim().toLowerCase();
const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const shuffle = <T,>(xs: T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function cuisineMatcher(friends: FriendIn[], cuisines: Slot[], exclude: boolean) {
  const P = cuisines.length, N = friends.length;
  const labels = cuisines.map((c) => norm(c.label));
  const adj = friends.map((f) => {
    const out: number[] = [];
    for (let p = 0; p < P; p++) if (!(exclude && f.own && norm(f.own) === labels[p])) out.push(p);
    return out;
  });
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
  return { N, P, adj, matchP, matchF, fixed, maxMatching, fix };
}

export type Analysis = { ok: boolean; friends: number; cuisines: number; cities: number; messages: string[] };

const slots = (labels: string[], prefix: string): Slot[] =>
  labels.map((l) => l.trim()).filter(Boolean).map((label, i) => ({ id: `${prefix}${i}`, label }));

export function analyze(a: { friends: FriendIn[]; cuisines: string[]; cities: string[]; excludeOwn: boolean }): Analysis {
  const cu = slots(a.cuisines, "cu"), ci = slots(a.cities, "ci");
  const N = a.friends.length;
  const messages: string[] = [];
  if (!N) messages.push("Add at least one friend.");
  if (!cu.length) messages.push("Add at least one cuisine.");
  if (!ci.length) messages.push("Add at least one city.");
  let ok = N > 0 && cu.length > 0 && ci.length > 0;
  if (N && cu.length && cu.length < N) {
    ok = false;
    messages.push(`${N} friends need ${N} different cuisines (each is used once), but only ${cu.length} ${cu.length === 1 ? "is" : "are"} listed. Add ${N - cu.length} more.`);
  }
  if (N && ci.length && ci.length < N) {
    ok = false;
    messages.push(`${N} friends need ${N} different cities (each is used once), but only ${ci.length} ${ci.length === 1 ? "is" : "are"} listed. Add ${N - ci.length} more.`);
  }
  if (N && cu.length >= N) {
    const m = cuisineMatcher(a.friends, cu, a.excludeOwn).maxMatching();
    if (m < N) {
      ok = false;
      messages.push(`Because nobody may get their own cuisine, only ${m} of ${N} friends can be given a cuisine. Add more cuisines or turn the rule off.`);
    }
  }
  return { ok, friends: N, cuisines: cu.length, cities: ci.length, messages };
}

/** Random valid assignment or null if impossible. Takes slots (with ids) so callers can store the exact rows. */
export function assign(a: { friends: FriendIn[]; cuisines: Slot[]; cities: Slot[]; excludeOwn: boolean }): Assignment[] | null {
  const N = a.friends.length;
  if (!N || a.cuisines.length < N || a.cities.length < N) return null;
  const m = cuisineMatcher(a.friends, a.cuisines, a.excludeOwn);
  if (m.maxMatching() < N) return null;
  for (const f of shuffle(a.friends.map((_, i) => i))) {
    let cand = m.adj[f].filter((p) => m.matchP[p] === -1 || !m.fixed[m.matchP[p]]);
    let placed = false;
    while (cand.length && !placed) {
      const p = cand[Math.floor(rnd() * cand.length)];
      placed = m.fix(f, p);
      if (!placed) cand = cand.filter((x) => x !== p);
    }
    if (!placed) return null;
  }
  const cityPick = shuffle(a.cities).slice(0, N);
  return a.friends.map((f, i) => ({ friendId: f.id, cuisine: a.cuisines[m.matchF[i]], city: cityPick[i] }));
}
