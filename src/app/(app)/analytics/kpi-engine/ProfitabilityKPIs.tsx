"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Product = {
  id: string;
  name: string;
  stock_kg: number | null;
  price_per_kg: number | null;
  low_stock_threshold: number | null;
  cost_price?: number | null;
  stock_packets: number | null;
  packet_weight: number | null;
  weight_mode: "variable" | "fixed" | null;// Assuming this might exist
};

type DailySale = {
  product_id: string | null;
  quantity_kg: number | null;
  sale_date: string | null;
  selling_price_per_kg: number | null;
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
export default function ProfitabilityKPIs() {
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<DailySale[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analysisPeriod, setAnalysisPeriod] = useState(30);
  const [assumedMargin, setAssumedMargin] = useState(25); // Assumed profit margin percentage

  useEffect(() => {
    fetchAll();
  }, [analysisPeriod]);

  async function fetchAll() {
    setLoading(true);
    setErrorMsg(null);

    // Try to fetch cost_price if it exists, otherwise we'll use assumptions
    const { data: prodData, error: prodError } = await supabase
      .from("products")
      .select("id, name, stock_kg, stock_packets, packet_weight, weight_mode, price_per_kg, low_stock_threshold, cost_price");

    if (prodError) {
      // If cost_price doesn't exist, try without it
      const { data: fallbackData, error: fallbackError } = await supabase
        .from("products")
        .select("id, name, stock_kg, stock_packets, packet_weight, weight_mode, price_per_kg, low_stock_threshold");

      if (fallbackError) {
        setErrorMsg(fallbackError.message);
        setLoading(false);
        return;
      }

      setProducts((fallbackData ?? []) as Product[]);
    } else {
      setProducts((prodData ?? []) as Product[]);
    }

    const from = new Date();
    from.setDate(from.getDate() - analysisPeriod);
    const fromISO = isoDate(from);

    const { data: salesData, error: salesError } = await supabase
      .from("sales")
      .select("product_id, quantity_kg, sale_date, selling_price_per_kg")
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
    const salesByProduct = new Map<string, { total: number; revenue: number }>();

    // Initialize all products
    products.forEach(p => {
      salesByProduct.set(p.id, { total: 0, revenue: 0 });
    });

    // Process sales data
    for (const s of sales) {
      if (!s.product_id) continue;

      const existing = salesByProduct.get(s.product_id);
      if (existing) {
        const qty = safeNum(s.quantity_kg);
        existing.total += qty;

        // Calculate revenue
        const salePrice = safeNum(s.selling_price_per_kg);
        const product = products.find((p) => p.id === s.product_id);
        const fallbackPrice = safeNum(product?.price_per_kg);

        existing.revenue += qty * (salePrice > 0 ? salePrice : fallbackPrice);
      }
    }

    const profitabilityData = products
      .map((p) => {
        const salesData = salesByProduct.get(p.id)!;
        const price = safeNum(p.price_per_kg);
        const costPrice = safeNum(p.cost_price);

        // If cost_price exists, use it; otherwise calculate based on assumed margin
        const actualCostPrice = costPrice > 0 ? costPrice : price * (1 - assumedMargin / 100);
        const profitMargin = ((price - actualCostPrice) / price) * 100;

        const totalRevenue = salesData.revenue;
        const totalCost = salesData.total * actualCostPrice;
        const totalProfit = totalRevenue - totalCost;
        const profitMarginActual = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

        const stock = safeNum(p.stock_kg);
        const inventoryValue = stock * price;
        const inventoryCost = stock * actualCostPrice;
        const inventoryProfit = inventoryValue - inventoryCost;

        return {
          ...p,
          price,
          actualCostPrice,
          profitMargin,
          totalSold: salesData.total,
          totalRevenue,
          totalCost,
          totalProfit,
          profitMarginActual,
          stock,
          inventoryValue,
          inventoryCost,
          inventoryProfit,
        };
      })
      .filter(p => p.totalSold > 0); // Only products with sales

    const totalRevenue = profitabilityData.reduce((sum, p) => sum + p.totalRevenue, 0);
    const totalCost = profitabilityData.reduce((sum, p) => sum + p.totalCost, 0);
    const totalProfit = profitabilityData.reduce((sum, p) => sum + p.totalProfit, 0);
    const overallMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

    const totalInventoryValue = profitabilityData.reduce((sum, p) => sum + p.inventoryValue, 0);
    const totalInventoryCost = profitabilityData.reduce((sum, p) => sum + p.inventoryCost, 0);
    const totalInventoryProfit = profitabilityData.reduce((sum, p) => sum + p.inventoryProfit, 0);

    // Top profitable products
    const topProfitable = [...profitabilityData]
      .sort((a, b) => b.totalProfit - a.totalProfit)
      .slice(0, 5);

    // Products with low margins
    const lowMarginProducts = profitabilityData
      .filter(p => p.profitMarginActual < 10 && p.totalRevenue > 0)
      .sort((a, b) => a.profitMarginActual - b.profitMarginActual)
      .slice(0, 5);

    return {
      profitabilityData,
      totalRevenue,
      totalCost,
      totalProfit,
      overallMargin,
      totalInventoryValue,
      totalInventoryCost,
      totalInventoryProfit,
      topProfitable,
      lowMarginProducts,
      hasCostData: products.some(p => safeNum(p.cost_price) > 0),
    };
  }, [products, sales, analysisPeriod, assumedMargin]);

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Profitability KPIs
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Revenue, costs, and profit analysis based on {analysisPeriod}-day sales data.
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
          {!derived.hasCostData && (
            <div className="flex items-center gap-2">
              <label className="text-sm text-slate-600">Assumed Margin:</label>
              <input
                type="number"
                value={assumedMargin}
                onChange={(e) => setAssumedMargin(Number(e.target.value))}
                className="w-16 rounded border border-slate-200 px-2 py-1 text-sm"
                min="0"
                max="100"
              />
              <span className="text-sm text-slate-600">%</span>
            </div>
          )}
          <button
            onClick={fetchAll}
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>
      </div>

      {!derived.hasCostData && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <div className="font-semibold">Using assumed profit margins</div>
          <div className="mt-1">
            No cost_price data found. Using {assumedMargin}% assumed profit margin for calculations.
            Add cost_price column to products table for accurate profitability analysis.
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <div className="font-semibold">Could not load profitability data</div>
          <div className="mt-1">{errorMsg}</div>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Revenue"
          value={loading ? "—" : formatINR(derived.totalRevenue)}
          sub={`From ${analysisPeriod} days of sales`}
          tone="success"
        />
        <KpiCard
          title="Total Profit"
          value={loading ? "—" : formatINR(derived.totalProfit)}
          sub="Revenue minus costs"
          tone={derived.totalProfit >= 0 ? "success" : "danger"}
        />
        <KpiCard
          title="Overall Margin"
          value={loading ? "—" : formatPercent(derived.overallMargin)}
          sub="Profit as % of revenue"
          tone={derived.overallMargin >= 20 ? "success" : derived.overallMargin >= 10 ? "warning" : "danger"}
        />
        <KpiCard
          title="Inventory Profit"
          value={loading ? "—" : formatINR(derived.totalInventoryProfit)}
          sub="Potential profit in stock"
          tone={derived.totalInventoryProfit >= 0 ? "success" : "danger"}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-base font-semibold text-slate-900">
            Top 5 Most Profitable Products
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Products generating the highest profits.
          </p>

          <div className="mt-4 space-y-3">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-12 rounded bg-slate-100" />
              ))
            ) : derived.topProfitable.length === 0 ? (
              <div className="text-sm text-slate-500">No profitable products</div>
            ) : (
              derived.topProfitable.map((p, idx) => (
                <div key={p.id} className="flex items-center justify-between">
                  <div>
                    <div className="font-medium text-slate-900">{p.name}</div>
                    <div className="text-sm text-slate-500">
                      {formatINR(p.totalProfit)} profit
                    </div>
                  </div>
                  <Badge tone="success" text={formatPercent(p.profitMarginActual)} />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-base font-semibold text-slate-900">
            Low Margin Products
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Products with profit margins below 10%.
          </p>

          <div className="mt-4 space-y-3">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-12 rounded bg-slate-100" />
              ))
            ) : derived.lowMarginProducts.length === 0 ? (
              <div className="text-sm text-slate-500">No low margin products</div>
            ) : (
              derived.lowMarginProducts.map((p, idx) => (
                <div key={p.id} className="flex items-center justify-between">
                  <div>
                    <div className="font-medium text-slate-900">{p.name}</div>
                    <div className="text-sm text-slate-500">
                      {formatINR(p.totalProfit)} profit
                    </div>
                  </div>
                  <Badge tone="danger" text={formatPercent(p.profitMarginActual)} />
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
              Product Profitability Analysis
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Detailed profitability breakdown for all products with sales.
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="py-3 pr-4">Product</th>
                <th className="py-3 pr-4">Sold</th>
                <th className="py-3 pr-4">Revenue</th>
                <th className="py-3 pr-4">Cost</th>
                <th className="py-3 pr-4">Profit</th>
                <th className="py-3 pr-4">Margin</th>
                <th className="py-3 pr-4">Stock Value</th>
                <th className="py-3">Stock Profit</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <TableSkeleton rows={8} cols={8} />
              ) : derived.profitabilityData.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-500">
                    No products with sales data in the selected period.
                  </td>
                </tr>
              ) : (
                [...derived.profitabilityData]
                  .sort((a, b) => b.totalProfit - a.totalProfit)
                  .map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900">{p.name}</div>
                      </td>
                      <td className="py-3 pr-4">
                        {formatQtyForBusiness(p.totalSold, p)}
                      </td>
                      <td className="py-3 pr-4 font-semibold">
                        {formatINR(p.totalRevenue)}
                      </td>
                      <td className="py-3 pr-4">
                        {formatINR(p.totalCost)}
                      </td>
                      <td className="py-3 pr-4">
                        <span className={p.totalProfit >= 0 ? "text-green-600 font-semibold" : "text-red-600"}>
                          {formatINR(p.totalProfit)}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge
                          tone={p.profitMarginActual >= 20 ? "success" : p.profitMarginActual >= 10 ? "warning" : "danger"}
                          text={formatPercent(p.profitMarginActual)}
                        />
                      </td>
                      <td className="py-3 pr-4">
                        {formatINR(p.inventoryValue)}
                      </td>
                      <td className="py-3">
                        <span className={p.inventoryProfit >= 0 ? "text-green-600" : "text-red-600"}>
                          {formatINR(p.inventoryProfit)}
                        </span>
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="mt-6 text-xs text-slate-500">
        {!derived.hasCostData
          ? `Calculations based on assumed ${assumedMargin}% profit margin. For accurate analysis, add cost_price column to products table.`
          : "Calculations based on actual cost_price data from products table."
        }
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