"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type WeightMode = "variable" | "fixed";

type Product = {
  id: string;
  name: string;
  stock_kg: number | null;
  price_per_kg: number | null;
  packet_weight: number | null;
  weight_mode: WeightMode | null;
};

type NameValue = {
  name: string;
  value: number;
};

function safeNum(v: unknown) {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function formatINR(n: number) {
  return `₹ ${Math.round(n).toLocaleString("en-IN")}`;
}
function isFixedProduct(product: Product) {
  return (
    String(product.weight_mode ?? "").toLowerCase().trim() === "fixed" &&
    safeNum(product.packet_weight) > 0
  );
}

function formatStock(product: Product) {
  const stockKg = safeNum(product.stock_kg);

  if (isFixedProduct(product)) {
    const packetWeight = safeNum(product.packet_weight);
    const packets = stockKg / packetWeight;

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

function formatPrice(product: Product) {
  const pricePerKg = safeNum(product.price_per_kg);

  if (isFixedProduct(product)) {
    const packetWeight = safeNum(product.packet_weight);
    const pricePerPacket = packetWeight * pricePerKg;

    return (
      <div>
        <div className="font-medium text-slate-900">{formatINR(pricePerKg)}/kg</div>
        <div className="text-xs text-slate-500">
          {formatINR(pricePerPacket)} per packet
        </div>
      </div>
    );
  }

  return <span>{formatINR(pricePerKg)}/kg</span>;
}

export default function InventoryValue() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchProducts();
  }, []);

  async function fetchProducts() {
    setLoading(true);
    setErrorMsg(null);

    const { data, error } = await supabase
      .from("products")
      .select("id, name, stock_kg, price_per_kg, packet_weight, weight_mode");

    if (error) {
      setErrorMsg(error.message);
      setLoading(false);
      return;
    }

    setProducts((data ?? []) as Product[]);
    setLoading(false);
  }

  const derived = useMemo(() => {
    const values: NameValue[] = products.map((p) => {
      const stock = safeNum(p.stock_kg);
      const price = safeNum(p.price_per_kg);

      return {
        name: p.name,
        value: stock * price,
      };
    });

    const totalInventoryValue = values.reduce((sum, item) => sum + item.value, 0);

    const topValueProduct =
      values.length > 0
        ? values.reduce(
          (best, cur) => (cur.value > best.value ? cur : best),
          values[0]
        )
        : null;

    const lowestValueProduct =
      values.length > 0
        ? values.reduce(
          (best, cur) => (cur.value < best.value ? cur : best),
          values[0]
        )
        : null;

    const top5ValueProducts = [...values]
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);

    return {
      totalInventoryValue,
      topValueProduct,
      lowestValueProduct,
      top5ValueProducts,
    };
  }, [products]);

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Inventory Value
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Capital distribution across products based on current stock and price
            per kilogram.
          </p>
        </div>

        <button
          onClick={fetchProducts}
          className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          Refresh
        </button>
      </div>

      {errorMsg && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <div className="font-semibold">Could not load inventory value</div>
          <div className="mt-1">{errorMsg}</div>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Inventory Value"
          value={loading ? "—" : formatINR(derived.totalInventoryValue)}
          sub="All stock value"
          tone="success"
        />
        <KpiCard
          title="Top Value Product"
          value={loading ? "—" : derived.topValueProduct?.name ?? "—"}
          sub={
            loading
              ? ""
              : derived.topValueProduct
                ? formatINR(derived.topValueProduct.value)
                : ""
          }
        />
        <KpiCard
          title="Lowest Value Product"
          value={loading ? "—" : derived.lowestValueProduct?.name ?? "—"}
          sub={
            loading
              ? ""
              : derived.lowestValueProduct
                ? formatINR(derived.lowestValueProduct.value)
                : ""
          }
        />
        <KpiCard
          title="Products Count"
          value={loading ? "—" : String(products.length)}
          sub="Products included in value analysis"
        />
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">
            Top {Math.min(5, products.length)} by Inventory Value
          </h3>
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
          ) : derived.top5ValueProducts.length === 0 ? (
            <div className="text-sm text-slate-500">No products found.</div>
          ) : (
            derived.top5ValueProducts.map((item, index) => (
              <div
                key={`${item.name}-${index}`}
                className="rounded-xl border bg-slate-50 p-4"
              >
                <div className="text-xs text-slate-500">#{index + 1}</div>
                <div className="mt-1 truncate font-semibold text-slate-900">
                  {item.name}
                </div>
                <div className="mt-2 text-sm font-bold">
                  {formatINR(item.value)}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-base font-semibold text-slate-900">
          Product Value Table
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          Current value is calculated from total kg × price per kg. Fixed products are displayed in packets for easier wholesale reading.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="py-3 pr-4">Product</th>
                <th className="py-3 pr-4">Stock </th>
                <th className="py-3 pr-4">Price</th>
                <th className="py-3">Inventory Value</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <TableSkeleton rows={8} cols={4} />
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-500">
                    No products found.
                  </td>
                </tr>
              ) : (
                [...products]
                  .map((p) => {
                    const stock = safeNum(p.stock_kg);
                    const price = safeNum(p.price_per_kg);

                    return {
                      ...p,
                      stock,
                      price,
                      value: stock * price,
                    };
                  })
                  .sort((a, b) => b.value - a.value)
                  .map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-medium text-slate-900">
                        {p.name}
                      </td>

                      <td className="py-3 pr-4">
                        {formatStock(p)}
                      </td>

                      <td className="py-3 pr-4">
                        {formatPrice(p)}
                      </td>

                      <td className="py-3 font-semibold">
                        {formatINR(p.value)}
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

function TableSkeleton({
  rows = 8,
  cols = 4,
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