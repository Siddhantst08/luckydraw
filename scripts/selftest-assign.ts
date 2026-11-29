import { analyze, assign } from "../src/lib/assign";
const mk = (own: (string | null)[]) => own.map((o, i) => ({ id: "f" + i, own: o }));
// the original 4-friend scenario
const base = { friends: mk(["Indian", "Chinese", "Pakistani", "Egyptian"]), cuisines: ["Indian", "Egyptian", "Chinese", "Pakistani"], cities: ["Cologne", "Brussels", "Amsterdam", "Amsterdam"], excludeOwn: true };
for (let t = 0; t < 2000; t++) {
  const r = assign(base)!;
  const keys = new Set(r.map((x) => x.cuisine + "|" + x.city));
  if (keys.size !== 4) throw new Error("dup pair");
  r.forEach((x, i) => { if (x.cuisine === base.friends[i].own) throw new Error("own cuisine"); });
}
console.log("4 friends ok", analyze(base).ok);
// tight: 12 friends, 4 cuisines x 3 cities = 12 pairs exactly, own cuisine excluded
const tight = { friends: mk(Array.from({ length: 12 }, (_, i) => ["Indian", "Egyptian", "Chinese", "Pakistani"][i % 4])), cuisines: base.cuisines, cities: ["A", "B", "C"], excludeOwn: true };
for (let t = 0; t < 500; t++) if (!assign(tight)) throw new Error("tight failed");
console.log("tight ok", analyze(tight).ok);
console.log("impossible:", analyze({ ...tight, cities: ["A", "B"] }).messages);
const t0 = Date.now();
const big = { friends: mk(Array.from({ length: 80 }, (_, i) => "C" + (i % 10))), cuisines: Array.from({ length: 10 }, (_, i) => "C" + i), cities: Array.from({ length: 10 }, (_, i) => "X" + i), excludeOwn: true };
console.log("80 friends", !!assign(big), Date.now() - t0, "ms");
