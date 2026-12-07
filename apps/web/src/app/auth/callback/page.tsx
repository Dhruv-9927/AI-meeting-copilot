"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";

export default function AuthCallback() {
  const router = useRouter();
  const [error, setError] = useState("");

  useEffect(() => {
    async function checkSession() {
      const { data, error } = await supabase.auth.getSession();

      if (error || !data.session) {
        setError("Login failed. Please try again.");
        return;
      }

      router.replace("/");
    }

    checkSession();
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center">
      {error ? (
        <div>
          <p>{error}</p>

          <button
            onClick={() => router.replace("/login")}
            className="mt-4 rounded-lg border p-3"
          >
            Back to login
          </button>
        </div>
      ) : (
        <p>Signing you in...</p>
      )}
    </div>
  );
}