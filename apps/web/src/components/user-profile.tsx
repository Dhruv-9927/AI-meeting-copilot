"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { User } from "@supabase/supabase-js";

export default function UserProfile() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    async function getUser() {
      const { data } = await supabase.auth.getUser();
      setUser(data.user);
    }

    getUser();
  }, []);

  if (!user) return null;

  return (
    <div className="flex items-center gap-3 border-t pt-4">

      {user.user_metadata.avatar_url && (
        <img
          src={user.user_metadata.avatar_url}
          alt="Profile"
          className="h-10 w-10 rounded-full"
        />
      )}

      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">
          {user.user_metadata.full_name || "User"}
        </p>

        <p className="truncate text-xs text-gray-500">
          {user.email}
        </p>
      </div>

    </div>
  );
}
