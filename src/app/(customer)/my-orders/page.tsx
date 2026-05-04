"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import PaymentButton from "@/components/payment/PaymentButton";
type ProductMap = Record<string, string>;

type OrderItem = {
  id: string;
  order_id: string;
  product_id: string | null;
  quantity: number | null;
  price: number | null;
  subtotal: number | null;
};

type Order = {
  id: string;
  order_number: string | null;
  status: string | null;
  total_amount: number | null;
  payment_method: string | null;
  payment_status?: string | null;
  order_date: string | null;
  created_at: string | null;
};

export default function MyOrdersPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderItemsMap, setOrderItemsMap] = useState<Record<string, OrderItem[]>>({});
  const [productMap, setProductMap] = useState<ProductMap>({});
  const [debugInfo, setDebugInfo] = useState<string>("");
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState<string>("");
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [showDebug, setShowDebug] = useState(false);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(value);
  };

  const formatDate = (value: string | null) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getStatusClasses = (status: string | null) => {
    const s = (status || "").toUpperCase();

    if (s === "DELIVERED") {
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    }

    if (s === "PROCESSING") {
      return "bg-blue-50 text-blue-700 border-blue-200";
    }

    if (s === "NEW" || s === "PENDING") {
      return "bg-amber-50 text-amber-700 border-amber-200";
    }

    if (s === "CANCELLED") {
      return "bg-red-50 text-red-700 border-red-200";
    }

    return "bg-slate-50 text-slate-700 border-slate-200";
  };

  const loadOrders = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setPageError(null);
      setDebugInfo("");

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        setPageError("User not found. Please login again.");
        return;
      }

      setDebugInfo(`Logged in user: ${user.id}`);

      const { data: customer, error: customerError } = await supabase
        .from("customers")
        .select("id, name, auth_user_id")
        .eq("auth_user_id", user.id)
        .single();

      if (customerError || !customer) {
        setPageError("Customer profile not found for this login.");
        return;
      }

      setCustomerId(customer.id);
      setCustomerName(customer.name ?? "Customer");

      setDebugInfo(
        `Logged in user: ${user.id} | Customer found: ${customer.id} (${customer.name ?? "No name"})`
      );

      const { data: ordersData, error: ordersError } = await supabase
        .from("orders")
        .select("id, order_number, status, total_amount, payment_method, payment_status, order_date, created_at")
        .eq("customer_id", customer.id)
        .eq("is_deleted_by_customer", false)
        .order("created_at", { ascending: false });

      if (ordersError) {
        setPageError(`Orders error: ${ordersError.message}`);
        return;
      }

      const safeOrders = (ordersData ?? []) as Order[];
      setOrders(safeOrders);

      if (safeOrders.length === 0) {
        setDebugInfo(
          `Logged in user: ${user.id} | Customer found: ${customer.id} | No orders found for this customer`
        );
        setOrderItemsMap({});
        setProductMap({});
        return;
      }

      const orderIds = safeOrders.map((o) => o.id);

      const { data: itemsData, error: itemsError } = await supabase
        .from("order_items")
        .select("id, order_id, product_id, quantity, price, subtotal")
        .in("order_id", orderIds);

      if (itemsError) {
        setPageError(`Order items error: ${itemsError.message}`);
        return;
      }

      const safeItems = (itemsData ?? []) as OrderItem[];

      const grouped: Record<string, OrderItem[]> = {};
      for (const item of safeItems) {
        if (!grouped[item.order_id]) grouped[item.order_id] = [];
        grouped[item.order_id].push(item);
      }
      setOrderItemsMap(grouped);

      const productIds = Array.from(
        new Set(
          safeItems
            .map((item) => item.product_id)
            .filter((id): id is string => Boolean(id))
        )
      );

      if (productIds.length > 0) {
        const { data: productsData, error: productsError } = await supabase
          .from("products")
          .select("id, name")
          .in("id", productIds);

        if (productsError) {
          setPageError(`Products error: ${productsError.message}`);
          return;
        }

        const map: ProductMap = {};
        for (const product of productsData ?? []) {
          map[product.id] = product.name ?? "Product";
        }
        setProductMap(map);
      } else {
        setProductMap({});
      }

      setDebugInfo(
        `Logged in user: ${user.id} | Customer found: ${customer.id} | Orders: ${safeOrders.length} | Items: ${safeItems.length}`
      );
    } catch (error) {
      console.error(error);
      setPageError("Something went wrong while loading orders.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const totalOrders = useMemo(() => orders.length, [orders]);

  const activeOrders = useMemo(() => {
    return orders.filter((order) => {
      const s = (order.status || "").toUpperCase();
      return s === "NEW" || s === "PENDING" || s === "PROCESSING";
    }).length;
  }, [orders]);

  const deliveredOrders = useMemo(() => {
    return orders.filter(
      (order) => (order.status || "").toUpperCase() === "DELIVERED"
    ).length;
  }, [orders]);

  const totalOrderValue = useMemo(() => {
    return orders.reduce((sum, order) => sum + Number(order.total_amount || 0), 0);
  }, [orders]);

  const lastOrderDate = useMemo(() => {
    if (orders.length === 0) return "—";
    return formatDate(orders[0]?.order_date || orders[0]?.created_at);
  }, [orders]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <h1 className="text-2xl font-bold text-slate-900">Loading orders...</h1>
            <p className="mt-2 text-sm text-slate-500">
              Please wait while we load your order history.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-800 to-blue-900 p-6 text-white shadow-xl sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.25em] text-blue-200">
                Wholesale Customer Portal
              </p>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                My Orders
              </h1>
              <p className="mt-3 max-w-2xl text-sm text-slate-200 sm:text-base">
                Review your order history, track delivery progress, and manage your recent business activity.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => router.push("/shop")}
                className="rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-100"
              >
                Back to Shop
              </button>

              <button
                type="button"
                onClick={() => loadOrders(true)}
                disabled={refreshing}
                className="rounded-2xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {refreshing ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-white/15 bg-white/10 px-5 py-4 backdrop-blur-sm">
            <p className="text-xs uppercase tracking-widest text-slate-300">
              Customer
            </p>
            <p className="mt-1 text-2xl font-bold">{customerName || "Customer"}</p>
          </div>
        </div>

        {actionMessage && (
          <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-700 shadow-sm">
            {actionMessage}
          </div>
        )}

        {pageError && (
          <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-700 shadow-sm">
            {pageError}
          </div>
        )}

        <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Total Orders</p>
            <h2 className="mt-2 text-3xl font-bold text-slate-900">{totalOrders}</h2>
            <p className="mt-1 text-sm text-slate-500">All visible orders</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Active Orders</p>
            <h2 className="mt-2 text-3xl font-bold text-slate-900">{activeOrders}</h2>
            <p className="mt-1 text-sm text-slate-500">New, pending, or processing</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Delivered Orders</p>
            <h2 className="mt-2 text-3xl font-bold text-slate-900">{deliveredOrders}</h2>
            <p className="mt-1 text-sm text-slate-500">Completed orders</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Last Order</p>
            <h2 className="mt-2 text-xl font-bold text-slate-900">{lastOrderDate}</h2>
            <p className="mt-1 text-sm text-slate-500">Most recent order date</p>
          </div>
        </div>

        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Order History</h2>
            <p className="mt-1 text-sm text-slate-500">
              View all orders you have placed and the items inside each order.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => setShowDebug((prev) => !prev)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              {showDebug ? "Hide Debug" : "Show Debug"}
            </button>

          </div>
        </div>

        {showDebug && debugInfo && (
          <div className="mb-5 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-700 shadow-sm">
            {debugInfo}
          </div>
        )}

        {orders.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <h2 className="text-2xl font-bold text-slate-900">No orders found</h2>
            <p className="mt-2 text-slate-500">
              You have not placed any orders yet.
            </p>

            <button
              onClick={() => router.push("/shop")}
              className="mt-5 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Go to Shop
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {orders.map((order) => {
              const items = orderItemsMap[order.id] || [];

              return (
                <div
                  key={order.id}
                  className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
                >
                  <div className="border-b border-slate-200 px-5 py-4 sm:px-6">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                          Order Number
                        </p>
                        <h2 className="mt-1 text-xl font-bold text-slate-900">
                          {order.order_number || order.id.slice(0, 8)}
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                          Placed on {formatDate(order.order_date || order.created_at)}
                        </p>
                      </div>

                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <span
                          className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${getStatusClasses(
                            order.status
                          )}`}
                        >
                          {order.status || "Pending"}
                        </span>

                        <div className="rounded-2xl bg-slate-50 px-4 py-3">
                          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                            Total Amount
                          </p>
                          <p className="mt-1 text-lg font-bold text-slate-900">
                            {formatCurrency(Number(order.total_amount || 0))}
                          </p>
                        </div>

                    
                      </div>
                    </div>
                  </div>

                  <div className="px-5 py-5 sm:px-6">
                    <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="rounded-2xl bg-slate-50 p-4">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                          Payment Method
                        </p>
                        <p className="mt-1 text-base font-semibold text-slate-900">
                          {order.payment_method || "—"}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-slate-50 p-4">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                          Items Count
                        </p>
                        <p className="mt-1 text-base font-semibold text-slate-900">
                          {items.length}
                        </p>
                      </div>
                    </div>
                      {/* ✅ PASTE HERE */}
  <div className="mt-4">
    {(order.payment_status ?? "").toUpperCase() !== "PAID" && (
      <PaymentButton
        orderId={order.id}
        customerName={customerName}
      />
    )}
  </div>
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-sm">
                        <thead className="bg-slate-50">
                          <tr className="border-b border-slate-200 text-left">
                            <th className="px-4 py-3 font-semibold text-slate-600">Product</th>
                            <th className="px-4 py-3 font-semibold text-slate-600">Quantity</th>
                            <th className="px-4 py-3 font-semibold text-slate-600">Price</th>
                            <th className="px-4 py-3 font-semibold text-slate-600">Subtotal</th>
                          </tr>
                        </thead>

                        <tbody>
                          {items.length > 0 ? (
                            items.map((item) => (
                              <tr
                                key={item.id}
                                className="border-b border-slate-100 hover:bg-slate-50/70"
                              >
                                <td className="px-4 py-3 font-medium text-slate-900">
                                  {item.product_id
                                    ? productMap[item.product_id] || "Product"
                                    : "Product"}
                                </td>
                                <td className="px-4 py-3 text-slate-700">
                                  {item.quantity ?? 0}
                                </td>
                                <td className="px-4 py-3 text-slate-700">
                                  {formatCurrency(Number(item.price ?? 0))}
                                </td>
                                <td className="px-4 py-3 font-semibold text-slate-900">
                                  {formatCurrency(Number(item.subtotal ?? 0))}
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={4} className="px-4 py-4 text-slate-500">
                                No order items found.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {orders.length > 0 && (
          <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Order Summary</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Overall value of visible orders in your portal.
                </p>
              </div>

              <div className="text-left sm:text-right">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Total Order Value
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {formatCurrency(totalOrderValue)}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}