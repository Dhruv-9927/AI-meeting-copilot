"use client";

import { supabase } from "../lib/supabase";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { useState } from "react";

export default function LogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogout() {
    setLoading(true);
    setError("");

    const { error } = await supabase.auth.signOut();

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    router.replace("/login");
  }

  return (
    <div>
      <button
        onClick={handleLogout}
        disabled={loading}
        className="flex w-full items-center gap-3 rounded-lg p-3 text-red-600 hover:bg-red-50 disabled:opacity-50"
      >
        <LogOut size={20} />

        {loading ? "Logging out..." : "Logout"}
      </button>

      {error && (
        <p className="text-sm text-red-500">{error}</p>
      )}
    </div>
  );
}