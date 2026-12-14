import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
export const getInventory = createServerFn({ method: "GET" }).handler(async () => {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  const url = process.env["SUPABASE_URL"];
  if (!key || !url) throw new Error("Inventory connection unavailable");
  const bearer = getRequestHeader("authorization");
  if (!bearer) return { items: [], movements: [] };
  const client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set("authorization", bearer);
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
  const items: Database["public"]["Tables"]["inventory"]["Row"][] = [];
  for (let start = 0; ; start += 1000) {
    const r = await client
      .from("inventory")
      .select("*")
      .not("owner_id", "is", null)
      .order("created_at", { ascending: false })
      .range(start, start + 999);
    if (r.error) throw new Error("Unable to load inventory");
    items.push(...r.data);
    if (r.data.length < 1000) break;
  }
  const movements = await client
    .from("stock_movements")
    .select("*")
    .not("owner_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(40);
  if (movements.error) throw new Error("Unable to load stock history");
  return { items, movements: movements.data };
});
