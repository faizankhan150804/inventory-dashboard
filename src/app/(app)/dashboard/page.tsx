"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useRouter } from "next/navigation";

type Counts = {
  totalProducts: number;
  lowStockCount: number;
  totalInventoryValue: number;
};

type ProductRow = {
  id: string | number;
  name: string | null;
  stock_kg: number | null;
  low_stock_threshold: number | null;
  price_per_kg: number | null;
  unit_type: string | null;
  product_type: string | null;
  size_lot_grade: string | null;
};

export default function DashboardPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<ProductRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const counts: Counts = useMemo(() => {
    const totalProducts = rows.length;

    const lowStockCount = rows.filter((p) => {
      const stock = Number(p.stock_kg ?? 0);
      const thr = Number(p.low_stock_threshold ?? 0);
      return thr > 0 && stock <= thr;
    }).length;

    const totalInventoryValue = rows.reduce((sum, p) => {
      const stock = Number(p.stock_kg ?? 0);
      const price = Number(p.price_per_kg ?? 0);
      return sum + stock * price;
    }, 0);

    return { totalProducts, lowStockCount, totalInventoryValue };
  }, [rows]);

  const topLowStock = useMemo(() => {
    return [...rows]
      .filter((p) => Number(p.low_stock_threshold ?? 0) > 0)
      .sort((a, b) => {
        const aRatio =
          Number(a.stock_kg ?? 0) / Math.max(Number(a.low_stock_threshold ?? 0), 1);
        const bRatio =
          Number(b.stock_kg ?? 0) / Math.max(Number(b.low_stock_threshold ?? 0), 1);
        return aRatio - bRatio;
      })
      .slice(0, 5);
  }, [rows]);

  const fetchData = async () => {
    setLoading(true);
    setError(null);

    const { data: userRes, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userRes?.user) {
      router.push("/auth");
      return;
    }
    setEmail(userRes.user.email ?? "");

    const { data, error } = await supabase
      .from("products")
      .select(
        "id, name, stock_kg, low_stock_threshold, price_per_kg, unit_type, product_type, size_lot_grade"
      )
      .order("id", { ascending: false });

    if (error) {
      setError(error.message);
      setRows([]);
      setLoading(false);
      return;
    }

    setRows((data ?? []) as ProductRow[]);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/auth");
  };

  return (
    <div className="min-h-screen bg-[#0B1220] text-white">
      {/* subtle glow */}
      <div className="pointer-events-none fixed inset-0 opacity-40">
        <div className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl" />
        <div className="absolute top-24 -right-24 h-72 w-72 rounded-full bg-purple-500/20 blur-3xl" />
        <div className="absolute -bottom-24 left-24 h-72 w-72 rounded-full bg-emerald-500/20 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-6xl px-4 py-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/80">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Live Dashboard
            </div>
            <h1 className="mt-3 text-2xl sm:text-3xl font-bold">
              Inventory Dashboard
            </h1>
            <p className="mt-1 text-sm text-white/60">
              Track stock, low inventory, and total value.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-sm font-medium">{email}</p>
              <p className="text-xs text-white/50">Signed in</p>
            </div>

            <button
              onClick={() => fetchData()}
              className="px-4 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition"
            >
              Refresh
            </button>

            <button
              onClick={handleLogout}
              className="px-4 py-2 rounded-xl bg-white text-black font-semibold hover:bg-white/90 transition"
            >
              Logout
            </button>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="mt-6 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {/* KPIs */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <KpiCard title="Total Products" value={counts.totalProducts.toString()} sub="Unique items in your inventory" />
          <KpiCard title="Low Stock Items" value={counts.lowStockCount.toString()} sub="Items at or below threshold" />
          <KpiCard
            title="Total Inventory Value"
            value={`₹ ${Math.round(counts.totalInventoryValue).toLocaleString("en-IN")}`}
            sub="Estimated stock value (stock_kg × price/kg)"
          />
        </div>

        {/* Actions + Low stock list */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Actions */}
          <div className="lg:col-span-2 rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl p-6">
            <h2 className="text-lg font-semibold">Quick Actions</h2>
            <p className="text-sm text-white/60 mt-1">
              Add items, view stock, and manage inventory operations.
            </p>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <ActionTile
                title="Add Product"
                desc="Create a new item with stock and price."
                onClick={() => router.push("/products/add")}
              />
              <ActionTile
                title="View Products"
                desc="Browse, edit, and delete products."
                onClick={() => router.push("/products/view")}
              />
            </div>

            {/* Recent snapshot */}
            <div className="mt-6 rounded-2xl border border-white/10 bg-black/20 p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium">Inventory Snapshot</p>
                <span className="text-xs text-white/50">
                  {rows.length > 0 ? "Updated" : "No data yet"}
                </span>
              </div>
              <p className="mt-2 text-sm text-white/60">
                {rows.length > 0
                  ? `You have ${counts.totalProducts} products. ${counts.lowStockCount} need attention.`
                  : "Add your first product to see KPIs and insights here."}
              </p>
            </div>
          </div>

          {/* Low stock */}
          <div className="rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl p-6">
            <h2 className="text-lg font-semibold">Low Stock Watch</h2>
            <p className="text-sm text-white/60 mt-1">
              Top items closest to threshold.
            </p>

            {loading ? (
              <div className="mt-5 text-sm text-white/60">Loading...</div>
            ) : topLowStock.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-white/10 bg-black/20 p-4 text-sm text-white/60">
                No low-stock thresholds set yet.
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                {topLowStock.map((p) => (
                  <div
                    key={String(p.id)}
                    className="rounded-2xl border border-white/10 bg-black/20 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-medium">{p.name ?? "Unnamed"}</p>
                      <span className="text-xs text-white/50">
                        {p.unit_type ?? "unit"}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-sm text-white/70">
                      <span>
                        Stock: <b className="text-white">{Number(p.stock_kg ?? 0)}</b>
                      </span>
                      <span>
                        Threshold:{" "}
                        <b className="text-white">{Number(p.low_stock_threshold ?? 0)}</b>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button
              onClick={() => router.push("/products/view")}
              className="mt-5 w-full rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition py-2 text-sm"
            >
              Open Product List
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-8 text-xs text-white/40">
          © {new Date().getFullYear()} Inventory Dashboard • Built with Next.js + Supabase
        </div>
      </div>
    </div>
  );
}

function KpiCard({ title, value, sub }: { title: string; value: string; sub: string }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl p-6">
      <p className="text-sm text-white/60">{title}</p>
      <p className="mt-2 text-3xl font-bold">{value}</p>
      <p className="mt-2 text-xs text-white/45">{sub}</p>
    </div>
  );
}

function ActionTile({
  title,
  desc,
  onClick,
}: {
  title: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="text-left rounded-2xl border border-white/10 bg-black/20 hover:bg-black/30 transition p-5"
    >
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm text-white/60">{desc}</p>
      <div className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-white/80">
        Open <span className="text-white/40">→</span>
      </div>
    </button>
  );
}