import { analyze, assign, type FieldIn, type Slot } from "../src/lib/assign";
const bad = (m: string): never => { throw new Error(m); };
const sl = (labels: string[], p: string): Slot[] => labels.map((label, i) => ({ id: p + i, label }));
const ids = (n: number) => Array.from({ length: n }, (_, i) => "f" + i);
const field = (id: string, labels: string[], excludeOwn = false, own: Record<string, string> = {}): FieldIn => ({ id, slots: sl(labels, id), excludeOwn, own });

// The original trip: Cuisine (exclude own) + City (Amsterdam twice) for 4 friends
const f4 = ids(4), ownCu = { f0: "Indian", f1: "Chinese", f2: "Pakistani", f3: "Egyptian" };
const trip = { friendIds: f4, fields: [field("cu", ["Indian", "Egyptian", "Chinese", "Pakistani"], true, ownCu), field("ci", ["Cologne", "Brussels", "Amsterdam", "Amsterdam"])] };
for (let t = 0; t < 3000; t++) {
  const r = assign(trip) ?? bad("null");
  if (new Set(r.map((x) => x.picks.cu.id)).size !== 4) bad("cuisine slot reused");
  if (new Set(r.map((x) => x.picks.ci.id)).size !== 4) bad("city slot reused");
  r.forEach((x, i) => { if (x.picks.cu.label === ownCu[`f${i}` as keyof typeof ownCu]) bad("own cuisine"); });
}
console.log("trip (cuisine + city): ok");

// 7 wheels, 30 friends, mixed rules
const many = ids(30);
const wheels = Array.from({ length: 7 }, (_, k) => field("w" + k, Array.from({ length: 30 + k }, (_, i) => "o" + (i % (28 + k))), k % 2 === 0, Object.fromEntries(many.map((f, i) => [f, "o" + (i % 5)]))));
const t0 = Date.now();
const big = assign({ friendIds: many, fields: wheels }) ?? bad("7-wheel null");
for (const w of wheels) {
  if (new Set(big.map((x) => x.picks[w.id].id)).size !== 30) bad("slot reused on " + w.id);
  if (w.excludeOwn) big.forEach((x) => { if (x.picks[w.id].label === w.own[x.friendId]) bad("own on " + w.id); });
}
console.log(`7 wheels x 30 friends: ok (${Date.now() - t0} ms)`);

// Single wheel (generalised draw: e.g. "Secret Santa gift")
const one = assign({ friendIds: ids(5), fields: [field("g", ["a", "b", "c", "d", "e"])] }) ?? bad("1-wheel null");
if (new Set(one.map((x) => x.picks.g.id)).size !== 5) bad("single wheel");
console.log("single wheel: ok");

// Warnings
const A = (fields: Parameters<typeof analyze>[0]["fields"], n = 4) => analyze({ friends: ids(n).map((id) => ({ id })), fields }).messages;
const F = (name: string, options: string[], o: Partial<{ allowDuplicates: boolean; excludeOwn: boolean; own: Record<string, string> }> = {}) => ({ name, options, allowDuplicates: false, excludeOwn: false, own: {}, ...o });
console.log("too few options  :", A([F("Movie", ["a", "b", "c"])]));
console.log("dup not allowed  :", A([F("Snack", ["a", "a", "b", "c", "d"])]));
console.log("dup allowed (ok) :", A([F("City", ["a", "a", "b", "c"], { allowDuplicates: true })]));
console.log("same names       :", A([F("X", ["a", "b", "c", "d"]), F("x", ["a", "b", "c", "d"])]));
console.log("own rule too tight:", A([F("Cuisine", ["Indian", "Chinese"], { excludeOwn: true, own: { f0: "Indian", f1: "Indian" } })], 2));
console.log("8 wheels         :", analyze({ friends: [{ id: "a" }], fields: Array.from({ length: 8 }, (_, i) => F("W" + i, ["x"])) }).messages);
if (!analyze({ friends: f4.map((id) => ({ id })), fields: [F("Cuisine", ["Indian", "Egyptian", "Chinese", "Pakistani"], { excludeOwn: true, own: ownCu }), F("City", ["Cologne", "Brussels", "Amsterdam", "Amsterdam"], { allowDuplicates: true })] }).ok) bad("trip should be ok");
console.log("analyze(trip): ok");
