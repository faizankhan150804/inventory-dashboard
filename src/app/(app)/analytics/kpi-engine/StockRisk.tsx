"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Product = {
  id: string;
  name: string;
  stock_kg: number | null;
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

function getRiskLabel(doi: number | null) {
  if (doi === null) return "No sales data";
  if (doi < 3) return "Critical";
  if (doi < 7) return "Low";
  return "Healthy";
}

export default function StockRisk() {
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<DailySale[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchAll();
  }, []);

  async function fetchAll() {
    setLoading(true);
    setErrorMsg(null);

    const { data: prodData, error: prodError } = await supabase
      .from("products")
      .select("id, name, stock_kg, low_stock_threshold");

    if (prodError) {
      setErrorMsg(prodError.message);
      setLoading(false);
      return;
    }

    setProducts((prodData ?? []) as Product[]);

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
        isLowStock: stock <= threshold,
        isOverStock: stock > 5000,
        hasNoSalesData: doi === null,
        riskLabel: getRiskLabel(doi),
      };
    });

    const lowStock = rows.filter((r) => r.isLowStock);
    const overStock = rows.filter((r) => r.isOverStock);
    const criticalDOI = rows.filter((r) => r.doi !== null && r.doi < 3);
    const noSalesData = rows.filter((r) => r.hasNoSalesData);

    return {
      rows,
      lowStock,
      overStock,
      criticalDOI,
      noSalesData,
    };
  }, [products, sales]);

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Stock Risk
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Risk monitoring for low stock, overstock, critical DOI, and products
            without sales data.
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
          <div className="font-semibold">Could not load stock risk</div>
          <div className="mt-1">{errorMsg}</div>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Low Stock Alerts"
          value={loading ? "—" : String(derived.lowStock.length)}
          sub="Below threshold"
          tone={derived.lowStock.length > 0 ? "warning" : "neutral"}
        />
        <KpiCard
          title="Overstock Alerts"
          value={loading ? "—" : String(derived.overStock.length)}
          sub="Rule: stock > 5000 kg"
          tone={derived.overStock.length > 0 ? "warning" : "neutral"}
        />
        <KpiCard
          title="Critical DOI Products"
          value={loading ? "—" : String(derived.criticalDOI.length)}
          sub="DOI < 3 days"
          tone={derived.criticalDOI.length > 0 ? "danger" : "neutral"}
        />
        <KpiCard
          title="No Sales Data"
          value={loading ? "—" : String(derived.noSalesData.length)}
          sub="Cannot compute DOI"
          tone={derived.noSalesData.length > 0 ? "warning" : "neutral"}
        />
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-base font-semibold text-slate-900">Risk Table</h3>
        <p className="mt-1 text-sm text-slate-500">
          Shows operational risk by product using stock threshold and Days of
          Inventory.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="py-3 pr-4">Product</th>
                <th className="py-3 pr-4">Stock (kg)</th>
                <th className="py-3 pr-4">Threshold</th>
                <th className="py-3 pr-4">Avg Daily Sales (7d)</th>
                <th className="py-3 pr-4">DOI</th>
                <th className="py-3">Risk Status</th>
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
                derived.rows.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-500">
                        {p.isLowStock
                          ? "Low stock alert"
                          : p.isOverStock
                            ? "Overstock alert"
                            : p.hasNoSalesData
                              ? "Missing sales records"
                              : "Tracked normally"}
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
                      <Badge
                        tone={
                          p.riskLabel === "Critical"
                            ? "danger"
                            : p.riskLabel === "Low"
                              ? "warning"
                              : p.riskLabel === "Healthy"
                                ? "success"
                                : "neutral"
                        }
                        text={p.riskLabel}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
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
  tone?: "neutral" | "warning" | "success" | "danger";
}) {
  const ring =
    tone === "danger"
      ? "ring-1 ring-red-200"
      : tone === "warning"
        ? "ring-1 ring-amber-200"
        : tone === "success"
          ? "ring-1 ring-emerald-200"
          : "ring-1 ring-slate-200";

  return (
    <div className={`rounded-2xl border bg-white p-5 ${ring}`}>
      <div className="text-sm font-medium text-slate-600">{title}</div>
      <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
        {value}
      </div>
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
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${cls}`}
    >
      {text}
    </span>
  );
}

function TableSkeleton({
  rows = 8,
  cols = 6,
}: {
  rows?: number;
  cols?: number;
}) {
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