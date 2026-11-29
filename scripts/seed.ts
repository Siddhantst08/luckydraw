// Seeds the 4 friends + a first draw, and prints their login codes.
// Usage: npm run db:seed   (after db:migrate). Skips anything that already exists.
import { readFileSync } from "node:fs";
import { randomInt } from "node:crypto";
import { Client } from "pg";

function loadEnv(file: string) {
  try {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*"?(.*?)"?\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  } catch {}
}
loadEnv(".env.local");
loadEnv(".env");
const url = process.env.DATABASE_URL || process.env.connection_string;
if (!url) throw new Error("Set DATABASE_URL in .env.local");

const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const code = () => { let s = ""; for (let i = 0; i < 8; i++) s += A[randomInt(A.length)]; return `${s.slice(0, 4)}-${s.slice(4)}`; };

const FRIENDS = [
  { name: "Siddhant", country: "IN", admin: true, cuisine: "Indian" },
  { name: "Zicheng", country: "CN", admin: false, cuisine: "Chinese" },
  { name: "Vishal", country: "PK", admin: false, cuisine: "Pakistani" },
  { name: "Ahmed", country: "EG", admin: false, cuisine: "Egyptian" },
];

async function main() {
  const c = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await c.connect();
  for (const f of FRIENDS) {
    const ex = await c.query("select 1 from friends where name = $1", [f.name]);
    if (!ex.rowCount) await c.query(
      "insert into friends(name, country_code, is_admin, own_cuisine, login_code) values ($1,$2,$3,$4,$5)", [f.name, f.country, f.admin, f.cuisine, code()]);
  }
  if (!(await c.query("select 1 from draws")).rowCount) {
    const { rows } = await c.query("insert into draws(name, status) values ('Our First Lucky Draw','open') returning id");
    const id = rows[0].id;
    const cu = ["Indian", "Egyptian", "Chinese", "Pakistani"], ci = ["Cologne", "Brussels", "Amsterdam", "Amsterdam"];
    for (const [i, l] of cu.entries()) await c.query("insert into draw_options(draw_id,kind,label,sort) values ($1,'cuisine',$2,$3)", [id, l, i]);
    for (const [i, l] of ci.entries()) await c.query("insert into draw_options(draw_id,kind,label,sort) values ($1,'city',$2,$3)", [id, l, i]);
  }
  const { rows } = await c.query("select name, country_code, login_code from friends order by created_at");
  console.table(rows);
  await c.end();
}
main().catch((e) => { console.error(e.message); process.exit(1); });
