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
  quantity_kg: number | null;
  sale_date: string;
};

type RecommendedAction = {
  product_id: string;
  product_name: string;
  title: string;
  reason: string;
  metric: string;
  impact: string;
  action: string;
  timeframe: string;
  priority: "Low" | "Medium" | "High" | "Critical";
};

const ANALYSIS_DAYS = 30;

function safeNum(v: unknown) {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

function formatKg(value: number) {
  return `${value.toLocaleString("en-IN")} kg/day`;
}

function formatMoney(value: number) {
  return `₹ ${value.toLocaleString("en-IN")}`;
}

function getPriorityBadge(priority: RecommendedAction["priority"]) {
  switch (priority) {
    case "Critical":
      return "bg-red-100 text-red-800 border-red-200";
    case "High":
      return "bg-orange-100 text-orange-800 border-orange-200";
    case "Medium":
      return "bg-amber-100 text-amber-800 border-amber-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

export default function SmartKpisPage() {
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
      .select("id, name, stock_kg, price_per_kg, low_stock_threshold");

    if (prodError) {
      setErrorMsg(prodError.message);
      setLoading(false);
      return;
    }

    setProducts((prodData ?? []) as Product[]);

    const from = new Date();
    from.setDate(from.getDate() - (ANALYSIS_DAYS - 1));
    const fromISO = isoDate(from);

    const { data: salesData, error: salesError } = await supabase
      .from("sales")
      .select("product_id, quantity_kg, sale_date")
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
      sumByProduct.set(s.product_id, prev + safeNum(s.quantity_kg));
    }

    const rows = products.map((p) => {
      const stock = safeNum(p.stock_kg);
      const pricePerKg = safeNum(p.price_per_kg);
      const threshold = safeNum(p.low_stock_threshold);
      const totalSalesWindow = sumByProduct.get(p.id) ?? 0;
      const avgDailySales = totalSalesWindow / ANALYSIS_DAYS;
      const value = stock * pricePerKg;
      const doi = avgDailySales > 0 ? stock / avgDailySales : null;
      const concentrationPct = 0;

      const isDeadStock = avgDailySales === 0 && stock > 0;
      const isOverStock = stock > 5000;
      const isLowStock = threshold > 0 ? stock <= threshold : false;
      const isCriticalDoi = doi !== null && doi < 3;
      const isReorderSoon = doi !== null && doi < 5;

      let riskScore = 0;
      if (isDeadStock) riskScore += 4;
      if (isOverStock) riskScore += 3;
      if (isLowStock) riskScore += 2;
      if (isCriticalDoi) riskScore += 2;
      if (value > 0) riskScore += value / 100000;

      return {
        ...p,
        stock,
        pricePerKg,
        threshold,
        totalSalesWindow,
        avgDailySales,
        value,
        doi,
        concentrationPct,
        isDeadStock,
        isOverStock,
        isLowStock,
        isCriticalDoi,
        isReorderSoon,
        riskScore,
      };
    });

    const totalInventoryValue = rows.reduce((sum, row) => sum + row.value, 0);

    const rowsWithShare = rows.map((row) => ({
      ...row,
      concentrationPct:
        totalInventoryValue > 0 ? (row.value / totalInventoryValue) * 100 : 0,
    }));

    const fastMovingProduct =
      rowsWithShare
        .filter((row) => row.avgDailySales > 0)
        .sort((a, b) => b.avgDailySales - a.avgDailySales)[0] ?? null;

    const slowMovingProduct =
      rowsWithShare
        .filter((row) => row.avgDailySales > 0)
        .sort((a, b) => a.avgDailySales - b.avgDailySales)[0] ?? null;

    const mostValuableProduct =
      [...rowsWithShare].sort((a, b) => b.value - a.value)[0] ?? null;

    const highestRiskProduct =
      [...rowsWithShare].sort((a, b) => b.riskScore - a.riskScore)[0] ?? null;

    const reorderSoonProduct =
      rowsWithShare
        .filter((row) => row.isReorderSoon)
        .sort((a, b) => {
          const aDoi = a.doi ?? Number.POSITIVE_INFINITY;
          const bDoi = b.doi ?? Number.POSITIVE_INFINITY;
          return aDoi - bDoi;
        })[0] ?? null;

    const inventoryConcentrationProduct =
      [...rowsWithShare].sort((a, b) => b.concentrationPct - a.concentrationPct)[0] ??
      null;

    return {
      rows: rowsWithShare,
      totalInventoryValue,
      fastMovingProduct,
      slowMovingProduct,
      mostValuableProduct,
      highestRiskProduct,
      reorderSoonProduct,
      inventoryConcentrationProduct,
    };
  }, [products, sales]);

  const recommendedActions = useMemo<RecommendedAction[]>(() => {
    const salesByProduct = new Map<string, number>();

    for (const sale of sales) {
      salesByProduct.set(
        sale.product_id,
        (salesByProduct.get(sale.product_id) ?? 0) +
          Number(sale.quantity_kg ?? 0)
      );
    }

    const recs: RecommendedAction[] = [];

    for (const product of products) {
      const stock = Number(product.stock_kg ?? 0);
      const price = Number(product.price_per_kg ?? 0);
  const value = stock * price;
      const soldLastWindow = Number(salesByProduct.get(product.id) ?? 0);
      const avgDailySales = soldLastWindow / ANALYSIS_DAYS;
      const daysOfInventory =
        avgDailySales > 0
          ? Number((stock / avgDailySales).toFixed(1))
          : Number.POSITIVE_INFINITY;

      const baseReason = `Avg sales ${avgDailySales.toFixed(
        2
      )} kg/day in last ${ANALYSIS_DAYS} days`;

     if (stock > 0 && soldLastWindow === 0) {
  recs.push({
    product_id: product.id,
    product_name: product.name,
    title: "Dead Stock (Zero Sales)",

    reason: `${product.name} has no sales in last ${ANALYSIS_DAYS} days.`,

    metric: `Blocked Value: ₹${value.toLocaleString("en-IN")}`,

    impact: `Entire stock worth ₹${value.toLocaleString(
      "en-IN"
    )} is idle and not generating revenue.`,

    action: `Urgently clear ${product.name} using heavy discount or bundle offers.`,

    timeframe: "Immediate (within 7 days)",

    priority: value > 200000 ? "Critical" : "High",
  });
  continue;
}

      if (avgDailySales > 0 && daysOfInventory < 7) {
        const reorderQty = Math.max(0, Math.ceil(avgDailySales * 3));
        recs.push({
          product_id: product.id,
          product_name: product.name,
          title: "Fast Moving Product",
          reason: `${baseReason}; current coverage ${daysOfInventory.toFixed(
            1
          )} days`,
          metric: `DOI: ${daysOfInventory.toFixed(1)} days`,
          impact: "Stock will deplete soon",
          action: `Order approx ${reorderQty} kg within 3 days`,
          timeframe: "3 days",
          priority: "Critical",
        });
        continue;
      }

   if (avgDailySales > 0 && daysOfInventory > 90) {
  recs.push({
    product_id: product.id,
    product_name: product.name,
    title: "Overstock (Capital Risk)",

    reason: `${product.name} has very slow movement with ${avgDailySales.toFixed(
      2
    )} kg/day and ${daysOfInventory.toFixed(1)} days of stock.`,

    metric: `Stock Value: ₹${value.toLocaleString("en-IN")}`,

    impact: `₹${value.toLocaleString(
      "en-IN"
    )} is locked in inventory and not generating returns.`,

    action: `Stop purchasing ${product.name} and push sales using discount or offers.`,

    timeframe: "7–14 days",

    priority: value > 200000 ? "Critical" : "High",
  });
  continue;
}

      const slowSalesThreshold = 1.0;
      if (avgDailySales < slowSalesThreshold && stock > avgDailySales * 14) {
        recs.push({
          product_id: product.id,
          product_name: product.name,
          title: "Slow Moving Product",
          reason: `${baseReason}; stock ${stock} kg with low usage`,
          metric: `DOI: ${
            Number.isFinite(daysOfInventory)
              ? daysOfInventory.toFixed(1)
              : "∞"
          } days`,
          impact: "High holding cost with slow turnover",
          action: "Reduce next purchase size and monitor for 14 days",
          timeframe: "14 days",
          priority: "Medium",
        });
        continue;
      }
    }

recs.sort((a, b) => {
  const order = { Critical: 4, High: 3, Medium: 2, Low: 1 };
  return order[b.priority] - order[a.priority];
});

return recs.slice(0, 3);
  }, [products, sales]);

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Smart KPIs
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Product intelligence insights based on stock, value, risk, and {ANALYSIS_DAYS}-day
            sales behavior.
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
          <div className="font-semibold">Could not load smart KPIs</div>
          <div className="mt-1">{errorMsg}</div>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <InsightCard
          title="Fast Moving Product"
          loading={loading}
          name={derived.fastMovingProduct?.name ?? null}
          value={
            derived.fastMovingProduct
              ? formatKg(derived.fastMovingProduct.avgDailySales)
              : null
          }
          sub={`Highest average daily sales (${ANALYSIS_DAYS}d)`}
          tone="success"
        />

        <InsightCard
          title="Slow Moving Product"
          loading={loading}
          name={derived.slowMovingProduct?.name ?? null}
          value={
            derived.slowMovingProduct
              ? formatKg(derived.slowMovingProduct.avgDailySales)
              : null
          }
          sub="Lowest average daily sales among selling products"
          tone="warning"
        />

        <InsightCard
          title="Most Valuable Product"
          loading={loading}
          name={derived.mostValuableProduct?.name ?? null}
          value={
            derived.mostValuableProduct
              ? formatMoney(derived.mostValuableProduct.value)
              : null
          }
          sub="Highest inventory value"
          tone="neutral"
        />

        <InsightCard
          title="Highest Risk Product"
          loading={loading}
          name={derived.highestRiskProduct?.name ?? null}
          value={
            derived.highestRiskProduct
              ? derived.highestRiskProduct.isDeadStock
                ? "Dead Stock"
                : derived.highestRiskProduct.isOverStock
                ? "Overstock"
                : derived.highestRiskProduct.isLowStock
                ? "Low Stock"
                : derived.highestRiskProduct.isCriticalDoi
                ? "Critical DOI"
                : "High Value Exposure"
              : null
          }
          sub="Most operationally risky product"
          tone="danger"
        />

        <InsightCard
          title="Reorder Soon Product"
          loading={loading}
          name={derived.reorderSoonProduct?.name ?? null}
          value={
            derived.reorderSoonProduct?.doi !== null &&
            derived.reorderSoonProduct?.doi !== undefined
              ? `${derived.reorderSoonProduct.doi.toFixed(1)} days DOI`
              : null
          }
          sub="Lowest DOI under reorder threshold"
          tone="warning"
        />

        <InsightCard
          title="Inventory Concentration Risk"
          loading={loading}
          name={derived.inventoryConcentrationProduct?.name ?? null}
          value={
            derived.inventoryConcentrationProduct
              ? `${derived.inventoryConcentrationProduct.concentrationPct.toFixed(
                  1
                )}% of total value`
              : null
          }
          sub="Highest share of total inventory value"
          tone="neutral"
        />
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold text-slate-900">
          Smart Insight Summary
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
          <SummaryItem
            label="Top stock capital"
            text={
              loading
                ? "Loading..."
                : derived.mostValuableProduct
                ? `${derived.mostValuableProduct.name} holds ${formatMoney(
                    derived.mostValuableProduct.value
                  )} in inventory.`
                : "No data available."
            }
          />
          <SummaryItem
            label="Restock attention"
            text={
              loading
                ? "Loading..."
                : derived.reorderSoonProduct
                ? `${derived.reorderSoonProduct.name} may need reorder soon with DOI of ${derived.reorderSoonProduct.doi?.toFixed(
                    1
                  )} days.`
                : "No urgent reorder signal right now."
            }
          />
          <SummaryItem
            label="Biggest risk"
            text={
              loading
                ? "Loading..."
                : derived.highestRiskProduct
                ? derived.highestRiskProduct.isDeadStock
                  ? `${derived.highestRiskProduct.name} currently has the highest risk due to dead stock and blocked inventory value.`
                  : derived.highestRiskProduct.isOverStock
                  ? `${derived.highestRiskProduct.name} currently has the highest risk due to overstock exposure.`
                  : derived.highestRiskProduct.isLowStock
                  ? `${derived.highestRiskProduct.name} currently has the highest risk due to low stock pressure.`
                  : derived.highestRiskProduct.isCriticalDoi
                  ? `${derived.highestRiskProduct.name} currently has the highest risk due to critical inventory coverage.`
                  : `${derived.highestRiskProduct.name} currently carries the highest capital exposure in inventory value.`
                : "No risk insight available."
            }
          />
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold text-slate-900">
          Recommended Actions
        </h2>

        <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
              Loading recommended actions...
            </div>
          ) : recommendedActions.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
              No recommended actions right now.
            </div>
          ) : (
            recommendedActions.map((action) => (
              <ActionItem
                key={`${action.product_id}-${action.title}`}
                action={action}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function InsightCard({
  title,
  name,
  value,
  sub,
  loading,
  tone = "neutral",
}: {
  title: string;
  name: string | null;
  value: string | null;
  sub: string;
  loading: boolean;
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
      <div className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
        {loading ? "—" : name ?? "—"}
      </div>
      <div className="mt-2 text-sm font-medium text-slate-700">
        {loading ? "—" : value ?? "No signal"}
      </div>
      <div className="mt-2 text-xs text-slate-500">{sub}</div>
    </div>
  );
}

function SummaryItem({
  label,
  text,
}: {
  label: string;
  text: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="text-sm font-semibold text-slate-900">{label}</div>
      <div className="mt-2 text-sm text-slate-600">{text}</div>
    </div>
  );
}

function ActionItem({
  action,
}: {
  action: RecommendedAction;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-slate-900">
            {action.title}: {action.product_name}
          </div>
          <div className="mt-1 text-sm text-slate-600">{action.reason}</div>
        </div>

        <span
          className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${getPriorityBadge(
            action.priority
          )}`}
        >
          {action.priority}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg bg-white p-3">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Metric
          </div>
          <div className="mt-1 text-sm text-slate-800">{action.metric}</div>
        </div>

        <div className="rounded-lg bg-white p-3">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Impact
          </div>
          <div className="mt-1 text-sm text-slate-800">{action.impact}</div>
        </div>

        <div className="rounded-lg bg-white p-3 sm:col-span-2">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Action
          </div>
          <div className="mt-1 text-sm text-slate-800">{action.action}</div>
        </div>
      </div>

      <div className="mt-3 text-xs font-medium text-slate-500">
        Timeframe: {action.timeframe}
      </div>
    </div>
  );
}