"use client";

import { supabase } from "../../lib/supabase";
import { useState } from "react";

export default function LoginPage() {
  const [error, setError] = useState("");

  async function handleGoogleLogin() {
    setError("");

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (error) {
      setError(error.message);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="w-full max-w-md rounded-xl border p-8">
        <h1 className="text-3xl font-bold">
          AI Meeting Copilot
        </h1>

        <p className="mt-2 text-gray-500">
          Turn conversations into actions.
        </p>

        <button
          onClick={handleGoogleLogin}
          className="mt-8 w-full rounded-lg border p-3 hover:bg-gray-100"
        >
          Continue with Google
        </button>

        {error && (
          <p className="mt-4 text-red-500">{error}</p>
        )}
      </div>
    </div>
  );
}