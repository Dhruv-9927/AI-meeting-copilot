"use client";
import { supabase } from "@/lib/supabase";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { errorMessage } from "@/lib/models";
export default function LoginPage() {
  const [signup, setSignup] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const router = useRouter();
  return (
    <main className="setup-screen">
      <section
        className="panel page-stack"
        style={{ width: "100%", maxWidth: 460 }}
      >
        <div>
          <p className="eyebrow">MEETING COPILOT</p>
          <h1>Make every conversation count.</h1>
          <p className="muted">
            Your decisions, commitments and next steps in one place.
          </p>
        </div>
        <form
          className="form-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            setNotice("");
            const form = new FormData(e.currentTarget);
            const email = String(form.get("email"));
            const password = String(form.get("password"));
            try {
              const result = signup
                ? await supabase.auth.signUp({
                    email,
                    password,
                    options: {
                      emailRedirectTo: location.origin + "/auth/callback",
                    },
                  })
                : await supabase.auth.signInWithPassword({ email, password });
              if (result.error) throw result.error;
              if (result.data.session) router.replace("/");
              else
                setNotice(
                  "Check your email to confirm your account, then sign in.",
                );
            } catch (e) {
              setError(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Email
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              disabled={busy}
            />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              autoComplete={signup ? "new-password" : "current-password"}
              minLength={8}
              required
              disabled={busy}
            />
          </label>
          <button className="primary" disabled={busy}>
            {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
          </button>
        </form>
        <button
          disabled={busy}
          onClick={() => {
            setSignup((v) => !v);
            setError("");
            setNotice("");
          }}
        >
          {signup
            ? "Already have an account? Sign in"
            : "New here? Create an account"}
        </button>
        <button
          disabled={busy}
          onClick={async () => {
            setError("");
            const result = await supabase.auth.signInWithOAuth({
              provider: "google",
              options: { redirectTo: location.origin + "/auth/callback" },
            });
            if (result.error) setError(result.error.message);
          }}
        >
          Continue with Google
        </button>
        <p className="muted">
          Google sign-in is optional and must be enabled by the workspace
          administrator.
        </p>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="notice">
            {notice}
          </p>
        )}
      </section>
    </main>
  );
}
