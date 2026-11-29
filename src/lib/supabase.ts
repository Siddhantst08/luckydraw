import "server-only";
import { createClient } from "@supabase/supabase-js";

// Server-only client using the service role key. Never import from client components.
export const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } },
);
