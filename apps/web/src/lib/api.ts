import { supabase } from "./supabase";

const base = process.env.NEXT_PUBLIC_API_URL
  ?.replace(/\/$/, "");

export async function checkBackendHealth() {

  if (!base) {
    throw new Error("Missing API URL");
  }

  const r = await fetch(`${base}/health`, {
    cache: "no-store",
  });

  if (!r.ok) {
    throw new Error("Backend connection failed");
  }

  return r.json();
}

export async function api(
  path: string,
  init: RequestInit = {}
) {

  if (!base) {
    throw new Error("Missing API URL");
  }

  const { data } = await supabase.auth.getSession();

  if (!data.session) {
    throw new Error("Please sign in again");
  }

  const headers = new Headers(init.headers);

  headers.set(
    "Authorization",
    `Bearer ${data.session.access_token}`
  );

  headers.set("Content-Type", "application/json");

  const r = await fetch(`${base}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (!r.ok) {
    throw new Error(`Request failed (${r.status})`);
  }

  return r.json();
}