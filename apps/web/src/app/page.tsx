"use client";

import { useState } from "react";
import { supabase } from "../lib/supabase";
import BackendStatus from "../components/BackendStatus";
export default function Home() {
  const [message, setMessage] = useState("");

  async function testConnection() {
    setMessage("Connecting...");

    try {
      const { error } = await supabase.auth.getSession();

      if (error) {
        setMessage(error.message);
        return;
      }

      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`,
        {
          headers: {
            apikey:
              process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
          },
        }
      );

      setMessage(
        response.ok
          ? "Supabase connection successful!"
          : `Connection failed: ${response.status}`
      );
    } catch {
      setMessage("Unable to connect to Supabase.");
    }
  }

  return (
    <main className="p-10">
      <h1 className="text-3xl font-bold">
        AI Meeting Copilot
      </h1>

      <button
        onClick={testConnection}
        className="mt-5 rounded bg-teal-700 px-5 py-3 text-white"
      >
        Test Supabase Connection
      </button>

      <p className="mt-5">{message}</p>
      <BackendStatus />
    </main>
  );
}