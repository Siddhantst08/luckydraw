// Pure assignment logic, shared by the create form (live warnings) and the server (real draw).
// Each friend must get a distinct (cuisine, city) pair, never their own cuisine when excluded.
// Greedy random picks can dead-end, so every pick is checked with bipartite matching.

export type FriendIn = { id: string; own: string | null };
export type Pair = { friendId: string; cuisine: string; city: string };

const norm = (s: string) => s.trim().toLowerCase();
const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

/** Distinct labels (case-insensitive) with multiplicity as odds weight. */
function tally(labels: string[]) {
  const m = new Map<string, { label: string; w: number }>();
  for (const raw of labels) {
    const l = raw.trim();
    if (!l) continue;
    const e = m.get(norm(l));
    if (e) e.w++; else m.set(norm(l), { label: l, w: 1 });
  }
  return [...m.values()];
}

function matcher(friends: FriendIn[], cu: { label: string }[], ci: { label: string }[], exclude: boolean) {
  const K = ci.length, P = cu.length * K, N = friends.length;
  const cuN = cu.map((c) => norm(c.label));
  const adj = friends.map((f) => {
    const out: number[] = [];
    for (let p = 0; p < P; p++)
      if (!(exclude && f.own && norm(f.own) === cuN[Math.floor(p / K)])) out.push(p);
    return out;
  });
  const matchP = new Int32Array(P).fill(-1);
  const matchF = new Int32Array(N).fill(-1);
  const fixed = new Uint8Array(N);

  function aug(f: number, vis: Uint8Array): boolean {
    for (const p of adj[f]) {
      if (vis[p]) continue;
      vis[p] = 1;
      const h = matchP[p];
      if (h === -1 || (!fixed[h] && h !== f && aug(h, vis))) {
        matchP[p] = f; matchF[f] = p;
        return true;
      }
    }
    return false;
  }
  const maxMatching = () => {
    let n = 0;
    for (let f = 0; f < N; f++) if (aug(f, new Uint8Array(P))) n++;
    return n;
  };
  /** Lock friend f onto pair p if everyone else can still be matched. */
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
  return { P, K, N, adj, matchP, matchF, fixed, maxMatching, fix };
}

export type Analysis = { ok: boolean; friends: number; pairs: number; matchable: number; messages: string[] };

export function analyze(a: { friends: FriendIn[]; cuisines: string[]; cities: string[]; excludeOwn: boolean }): Analysis {
  const cu = tally(a.cuisines), ci = tally(a.cities);
  const N = a.friends.length, pairs = cu.length * ci.length;
  const messages: string[] = [];
  if (!N) messages.push("Add at least one friend.");
  if (!cu.length) messages.push("Add at least one cuisine.");
  if (!ci.length) messages.push("Add at least one city.");
  let matchable = 0;
  if (N && pairs) matchable = matcher(a.friends, cu, ci, a.excludeOwn).maxMatching();
  if (N && pairs && matchable < N) {
    if (pairs < N)
      messages.push(`${N} friends need ${N} different (cuisine, city) pairs, but your options only make ${pairs}. Add more cuisines or cities (repeating the same city adds odds, not pairs).`);
    else
      messages.push(`Only ${matchable} of ${N} friends can get a unique pair${a.excludeOwn ? " with the own-cuisine rule on" : ""}. Add more cuisines or cities, or turn the rule off.`);
  }
  const dupes = (a.cuisines.filter((c) => c.trim()).length - cu.length);
  if (dupes > 0) messages.push(`Heads up: ${dupes} duplicate cuisine${dupes > 1 ? "s" : ""} only change the odds.`);
  return { ok: N > 0 && pairs > 0 && matchable === N, friends: N, pairs, matchable, messages };
}

/** Random valid assignment or null if impossible. Duplicate labels weight the odds. */
export function assign(a: { friends: FriendIn[]; cuisines: string[]; cities: string[]; excludeOwn: boolean }): Pair[] | null {
  const cu = tally(a.cuisines), ci = tally(a.cities);
  if (!a.friends.length || !cu.length || !ci.length) return null;
  const m = matcher(a.friends, cu, ci, a.excludeOwn);
  if (m.maxMatching() < m.N) return null;
  const weight = (p: number) => cu[Math.floor(p / m.K)].w * ci[p % m.K].w;
  const order = a.friends.map((_, i) => i).sort(() => rnd() - 0.5);
  for (const f of order) {
    let cand = m.adj[f].filter((p) => m.matchP[p] === -1 || !m.fixed[m.matchP[p]]);
    let placed = false;
    while (cand.length && !placed) {
      let r = rnd() * cand.reduce((s, p) => s + weight(p), 0), idx = 0;
      for (; idx < cand.length - 1; idx++) { r -= weight(cand[idx]); if (r <= 0) break; }
      const p = cand[idx];
      placed = m.fix(f, p);
      if (!placed) cand = cand.filter((x) => x !== p);
    }
    if (!placed) return null;
  }
  return a.friends.map((f, i) => ({
    friendId: f.id,
    cuisine: cu[Math.floor(m.matchF[i] / m.K)].label,
    city: ci[m.matchF[i] % m.K].label,
  }));
}
