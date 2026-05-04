"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ADMIN_EMAIL = "mayanafaizanahamedkhan123@gmail.com";

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const { error: loginError } = await supabase.auth.signInWithPassword({
        email,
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

      console.log("LOGIN USER EMAIL:", user.email);
      console.log("ADMIN EMAIL:", ADMIN_EMAIL);

      if (user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
        console.log("ROLE: ADMIN");
        router.push("/dashboard");
        router.refresh();
        return;
      }

      const { data: customer, error: customerError } = await supabase
        .from("customers")
        .select("id, auth_user_id, is_approved")
        .eq("auth_user_id", user.id)
        .maybeSingle();

      console.log("LOGIN CUSTOMER:", customer);
      console.log("LOGIN CUSTOMER ERROR:", customerError);

      if (customerError) {
        setError(customerError.message);
        return;
      }

      if (!customer) {
        setError("Customer profile not found. Please contact admin.");
        return;
      }

      if (!customer.is_approved) {
        setError("Your account is not approved yet.");
        return;
      }

      console.log("ROLE: CUSTOMER");
      router.push("/shop");
      router.refresh();
    } catch (err) {
      console.error("LOGIN ERROR:", err);
      setError("Something went wrong during login.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
        <h1 className="mb-2 text-center text-3xl font-bold text-slate-900">
          Login
        </h1>
        <p className="mb-6 text-center text-sm text-slate-600">
          Admin goes to dashboard. Customer goes to shop.
        </p>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-blue-500"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Password
            </label>
            <input
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-blue-500"
              required
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-blue-600 px-4 py-3 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? "Logging in..." : "Login"}
          </button>
        </form>
      </div>
    </div>
  );
}