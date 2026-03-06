"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Product = {
  id: string;
  name: string;
  stock_kg: number | null;
  price_per_kg: number | null;
  low_stock_threshold: number | null;
};

type DailySale = {
  product_id: string;
  qty_sold_kg: number | null;
  sale_date: string;
};

function safeNum(v: unknown) {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

function riskFromDOI(doi: number | null) {
  if (doi === null) return { label: "No sales data", tone: "neutral" as const };
  if (doi < 3) return { label: "Critical", tone: "danger" as const };
  if (doi < 7) return { label: "Low", tone: "warning" as const };
  return { label: "Healthy", tone: "success" as const };
}

export default function InventoryHealth() {
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<DailySale[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [turnoverRatio, setTurnoverRatio] = useState<number | null>(null);
  useEffect(() => {
    fetchAll();
  }, []);

  async function fetchAll() {
    setLoading(true);
    setErrorMsg(null);

    const { data: prodData, error: prodError } = await supabase
      .from("products")
      .select("id, name, stock_kg, price_per_kg, low_stock_threshold");

    if (prodError) {
      setErrorMsg(prodError.message);
      setLoading(false);
      return;
    }

    const prodRows = (prodData ?? []) as Product[];
    setProducts(prodRows);

    const from = new Date();
    from.setDate(from.getDate() - 6);
    const fromISO = isoDate(from);

    const { data: salesData, error: salesError } = await supabase
      .from("daily_sales")
      .select("product_id, qty_sold_kg, sale_date")
      .gte("sale_date", fromISO);

    if (salesError) {
      console.error("Sales fetch error:", salesError.message);
      setSales([]);
    } else {
      setSales((salesData ?? []) as DailySale[]);
    }

    setLoading(false);
  }

  const derived = useMemo(() => {
    const sumByProduct = new Map<string, number>();

    for (const s of sales) {
      const prev = sumByProduct.get(s.product_id) ?? 0;
      sumByProduct.set(s.product_id, prev + safeNum(s.qty_sold_kg));
    }

    const avgDailyByProduct = new Map<string, number>();
    for (const [pid, sum] of sumByProduct.entries()) {
      avgDailyByProduct.set(pid, sum / 7);
    }

    const rows = products.map((p) => {
      const stock = safeNum(p.stock_kg);
      const threshold = safeNum(p.low_stock_threshold);
      const avgDailySales = avgDailyByProduct.get(p.id) ?? 0;
      const doi = avgDailySales > 0 ? stock / avgDailySales : null;

      return {
        ...p,
        stock,
        threshold,
        avgDailySales,
        doi,
        isLow: stock <= threshold,
        isOver: stock > 5000,
      };
    });

    const avgDOIList = rows
      .map((r) => r.doi)
      .filter((x): x is number => typeof x === "number" && Number.isFinite(x));

    const avgDOI =
      avgDOIList.length > 0
        ? avgDOIList.reduce((a, b) => a + b, 0) / avgDOIList.length
        : null;

    const lowStockCount = rows.filter((r) => r.isLow).length;
    const overStockCount = rows.filter((r) => r.isOver).length;
    const healthyCount = rows.filter((r) => !r.isLow && !r.isOver).length;
    // Total sales in last 7 days
const totalSales = sales.reduce(
  (sum, s) => sum + safeNum(s.qty_sold_kg),
  0
);

// Average inventory
const totalStock = rows.reduce(
  (sum, r) => sum + safeNum(r.stock),
  0
);

const avgInventory = rows.length > 0 ? totalStock / rows.length : 0;

const turnover =
  avgInventory > 0 ? totalSales / avgInventory : null;

    return {
      rows,
      avgDOI,
      lowStockCount,
      overStockCount,
      healthyCount,
      turnover,
    };
  }, [products, sales]);
  useEffect(() => {
  setTurnoverRatio(derived.turnover ?? null);
}, [derived.turnover]);

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Inventory Health
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Stock health, low stock visibility, overstock detection, and Days of Inventory based on 7-day sales.
          </p>
        </div>

        <button
          onClick={fetchAll}
          className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          Refresh
        </button>
      </div>

      {errorMsg && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <div className="font-semibold">Could not load inventory health</div>
          <div className="mt-1">{errorMsg}</div>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard
          title="Healthy Products"
          value={loading ? "—" : String(derived.healthyCount)}
          sub="Normal stock condition"
          tone="success"
        />
        <KpiCard
          title="Low Stock Products"
          value={loading ? "—" : String(derived.lowStockCount)}
          sub="Below threshold"
          tone={derived.lowStockCount > 0 ? "warning" : "neutral"}
        />
        <KpiCard
          title="Overstock Products"
          value={loading ? "—" : String(derived.overStockCount)}
          sub="Rule: stock > 5000 kg"
          tone={derived.overStockCount > 0 ? "warning" : "neutral"}
        />
        <KpiCard
          title="Avg Days of Inventory"
          value={
            loading
              ? "—"
              : derived.avgDOI === null
                ? "—"
                : `${derived.avgDOI.toFixed(1)} days`
          }
          sub="Based on 7-day avg sales"
          tone={derived.avgDOI !== null && derived.avgDOI < 7 ? "warning" : "neutral"}
        />
          <KpiCard
    title="Inventory Turnover Ratio"
    value={
      loading
        ? "—"
        : turnoverRatio === null
        ? "—"
        : turnoverRatio.toFixed(2)
    }
    sub="Based on 7-day sales"
    tone="success"
  />
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Product Health Table
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Avg Daily Sales and DOI are computed from daily_sales over the last 7 days.
            </p>
          </div>

          <div className="text-xs text-slate-500">
            Risk rule: DOI &lt; 3 = Critical, DOI &lt; 7 = Low
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="py-3 pr-4">Product</th>
                <th className="py-3 pr-4">Stock (kg)</th>
                <th className="py-3 pr-4">Threshold</th>
                <th className="py-3 pr-4">Avg Daily Sales (7d)</th>
                <th className="py-3 pr-4">Days of Inventory</th>
                <th className="py-3">Health Status</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <TableSkeleton rows={8} cols={6} />
              ) : derived.rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    No products found.
                  </td>
                </tr>
              ) : (
                [...derived.rows]
                  .sort((a, b) => b.stock - a.stock)
                  .map((p) => {
                    const risk = riskFromDOI(p.doi);

                    return (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-3 pr-4">
                          <div className="font-medium text-slate-900">{p.name}</div>
                          <div className="text-xs text-slate-500">
                            {p.isLow
                              ? "Below threshold"
                              : p.isOver
                                ? "Overstock condition"
                                : "Healthy stock"}
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          {p.stock.toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 pr-4">
                          {p.threshold.toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 pr-4">
                          {p.avgDailySales > 0 ? p.avgDailySales.toFixed(1) : "—"}
                        </td>
                        <td className="py-3 pr-4">
                          {p.doi === null ? "—" : `${p.doi.toFixed(1)} days`}
                        </td>
                        <td className="py-3">
                          <Badge tone={risk.tone} text={risk.label} />
                        </td>
                      </tr>
                    );
                  })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="mt-6 text-xs text-slate-500">
        Note: If a product shows “No sales data”, add rows in{" "}
        <span className="font-medium">daily_sales</span> for that product to calculate DOI.
      </p>
    </div>
  );
}

function KpiCard({
  title,
  value,
  sub,
  tone = "neutral",
}: {
  title: string;
  value: string;
  sub?: string;
  tone?: "neutral" | "warning" | "success";
}) {
  const ring =
    tone === "warning"
      ? "ring-1 ring-amber-200"
      : tone === "success"
        ? "ring-1 ring-emerald-200"
        : "ring-1 ring-slate-200";

  return (
    <div className={`rounded-2xl border bg-white p-5 ${ring}`}>
      <div className="text-sm font-medium text-slate-600">{title}</div>
      <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{value}</div>
      {sub ? <div className="mt-1 text-xs text-slate-500">{sub}</div> : null}
    </div>
  );
}

function Badge({
  tone,
  text,
}: {
  tone: "neutral" | "warning" | "success" | "danger";
  text: string;
}) {
  const cls =
    tone === "danger"
      ? "bg-red-50 text-red-700 border-red-200"
      : tone === "warning"
        ? "bg-amber-50 text-amber-700 border-amber-200"
        : tone === "success"
          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
          : "bg-slate-50 text-slate-700 border-slate-200";

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${cls}`}>
      {text}
    </span>
  );
}

function TableSkeleton({ rows = 8, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r}>
          {Array.from({ length: cols }).map((__, c) => (
            <td key={c} className="py-3 pr-4">
              <div className="h-4 w-full max-w-[180px] rounded bg-slate-100" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}