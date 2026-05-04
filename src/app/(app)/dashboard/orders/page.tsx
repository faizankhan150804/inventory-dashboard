"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

type FilterRange = "today" | "7d" | "30d";

type PaymentStatus = "all" | "paid" | "unpaid" | "partial" | "credit";
type OrderStatus =
  | "all"
  | "pending"
  | "confirmed"
  | "delivered"
  | "cancelled";

type OrderItem = {
  id: string;
  product_id: string | null;
  quantity: number | null;
  price: number | null;
  subtotal: number | null;
  products?:
    | {
        name: string | null;
      }
    | {
        name: string | null;
      }[]
    | null;
};
type CustomerObj =
  | {
      name: string | null;
    }
  | {
      name: string | null;
    }[]
  | null;

type OrderRowFromDb = {
  id: string;
  order_number: string | null;
  order_date: string | null;
  total_amount: number | null;
  payment_status: string | null;
  status: string | null;
  created_at: string | null;
  customers?: CustomerObj;
  order_items?: OrderItem[] | null;
};

type GroupedOrder = {
  id: string;
  order_number: string;
  customer_name: string;
  order_date: string;
  total_amount: number;
  payment_status: string;
  status: string;
  items: {
    id: string;
    item_name: string;
    quantity_kg: number;
    price_per_kg: number;
    subtotal: number;
  }[];
};

export default function OrdersPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [range, setRange] = useState<FilterRange>("today");
  const [paymentFilter, setPaymentFilter] = useState<PaymentStatus>("all");
  const [statusFilter, setStatusFilter] = useState<OrderStatus>("all");

  const [orders, setOrders] = useState<GroupedOrder[]>([]);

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

  useEffect(() => {
    void fetchOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range]);

  async function fetchOrders() {
    setLoading(true);
    setError(null);

    const { data: userRes, error: userErr } = await supabase.auth.getUser();

    if (userErr || !userRes?.user) {
      router.push("/login");
      return;
    }

    try {
const { data, error } = await supabase
  .from("orders")
  .select(`
    id,
    order_number,
    order_date,
    total_amount,
    payment_status,
    status,
    created_at,
    customers!orders_customer_id_fkey(name),
    order_items(
      id,
      product_id,
      quantity,
      price,
      subtotal,
      products(name)
    )
  `)
  .gte("order_date", startDate)
  .lte("order_date", todayStr)
  .order("order_date", { ascending: false })
  .order("created_at", { ascending: false });

      if (error) throw new Error(error.message);

      const mapped: GroupedOrder[] = ((data ?? []) as OrderRowFromDb[]).map(
        (order) => ({
          id: order.id,
          order_number: order.order_number ?? `ORD-${order.id.slice(0, 8)}`,
          customer_name: getCustomerName(order.customers),
          order_date: order.order_date ?? "-",
          total_amount: Number(order.total_amount ?? 0),
          payment_status: order.payment_status ?? "pending",
          status: order.status ?? "pending",
        items: (order.order_items ?? []).map((item) => ({
  id: item.id,
  item_name: Array.isArray(item.products)
    ? item.products[0]?.name ?? "Unnamed Item"
    : item.products?.name ?? "Unnamed Item",
  quantity_kg: Number(item.quantity ?? 0),
  price_per_kg: Number(item.price ?? 0),
  subtotal: Number(item.subtotal ?? 0),
})),
        })
      );

      setOrders(mapped);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load orders");
    } finally {
      setLoading(false);
    }
  }

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const matchesSearch =
        !search.trim() ||
        order.order_number.toLowerCase().includes(search.toLowerCase()) ||
        order.customer_name.toLowerCase().includes(search.toLowerCase()) ||
        order.items.some((item) =>
          item.item_name.toLowerCase().includes(search.toLowerCase())
        );

      const matchesPayment =
        paymentFilter === "all" ||
        order.payment_status.toLowerCase() === paymentFilter;

      const matchesStatus =
        statusFilter === "all" || order.status.toLowerCase() === statusFilter;

      return matchesSearch && matchesPayment && matchesStatus;
    });
  }, [orders, paymentFilter, search, statusFilter]);

  return (
    <div className="space-y-6 rounded-[32px] bg-gradient-to-br from-slate-100 via-white to-indigo-50/60 p-1">
      <section className="rounded-[28px] border border-white/70 bg-white/85 p-5 shadow-[0_12px_40px_-18px_rgba(15,23,42,0.25)] backdrop-blur">
        <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Orders</h1>
            <p className="mt-1 text-sm text-slate-500">
              Filter orders by date, payment, status, and customer.
            </p>
          </div>

          <button
            onClick={() => void fetchOrders()}
            className="rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order no, customer, item"
            className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-400"
          />

          <select
            value={range}
            onChange={(e) => setRange(e.target.value as FilterRange)}
            className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-400"
          >
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value as PaymentStatus)}
            className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-400"
          >
            <option value="all">All Payments</option>
            <option value="paid">Paid</option>
            <option value="unpaid">Unpaid</option>
            <option value="partial">Partial</option>
            <option value="credit">Credit</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as OrderStatus)}
            className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-slate-400"
          >
            <option value="all">All Status</option>
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="delivered">Delivered</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="rounded-[28px] border border-white/70 bg-white/85 p-5 shadow-[0_12px_40px_-18px_rgba(15,23,42,0.25)] backdrop-blur">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Orders Table
            </h2>
            <p className="text-sm text-slate-500">
              One order can show multiple item rows.
            </p>
          </div>

          <div className="text-sm text-slate-500">
            {loading ? "Loading..." : `${filteredOrders.length} order(s)`}
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-sm text-slate-500">Loading orders...</div>
        ) : filteredOrders.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-slate-200 bg-gradient-to-br from-slate-50 to-white px-4 py-10 text-center text-sm text-slate-500">
            No orders found for the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full border-separate border-spacing-0 text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="px-3 py-3 font-medium">Order No</th>
                  <th className="px-3 py-3 font-medium">Customer</th>
                  <th className="px-3 py-3 font-medium">Item</th>
                  <th className="px-3 py-3 font-medium">Qty</th>
                  <th className="px-3 py-3 font-medium">Price/Kg</th>
                  <th className="px-3 py-3 font-medium">Amount</th>
                  <th className="px-3 py-3 font-medium">Payment</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">Date</th>
                  <th className="px-3 py-3 font-medium">Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredOrders.map((order) =>
                  order.items.length > 0 ? (
                    order.items.map((item, index) => {
                      const isFirstRow = index === 0;

                      return (
                        <tr
                          key={`${order.id}-${item.id}`}
                          className="border-b border-slate-100 text-slate-700"
                        >
                          <td className="px-3 py-3 font-medium">
                            {isFirstRow ? order.order_number : ""}
                          </td>

                          <td className="px-3 py-3">
                            {isFirstRow ? order.customer_name : ""}
                          </td>

                          <td className="px-3 py-3">{item.item_name}</td>

                          <td className="px-3 py-3">
                            {formatNumber(item.quantity_kg)} kgs
                          </td>

                          <td className="px-3 py-3">
                            ₹ {formatNumber(item.price_per_kg)}/-
                          </td>

                          <td className="px-3 py-3">
                            ₹ {formatNumber(item.subtotal)}/-
                          </td>

                          <td className="px-3 py-3">
                            {isFirstRow ? (
                              <PaymentBadge status={order.payment_status} />
                            ) : (
                              ""
                            )}
                          </td>

                          <td className="px-3 py-3">
                            {isFirstRow ? (
                              <StatusBadge status={order.status} />
                            ) : (
                              ""
                            )}
                          </td>

                          <td className="px-3 py-3">
                            {isFirstRow ? formatDisplayDate(order.order_date) : ""}
                          </td>

                          <td className="px-3 py-3">
                            {isFirstRow ? (
                              <button
                                onClick={() => router.push(`/orders/${order.id}`)}
                                className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-slate-800"
                              >
                                View
                              </button>
                            ) : (
                              ""
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr
                      key={order.id}
                      className="border-b border-slate-100 text-slate-700"
                    >
                      <td className="px-3 py-3 font-medium">{order.order_number}</td>
                      <td className="px-3 py-3">{order.customer_name}</td>
                      <td className="px-3 py-3">-</td>
                      <td className="px-3 py-3">0 kgs</td>
                      <td className="px-3 py-3">₹ 0/-</td>
                      <td className="px-3 py-3">
                        ₹ {formatNumber(order.total_amount)}/-
                      </td>
                      <td className="px-3 py-3">
                        <PaymentBadge status={order.payment_status} />
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={order.status} />
                      </td>
                      <td className="px-3 py-3">
                        {formatDisplayDate(order.order_date)}
                      </td>
                      <td className="px-3 py-3">
                        <button
                          onClick={() => router.push(`/orders/${order.id}`)}
                          className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-slate-800"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function getCustomerName(customers?: CustomerObj) {
  if (Array.isArray(customers)) {
    return customers[0]?.name ?? "-";
  }
  return customers?.name ?? "-";
}

function PaymentBadge({ status }: { status: string }) {
  const value = status.toUpperCase();

  let cls = "bg-slate-100 text-slate-700 border border-slate-200";

  if (value === "PAID") {
    cls = "bg-emerald-50 text-emerald-700 border border-emerald-200";
  } else if (value === "UNPAID") {
    cls = "bg-red-50 text-red-700 border border-red-200";
  } else if (value === "PARTIAL") {
    cls = "bg-amber-50 text-amber-700 border border-amber-200";
  } else if (value === "CREDIT") {
    cls = "bg-blue-50 text-blue-700 border border-blue-200";
  }

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${cls}`}
    >
      {status}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const value = status.toUpperCase();

  let cls = "bg-slate-100 text-slate-700 border border-slate-200";

  if (value === "DELIVERED") {
    cls = "bg-emerald-50 text-emerald-700 border border-emerald-200";
  } else if (value === "PENDING") {
    cls = "bg-amber-50 text-amber-700 border border-amber-200";
  } else if (value === "CONFIRMED") {
    cls = "bg-blue-50 text-blue-700 border border-blue-200";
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

function formatDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function formatDisplayDate(dateStr: string) {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatNumber(value: number) {
  return Math.round(value).toLocaleString("en-IN");
}