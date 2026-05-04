"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArchiveX,
  Boxes,
  IndianRupee,
  RefreshCw,
  ShieldAlert,
  TimerReset,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

type Product = {
  id: string;
  name: string;
  stock_kg: number | null;
  price_per_kg: number | null;
  low_stock_threshold: number | null;
  created_at: string | null;
};

type Sale = {
  product_id: string | null;
  sale_date: string | null;
  quantity_kg: number | null;
};

type RiskCardProps = {
  title: string;
  value: string | number;
  subtitle: string;
  badge: string;
  icon: React.ReactNode;
  tone?: "warning" | "danger" | "neutral" | "money";
  large?: boolean;
};

const OVERSTOCK_DOI_LIMIT = 90;
const DEAD_STOCK_DAYS = 30;
const CRITICAL_DOI_LIMIT = 3;

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDOI(value: number | null) {
  if (value === null || Number.isNaN(value)) return "—";
  return `${value.toFixed(1)} days`;
}

function getCardStyles(tone: RiskCardProps["tone"] = "neutral") {
  switch (tone) {
    case "warning":
      return {
        card: "border-amber-200 bg-amber-50/70",
        iconWrap: "bg-amber-100 text-amber-700",
        badge: "bg-amber-100 text-amber-800 border border-amber-200",
      };
    case "danger":
      return {
        card: "border-rose-200 bg-rose-50/70",
        iconWrap: "bg-rose-100 text-rose-700",
        badge: "bg-rose-100 text-rose-800 border border-rose-200",
      };
    case "money":
      return {
        card: "border-red-200 bg-red-50/70",
        iconWrap: "bg-red-100 text-red-700",
        badge: "bg-red-100 text-red-800 border border-red-200",
      };
    default:
      return {
        card: "border-slate-200 bg-white",
        iconWrap: "bg-slate-100 text-slate-700",
        badge: "bg-slate-100 text-slate-700 border border-slate-200",
      };
  }
}

function RiskCard({
  title,
  value,
  subtitle,
  badge,
  icon,
  tone = "neutral",
  large = false,
}: RiskCardProps) {
  const styles = getCardStyles(tone);

  return (
    <div
      className={[
        "rounded-2xl border p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md",
        styles.card,
        large ? "md:col-span-1 xl:col-span-1" : "",
      ].join(" ")}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-600">{title}</p>
          <span
            className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${styles.badge}`}
          >
            {badge}
          </span>
        </div>

        <div className={`rounded-xl p-3 ${styles.iconWrap}`}>{icon}</div>
      </div>

      <div className="space-y-2">
        <h3
          className={`font-bold tracking-tight text-slate-900 ${
            large ? "text-3xl" : "text-4xl"
          }`}
        >
          {value}
        </h3>
        <p className="text-sm leading-6 text-slate-600">{subtitle}</p>
      </div>
    </div>
  );
}

export default function StockRiskPage() {
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const today = new Date();
      const last30Days = new Date();
      last30Days.setDate(today.getDate() - DEAD_STOCK_DAYS + 1);

      const startDate = last30Days.toISOString().split("T")[0];

      const [productsResponse, salesResponse] = await Promise.all([
        supabase
          .from("products")
          .select("id, name, stock_kg, price_per_kg, low_stock_threshold, created_at"),
        supabase
          .from("sales")
          .select("product_id, sale_date, quantity_kg")
          .gte("sale_date", startDate),
      ]);

      if (productsResponse.error) {
        throw new Error(productsResponse.error.message);
      }

      if (salesResponse.error) {
        throw new Error(salesResponse.error.message);
      }

      setProducts((productsResponse.data ?? []) as Product[]);
      setSales((salesResponse.data ?? []) as Sale[]);
    } catch (err) {
      console.error("Error loading stock risk data:", err);
      setError(err instanceof Error ? err.message : "Failed to load data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const riskData = useMemo(() => {
    const salesByProduct = new Map<string, number>();

    for (const sale of sales) {
      if (!sale.product_id) continue;
      const current = salesByProduct.get(sale.product_id) ?? 0;
      salesByProduct.set(
        sale.product_id,
        current + Number(sale.quantity_kg ?? 0)
      );
    }

    let lowStockCount = 0;
    let overStockCount = 0;
    let criticalDOICount = 0;
    let deadStockCount = 0;
    let deadStockValue = 0;
    let overStockValue = 0;

    const deadStockProducts: Array<{
      id: string;
      name: string;
      stock: number;
      price: number;
      doi: number | null;
      value: number;
      reason: string;
    }> = [];

    const overStockProducts: Array<{
      id: string;
      name: string;
      stock: number;
      price: number;
      doi: number | null;
      value: number;
      reason: string;
    }> = [];

    const allRiskProducts: Array<{
      id: string;
      name: string;
      stock: number;
      price: number;
      doi: number | null;
      value: number;
      reason: string;
    }> = [];

    for (const product of products) {
      const stock = Number(product.stock_kg ?? 0);
      const price = Number(product.price_per_kg ?? 0);
      const threshold = Number(product.low_stock_threshold ?? 0);
      const soldLast30Days = Number(salesByProduct.get(product.id) ?? 0);
      const avgDailySales = soldLast30Days / DEAD_STOCK_DAYS;
      const doi = avgDailySales > 0 ? stock / avgDailySales : null;
      const productValue = stock * price;
      const createdAt = product.created_at ? new Date(product.created_at) : null;
const ageDays =
  createdAt !== null
    ? (Date.now() - createdAt.getTime()) / (1000 * 60 * 60 * 24)
    : null;
      if (threshold > 0 && stock <= threshold) {
        lowStockCount += 1;
      }

      if (doi !== null && doi > OVERSTOCK_DOI_LIMIT) {
        overStockCount += 1;
        overStockValue += productValue;

        const item = {
          id: product.id,
          name: product.name,
          stock,
          price,
          doi,
          value: productValue,
          reason: "Overstock",
        };

        overStockProducts.push(item);
        allRiskProducts.push(item);
      }

      if (doi !== null && doi < CRITICAL_DOI_LIMIT) {
        criticalDOICount += 1;
      }

     if (soldLast30Days === 0 && ageDays !== null && ageDays >= 7) {
  deadStockCount += 1;
  deadStockValue += productValue;

  const item = {
    id: product.id,
    name: product.name,
    stock,
    price,
    doi,
    value: productValue,
    reason: "Dead Stock",
  };

  deadStockProducts.push(item);
  allRiskProducts.push(item);
}
    }

    const totalRiskValue = deadStockValue + overStockValue;

    return {
      lowStockCount,
      overStockCount,
      criticalDOICount,
      deadStockCount,
      deadStockValue,
      totalRiskValue,
      deadStockProducts,
      overStockProducts,
      allRiskProducts,
    };
  }, [products, sales]);

  const riskSummary =
    riskData.totalRiskValue === 0 &&
    riskData.deadStockCount === 0 &&
    riskData.overStockCount === 0 &&
    riskData.lowStockCount === 0
      ? "No major stock risk detected right now."
      : `${
          riskData.lowStockCount +
          riskData.overStockCount +
          riskData.criticalDOICount +
          riskData.deadStockCount
        } risk signals need attention.`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Stock Risk
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Risk monitoring for low stock, overstock, critical DOI, dead stock,
            and capital exposure.
          </p>
        </div>

        <button
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-700">
          Failed to load stock risk data: {error}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-slate-50 to-red-50 p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-red-100 p-3 text-red-700">
            <ShieldAlert className="h-5 w-5" />
          </div>

          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Risk Summary
            </p>
            <h2 className="mt-1 text-lg font-semibold text-slate-900">
              {loading ? "Loading risk summary..." : riskSummary}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Focus first on high-value blocked stock and products with poor
              movement.
            </p>
          </div>
        </div>
      </div>

      <div>
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Operational Risk Indicators
        </h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <RiskCard
            title="Low Stock Alerts"
            value={loading ? "—" : riskData.lowStockCount}
            subtitle="Products below reorder threshold"
            badge={
              loading
                ? "Loading"
                : riskData.lowStockCount === 0
                ? "Safe"
                : "Warning"
            }
            tone="warning"
            icon={<AlertTriangle className="h-5 w-5" />}
          />

          <RiskCard
            title="Overstock Alerts"
            value={loading ? "—" : riskData.overStockCount}
            subtitle={`Coverage above ${OVERSTOCK_DOI_LIMIT} days`}
            badge={
              loading
                ? "Loading"
                : riskData.overStockCount === 0
                ? "Safe"
                : "High Stock"
            }
            tone="warning"
            icon={<Boxes className="h-5 w-5" />}
          />

          <RiskCard
            title="Critical DOI Products"
            value={loading ? "—" : riskData.criticalDOICount}
            subtitle={`Coverage below ${CRITICAL_DOI_LIMIT} days`}
            badge={
              loading
                ? "Loading"
                : riskData.criticalDOICount === 0
                ? "Stable"
                : "Critical"
            }
            tone="danger"
            icon={<TimerReset className="h-5 w-5" />}
          />

          <RiskCard
            title="Dead Stock Products"
            value={loading ? "—" : riskData.deadStockCount}
            subtitle={`No movement in last ${DEAD_STOCK_DAYS} days`}
            badge={
              loading
                ? "Loading"
                : riskData.deadStockCount === 0
                ? "Healthy"
                : "Blocked"
            }
            tone="danger"
            icon={<ArchiveX className="h-5 w-5" />}
          />
        </div>
      </div>

      <div>
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Financial Exposure
        </h3>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <RiskCard
            title="Dead Stock Value"
            value={loading ? "—" : formatCurrency(riskData.deadStockValue)}
            subtitle="Capital blocked in non-moving inventory"
            badge={
              loading
                ? "Loading"
                : riskData.deadStockValue === 0
                ? "Safe"
                : "Cash Locked"
            }
            tone="money"
            large
            icon={<IndianRupee className="h-5 w-5" />}
          />

          <RiskCard
            title="Total Risk Value"
            value={loading ? "—" : formatCurrency(riskData.totalRiskValue)}
            subtitle="Dead stock value + overstock exposure"
            badge={
              loading
                ? "Loading"
                : riskData.totalRiskValue === 0
                ? "Controlled"
                : "Attention"
            }
            tone="money"
            large
            icon={<ShieldAlert className="h-5 w-5" />}
          />
        </div>
      </div>

      <div className="space-y-6">
        <div>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
            Risk Product Details
          </h3>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-4">
              <h4 className="text-base font-semibold text-slate-900">
                Products Creating Stock Risk
              </h4>
              <p className="mt-1 text-sm text-slate-600">
                Shows product names so you can identify risky items immediately.
              </p>
            </div>

            {loading ? (
              <div className="px-5 py-8 text-sm text-slate-600">
                Loading risk products...
              </div>
            ) : riskData.allRiskProducts.length === 0 ? (
              <div className="px-5 py-8 text-sm text-slate-600">
                No risky products found right now.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Product</th>
                      <th className="px-5 py-3 font-semibold">Risk Type</th>
                      <th className="px-5 py-3 font-semibold">Stock</th>
                      <th className="px-5 py-3 font-semibold">Price / Kg</th>
                      <th className="px-5 py-3 font-semibold">DOI</th>
                      <th className="px-5 py-3 font-semibold">Risk Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {riskData.allRiskProducts.map((item, index) => (
                      <tr
                        key={`${item.id}-${item.reason}-${index}`}
                        className="border-t border-slate-100"
                      >
                        <td className="px-5 py-4 font-medium text-slate-900">
                          {item.name}
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                              item.reason === "Dead Stock"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            {item.reason}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-slate-700">
                          {item.stock} kg
                        </td>
                        <td className="px-5 py-4 text-slate-700">
                          {formatCurrency(item.price)}
                        </td>
                        <td className="px-5 py-4 text-slate-700">
                          {formatDOI(item.doi)}
                        </td>
                        <td className="px-5 py-4 font-semibold text-slate-900">
                          {formatCurrency(item.value)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-4">
              <h4 className="text-base font-semibold text-slate-900">
                Dead Stock Product Names
              </h4>
              <p className="mt-1 text-sm text-slate-600">
                Products with no movement in last {DEAD_STOCK_DAYS} days.
              </p>
            </div>

            {loading ? (
              <div className="px-5 py-6 text-sm text-slate-600">
                Loading dead stock products...
              </div>
            ) : riskData.deadStockProducts.length === 0 ? (
              <div className="px-5 py-6 text-sm text-slate-600">
                No dead stock products.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {riskData.deadStockProducts.map((item, index) => (
                  <div
                    key={`${item.id}-dead-${index}`}
                    className="flex items-center justify-between px-5 py-4"
                  >
                    <div>
                      <p className="font-medium text-slate-900">{item.name}</p>
                      <p className="text-sm text-slate-600">
                        Stock: {item.stock} kg · Value:{" "}
                        {formatCurrency(item.value)}
                      </p>
                    </div>
                    <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-medium text-rose-700">
                      Dead Stock
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-4">
              <h4 className="text-base font-semibold text-slate-900">
                Overstock Product Names
              </h4>
              <p className="mt-1 text-sm text-slate-600">
                Products with inventory coverage above {OVERSTOCK_DOI_LIMIT} days.
              </p>
            </div>

            {loading ? (
              <div className="px-5 py-6 text-sm text-slate-600">
                Loading overstock products...
              </div>
            ) : riskData.overStockProducts.length === 0 ? (
              <div className="px-5 py-6 text-sm text-slate-600">
                No overstock products.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {riskData.overStockProducts.map((item, index) => (
                  <div
                    key={`${item.id}-over-${index}`}
                    className="flex items-center justify-between px-5 py-4"
                  >
                    <div>
                      <p className="font-medium text-slate-900">{item.name}</p>
                      <p className="text-sm text-slate-600">
                        Stock: {item.stock} kg · Value:{" "}
                        {formatCurrency(item.value)}
                      </p>
                    </div>
                    <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-700">
                      Overstock
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
        <p>
          Need help deciding what action to take?{" "}
          <a
            href="/analytics/smart-kpis"
            className="font-semibold underline hover:text-blue-900"
          >
            View Smart KPI recommendations →
          </a>
        </p>
      </div>
    </div>
  );
}