"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import AISmartInsights from "@/components/analytics/AISmartInsights";
import AdminAssistantChat from "@/components/ai/AdminAssistantChat";
import { computeInventoryIntelligence } from "@/lib/inventoryIntelligence";

type FilterRange = "today" | "7d" | "30d";

type ProductRow = {
  id: string;
  name: string | null;
  stock_kg: number | null;
  stock_packets: number | null;
  packet_weight: number | null;
  weight_mode: "variable" | "fixed" | null;
  low_stock_threshold: number | null;
  price_per_kg: number | null;
  cost_price: number | null;
  unit_type: string | null;
  created_at: string | null;
};

type SaleRow = {
  id: string;
  product_id: string | null;
  sale_date: string | null;
  quantity_kg: number | null;
  selling_price_per_kg: number | null;
  created_at: string | null;
  customer_id: string | null;
  sale_source: string | null;
  order_id: string | null;
  notes: string | null;
};

type OrderRow = {
  id: string;
  status: string | null;
  total_amount: number | null;
  created_at: string | null;
  order_date?: string | null;
  order_number?: string | null;
  customers?:
    | {
        name: string | null;
      }
    | {
        name: string | null;
      }[]
    | null;
};

type DashboardData = {
  products: ProductRow[];
  sales: SaleRow[];
  healthSales: SaleRow[];
  orders: OrderRow[];
};

export default function DashboardPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<FilterRange>("today");
  const [data, setData] = useState<DashboardData>({
  products: [],
  sales: [],
  healthSales: [],
  orders: [],
});
  const [error, setError] = useState<string | null>(null);

  const today = new Date();
  const todayStr = formatDate(today);

  const startDate = useMemo(() => {
    const d = new Date();

    if (range === "today") return formatDate(d);

    if (range === "7d") {
      d.setDate(d.getDate() - 6);
      return formatDate(d);
    }

    d.setDate(d.getDate() - 29);
    return formatDate(d);
  }, [range]);

  const dayBuckets = useMemo(() => {
    const days: string[] = [];
    const start = new Date(startDate);
    const end = new Date(todayStr);

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      days.push(formatDate(d));
    }

    return days;
  }, [startDate, todayStr]);

  const metrics = useMemo(() => {
    const products = data.products;

    const sales = data.sales.filter(
      (s) => s.sale_date && s.sale_date >= startDate && s.sale_date <= todayStr
    );

    const orders = data.orders.filter((o) => {
      const d = o.order_date ?? o.created_at ?? "";
      return d >= startDate && d <= todayStr;
    });

    const totalStockKg = products.reduce(
      (sum, p) => sum + Number(p.stock_kg ?? 0),
      0
    );

    const totalInventoryValue = products.reduce((sum, p) => {
      const stock = Number(p.stock_kg ?? 0);
      const price = Number(p.price_per_kg ?? 0);
      return sum + stock * price;
    }, 0);

    const lowStockItems = products.filter((p) => {
      const stock = Number(p.stock_kg ?? 0);
      const threshold = Number(p.low_stock_threshold ?? 0);
      return threshold > 0 && stock <= threshold;
    }).length;

    const totalSalesQty = sales.reduce(
      (sum, s) => sum + Number(s.quantity_kg ?? 0),
      0
    );

    const totalSalesAmount = sales.reduce((sum, s) => {
      const qty = Number(s.quantity_kg ?? 0);
      const price = Number(s.selling_price_per_kg ?? 0);
      return sum + qty * price;
    }, 0);

    const todaySalesAmount = data.sales
      .filter((s) => s.sale_date === todayStr)
      .reduce((sum, s) => {
        const qty = Number(s.quantity_kg ?? 0);
        const price = Number(s.selling_price_per_kg ?? 0);
        return sum + qty * price;
      }, 0);

    const todaySalesQty = data.sales
      .filter((s) => s.sale_date === todayStr)
      .reduce((sum, s) => sum + Number(s.quantity_kg ?? 0), 0);

    const totalOrders = orders.length;

   const pendingOrders = data.orders.filter((o) => {
  const status = (o.status ?? "").toUpperCase();
  return (
    status === "NEW" ||
    status === "CONFIRMED" ||
    status === "PROCESSING"
  );
}).length;

    const deliveredOrders = data.orders.filter((o) => {
      const status = (o.status ?? "").toUpperCase();
      return status === "DELIVERED";
    }).length;

    const estimatedProfit = sales.reduce((sum, s) => {
      const qty = Number(s.quantity_kg ?? 0);
      const salePrice = Number(s.selling_price_per_kg ?? 0);
      const product = products.find((p) => p.id === s.product_id);
      const costPrice = Number(product?.cost_price ?? 0);
      return sum + qty * Math.max(salePrice - costPrice, 0);
    }, 0);

    return {
      totalStockKg,
      totalInventoryValue,
      lowStockItems,
      totalSalesQty,
      totalSalesAmount,
      todaySalesAmount,
      todaySalesQty,
      totalOrders,
      pendingOrders,
      deliveredOrders,
      estimatedProfit,
    };
  }, [data, startDate, todayStr]);

  const salesTrend = useMemo(() => {
    return dayBuckets.map((day) => {
      const total = data.sales
        .filter((s) => s.sale_date === day)
        .reduce((sum, s) => {
          const qty = Number(s.quantity_kg ?? 0);
          const price = Number(s.selling_price_per_kg ?? 0);
          return sum + qty * price;
        }, 0);

      return {
        day,
        label: shortDate(day),
        value: total,
      };
    });
  }, [data.sales, dayBuckets]);

  const topProductsByValue = useMemo(() => {
    return [...data.products]
      .map((p) => ({
        ...p,
        inventory_value: Number(p.stock_kg ?? 0) * Number(p.price_per_kg ?? 0),
      }))
      .sort((a, b) => b.inventory_value - a.inventory_value)
      .slice(0, 5);
  }, [data.products]);

  const lowStockProducts = useMemo(() => {
    return [...data.products]
      .filter((p) => {
        const stock = Number(p.stock_kg ?? 0);
        const threshold = Number(p.low_stock_threshold ?? 0);
        return threshold > 0 && stock <= threshold;
      })
      .sort(
        (a, b) =>
          Number(a.stock_kg ?? 0) /
            Math.max(Number(a.low_stock_threshold ?? 1), 1) -
          Number(b.stock_kg ?? 0) /
            Math.max(Number(b.low_stock_threshold ?? 1), 1)
      )
      .slice(0, 6);
  }, [data.products]);

  const recentOrders = useMemo(() => {
    return [...data.orders]
      .sort((a, b) => {
        const da = a.order_date ?? a.created_at ?? "";
        const db = b.order_date ?? b.created_at ?? "";
        return db.localeCompare(da);
      })
      .slice(0, 6);
  }, [data.orders]);
const stockStatusBreakdown = useMemo(() => {
  const intelligence = computeInventoryIntelligence({
    products: data.products,
    sales: data.healthSales,
  });

  const healthy = intelligence.filter(
    (p) => p.health_status === "healthy"
  ).length;

  const low = intelligence.filter(
    (p) =>
      p.health_status === "low" ||
      p.health_status === "critical"
  ).length;

  const overstock = intelligence.filter(
    (p) => p.health_status === "overstock"
  ).length;

  const slowMoving = intelligence.filter(
    (p) => p.health_status === "slow_moving"
  ).length;

  return [
    { label: "Healthy", value: healthy },
    { label: "Low Stock", value: low },
    { label: "Overstock", value: overstock },
    { label: "Slow Moving", value: slowMoving },
  ];
}, [data.products, data.healthSales]);
  useEffect(() => {
    fetchDashboard();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

 async function fetchDashboard() {
    setLoading(true);
    setError(null);
      const healthStartDate = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return formatDate(d);
  })();

    const { data: userRes, error: userErr } = await supabase.auth.getUser();

    if (userErr || !userRes?.user) {
      router.push("/login");
      return;
    }

    setEmail(userRes.user.email ?? "");

    try {
      const productsPromise = supabase
        .from("products")
       .select(
  "id, name, stock_kg, stock_packets, packet_weight, weight_mode, low_stock_threshold, price_per_kg, cost_price, unit_type, created_at"
)
        .order("created_at", { ascending: false });

      const salesPromise = supabase
        .from("sales")
        .select(
          "id, product_id, sale_date, quantity_kg, selling_price_per_kg, created_at, customer_id, sale_source, order_id, notes"
        )
        .gte("sale_date", startDate)
        .lte("sale_date", todayStr)
        .order("sale_date", { ascending: true });
            const healthSalesPromise = supabase
  .from("sales")
  .select(
    "id, product_id, sale_date, quantity_kg, selling_price_per_kg, created_at, customer_id, sale_source, order_id, notes"
  )
  .gte("sale_date", healthStartDate)
  .lte("sale_date", todayStr)
  .order("sale_date", { ascending: true });


      const ordersPromise = supabase
        .from("orders")
        .select(
          "id, status, total_amount, created_at, order_date, order_number, customers!orders_customer_id_fkey(name)"
        )
        .order("created_at", { ascending: false })
        .limit(50);
    
      const [productsRes, salesRes, healthSalesRes, ordersRes] = await Promise.all([
  productsPromise,
  salesPromise,
  healthSalesPromise,
  ordersPromise,
]);
if (healthSalesRes.error) {
  throw new Error(`Health sales error: ${healthSalesRes.error.message}`);
}

      if (productsRes.error) {
        throw new Error(`Products error: ${productsRes.error.message}`);
      }
      if (salesRes.error) {
        throw new Error(`Sales error: ${salesRes.error.message}`);
      }
      if (ordersRes.error) {
        throw new Error(`Orders error: ${ordersRes.error.message}`);
      }

      setData({
  products: (productsRes.data ?? []) as ProductRow[],
  sales: (salesRes.data ?? []) as SaleRow[],
  healthSales: (healthSalesRes.data ?? []) as SaleRow[],
  orders: (ordersRes.data ?? []) as OrderRow[],
});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/login");
  }

    return (
    <div className="grid gap-6 rounded-[32px] bg-gradient-to-br from-slate-100 via-white to-indigo-50/60 p-1">
      <section className="relative overflow-hidden rounded-[30px] border border-white/50 bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 px-5 py-6 text-white shadow-[0_20px_60px_-20px_rgba(15,23,42,0.55)] sm:px-6">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -right-10 top-0 h-40 w-40 rounded-full bg-white/10 blur-3xl" />
          <div className="absolute bottom-0 left-10 h-32 w-32 rounded-full bg-indigo-400/20 blur-3xl" />
        </div>

        <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="inline-flex rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white/80 backdrop-blur">
              Live Business Dashboard
            </p>
            <h1 className="mt-3 text-2xl font-bold sm:text-3xl">
              Dashboard Overview
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Monitor sales, inventory, orders, alerts, and profitability in one place.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="rounded-2xl bg-indigo-400/30 px-4 py-3 text-sm">
              <div className="font-medium">{email || "User"}</div>
              <div className="text-xs text-slate-300">Signed in</div>
            </div>

            <div className="flex rounded-2xl bg-indigo-400/20 p-1">
              <RangeButton
                active={range === "today"}
                onClick={() => setRange("today")}
                label="Today"
              />
              <RangeButton
                active={range === "7d"}
                onClick={() => setRange("7d")}
                label="7 Days"
              />
              <RangeButton
                active={range === "30d"}
                onClick={() => setRange("30d")}
                label="30 Days"
              />
            </div>

            <button
              onClick={fetchDashboard}
              disabled={loading}
              className="rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-slate-900 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>

            <button
              onClick={handleLogout}
              className="rounded-2xl border border-white/20 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              Logout
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section>
        <AISmartInsights />
      </section>

      <AdminAssistantChat />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Total Sales Today"
          value={`₹ ${formatINR(metrics.todaySalesAmount)}`}
          sub={`${formatNumber(metrics.todaySalesQty)} kg sold today`}
        />
        <MetricCard
          title="Total Stock Available"
          value={`${formatNumber(metrics.totalStockKg)} kg`}
          sub="Current stock across all products"
        />
        <MetricCard
          title="Inventory Value"
          value={`₹ ${formatINR(metrics.totalInventoryValue)}`}
          sub="Current stock value"
        />
        <MetricCard
          title="Estimated Profit"
          value={`₹ ${formatINR(metrics.estimatedProfit)}`}
          sub={`${rangeLabel(range)} estimated gross profit`}
        />
        <MetricCard
          title="Low Stock Items"
          value={String(metrics.lowStockItems)}
          sub="Products needing attention"
        />
        <MetricCard
          title="Orders"
          value={String(metrics.totalOrders)}
          sub={`${rangeLabel(range)} total orders`}
        />
        <MetricCard
          title="Pending Deliveries"
          value={String(metrics.pendingOrders)}
          sub="Pending + processing orders"
        />
        <MetricCard
          title="Delivered Orders"
          value={String(metrics.deliveredOrders)}
          sub="Completed deliveries"
        />
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-8 rounded-[28px] border border-white/70 bg-white/85 p-5 shadow-[0_12px_40px_-18px_rgba(15,23,42,0.25)] backdrop-blur">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Sales Trend
              </h2>
              <p className="text-sm text-slate-500">
                {rangeLabel(range)} sales amount overview
              </p>
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-sm text-slate-500">Loading chart...</div>
          ) : (
            <MiniBarChart data={salesTrend} />
          )}
        </div>

        <div className="xl:col-span-4 rounded-[28px] border border-white/70 bg-white/85 p-5 shadow-[0_12px_40px_-18px_rgba(15,23,42,0.25)] backdrop-blur">
          <h2 className="text-lg font-semibold text-slate-900">
            Stock Status
          </h2>
          <p className="text-sm text-slate-500">
            Healthy vs low stock vs overstock
          </p>

          <div className="mt-5 space-y-4">
            {stockStatusBreakdown.map((item) => (
              <ProgressRow
                key={item.label}
                label={item.label}
                value={item.value}
                total={Math.max(data.products.length, 1)}
              />
            ))}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-6 rounded-[28px] border border-white/70 bg-white/85 p-5 shadow-[0_12px_40px_-18px_rgba(15,23,42,0.25)] backdrop-blur">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Low Stock Alerts
              </h2>
              <p className="text-sm text-slate-500">
                Products at or below threshold
              </p>
            </div>

            <button
              onClick={() => router.push("/products")}
              className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-medium text-white"
            >
              Open Products
            </button>
          </div>

          {lowStockProducts.length === 0 ? (
            <EmptyState text="No low stock items right now." />
          ) : (
            <div className="space-y-3">
              {lowStockProducts.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {p.name ?? "Unnamed Product"}
                      </p>
                      <p className="text-sm text-slate-500">
                        Unit: {p.unit_type ?? "kg"}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-sm text-slate-500">Stock</p>
                      <p className="font-semibold text-slate-900">
                        {formatNumber(Number(p.stock_kg ?? 0))}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-sm text-slate-500">Threshold</p>
                      <p className="font-semibold text-slate-900">
                        {formatNumber(Number(p.low_stock_threshold ?? 0))}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="xl:col-span-6 rounded-[28px] border border-white/70 bg-white/85 p-5 shadow-[0_12px_40px_-18px_rgba(15,23,42,0.25)] backdrop-blur">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Top Products by Inventory Value
              </h2>
              <p className="text-sm text-slate-500">
                Highest capital tied in stock
              </p>
            </div>
          </div>

          {topProductsByValue.length === 0 ? (
            <EmptyState text="No product data available." />
          ) : (
            <div className="space-y-4">
              {topProductsByValue.map((p) => (
                <ValueRow
                  key={p.id}
                  name={p.name ?? "Unnamed Product"}
                  stock={Number(p.stock_kg ?? 0)}
                  value={p.inventory_value}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-8 rounded-[28px] border border-white/70 bg-white/85 p-5 shadow-[0_12px_40px_-18px_rgba(15,23,42,0.25)] backdrop-blur">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Recent Orders
              </h2>
              <p className="text-sm text-slate-500">
                Latest order activity
              </p>
            </div>

            <button
              onClick={() => router.push("/orders")}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700"
            >
              Open Orders
            </button>
          </div>

          {recentOrders.length === 0 ? (
            <EmptyState text="No recent orders found." />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="px-3 py-3 font-medium">Order</th>
                    <th className="px-3 py-3 font-medium">Customer</th>
                    <th className="px-3 py-3 font-medium">Status</th>
                    <th className="px-3 py-3 font-medium">Amount</th>
                    <th className="px-3 py-3 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.map((order) => {
                    const customerName = Array.isArray(order.customers)
                      ? order.customers[0]?.name ?? "-"
                      : order.customers?.name ?? "-";

                    const status = order.status ?? "UNKNOWN";
                    const date = order.order_date ?? order.created_at ?? "-";

                    return (
                      <tr
                        key={order.id}
                        className="border-b border-slate-100 text-slate-700"
                      >
                        <td className="px-3 py-3 font-medium">
                          {order.order_number ?? order.id.slice(0, 8)}
                        </td>
                        <td className="px-3 py-3">{customerName}</td>
                        <td className="px-3 py-3">
                          <StatusBadge status={status} />
                        </td>
                        <td className="px-3 py-3">
                          ₹ {formatINR(Number(order.total_amount ?? 0))}
                        </td>
                        <td className="px-3 py-3">
                          {date !== "-" ? shortDate(date) : "-"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="xl:col-span-4 rounded-[28px] border border-white/70 bg-white/85 p-5 shadow-[0_12px_40px_-18px_rgba(15,23,42,0.25)] backdrop-blur">
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-slate-900">
              Quick Actions
            </h2>
            <p className="text-sm text-slate-500">
              Open common workflow pages fast
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1">
            <ActionButton
              title="Add Product"
              desc="Create a new stock item"
              onClick={() => router.push("/products/add")}
            />
            <ActionButton
              title="View Products"
              desc="Check stock and prices"
              onClick={() => router.push("/products")}
            />
            <ActionButton
              title="Open Orders"
              desc="Review customer orders"
              onClick={() => router.push("/orders")}
            />
            <ActionButton
              title="Open Sales"
              desc="Check sales records"
              onClick={() => router.push("/sales")}
            />
          </div>
        </div>
      </section>
    </div>
  );
}

function RangeButton({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-xl px-3 py-2 text-sm font-medium transition ${
        active ? "bg-white text-slate-900" : "text-white hover:bg-white/10"
      }`}
    >
      {label}
    </button>
  );
}

function MetricCard({
  title,
  value,
  sub,
}: {
  title: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="group rounded-[28px] border border-white/70 bg-white/80 p-5 shadow-[0_12px_40px_-18px_rgba(15,23,42,0.35)] backdrop-blur transition hover:-translate-y-0.5 hover:shadow-[0_20px_50px_-20px_rgba(79,70,229,0.35)]">
      <div className="mb-4 h-10 w-10 rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-700" />
      <p className="text-sm font-medium text-slate-500">{title}</p>
      <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-2 text-xs leading-5 text-slate-500">{sub}</p>
    </div>
  );
}

function ProgressRow({
  label,
  value,
  total,
}: {
  label: string;
  value: number;
  total: number;
}) {
  const percent = Math.min((value / total) * 100, 100);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="text-slate-500">
          {value} / {total}
        </span>
      </div>
      <div className="h-3 w-full rounded-full bg-slate-100">
        <div
          className="h-3 rounded-full bg-slate-900 transition-all"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

function MiniBarChart({
  data,
}: {
  data: { day: string; label: string; value: number }[];
}) {
  const max = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="space-y-4">
      <div className="flex h-64 items-end gap-3 rounded-[24px] border border-slate-100 bg-gradient-to-b from-white to-slate-50 p-4">
        {data.map((item) => {
          const height = Math.max(
            (item.value / max) * 100,
            item.value > 0 ? 8 : 2
          );

          return (
            <div
              key={item.day}
              className="flex flex-1 flex-col items-center justify-end gap-2"
            >
              <div className="text-[10px] text-slate-500">
                {item.value > 0 ? `₹${formatCompact(item.value)}` : "0"}
              </div>
              <div
                className="w-full rounded-t-xl bg-gradient-to-t from-slate-900 via-indigo-800 to-indigo-500 transition-all"
                style={{ height: `${height}%` }}
                title={`${item.label}: ₹ ${formatINR(item.value)}`}
              />
              <div className="text-[11px] text-slate-500">{item.label}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ValueRow({
  name,
  stock,
  value,
}: {
  name: string;
  stock: number;
  value: number;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-slate-900">{name}</p>
          <p className="text-sm text-slate-500">
            {formatNumber(stock)} kg in stock
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm text-slate-500">Value</p>
          <p className="font-semibold text-slate-900">₹ {formatINR(value)}</p>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const value = status.toUpperCase();

  let cls = "bg-slate-100 text-slate-700 border border-slate-200";

  if (value === "NEW") {
    cls = "bg-blue-50 text-blue-700 border border-blue-200";
  } else if (value === "CONFIRMED") {
    cls = "bg-emerald-50 text-emerald-700 border border-emerald-200";
  } else if (value === "PROCESSING") {
    cls = "bg-amber-50 text-amber-700 border border-amber-200";
  } else if (value === "DELIVERED") {
    cls = "bg-green-50 text-green-700 border border-green-200";
  } else if (value === "CANCELLED") {
    cls = "bg-red-50 text-red-700 border border-red-200";
  }

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${cls}`}
    >
      {status}
    </span>
  );
}

function ActionButton({
  title,
  desc,
  onClick,
}: {
  title: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="rounded-[24px] border border-white/70 bg-gradient-to-br from-white to-slate-50 p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
    >
      <p className="font-semibold text-slate-900">{title}</p>
      <p className="mt-1 text-sm leading-5 text-slate-500">{desc}</p>
    </button>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-[24px] border border-dashed border-slate-200 bg-gradient-to-br from-slate-50 to-white px-4 py-10 text-center text-sm text-slate-500">
      {text}
    </div>
  );
}

function formatDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function shortDate(dateStr: string) {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
}

function formatINR(value: number) {
  return Math.round(value).toLocaleString("en-IN");
}

function formatNumber(value: number) {
  return Math.round(value).toLocaleString("en-IN");
}

function rangeLabel(range: FilterRange) {
  if (range === "today") return "Today";
  if (range === "7d") return "Last 7 days";
  return "Last 30 days";
}

function formatCompact(value: number) {
  if (value >= 10000000) return `${(value / 10000000).toFixed(1)}Cr`;
  if (value >= 100000) return `${(value / 100000).toFixed(1)}L`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  return `${Math.round(value)}`;
}