"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { computeInventoryIntelligence } from "@/lib/inventoryIntelligence";

type Product = {
  id: string;
  name: string;
  stock_kg: number | null;
  stock_packets: number | null;
  packet_weight: number | null;
  weight_mode: "variable" | "fixed" | null;
  price_per_kg: number | null;
  low_stock_threshold: number | null;
};

type DailySale = {
  id: string;
  product_id: string | null;
  quantity_kg: number | null;
  sale_date: string | null;
  selling_price_per_kg?: number | null;
  created_at?: string | null;
};

function safeNum(v: unknown) {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

function formatINR(n: number) {
  return `₹ ${Math.round(n).toLocaleString("en-IN")}`;
}

function formatPercent(n: number) {
  return `${n.toFixed(1)}%`;
}
function isFixedProduct(product?: Product) {
  return (
    String(product?.weight_mode ?? "").toLowerCase().trim() === "fixed" &&
    safeNum(product?.packet_weight) > 0
  );
}

function formatQtyForBusiness(kg: number, product?: Product) {
  if (isFixedProduct(product)) {
    const packetWeight = safeNum(product?.packet_weight);
    const packets = kg / packetWeight;

    return `${packets.toLocaleString("en-IN", {
      maximumFractionDigits: 2,
    })} packets`;
  }

  return `${kg.toLocaleString("en-IN")} kg`;
}

type ForecastTone = "danger" | "warning" | "success" | "neutral";

function getForecastSignal(params: {
  stockKg: number;
  predicted7d: number;
  predicted30d: number;
}) {
  const { stockKg, predicted7d, predicted30d } = params;

  if (stockKg <= 0) {
    return {
      label: "Stockout Risk",
      tone: "danger" as ForecastTone,
      action: "Immediate reorder needed.",
    };
  }

  if (predicted7d > 0 && stockKg < predicted7d) {
    return {
      label: "High Risk",
      tone: "danger" as ForecastTone,
      action: "Current stock may not cover next 7 days demand.",
    };
  }

  if (predicted30d > 0 && stockKg < predicted30d * 0.5) {
    return {
      label: "Watch Closely",
      tone: "warning" as ForecastTone,
      action: "Stock may become tight if current demand continues.",
    };
  }

  if (predicted30d > 0 && stockKg > predicted30d * 2) {
    return {
      label: "Possible Overstock",
      tone: "warning" as ForecastTone,
      action: "Demand forecast is lower than current stock holding.",
    };
  }

  return {
    label: "Stable",
    tone: "success" as ForecastTone,
    action: "Forecast and stock position look balanced.",
  };
}

export default function DemandIntelligence() {
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<DailySale[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analysisPeriod, setAnalysisPeriod] = useState(30);

  useEffect(() => {
    fetchAll();
  }, [analysisPeriod]);

  async function fetchAll() {
    setLoading(true);
    setErrorMsg(null);

    const { data: prodData, error: prodError } = await supabase
      .from("products")
      .select("id, name, stock_kg, stock_packets, packet_weight, weight_mode, price_per_kg, low_stock_threshold");

    if (prodError) {
      setErrorMsg(prodError.message);
      setLoading(false);
      return;
    }

    const prodRows = (prodData ?? []) as Product[];
    setProducts(prodRows);

    const from = new Date();
    from.setDate(from.getDate() - analysisPeriod);
    const fromISO = isoDate(from);

    const { data: salesData, error: salesError } = await supabase
      .from("sales")
      .select("id, product_id, quantity_kg, sale_date, selling_price_per_kg")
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
    const intelligence = computeInventoryIntelligence({
      products,
      sales,
    });
    const today = new Date();
    const last7Start = new Date();
    last7Start.setDate(today.getDate() - 6);
    const last7StartISO = isoDate(last7Start);

    const salesByProduct = new Map<
      string,
      {
        total: number;
        days: Set<string>;
        revenue: number;
        sold7d: number;
      }
    >();

    products.forEach((p) => {
      salesByProduct.set(p.id, {
        total: 0,
        days: new Set(),
        revenue: 0,
        sold7d: 0,
      });
    });

    for (const s of sales) {
      if (!s.product_id) continue;

      const existing = salesByProduct.get(s.product_id);

      if (existing) {
        const qty = safeNum(s.quantity_kg);
        existing.total += qty;

        if (s.sale_date) {
          existing.days.add(s.sale_date);
        }

        const sellingPrice = safeNum(s.selling_price_per_kg);
        existing.revenue += qty * sellingPrice;

        if (s.sale_date && s.sale_date >= last7StartISO) {
          existing.sold7d += qty;
        }
      }
    }

    const demandAnalysis = products
      .map((p) => {
        const salesData = salesByProduct.get(p.id)!;
        const stock = safeNum(p.stock_kg);
        const price = safeNum(p.price_per_kg);
        const activeDays = salesData.days.size;

        const avgDailySales = salesData.total / analysisPeriod;
        const turnoverRatio = stock > 0 ? salesData.total / stock : 0;
        const inventoryValue = stock * price;

        const velocityScore =
          avgDailySales * 0.4 + activeDays * 0.3 + turnoverRatio * 0.3;

        const daysToStockout =
          avgDailySales > 0 ? stock / avgDailySales : null;
        const reorderSignal =
          daysToStockout !== null && daysToStockout <= 14 && stock > 0;

        const shared = intelligence.find((item) => item.product_id === p.id);

        const soldLast7Days = shared?.sold_last_7_days ?? salesData.sold7d;
        const soldLast30Days = shared?.sold_last_30_days ?? salesData.total;

        const avgDailySales7d = shared?.avg_daily_sales_7d ?? soldLast7Days / 7;
        const avgDailySales30d =
          shared?.avg_daily_sales_30d ?? soldLast30Days / Math.max(analysisPeriod, 1);

        // Weighted forecast: more importance to recent demand
        const predictedDailyDemand =
          avgDailySales7d * 0.7 + avgDailySales30d * 0.3;

        const predicted7Days = predictedDailyDemand * 7;
        const predicted30Days = predictedDailyDemand * 30;

        const forecastSignal = getForecastSignal({
          stockKg: stock,
          predicted7d: predicted7Days,
          predicted30d: predicted30Days,
        });

        const demandMomentum =
          avgDailySales30d > 0
            ? ((avgDailySales7d - avgDailySales30d) / avgDailySales30d) * 100
            : 0;

        return {
          ...p,
          stock,
          price,
          inventoryValue,
          totalSold: salesData.total,
          soldLast7Days,
          soldLast30Days,
          activeDays,
          avgDailySales,
          avgDailySales7d,
          avgDailySales30d,
          turnoverRatio,
          revenue: salesData.revenue,
          velocityScore,
          daysToStockout,
          reorderSignal,
          predictedDailyDemand,
          predicted7Days,
          predicted30Days,
          demandMomentum,
          forecastSignal,
        };
      })
      .filter((p) => p.totalSold > 0 || p.stock > 0);

    const fastMovingProducts = [...demandAnalysis]
      .sort((a, b) => b.velocityScore - a.velocityScore)
      .slice(0, 5);

    const fastIds = new Set(fastMovingProducts.map((p) => p.id));

    const slowMovingProducts = [...demandAnalysis]
      .filter((p) => !fastIds.has(p.id))
      .sort((a, b) => a.velocityScore - b.velocityScore)
      .slice(0, 10);

    const reorderSignals = demandAnalysis
      .filter((p) => p.reorderSignal)
      .sort((a, b) => (a.daysToStockout || 999) - (b.daysToStockout || 999));

    const forecastTable = [...demandAnalysis].sort(
      (a, b) => b.predicted30Days - a.predicted30Days
    );

    const totalRevenue = demandAnalysis.reduce((sum, p) => sum + p.revenue, 0);
    const totalVolume = demandAnalysis.reduce((sum, p) => sum + p.totalSold, 0);

    const midPoint = new Date();
    midPoint.setDate(midPoint.getDate() - analysisPeriod / 2);
    const midPointISO = isoDate(midPoint);
    const recentSales = sales.filter(
      (s) => s.sale_date !== null && s.sale_date >= midPointISO
    );

    const olderSales = sales.filter(
      (s) => s.sale_date !== null && s.sale_date < midPointISO
    );

    const recentVolume = recentSales.reduce(
      (sum, s) => sum + safeNum(s.quantity_kg),
      0
    );
    const olderVolume = olderSales.reduce(
      (sum, s) => sum + safeNum(s.quantity_kg),
      0
    );
    const rawDemandTrend =
      olderVolume > 0
        ? ((recentVolume - olderVolume) / olderVolume) * 100
        : recentVolume > 0
          ? 100
          : 0;

    const demandTrend = Math.max(Math.min(rawDemandTrend, 100), -100);

    const forecastRiskCount = demandAnalysis.filter(
      (p) =>
        p.forecastSignal.label === "High Risk" ||
        p.forecastSignal.label === "Stockout Risk"
    ).length;

    return {
      fastMovingProducts,
      slowMovingProducts,
      reorderSignals,
      forecastTable,
      totalRevenue,
      totalVolume,
      demandTrend,
      forecastRiskCount,
      avgVelocityScore:
        demandAnalysis.length > 0
          ? demandAnalysis.reduce((sum, p) => sum + p.velocityScore, 0) /
          demandAnalysis.length
          : 0,
    };
  }, [products, sales, analysisPeriod]);

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Demand Intelligence
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Analyze demand patterns, velocity, reorder signals, and predicted
            demand based on {analysisPeriod}-day analysis.
          </p>
        </div>

        <div className="flex gap-2">
          <select
            value={analysisPeriod}
            onChange={(e) => setAnalysisPeriod(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value={7}>7 days</option>
            <option value={14}>14 days</option>
            <option value={30}>30 days</option>
            <option value={60}>60 days</option>
            <option value={90}>90 days</option>
          </select>
          <button
            onClick={fetchAll}
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <div className="font-semibold">
            Could not load demand intelligence data
          </div>
          <div className="mt-1">{errorMsg}</div>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard
          title="Fast Moving Products"
          value={loading ? "—" : String(derived.fastMovingProducts.length)}
          sub="High velocity products"
          tone="success"
        />
        <KpiCard
          title="Slow Moving Products"
          value={loading ? "—" : String(derived.slowMovingProducts.length)}
          sub="Low velocity products"
          tone="warning"
        />
        <KpiCard
          title="Reorder Signals"
          value={loading ? "—" : String(derived.reorderSignals.length)}
          sub="Products needing reorder"
          tone={derived.reorderSignals.length > 0 ? "danger" : "neutral"}
        />
        <KpiCard
          title="Demand Trend"
          value={loading ? "—" : formatPercent(derived.demandTrend)}
          sub={`${derived.demandTrend >= 0 ? "↑" : "↓"} vs previous period`}
          tone={derived.demandTrend >= 0 ? "success" : "danger"}
        />
        <KpiCard
          title="Forecast Risk"
          value={loading ? "—" : String(derived.forecastRiskCount)}
          sub="Predicted stock pressure"
          tone={derived.forecastRiskCount > 0 ? "danger" : "neutral"}
        />
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-base font-semibold text-slate-900">
          Demand Forecast Table
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          Weighted forecast using recent 7-day and broader {analysisPeriod}-day
          demand averages.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="py-3 pr-4">Product</th>
                <th className="py-3 pr-4">Sold 7d</th>
                <th className="py-3 pr-4">Sold {analysisPeriod}d</th>
                <th className="py-3 pr-4">Predicted 7d</th>
                <th className="py-3 pr-4">Predicted 30d</th>
                <th className="py-3 pr-4">Demand Momentum</th>
                <th className="py-3 pr-4">Current Stock</th>
                <th className="py-3">Forecast Signal</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <TableSkeleton rows={8} cols={8} />
              ) : derived.forecastTable.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-500">
                    No products with enough data.
                  </td>
                </tr>
              ) : (
                derived.forecastTable.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-900">{p.name}</div>
                    </td>
                    <td className="py-3 pr-4">
                      {formatQtyForBusiness(p.soldLast7Days, p)}
                    </td>
                    <td className="py-3 pr-4">
                      {formatQtyForBusiness(p.soldLast30Days, p)}
                    </td>
                    <td className="py-3 pr-4">
                      {formatQtyForBusiness(p.predicted7Days, p)}
                    </td>
                    <td className="py-3 pr-4">
                      {formatQtyForBusiness(p.predicted30Days, p)}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge
                        tone={
                          p.demandMomentum > 10
                            ? "success"
                            : p.demandMomentum < -10
                              ? "danger"
                              : "neutral"
                        }
                        text={formatPercent(p.demandMomentum)}
                      />
                    </td>
                    <td className="py-3 pr-4">
                      {formatQtyForBusiness(p.stock, p)}
                    </td>
                    <td className="py-3">
                      <Badge
                        tone={p.forecastSignal.tone}
                        text={p.forecastSignal.label}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-base font-semibold text-slate-900">
            Fast Moving Products
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Top 5 products by sales velocity.
          </p>

          <div className="mt-4 space-y-3">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-12 rounded bg-slate-100" />
              ))
            ) : derived.fastMovingProducts.slice(0, 5).length === 0 ? (
              <div className="text-sm text-slate-500">
                No fast moving products
              </div>
            ) : (
              derived.fastMovingProducts.slice(0, 5).map((p, idx) => (
                <div key={p.id} className="flex items-center justify-between">
                  <div>
                    <div className="font-medium text-slate-900">{p.name}</div>
                    <div className="text-sm text-slate-500">
                      {formatQtyForBusiness(p.avgDailySales, p)}/day
                    </div>
                  </div>
                  <Badge tone="success" text={`#${idx + 1}`} />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-base font-semibold text-slate-900">
            Slow Moving Products
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Products with low sales velocity.
          </p>

          <div className="mt-4 space-y-3">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-12 rounded bg-slate-100" />
              ))
            ) : derived.slowMovingProducts.slice(0, 5).length === 0 ? (
              <div className="text-sm text-slate-500">
                No slow moving products
              </div>
            ) : (
              derived.slowMovingProducts.slice(0, 5).map((p, idx) => (
                <div key={p.id} className="flex items-center justify-between">
                  <div>
                    <div className="font-medium text-slate-900">{p.name}</div>
                    <div className="text-sm text-slate-500">
                      {formatQtyForBusiness(p.avgDailySales, p)}/day
                    </div>
                  </div>
                  <Badge tone="warning" text={`#${idx + 1}`} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Reorder Signals
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Products that may run low soon based on current sales velocity.
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="py-3 pr-4">Product</th>
                <th className="py-3 pr-4">Current Stock</th>
                <th className="py-3 pr-4">Avg Daily Sales</th>
                <th className="py-3 pr-4">Days to Stockout</th>
                <th className="py-3">Urgency</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <TableSkeleton rows={5} cols={5} />
              ) : derived.reorderSignals.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    No reorder signals detected.
                  </td>
                </tr>
              ) : (
                derived.reorderSignals.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-900">{p.name}</div>
                    </td>
                    <td className="py-3 pr-4">
                      {formatQtyForBusiness(p.stock, p)}
                    </td>
                    <td className="py-3 pr-4">
                      {formatQtyForBusiness(p.avgDailySales, p)}/day
                    </td>
                    <td className="py-3 pr-4">
                      {p.daysToStockout
                        ? `${p.daysToStockout.toFixed(1)} days`
                        : "—"}
                    </td>
                    <td className="py-3">
                      <Badge
                        tone={
                          p.daysToStockout && p.daysToStockout <= 7
                            ? "danger"
                            : "warning"
                        }
                        text={
                          p.daysToStockout && p.daysToStockout <= 7
                            ? "Critical"
                            : "Warning"
                        }
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Sales Velocity Analysis
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Top 10 products ranked by velocity score combining sales volume,
              frequency, and turnover ratio.
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="py-3 pr-4">Rank</th>
                <th className="py-3 pr-4">Product</th>
                <th className="py-3 pr-4">Total Sold</th>
                <th className="py-3 pr-4">Avg Daily Sales</th>
                <th className="py-3 pr-4">Active Days</th>
                <th className="py-3 pr-4">Turnover Ratio</th>
                <th className="py-3 pr-4">Revenue</th>
                <th className="py-3">Velocity Score</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <TableSkeleton rows={10} cols={8} />
              ) : derived.fastMovingProducts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-500">
                    No products with sales data in the selected period.
                  </td>
                </tr>
              ) : (
                derived.fastMovingProducts.map((p, index) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4">
                      <Badge
                        tone={index < 3 ? "success" : "neutral"}
                        text={`#${index + 1}`}
                      />
                    </td>
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-900">{p.name}</div>
                    </td>
                    <td className="py-3 pr-4">
                      {formatQtyForBusiness(p.totalSold, p)}
                    </td>
                    <td className="py-3 pr-4">
                      {formatQtyForBusiness(p.avgDailySales, p)}/day
                    </td>
                    <td className="py-3 pr-4">{p.activeDays}</td>
                    <td className="py-3 pr-4">
                      {p.turnoverRatio.toFixed(2)}
                    </td>
                    <td className="py-3 pr-4 font-semibold">
                      {formatINR(p.revenue)}
                    </td>
                    <td className="py-3">
                      <Badge tone="success" text={p.velocityScore.toFixed(1)} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="mt-6 text-xs text-slate-500">
        Forecast = (Recent 7-day avg × 0.7) + ({analysisPeriod}-day avg × 0.3).
        This gives more weight to recent demand but still considers the broader
        trend.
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
  tone?: "neutral" | "warning" | "success" | "danger";
}) {
  const ring =
    tone === "warning"
      ? "ring-1 ring-amber-200"
      : tone === "success"
        ? "ring-1 ring-emerald-200"
        : tone === "danger"
          ? "ring-1 ring-red-200"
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