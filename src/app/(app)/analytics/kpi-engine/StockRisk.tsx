"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArchiveX,
  Boxes,
  IndianRupee,
  RefreshCw,
  ShieldAlert,
  TrendingDown,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import {
  computeInventoryIntelligence,
  type InventoryHealthStatus,
} from "@/lib/inventoryIntelligence";

type WeightMode = "variable" | "fixed";

type Product = {
  id: string;
  name: string;
  stock_kg: number | null;
  stock_packets: number | null;
  packet_weight: number | null;
  weight_mode: WeightMode | null;
  price_per_kg: number | null;
  low_stock_threshold: number | null;
  created_at: string | null;
};

type Sale = {
  id: string;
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

function safeNum(v: unknown) {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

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

function isFixedProduct(product?: Product) {
  return (
    String(product?.weight_mode ?? "").toLowerCase().trim() === "fixed" &&
    safeNum(product?.packet_weight) > 0
  );
}

function formatStock(product?: Product, stockKgInput?: number) {
  const stockKg = safeNum(stockKgInput ?? product?.stock_kg);

  if (product && isFixedProduct(product)) {
    const packetWeight = safeNum(product.packet_weight);
    const packets = packetWeight > 0 ? stockKg / packetWeight : 0;

    return (
      <div>
        <div className="font-medium text-slate-900">
          {packets.toLocaleString("en-IN", { maximumFractionDigits: 2 })} packets
        </div>
        <div className="text-xs text-slate-500">
          {stockKg.toLocaleString("en-IN")} kg total
        </div>
      </div>
    );
  }

  return <span>{stockKg.toLocaleString("en-IN")} kg</span>;
}

function getRiskLabel(status: InventoryHealthStatus) {
  if (status === "critical") return "Critical";
  if (status === "low") return "Low Stock";
  if (status === "slow_moving") return "Slow Moving";
  if (status === "overstock") return "Overstock";
  if (status === "new_product") return "New Product";
  return "Healthy";
}

function getRiskBadgeClass(status: InventoryHealthStatus) {
  if (status === "critical") return "bg-rose-100 text-rose-700";
  if (status === "low") return "bg-amber-100 text-amber-700";
  if (status === "slow_moving") return "bg-orange-100 text-orange-700";
  if (status === "overstock") return "bg-amber-100 text-amber-700";
  if (status === "new_product") return "bg-slate-100 text-slate-700";
  return "bg-emerald-100 text-emerald-700";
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
          className={`font-bold tracking-tight text-slate-900 ${large ? "text-3xl" : "text-4xl"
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
      last30Days.setDate(today.getDate() - 29);
      const startDate = last30Days.toISOString().split("T")[0];

      const [productsResponse, salesResponse] = await Promise.all([
        supabase
          .from("products")
          .select(
            "id, name, stock_kg, stock_packets, packet_weight, weight_mode, price_per_kg, low_stock_threshold, created_at"
          ),
        supabase
          .from("sales")
          .select("id, product_id, sale_date, quantity_kg")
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
    const intelligence = computeInventoryIntelligence({
      products,
      sales,
    });

    const productMap = new Map(products.map((p) => [String(p.id), p]));

    const riskyRows = intelligence.filter((item) =>
      ["critical", "low", "slow_moving", "overstock"].includes(item.health_status)
    );

    const lowStockProducts = intelligence.filter(
      (item) => item.health_status === "low"
    );

    const criticalProducts = intelligence.filter(
      (item) => item.health_status === "critical"
    );

    const slowMovingProducts = intelligence.filter(
      (item) => item.health_status === "slow_moving"
    );

    const overStockProducts = intelligence.filter(
      (item) => item.health_status === "overstock"
    );

    const slowMovingValue = slowMovingProducts.reduce(
      (sum, item) => sum + item.inventory_value,
      0
    );

    const overStockValue = overStockProducts.reduce(
      (sum, item) => sum + item.inventory_value,
      0
    );

    const totalRiskValue = slowMovingValue + overStockValue;

    return {
      intelligence,
      productMap,
      riskyRows,
      lowStockCount: lowStockProducts.length,
      criticalCount: criticalProducts.length,
      slowMovingCount: slowMovingProducts.length,
      overStockCount: overStockProducts.length,
      slowMovingValue,
      overStockValue,
      totalRiskValue,
      slowMovingProducts,
      overStockProducts,
    };
  }, [products, sales]);

  const riskSignalsCount =
    riskData.lowStockCount +
    riskData.criticalCount +
    riskData.slowMovingCount +
    riskData.overStockCount;

  const riskSummary =
    riskSignalsCount === 0
      ? "No major stock risk detected right now."
      : `${riskSignalsCount} risk signal${riskSignalsCount === 1 ? "" : "s"
      } need attention.`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Stock Risk
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Risk monitoring for low stock, overstock, slow movement, critical stock,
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
              Focus first on high-value blocked stock and products with poor movement.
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
            badge={loading ? "Loading" : riskData.lowStockCount === 0 ? "Safe" : "Warning"}
            tone="warning"
            icon={<AlertTriangle className="h-5 w-5" />}
          />

          <RiskCard
            title="Overstock Alerts"
            value={loading ? "—" : riskData.overStockCount}
            subtitle="Too much stock compared to movement"
            badge={loading ? "Loading" : riskData.overStockCount === 0 ? "Safe" : "High Stock"}
            tone="warning"
            icon={<Boxes className="h-5 w-5" />}
          />

          <RiskCard
            title="Critical Stock"
            value={loading ? "—" : riskData.criticalCount}
            subtitle="Empty or critically below threshold"
            badge={loading ? "Loading" : riskData.criticalCount === 0 ? "Stable" : "Critical"}
            tone="danger"
            icon={<ShieldAlert className="h-5 w-5" />}
          />

          <RiskCard
            title="Slow Moving Products"
            value={loading ? "—" : riskData.slowMovingCount}
            subtitle="Products selling slower than expected"
            badge={loading ? "Loading" : riskData.slowMovingCount === 0 ? "Healthy" : "Slow"}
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
            title="Slow Moving Value"
            value={loading ? "—" : formatCurrency(riskData.slowMovingValue)}
            subtitle="Capital tied in slow-moving inventory"
            badge={loading ? "Loading" : riskData.slowMovingValue === 0 ? "Safe" : "Cash Locked"}
            tone="money"
            large
            icon={<IndianRupee className="h-5 w-5" />}
          />

          <RiskCard
            title="Total Risk Value"
            value={loading ? "—" : formatCurrency(riskData.totalRiskValue)}
            subtitle="Slow moving value + overstock exposure"
            badge={loading ? "Loading" : riskData.totalRiskValue === 0 ? "Controlled" : "Attention"}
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
                New products are excluded from risk until enough movement history exists.
              </p>
            </div>

            {loading ? (
              <div className="px-5 py-8 text-sm text-slate-600">
                Loading risk products...
              </div>
            ) : riskData.riskyRows.length === 0 ? (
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
                    {riskData.riskyRows.map((item, index) => {
                      const product = riskData.productMap.get(String(item.product_id));

                      return (
                        <tr
                          key={`${item.product_id}-${item.health_status}-${index}`}
                          className="border-t border-slate-100"
                        >
                          <td className="px-5 py-4 font-medium text-slate-900">
                            {item.product_name}
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getRiskBadgeClass(
                                item.health_status
                              )}`}
                            >
                              {getRiskLabel(item.health_status)}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-slate-700">
                            {formatStock(product, item.stock_kg)}
                          </td>
                          <td className="px-5 py-4 text-slate-700">
                            {formatCurrency(item.price_per_kg)}
                          </td>
                          <td className="px-5 py-4 text-slate-700">
                            {formatDOI(item.days_of_inventory)}
                          </td>
                          <td className="px-5 py-4 font-semibold text-slate-900">
                            {formatCurrency(item.inventory_value)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <RiskList
            title="Slow Moving Product Names"
            subtitle="Products selling slower than expected."
            emptyText="No slow-moving products."
            rows={riskData.slowMovingProducts}
            productMap={riskData.productMap}
            badgeText="Slow Moving"
            badgeClass="bg-orange-100 text-orange-700"
          />

          <RiskList
            title="Overstock Product Names"
            subtitle="Products with too much stock compared to current movement."
            emptyText="No overstock products."
            rows={riskData.overStockProducts}
            productMap={riskData.productMap}
            badgeText="Overstock"
            badgeClass="bg-amber-100 text-amber-700"
          />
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

function RiskList({
  title,
  subtitle,
  emptyText,
  rows,
  productMap,
  badgeText,
  badgeClass,
}: {
  title: string;
  subtitle: string;
  emptyText: string;
  rows: ReturnType<typeof computeInventoryIntelligence>;
  productMap: Map<string, Product>;
  badgeText: string;
  badgeClass: string;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 bg-slate-50 px-5 py-4">
        <h4 className="text-base font-semibold text-slate-900">{title}</h4>
        <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
      </div>

      {rows.length === 0 ? (
        <div className="px-5 py-6 text-sm text-slate-600">{emptyText}</div>
      ) : (
        <div className="divide-y divide-slate-100">
          {rows.map((item, index) => {
            const product = productMap.get(String(item.product_id));

            return (
              <div
                key={`${item.product_id}-${badgeText}-${index}`}
                className="flex items-center justify-between gap-4 px-5 py-4"
              >
                <div>
                  <p className="font-medium text-slate-900">{item.product_name}</p>
                  <div className="text-sm text-slate-600">
                    Stock: {formatStock(product, item.stock_kg)} · Value:{" "}
                    {formatCurrency(item.inventory_value)}
                  </div>
                </div>

                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${badgeClass}`}
                >
                  {badgeText}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}