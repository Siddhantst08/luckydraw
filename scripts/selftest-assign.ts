import { analyze, assign, type Slot } from "../src/lib/assign";
const mk = (own: (string | null)[]) => own.map((o, i) => ({ id: "f" + i, own: o }));
const sl = (labels: string[], p: string): Slot[] => labels.map((label, i) => ({ id: p + i, label }));
const bad = (m: string): never => { throw new Error(m); };

// Your scenario: 4 friends, 4 cuisines, Cologne/Brussels/Amsterdam/Amsterdam
const friends = mk(["Indian", "Chinese", "Pakistani", "Egyptian"]);
const cuisines = ["Indian", "Egyptian", "Chinese", "Pakistani"], cities = ["Cologne", "Brussels", "Amsterdam", "Amsterdam"];
const base = { friends, cuisines: sl(cuisines, "cu"), cities: sl(cities, "ci"), excludeOwn: true };
for (let t = 0; t < 3000; t++) {
  const r = assign(base) ?? bad("null");
  if (new Set(r.map((x) => x.cuisine.id)).size !== 4) bad("cuisine used twice");
  if (new Set(r.map((x) => x.city.id)).size !== 4) bad("city slot used twice");
  if (r.filter((x) => x.city.label === "Amsterdam").length > 2) bad("more Amsterdam than slots");
  r.forEach((x, i) => { if (x.cuisine.label === friends[i].own) bad("own cuisine"); });
}
console.log("4 friends: cuisines all different, city slots used once, no own cuisine — ok");

// Zicheng example: if he gets (Arabic, Cologne) nobody else may get Arabic OR Cologne
const ex = { friends: mk(["Chinese", null, null]), cuisines: sl(["Arabic", "Indian", "Chinese"], "cu"), cities: sl(["Cologne", "Brussels", "Amsterdam"], "ci"), excludeOwn: true };
for (let t = 0; t < 500; t++) { const r = assign(ex)!; if (new Set(r.map((x) => x.cuisine.label)).size !== 3 || new Set(r.map((x) => x.city.label)).size !== 3) bad("shared cuisine/city"); }
console.log("no two friends share a cuisine or a city — ok");

// Derangement-tight: 12 friends, exactly 12 cuisines, own-cuisine excluded
const own12 = Array.from({ length: 12 }, (_, i) => "C" + i);
const tight = { friends: mk(own12), cuisines: sl(own12, "cu"), cities: sl(Array.from({ length: 12 }, (_, i) => "X" + i), "ci"), excludeOwn: true };
for (let t = 0; t < 500; t++) { const r = assign(tight) ?? bad("tight null"); r.forEach((x, i) => { if (x.cuisine.label === own12[i]) bad("own in tight"); }); }
console.log("12 friends / 12 cuisines (derangements) — ok");

// Warnings
const m = (a: Parameters<typeof analyze>[0]) => analyze(a).messages;
console.log("3 cuisines for 4 friends:", m({ friends, cuisines: ["A", "B", "C"], cities, excludeOwn: false }));
console.log("2 cities for 4 friends:", m({ friends, cuisines, cities: ["X", "Y"], excludeOwn: false }));
console.log("1 own cuisine only, 2 friends:", m({ friends: mk(["Indian", "Indian"]), cuisines: ["Indian", "Chinese"], cities: ["A", "B"], excludeOwn: true }));
if (analyze({ friends, cuisines, cities, excludeOwn: true }).ok !== true) bad("scenario should be ok");

const t0 = Date.now();
const big = { friends: mk(Array.from({ length: 200 }, (_, i) => "C" + (i % 20))), cuisines: sl(Array.from({ length: 200 }, (_, i) => "C" + (i % 20)), "cu"), cities: sl(Array.from({ length: 200 }, (_, i) => "X" + i), "ci"), excludeOwn: true };
console.log("200 friends:", !!assign(big), Date.now() - t0, "ms");
