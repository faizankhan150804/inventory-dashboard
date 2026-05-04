"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useRouter } from "next/navigation";

function Feature({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-1 h-2.5 w-2.5 rounded-full bg-white/70" />
      <p className="text-white/70">{text}</p>
    </div>
  );
}

export default function AuthPage() {
  const [mode, setMode] = useState<"login" | "signup" | "forgot" | "reset">(
    "login"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const router = useRouter();

  const ADMIN_EMAIL = "mayanafaizanahamedkhan123@gmail.com";

  const clearMessages = () => {
    setMessage(null);
    setError(null);
  };

  const clearFormFields = () => {
    setEmail("");
    setPassword("");
    setPhone("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();
    setLoading(true);

    try {
      // LOGIN
      if (mode === "login") {
        const { error: loginError } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });

        if (loginError) {
          setError(loginError.message);
          return;
        }

        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) {
          setError("Unable to fetch logged in user.");
          return;
        }

        if (user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
          router.push("/dashboard");
          router.refresh();
          return;
        }

        const { data: customer, error: customerError } = await supabase
          .from("customers")
          .select("id, auth_user_id, is_approved, is_blocked")
          .eq("auth_user_id", user.id)
          .maybeSingle();

        if (customerError) {
          setError(customerError.message);
          return;
        }

        if (!customer) {
          setError("Customer profile not found. Please contact admin.");
          return;
        }

        if (customer.is_blocked) {
          setError("Your account is blocked. Please contact admin.");
          return;
        }

        if (!customer.is_approved) {
          setError("Your account is not approved yet.");
          return;
        }

        router.push("/shop");
        router.refresh();
        return;
      }

      // SIGNUP / ACTIVATE ACCOUNT
if (mode === "signup") {
  const trimmedEmail = email.trim().toLowerCase();
  const trimmedPhone = phone.trim().replace(/\s+/g, "");

  if (!trimmedPhone) {
    setError("Phone number is required.");
    return;
  }

  // Try signup first
  const { error: signupError } = await supabase.auth.signUp({
    email: trimmedEmail,
    password,
  });

  // If already registered → login instead
  if (signupError && signupError.message.includes("already registered")) {
    const { error: loginError } = await supabase.auth.signInWithPassword({
      email: trimmedEmail,
      password,
    });

    if (loginError) {
      setError("User exists. Please login with correct password.");
      return;
    }
  } else if (signupError) {
    setError(signupError.message);
    return;
  }

  // Now user is logged in → activate
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    setError("Login failed. Try again.");
    return;
  }

  const response = await fetch("/api/customer/activate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      phone: trimmedPhone,
    }),
  });

  const result = await response.json();

  if (!response.ok) {
    setError(result.error || "Activation failed.");
    return;
  }

  setMessage("Account activated successfully. Please login.");
  clearFormFields();
  setMode("login");
}

      // FORGOT PASSWORD
      if (mode === "forgot") {
        const { error: forgotError } = await supabase.auth.resetPasswordForEmail(
          email.trim().toLowerCase(),
          {
            redirectTo: `${window.location.origin}/auth`,
          }
        );

        if (forgotError) {
          setError(forgotError.message);
        } else {
          setMessage("Reset link sent to your email.");
          setMode("reset");
        }
        return;
      }

      // RESET PASSWORD
      if (mode === "reset") {
        const { error: resetError } = await supabase.auth.updateUser({
          password,
        });

        if (resetError) {
          setError(resetError.message);
        } else {
          setMessage("Password updated. Please login.");
          setMode("login");
        }
      }
    } catch (err) {
      console.error("AUTH PAGE ERROR:", err);
      setError("Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1220] text-white">
      <div className="mx-auto max-w-6xl px-4 py-10">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-2">
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-blue-600/20 via-purple-600/10 to-emerald-600/10 p-8 lg:p-10">
            <div className="pointer-events-none absolute inset-0 opacity-40">
              <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl" />
              <div className="absolute right-0 top-24 h-72 w-72 rounded-full bg-purple-500/20 blur-3xl" />
              <div className="absolute bottom-0 left-24 h-72 w-72 rounded-full bg-emerald-500/20 blur-3xl" />
            </div>

            <div className="relative">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/80">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Live stock, vendors & payments
              </div>

              <h1 className="mt-5 text-3xl font-bold leading-tight lg:text-4xl">
                Inventory Dashboard
                <span className="mt-2 block text-lg font-medium text-white/70">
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
                  Tip: Use one account for admin and separate accounts for customers.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur-xl sm:p-8 lg:p-10">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-semibold">
                  {mode === "login" && "Welcome back"}
                  {mode === "signup" && "Activate your account"}
                  {mode === "forgot" && "Recover your password"}
                  {mode === "reset" && "Set a new password"}
                </h2>
                <p className="mt-1 text-sm text-white/60">
                  {mode === "login" && "Login to continue."}
                  {mode === "signup" &&
                    "Only customers already added by admin can activate their account."}
                  {mode === "forgot" && "We’ll send you a reset link."}
                  {mode === "reset" && "Choose a strong new password."}
                </p>
              </div>

              <div className="hidden gap-2 sm:flex">
                <button
                  type="button"
                  onClick={() => {
                    clearMessages();
                    setMode("login");
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs transition ${
                    mode === "login"
                      ? "border-white bg-white text-black"
                      : "border-white/10 bg-transparent text-white/70 hover:border-white/30"
                  }`}
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearMessages();
                    setMode("signup");
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs transition ${
                    mode === "signup"
                      ? "border-white bg-white text-black"
                      : "border-white/10 bg-transparent text-white/70 hover:border-white/30"
                  }`}
                >
                  Activate
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-8 space-y-4">
              {mode === "signup" && (
                <div>
                  <label className="mb-1 block text-sm text-white/70">
                    Phone
                  </label>
                  <input
                    type="text"
                    placeholder="Enter your phone number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              {(mode === "login" || mode === "signup" || mode === "forgot") && (
                <div>
                  <label className="mb-1 block text-sm text-white/70">
                    Email
                  </label>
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
                  <label className="mb-1 block text-sm text-white/70">
                    Password
                  </label>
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
                disabled={loading}
                className="w-full rounded-xl bg-white py-3 font-semibold text-black transition hover:bg-white/90 disabled:opacity-50"
              >
                {loading
                  ? "Please wait..."
                  : mode === "login"
                  ? "Login"
                  : mode === "signup"
                  ? "Activate account"
                  : mode === "forgot"
                  ? "Send reset link"
                  : "Update password"}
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

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
              {mode === "login" ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      clearMessages();
                      setMode("forgot");
                    }}
                    className="text-white/70 underline underline-offset-4 hover:text-white"
                  >
                    Forgot password?
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      clearMessages();
                      setMode("signup");
                    }}
                    className="text-white/70 underline underline-offset-4 hover:text-white"
                  >
                    Activate account
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    clearMessages();
                    setMode("login");
                  }}
                  className="text-white/70 underline underline-offset-4 hover:text-white"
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
}