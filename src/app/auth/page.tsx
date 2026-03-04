"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useRouter } from "next/navigation";

export default function AuthPage() {
  const [mode, setMode] = useState<
    "login" | "signup" | "forgot" | "reset"
  >("login");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const router = useRouter();

  const clearMessages = () => {
    setMessage(null);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();

    // LOGIN
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) setError(error.message);
      else router.push("/dashboard");
    }

    // SIGNUP
    if (mode === "signup") {
      const { error } = await supabase.auth.signUp({
        email,
        password,
      });

      if (error) setError(error.message);
      else setMessage("Account created. You can now login.");
    }

    // FORGOT PASSWORD
    if (mode === "forgot") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth`,
      });

      if (error) setError(error.message);
      else {
        setMessage("Reset link sent to your email.");
        setMode("reset");
      }
    }

    // RESET PASSWORD
    if (mode === "reset") {
      const { error } = await supabase.auth.updateUser({
        password,
      });

      if (error) setError(error.message);
      else {
        setMessage("Password updated. Please login.");
        setMode("login");
      }
    }
  };

 return (
  <div className="min-h-screen bg-[#0B1220] text-white">
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">

        {/* LEFT: Brand panel */}
        <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-blue-600/20 via-purple-600/10 to-emerald-600/10 p-8 lg:p-10">
          {/* subtle pattern */}
          <div className="pointer-events-none absolute inset-0 opacity-40">
            <div className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl" />
            <div className="absolute top-24 -right-24 h-72 w-72 rounded-full bg-purple-500/20 blur-3xl" />
            <div className="absolute -bottom-24 left-24 h-72 w-72 rounded-full bg-emerald-500/20 blur-3xl" />
          </div>

          <div className="relative">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/80">
              <span className="h-2 w-2 rounded-full bg-emerald-400"></span>
              Live stock, vendors & payments
            </div>

            <h1 className="mt-5 text-3xl lg:text-4xl font-bold leading-tight">
              Inventory Dashboard
              <span className="block text-white/70 text-lg font-medium mt-2">
                Simple. Fast. Built for daily business.
              </span>
            </h1>

            <div className="mt-8 grid gap-3 text-sm text-white/75">
              <Feature text="Track stock in kg, packets, and lots." />
              <Feature text="Low-stock alerts & inventory value at a glance." />
              <Feature text="Vendor & payment workflows (coming next)." />
            </div>

            <div className="mt-10 rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-sm text-white/70">
                Tip: Use one account for your business. Vendors don’t need login unless you enable it later.
              </p>
            </div>
          </div>
        </div>

        {/* RIGHT: Glass form */}
        <div className="rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl p-6 sm:p-8 lg:p-10">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold">
                {mode === "login" && "Welcome back"}
                {mode === "signup" && "Create your account"}
                {mode === "forgot" && "Recover your password"}
                {mode === "reset" && "Set a new password"}
              </h2>
              <p className="mt-1 text-sm text-white/60">
                {mode === "login" && "Login to access your dashboard."}
                {mode === "signup" && "Start tracking your inventory today."}
                {mode === "forgot" && "We’ll email you a reset link."}
                {mode === "reset" && "Choose a strong new password."}
              </p>
            </div>

            <div className="hidden sm:flex gap-2">
              <button
                type="button"
                onClick={() => { clearMessages(); setMode("login"); }}
                className={`px-3 py-1.5 rounded-full text-xs border transition ${
                  mode === "login"
                    ? "bg-white text-black border-white"
                    : "bg-transparent text-white/70 border-white/10 hover:border-white/30"
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => { clearMessages(); setMode("signup"); }}
                className={`px-3 py-1.5 rounded-full text-xs border transition ${
                  mode === "signup"
                    ? "bg-white text-black border-white"
                    : "bg-transparent text-white/70 border-white/10 hover:border-white/30"
                }`}
              >
                Sign up
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            {(mode === "login" || mode === "signup" || mode === "forgot") && (
              <div>
                <label className="block text-sm text-white/70 mb-1">Email</label>
                <input
                  type="email"
                  placeholder="name@business.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}

            {(mode === "login" || mode === "signup" || mode === "reset") && (
              <div>
                <label className="block text-sm text-white/70 mb-1">Password</label>
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-white text-black py-3 font-semibold hover:bg-white/90 transition"
            >
              {mode === "login" && "Login"}
              {mode === "signup" && "Create account"}
              {mode === "forgot" && "Send reset link"}
              {mode === "reset" && "Update password"}
            </button>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                {error}
              </div>
            )}
            {message && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
                {message}
              </div>
            )}
          </form>

          {/* Bottom links */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
            {mode === "login" ? (
              <>
                <button
                  type="button"
                  onClick={() => { clearMessages(); setMode("forgot"); }}
                  className="text-white/70 hover:text-white underline underline-offset-4"
                >
                  Forgot password?
                </button>
                <button
                  type="button"
                  onClick={() => { clearMessages(); setMode("signup"); }}
                  className="text-white/70 hover:text-white underline underline-offset-4"
                >
                  Create account
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => { clearMessages(); setMode("login"); }}
                className="text-white/70 hover:text-white underline underline-offset-4"
              >
                Back to login
              </button>
            )}
          </div>

          <p className="mt-8 text-xs text-white/40">
            By continuing, you agree to your business terms & privacy policy.
          </p>
        </div>
      </div>
    </div>
  </div>
);

function Feature({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-1 h-2.5 w-2.5 rounded-full bg-white/70" />
      <p className="text-white/70">{text}</p>
    </div>
  );
}
}