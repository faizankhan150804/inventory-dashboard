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
  sale_date: string; // YYYY-MM-DD
};

type NameValue = { name: string; value: number };

function formatINR(n: number) {
  return `₹ ${Math.round(n).toLocaleString("en-IN")}`;
}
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

  const [inventoryValue, setInventoryValue] = useState(0);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [overStockCount, setOverStockCount] = useState(0);

  const [topValueProduct, setTopValueProduct] = useState<NameValue | null>(null);
  const [lowValueProduct, setLowValueProduct] = useState<NameValue | null>(null);
  const [top5ValueProducts, setTop5ValueProducts] = useState<NameValue[]>([]);

  const [avgDOI, setAvgDOI] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function fetchAll() {
    setLoading(true);
    setErrorMsg(null);

    // 1) Fetch products
    const { data: prodData, error: prodError } = await supabase.from("products").select("*");

    if (prodError) {
      setErrorMsg(prodError.message);
      setLoading(false);
      return;
    }

    const prodRows = (prodData ?? []) as Product[];
    setProducts(prodRows);

    // 2) Fetch last 7 days sales
    const from = new Date();
    from.setDate(from.getDate() - 6); // last 7 days incl today
    const fromISO = isoDate(from);

    const { data: salesData, error: salesError } = await supabase
      .from("daily_sales")
      .select("product_id, qty_sold_kg, sale_date")
      .gte("sale_date", fromISO);

    if (salesError) {
      // We don't block the page, but we show message
      console.error("Sales fetch error:", salesError.message);
      setSales([]);
    } else {
      setSales((salesData ?? []) as DailySale[]);
    }

    // 3) Compute base KPIs from products (value/low/over + top/low)
    if (prodRows.length === 0) {
      setInventoryValue(0);
      setLowStockCount(0);
      setOverStockCount(0);
      setTopValueProduct(null);
      setLowValueProduct(null);
      setTop5ValueProducts([]);
      setAvgDOI(null);
      setLoading(false);
      return;
    }

    let totalValue = 0;
    let low = 0;
    let over = 0;

    const values: NameValue[] = prodRows.map((p) => {
      const stock = safeNum(p.stock_kg);
      const price = safeNum(p.price_per_kg);
      const threshold = safeNum(p.low_stock_threshold);

      const invValue = stock * price;
      totalValue += invValue;

      if (stock <= threshold) low++;
      if (stock > 5000) over++; // temporary overstock rule

      return { name: p.name, value: invValue };
    });

    setInventoryValue(totalValue);
    setLowStockCount(low);
    setOverStockCount(over);

    const top = values.reduce((best, cur) => (cur.value > best.value ? cur : best), values[0]);
    const lowP = values.reduce((best, cur) => (cur.value < best.value ? cur : best), values[0]);
    setTopValueProduct(top);
    setLowValueProduct(lowP);

    const top5 = [...values].sort((a, b) => b.value - a.value).slice(0, 5);
    setTop5ValueProducts(top5);

    setLoading(false);
  }

  // --- Derived calculations: Avg daily sales (7d) + DOI by product ---
  const derived = useMemo(() => {
    // sum qty sold by product_id
    const sumByProduct = new Map<string, number>();
    for (const s of sales) {
      const prev = sumByProduct.get(s.product_id) ?? 0;
      sumByProduct.set(s.product_id, prev + safeNum(s.qty_sold_kg));
    }

    // avg per day across 7 days
    const avgDailyByProduct = new Map<string, number>();
    for (const [pid, sum] of sumByProduct.entries()) {
      avgDailyByProduct.set(pid, sum / 7);
    }

    const rows = products.map((p) => {
      const stock = safeNum(p.stock_kg);
      const price = safeNum(p.price_per_kg);
      const threshold = safeNum(p.low_stock_threshold);
      const invValue = stock * price;

      const avgDailySales = avgDailyByProduct.get(p.id) ?? 0;
      const doi = avgDailySales > 0 ? stock / avgDailySales : null;

      const isLow = stock <= threshold;
      const isOver = stock > 5000;

      return {
        ...p,
        stock,
        price,
        threshold,
        invValue,
        avgDailySales,
        doi,
        isLow,
        isOver,
      };
    });

    const doiList = rows.map((r) => r.doi).filter((x): x is number => typeof x === "number" && Number.isFinite(x));
    const avgDOIVal = doiList.length ? doiList.reduce((a, b) => a + b, 0) / doiList.length : null;

    return { rows, avgDOIVal };
  }, [products, sales]);

  // update Avg DOI KPI card when derived changes
  useEffect(() => {
    setAvgDOI(derived.avgDOIVal);
  }, [derived.avgDOIVal]);

  return (
    <div className="p-6 lg:p-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inventory Health</h1>
          <p className="text-sm text-slate-500 mt-1">
            Inventory value, low stock risk, overstock risk, and Days of Inventory (7-day).
          </p>
        </div>

        <button
          onClick={fetchAll}
          className="inline-flex items-center justify-center rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50 active:bg-slate-100 transition"
        >
          Refresh
        </button>
      </div>

      {errorMsg && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <div className="font-semibold">Could not load inventory</div>
          <div className="mt-1">{errorMsg}</div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <KpiCard title="Total Inventory Value" value={loading ? "—" : formatINR(inventoryValue)} sub="All stock value" />
        <KpiCard
          title="Low Stock Products"
          value={loading ? "—" : String(lowStockCount)}
          sub="Below threshold"
          tone={lowStockCount > 0 ? "warning" : "neutral"}
        />
        <KpiCard
          title="Overstock Products"
          value={loading ? "—" : String(overStockCount)}
          sub="Rule: stock > 5000 kg"
          tone={overStockCount > 0 ? "warning" : "neutral"}
        />
        <KpiCard
          title="Avg Days of Inventory"
          value={loading ? "—" : avgDOI === null ? "—" : `${avgDOI.toFixed(1)} days`}
          sub="Based on 7-day avg sales"
          tone={avgDOI !== null && avgDOI < 7 ? "warning" : "neutral"}
        />
        <KpiCard
          title="Top Value Product"
          value={loading ? "—" : topValueProduct ? topValueProduct.name : "—"}
          sub={loading ? "" : topValueProduct ? formatINR(topValueProduct.value) : ""}
          tone="success"
        />
        <KpiCard
          title="Lowest Value Product"
          value={loading ? "—" : lowValueProduct ? lowValueProduct.name : "—"}
          sub={loading ? "" : lowValueProduct ? formatINR(lowValueProduct.value) : ""}
        />
      </div>

      {/* Top 5 */}
      <div className="mt-6 rounded-2xl border bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Top 5 by Inventory Value</h2>
          <span className="text-xs text-slate-500">₹ value</span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {loading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="rounded-xl border bg-slate-50 p-4">
                <div className="h-4 w-24 rounded bg-slate-100" />
                <div className="mt-2 h-6 w-28 rounded bg-slate-100" />
              </div>
            ))
          ) : top5ValueProducts.length === 0 ? (
            <div className="text-sm text-slate-500">No products found.</div>
          ) : (
            top5ValueProducts.map((x, idx) => (
              <div key={`${x.name}-${idx}`} className="rounded-xl border bg-slate-50 p-4">
                <div className="text-xs text-slate-500">#{idx + 1}</div>
                <div className="mt-1 font-semibold text-slate-900 truncate">{x.name}</div>
                <div className="mt-2 text-sm font-bold">{formatINR(x.value)}</div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Main Table */}
      <div className="mt-6 rounded-2xl border bg-white p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">Products (with Days of Inventory)</h2>
            <p className="text-sm text-slate-500 mt-1">
              Avg Daily Sales and DOI are computed from <span className="font-medium">daily_sales</span> (last 7 days).
            </p>
          </div>

          <div className="text-xs text-slate-500">
            Risk rule: DOI &lt; 3 = Critical, DOI &lt; 7 = Low
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr className="border-b">
                <th className="py-3 pr-4">Product</th>
                <th className="py-3 pr-4">Stock (kg)</th>
                <th className="py-3 pr-4">Threshold</th>
                <th className="py-3 pr-4">Price/kg</th>
                <th className="py-3 pr-4">Value</th>
                <th className="py-3 pr-4">Avg Daily Sales (7d)</th>
                <th className="py-3 pr-4">Days of Inventory</th>
                <th className="py-3">Risk</th>
              </tr>
            </thead>

            <tbody className="divide-y">
              {loading ? (
                <TableSkeleton rows={8} cols={8} />
              ) : derived.rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-500">
                    No products found.
                  </td>
                </tr>
              ) : (
                [...derived.rows]
                  .sort((a, b) => b.invValue - a.invValue)
                  .map((p) => {
                    const risk = riskFromDOI(p.doi);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-3 pr-4">
                          <div className="font-medium text-slate-900">{p.name}</div>
                          <div className="text-xs text-slate-500">
                            {p.isLow ? "Below threshold" : p.isOver ? "Overstock rule triggered" : "Healthy stock"}
                          </div>
                        </td>
                        <td className="py-3 pr-4">{p.stock.toLocaleString("en-IN")}</td>
                        <td className="py-3 pr-4">{p.threshold.toLocaleString("en-IN")}</td>
                        <td className="py-3 pr-4">{formatINR(p.price)}</td>
                        <td className="py-3 pr-4 font-semibold">{formatINR(p.invValue)}</td>
                        <td className="py-3 pr-4">
                          {p.avgDailySales > 0 ? p.avgDailySales.toFixed(1) : "—"}
                        </td>
                        <td className="py-3 pr-4">{p.doi === null ? "—" : `${p.doi.toFixed(1)} days`}</td>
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
        Note: If a product shows “No sales data”, add rows in <span className="font-medium">daily_sales</span> for that
        product to calculate DOI.
      </p>
    </div>
  );
}

/* ---------- UI helpers ---------- */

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

function TableSkeleton({ rows = 8, cols = 8 }: { rows?: number; cols?: number }) {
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