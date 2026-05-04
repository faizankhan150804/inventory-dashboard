"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { computeInventoryIntelligence } from "@/lib/inventoryIntelligence";

type Product = {
  id: string;
  name: string;
  stock_kg: number | null;
  price_per_kg: number | null;
  low_stock_threshold: number | null;
  created_at: string | null;
};

type DailySale = {
  id: string;
  product_id: string | null;
  quantity_kg: number | null;
  sale_date: string | null;
};
const statusMap = {
  critical: { label: "Critical", tone: "danger" as const },
  low: { label: "Low", tone: "warning" as const },
  healthy: { label: "Healthy", tone: "success" as const },
  overstock: { label: "Overstock", tone: "warning" as const },
  no_sales_data: { label: "No sales data", tone: "neutral" as const },
  new_product: { label: "New Product", tone: "neutral" as const },
};

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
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
      .select("id, name, stock_kg, price_per_kg, low_stock_threshold, created_at");

    if (prodError) {
      setErrorMsg(prodError.message);
      setLoading(false);
      return;
    }

    const prodRows = (prodData ?? []) as Product[];
    setProducts(prodRows);

   const from = new Date();
from.setDate(from.getDate() - 29);
const fromISO = isoDate(from);
const todayISO = isoDate(new Date());

const { data: salesData, error: salesError } = await supabase
  .from("sales")
  .select("id, product_id, quantity_kg, sale_date")
  .gte("sale_date", fromISO)
  .lte("sale_date", todayISO);

    if (salesError) {
      console.error("Sales fetch error:", salesError.message);
      setSales([]);
    } else {
      setSales((salesData ?? []) as DailySale[]);
    }

    setLoading(false);
  }

  const derived = useMemo(() => {
    const intelligence = computeInventoryIntelligence({
      products,
      sales,
    });

    const avgDOIList = intelligence
      .map((r) => r.days_of_inventory)
      .filter((x): x is number => x !== null);

    const avgDOI =
      avgDOIList.length > 0
        ? avgDOIList.reduce((a, b) => a + b, 0) / avgDOIList.length
        : null;

    const lowStockCount = intelligence.filter(
      (r) => r.health_status === "low" || r.health_status === "critical"
    ).length;

    const overStockCount = intelligence.filter(
      (r) => r.health_status === "overstock"
    ).length;

    const healthyCount = intelligence.filter(
      (r) => r.health_status === "healthy"
    ).length;

    const totalSales = intelligence.reduce(
      (sum, r) => sum + r.sold_last_7_days,
      0
    );

    const totalStock = intelligence.reduce(
      (sum, r) => sum + r.stock_kg,
      0
    );

    const avgInventory =
      intelligence.length > 0 ? totalStock / intelligence.length : 0;

    const turnover =
      avgInventory > 0 ? totalSales / avgInventory : null;

    return {
      rows: intelligence,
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
            Stock health, low stock visibility, overstock detection, and Days of
            Inventory based on 30-day sales.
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
          sub="Based on inventory movement"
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
          sub="Based on 30-day avg sales"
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
              Avg Daily Sales and DOI are computed from sales over the last 30 days.
            </p>
          </div>

          <div className="text-xs text-slate-500">
            Shared inventory intelligence logic
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="py-3 pr-4">Product</th>
                <th className="py-3 pr-4">Stock (kg)</th>
                <th className="py-3 pr-4">Threshold</th>
                <th className="py-3 pr-4">Avg Daily Sales (30d)</th>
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
                  .sort((a, b) => b.stock_kg - a.stock_kg)
                  .map((p) => {
                    const risk = statusMap[p.health_status];

                    return (
                      <tr key={p.product_id} className="hover:bg-slate-50">
                        <td className="py-3 pr-4">
                          <div className="font-medium text-slate-900">
                            {p.product_name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {p.health_status === "low"
  ? "Below threshold"
  : p.health_status === "overstock"
    ? "Overstock condition"
    : p.health_status === "critical"
      ? "Critical stock"
      : p.health_status === "no_sales_data"
        ? "No sales data"
        : p.health_status === "new_product"
          ? "Recently added product"
          : "Healthy stock"}
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          {p.stock_kg.toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 pr-4">
                          {p.low_stock_threshold.toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 pr-4">
                          {p.avg_daily_sales_30d > 0
                            ? p.avg_daily_sales_30d.toFixed(1)
                            : "—"}
                        </td>
                        <td className="py-3 pr-4">
                          {p.days_of_inventory === null
                            ? "—"
                            : `${p.days_of_inventory.toFixed(1)} days`}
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
        Note: If a product shows “No sales data”, sales-based inventory health
        cannot be fully computed.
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