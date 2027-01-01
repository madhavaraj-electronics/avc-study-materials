import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const supabasePublishableKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ""
).trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabasePublishableKey &&
    /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl),
);

/**
 * Single centralized Supabase browser client.
 * Uses strictly the public/publishable key — never place service-role keys in frontend code.
 */
let clientInstance: SupabaseClient<Database> | null = null;

export function getSupabaseClient(): SupabaseClient<Database> | null {
  if (!isSupabaseConfigured) return null;
  if (!clientInstance) {
    clientInstance = createClient<Database>(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return clientInstance;
}

export const supabase = getSupabaseClient();

export type SupabaseConnectionState =
  | { status: "connected"; message: string }
  | { status: "schema_missing"; message: string; code?: string }
  | { status: "not_configured"; message: string }
  | { status: "error"; message: string; code?: string };

let cachedCheck: SupabaseConnectionState | null = null;

/**
 * Runs a lightweight read-only database query against `public.departments`
 * to verify live connectivity and confirm whether the schema migration has been applied.
 */
export async function verifySupabaseConnection(
  force = false,
): Promise<SupabaseConnectionState> {
  if (cachedCheck && !force) return cachedCheck;

  const client = getSupabaseClient();
  if (!client) {
    cachedCheck = {
      status: "not_configured",
      message:
        "VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY is missing in this environment.",
    };
    return cachedCheck;
  }

  try {
    const { error } = await client
      .from("departments")
      .select("id")
      .limit(1);

    if (!error) {
      cachedCheck = {
        status: "connected",
        message: "Connected to Supabase database.",
      };
      return cachedCheck;
    }

    if (error.code === "PGRST205" || /schema cache|does not exist/i.test(error.message)) {
      cachedCheck = {
        status: "schema_missing",
        code: error.code,
        message:
          "Supabase project is reachable, but the portal tables have not been created yet. Run supabase/migrations/0001_initial_schema.sql in the Supabase SQL Editor.",
      };
      return cachedCheck;
    }

    cachedCheck = {
      status: "error",
      code: error.code,
      message: error.message || "Unable to verify Supabase connection.",
    };
    return cachedCheck;
  } catch (err) {
    cachedCheck = {
      status: "error",
      message: (err as Error).message || "Network error contacting Supabase.",
    };
    return cachedCheck;
  }
}
