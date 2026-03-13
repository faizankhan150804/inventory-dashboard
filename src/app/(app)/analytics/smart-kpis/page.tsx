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

type RecommendedAction = {
  title: string;
  message: string;
};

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

function getRecommendedActions({
  slowMovingProduct,
  fastMovingProduct,
  highestRiskProduct,
  mostValuableProduct,
  reorderSoonProduct,
  inventoryConcentrationProduct,
}: {
  slowMovingProduct: {
    name: string;
    avgDailySales: number;
  } | null;
  fastMovingProduct: {
    name: string;
    avgDailySales: number;
  } | null;
  highestRiskProduct: {
    name: string;
    isDeadStock: boolean;
    isOverStock: boolean;
    isLowStock: boolean;
    isCriticalDoi: boolean;
  } | null;
  mostValuableProduct: {
    name: string;
    value: number;
    avgDailySales: number;
    isDeadStock: boolean;
    isOverStock: boolean;
    concentrationPct: number;
  } | null;
  reorderSoonProduct: {
    name: string;
    doi: number | null;
  } | null;
  inventoryConcentrationProduct: {
    name: string;
    concentrationPct: number;
    avgDailySales: number;
    isDeadStock: boolean;
    isOverStock: boolean;
  } | null;
}): RecommendedAction[] {
  const actions: RecommendedAction[] = [];

  if (mostValuableProduct) {
    if (mostValuableProduct.isDeadStock) {
      actions.push({
        title: "Urgent capital recovery needed",
        message: `${mostValuableProduct.name} holds high inventory value but is not moving. Prioritize clearance, discounting, or faster sales conversion.`,
      });
    } else if (mostValuableProduct.isOverStock) {
      actions.push({
        title: "Slow next purchase cycle",
        message: `${mostValuableProduct.name} carries high capital and is already overstocked. Avoid adding more stock until movement improves.`,
      });
    } else if (mostValuableProduct.avgDailySales > 0) {
      actions.push({
        title: "Maintain strategic inventory",
        message: `${mostValuableProduct.name} holds high inventory value, but active sales support the investment. Continue stocking carefully and monitor demand regularly.`,
      });
    } else {
      actions.push({
        title: "Review capital allocation",
        message: `${mostValuableProduct.name} holds the highest inventory value. Review whether this capital level is justified by current demand.`,
      });
    }
  }

  if (slowMovingProduct) {
    actions.push({
      title: "Push sales for slow-moving product",
      message: `${slowMovingProduct.name} is currently the slowest moving active product. Consider discounting, offers, or better sales focus to improve turnover.`,
    });
  }
if (highestRiskProduct) {
  if (highestRiskProduct.isDeadStock) {
    actions.push({
      title: "Clear dead stock urgently",
      message: `${highestRiskProduct.name} is tying up capital without movement. Prioritize clearance or discounting.`,
    });
  } else if (highestRiskProduct.isOverStock) {
    actions.push({
      title: "Reduce excess stock pressure",
      message: `${highestRiskProduct.name} is currently overstocked. Slow the next purchase cycle until stock normalizes.`,
    });
  } else if (highestRiskProduct.isLowStock) {
    actions.push({
      title: "Prevent stockout risk",
      message: `${highestRiskProduct.name} is running low. Review replenishment timing soon.`,
    });
  } else if (highestRiskProduct.isCriticalDoi) {
    actions.push({
      title: "Protect short inventory coverage",
      message: `${highestRiskProduct.name} has critical inventory coverage. Replenishment planning should be prioritized.`,
    });
  } else {
    actions.push({
      title: "Monitor capital-heavy inventory",
      message: `${highestRiskProduct.name} currently carries high capital exposure in inventory. Demand may support this position, but concentration and stock value should still be reviewed regularly.`,
    });
  }
}

  if (reorderSoonProduct && reorderSoonProduct.doi !== null) {
    actions.push({
      title: "Prepare reorder plan",
      message: `${reorderSoonProduct.name} may require restocking soon with only ${reorderSoonProduct.doi.toFixed(
        1
      )} days of inventory left. Align supplier readiness and expected demand.`,
    });
  } else {
    actions.push({
      title: "Reorder status",
      message: "No urgent reorder signals detected right now.",
    });
  }

  if (
    inventoryConcentrationProduct &&
    inventoryConcentrationProduct.concentrationPct >= 40
  ) {
    if (
      inventoryConcentrationProduct.avgDailySales > 0 &&
      !inventoryConcentrationProduct.isDeadStock
    ) {
      actions.push({
        title: "High concentration, but demand-supported",
        message: `${inventoryConcentrationProduct.name} accounts for ${inventoryConcentrationProduct.concentrationPct.toFixed(
          1
        )}% of total inventory value. Current movement supports this concentration, but it should still be monitored carefully.`,
      });
    } else {
      actions.push({
        title: "Reduce concentration exposure",
        message: `${inventoryConcentrationProduct.name} accounts for ${inventoryConcentrationProduct.concentrationPct.toFixed(
          1
        )}% of total inventory value. Consider diversifying capital across more products.`,
      });
    }
  }

  if (fastMovingProduct) {
    actions.push({
      title: "Protect fast-moving availability",
      message: `${fastMovingProduct.name} is your fastest moving product. Keep supply continuity strong to avoid missed sales opportunities.`,
    });
  }

  return actions;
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

    const rows = products.map((p) => {
      const stock = safeNum(p.stock_kg);
      const pricePerKg = safeNum(p.price_per_kg);
      const threshold = safeNum(p.low_stock_threshold);
      const totalSales7d = sumByProduct.get(p.id) ?? 0;
      const avgDailySales = totalSales7d / 7;
      const value = stock * pricePerKg;
      const doi = avgDailySales > 0 ? stock / avgDailySales : null;
      const concentrationPct = 0;

      const isDeadStock = avgDailySales === 0 && stock > 0;
      const isOverStock = stock > 5000;
      const isLowStock = stock <= threshold;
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
        totalSales7d,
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
const recommendedActions = getRecommendedActions({
  slowMovingProduct: derived.slowMovingProduct
    ? {
        name: derived.slowMovingProduct.name,
        avgDailySales: derived.slowMovingProduct.avgDailySales,
      }
    : null,
  fastMovingProduct: derived.fastMovingProduct
    ? {
        name: derived.fastMovingProduct.name,
        avgDailySales: derived.fastMovingProduct.avgDailySales,
      }
    : null,
  highestRiskProduct: derived.highestRiskProduct
    ? {
        name: derived.highestRiskProduct.name,
        isDeadStock: derived.highestRiskProduct.isDeadStock,
        isOverStock: derived.highestRiskProduct.isOverStock,
        isLowStock: derived.highestRiskProduct.isLowStock,
        isCriticalDoi: derived.highestRiskProduct.isCriticalDoi,
      }
    : null,
  mostValuableProduct: derived.mostValuableProduct
    ? {
        name: derived.mostValuableProduct.name,
        value: derived.mostValuableProduct.value,
        avgDailySales: derived.mostValuableProduct.avgDailySales,
        isDeadStock: derived.mostValuableProduct.isDeadStock,
        isOverStock: derived.mostValuableProduct.isOverStock,
        concentrationPct: derived.mostValuableProduct.concentrationPct,
      }
    : null,
  reorderSoonProduct: derived.reorderSoonProduct
    ? {
        name: derived.reorderSoonProduct.name,
        doi: derived.reorderSoonProduct.doi,
      }
    : null,
  inventoryConcentrationProduct: derived.inventoryConcentrationProduct
    ? {
        name: derived.inventoryConcentrationProduct.name,
        concentrationPct: derived.inventoryConcentrationProduct.concentrationPct,
        avgDailySales: derived.inventoryConcentrationProduct.avgDailySales,
        isDeadStock: derived.inventoryConcentrationProduct.isDeadStock,
        isOverStock: derived.inventoryConcentrationProduct.isOverStock,
      }
    : null,
});

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Smart KPIs
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Product intelligence insights based on stock, value, risk, and 7-day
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
          sub="Highest average daily sales (7d)"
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
          ) : (
            recommendedActions.map((action, index) => (
              <ActionItem
                key={index}
                title={action.title}
                message={action.message}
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
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
      <div className="text-sm font-semibold text-blue-900">{title}</div>
      <div className="mt-2 text-sm text-blue-800">{message}</div>
    </div>
  );
}