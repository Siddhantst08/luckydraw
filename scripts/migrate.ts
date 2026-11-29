// Applies supabase/schema.sql using the Postgres connection string.
// Usage: npm run db:migrate   (needs DATABASE_URL in .env.local or .env)
import { readFileSync } from "node:fs";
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
if (!url) throw new Error("Set DATABASE_URL (or connection_string) in .env.local");

async function main() {
  const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await client.connect();
  await client.query(readFileSync("supabase/schema.sql", "utf8"));
  await client.query("notify pgrst, 'reload schema'"); // refresh the Supabase API cache
  await client.end();
  console.log("Schema applied.");
}
main().catch((e) => { console.error(e.message); process.exit(1); });
