"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase, configured } from "../lib/supabase";
import Sidebar from "./sidebar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [loggedIn, setLoggedIn] = useState(false);

  const isPublicPage = pathname === "/login" || pathname.startsWith("/auth/");

  useEffect(() => {
    if (!configured) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setLoggedIn(!!session);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!loading && !loggedIn && !isPublicPage) {
      router.replace("/login");
    }

    if (!loading && loggedIn && pathname === "/login") {
      router.replace("/");
    }
  }, [loading, loggedIn, isPublicPage, pathname, router]);

  if (!configured) {
    return (
      <main className="setup-screen">
        <div className="panel page-stack">
          <p className="eyebrow">MEETING COPILOT</p>
          <h1>Your workspace is ready to connect.</h1>
          <p>
            Add your Supabase project URL and publishable key to{" "}
            <code>apps/web/.env.local</code>, using <code>.env.example</code> as
            the template, then restart the frontend.
          </p>
          <p>
            Configure the root <code>.env</code> for the API and workers, and
            apply the database migrations. See the project README for the setup
            steps.
          </p>
        </div>
      </main>
    );
  }

  if (isPublicPage) {
    return <>{children}</>;
  }

  if (loading || !loggedIn) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        Checking authentication...
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Sidebar />

      <main className="app-main">{children}</main>
    </div>
  );
}
