"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { recalculateOrderPayment } from "../../../lib/recalculateOrderPayment"; // change path if needed


type Order = {
  id: string;
  customer_id: string;
  order_number: string | null;
  status: string | null;
  total_amount: number;
  paid_amount: number | null;
  due_amount: number | null;
  order_date: string | null;
  created_at: string;
  payment_status: string | null;
  is_seen_by_admin: boolean | null;
};

type Customer = {
  id: string;
  name: string;
};

type Product = {
  id: string;
  name: string;
};

type OrderItem = {
  id: string;
  order_id: string;
  product_id: string;
  quantity: number;
  price: number;
  subtotal: number | null;
};

type OrderCard = Order & {
  customerName: string;
  normalizedStatus: string;
  normalizedPaymentStatus: string;
  items: Array<{
    id: string;
    productName: string;
    quantity: number;
    price: number;
    subtotal: number | null;
  }>;
};
type PaymentRow = {
  id: string;
  order_id: string;
  customer_id: string | null;
  amount: number;
  payment_method: PaymentMethod;
  payment_date: string | null;
};

type PaymentMethod = "CASH" | "UPI" | "BANK_TRANSFER" | "CREDIT" | "unknown";

function formatDate(dateValue: string | null) {
  if (!dateValue) return "—";

  const date = new Date(dateValue);
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatCurrency(value: number | null | undefined) {
  return `₹${Number(value ?? 0)}`;
}

function normalizeStatus(status: string | null | undefined) {
  return (status ?? "").trim().toUpperCase();
}

function normalizePaymentStatus(status: string | null | undefined) {
  return (status ?? "").trim().toUpperCase();
}

function getStatusBadgeClasses(status: string) {
  switch (status) {
    case "NEW":
      return "bg-blue-100 text-blue-700 border-blue-200";
    case "CONFIRMED":
      return "bg-emerald-100 text-emerald-700 border-emerald-200";
    case "PROCESSING":
      return "bg-amber-100 text-amber-700 border-amber-200";
    case "DELIVERED":
      return "bg-green-100 text-green-700 border-green-200";
    case "CANCELLED":
      return "bg-red-100 text-red-700 border-red-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

function getPaymentBadgeClasses(status: string) {
  switch (status) {
    case "PAID":
      return "bg-green-100 text-green-700";
    case "PARTIAL":
      return "bg-yellow-100 text-yellow-700";
    case "PENDING":
      return "bg-red-100 text-red-700";
    case "FAILED":
      return "bg-red-100 text-red-700";
    case "REFUNDED":
      return "bg-slate-100 text-slate-700";
    default:
      return "bg-slate-100 text-slate-700";
  }
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<OrderCard | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);
  const [showPaymentHistoryModal, setShowPaymentHistoryModal] = useState(false);
  const [paymentHistory, setPaymentHistory] = useState<PaymentRow[]>([]);
  const [paymentHistoryLoading, setPaymentHistoryLoading] = useState(false);

  const loadOrders = async () => {
    try {
      setLoading(true);
      setPageError(null);

      const { data: ordersData, error: ordersError } = await supabase
        .from("orders")
        .select(
          "id, customer_id, order_number, status, total_amount, paid_amount, due_amount, order_date, created_at, payment_status, is_seen_by_admin"
        )
        .order("created_at", { ascending: false });

      if (ordersError) {
        setPageError(ordersError.message);
        return;
      }

      const { data: customersData, error: customersError } = await supabase
        .from("customers")
        .select("id, name");

      if (customersError) {
        setPageError(customersError.message);
        return;
      }

      const { data: orderItemsData, error: orderItemsError } = await supabase
        .from("order_items")
        .select("id, order_id, product_id, quantity, price, subtotal");

      if (orderItemsError) {
        setPageError(orderItemsError.message);
        return;
      }

      const { data: productsData, error: productsError } = await supabase
        .from("products")
        .select("id, name");

      if (productsError) {
        setPageError(productsError.message);
        return;
      }

      const customerMap = new Map<string, string>(
        ((customersData ?? []) as Customer[]).map((customer) => [
          customer.id,
          customer.name,
        ])
      );

      const productMap = new Map<string, string>(
        ((productsData ?? []) as Product[]).map((product) => [
          product.id,
          product.name,
        ])
      );

      const itemsByOrder = new Map<string, OrderCard["items"]>();

      ((orderItemsData ?? []) as OrderItem[]).forEach((item) => {
        const orderId = String(item.order_id).trim();
        const existingItems = itemsByOrder.get(orderId) ?? [];

        existingItems.push({
          id: item.id,
          productName:
            productMap.get(String(item.product_id).trim()) ?? "Unknown Product",
          quantity: Number(item.quantity ?? 0),
          price: Number(item.price ?? 0),
          subtotal: item.subtotal,
        });

        itemsByOrder.set(orderId, existingItems);
      });

      const finalOrders: OrderCard[] = ((ordersData ?? []) as Order[]).map(
        (order) => ({
          ...order,
          normalizedStatus: normalizeStatus(order.status),
          normalizedPaymentStatus: normalizePaymentStatus(order.payment_status),
          customerName: customerMap.get(order.customer_id) ?? "Unknown Customer",
          items: itemsByOrder.get(String(order.id).trim()) ?? [],
        })
      );

      setOrders(finalOrders);
    } catch (error) {
      console.error("LOAD ORDERS ERROR:", error);
      setPageError("Something went wrong while loading orders.");
    } finally {
      setLoading(false);
    }
  };

  const filteredOrders = useMemo(() => {
    if (!searchTerm.trim()) return orders;

    return orders.filter((order) => {
      const q = searchTerm.toLowerCase();

      return (
        order.customerName.toLowerCase().includes(q) ||
        (order.order_number || "").toLowerCase().includes(q) ||
        order.normalizedStatus.toLowerCase().includes(q) ||
        order.normalizedPaymentStatus.toLowerCase().includes(q)
      );
    });
  }, [orders, searchTerm]);

  useEffect(() => {
    loadOrders();
  }, []);

const openPaymentModal = (order: OrderCard) => {
  setSelectedOrder(order);
  setPaymentAmount(
    order.due_amount && Number(order.due_amount) > 0
      ? String(Number(order.due_amount))
      : ""
  );
  setPaymentMethod("CASH");
  setPaymentNotes("");
  setShowPaymentModal(true);
};

  const closePaymentModal = () => {
    if (savingPayment) return;
    setShowPaymentModal(false);
    setSelectedOrder(null);
    setPaymentAmount("");
    setPaymentMethod("CASH");
    setPaymentNotes("");
  };
  const openPaymentHistoryModal = async (order: OrderCard) => {
  try {
    setSelectedOrder(order);
    setShowPaymentHistoryModal(true);
    setPaymentHistoryLoading(true);

    const { data, error } = await supabase
      .from("payments")
      .select("id, order_id, customer_id, amount, payment_method, payment_date")
      .eq("order_id", order.id)
      .order("payment_date", { ascending: false });

    if (error) {
      alert("Failed to load payment history: " + error.message);
      return;
    }

    setPaymentHistory((data ?? []) as PaymentRow[]);
  } catch (error) {
    console.error("LOAD PAYMENT HISTORY ERROR:", error);
    alert("Something went wrong while loading payment history.");
  } finally {
    setPaymentHistoryLoading(false);
  }
};

const closePaymentHistoryModal = () => {
  setShowPaymentHistoryModal(false);
  setPaymentHistory([]);
};
const handleAddPayment = async () => {
  if (!selectedOrder) return;

  const amount = Number(paymentAmount);

  if (!amount || amount <= 0) {
    alert("Please enter a valid payment amount.");
    return;
  }

  const dueAmount = Number(
    selectedOrder.due_amount ?? selectedOrder.total_amount ?? 0
  );

  if (amount > dueAmount) {
    const ok = window.confirm(
      `Entered amount is greater than due amount (${formatCurrency(
        dueAmount
      )}). Do you still want to continue?`
    );
    if (!ok) return;
  }

  try {
    setSavingPayment(true);

    const { error: paymentInsertError } = await supabase
      .from("payments")
      .insert({
        order_id: selectedOrder.id,
        customer_id: selectedOrder.customer_id,
        amount,
        payment_method: paymentMethod,
        payment_date: new Date().toISOString().slice(0, 10),
      });

    if (paymentInsertError) {
      alert("Failed to save payment: " + paymentInsertError.message);
      return;
    }

    await recalculateOrderPayment(selectedOrder.id);
    await loadOrders();
    closePaymentModal();
    alert("Payment added successfully.");
  } catch (error) {
    console.error("ADD PAYMENT ERROR:", error);
    alert("Something went wrong while saving payment.");
  } finally {
    setSavingPayment(false);
  }
};
  

  const updateOrderStatus = async (
    orderId: string,
    currentStatus: string,
    newStatus: string
  ) => {
    const ok = window.confirm(
      `Are you sure you want to change this order from ${currentStatus} to ${newStatus}?`
    );
    if (!ok) return;

    try {
      setActionLoadingId(orderId);

      if (newStatus === "DELIVERED") {
        const { data: currentOrder, error: currentOrderError } = await supabase
          .from("orders")
          .select("id, status, customer_id, order_date")
          .eq("id", orderId)
          .single();

        if (currentOrderError || !currentOrder) {
          alert("Failed to fetch current order status.");
          return;
        }

        const dbStatus = (currentOrder.status ?? "").trim().toUpperCase();

        if (dbStatus === "DELIVERED") {
          alert("This order is already delivered.");
          return;
        }

        const { data: orderItems, error: orderItemsError } = await supabase
          .from("order_items")
          .select("product_id, quantity, price")
          .eq("order_id", orderId);

        if (orderItemsError || !orderItems) {
          alert("Failed to fetch order items.");
          return;
        }

        for (const item of orderItems) {
          const qty = Number(item.quantity ?? 0);
          const price = Number(item.price ?? 0);

          if (!item.product_id || qty <= 0) continue;

          const { data: existingSale, error: existingSaleError } = await supabase
            .from("sales")
            .select("id")
            .eq("order_id", orderId)
            .eq("product_id", item.product_id)
            .eq("sale_source", "app")
            .maybeSingle();

          if (existingSaleError) {
            alert("Failed to check existing app sales.");
            return;
          }

          if (!existingSale) {
            const { error: insertSaleError } = await supabase.from("sales").insert([
              {
                customer_id: currentOrder.customer_id,
                product_id: item.product_id,
                sale_date:
                  currentOrder.order_date ||
                  new Date().toISOString().slice(0, 10),
                quantity_kg: qty,
                selling_price_per_kg: price,
                sale_source: "app",
                order_id: orderId,
                notes: "Auto-created from delivered app order",
              },
            ]);

            if (insertSaleError) {
              alert(`Failed to create app sale: ${insertSaleError.message}`);
              return;
            }
          }
        }

        const { error: rpcError } = await supabase.rpc(
          "mark_order_delivered_once",
          {
            p_order_id: orderId,
          }
        );

        if (rpcError) {
          alert("Failed to process delivery: " + rpcError.message);
          return;
        }

        await loadOrders();
        alert("Order delivered successfully");
        return;
      }

     
        if (newStatus === "CANCELLED") {
  const { error: cancelError } = await supabase.rpc(
    "cancel_order_release_stock",
    {
      p_order_id: orderId,
    }
  );

  if (cancelError) {
    alert("Failed to cancel order: " + cancelError.message);
    return;
  }

  await loadOrders();
  alert("Order cancelled and reserved stock released.");
  return;
}
const { error } = await supabase
  .from("orders")
  .update({
    status: newStatus,
    is_seen_by_admin: true,
  })
  .eq("id", orderId);


      if (error) {
        alert("Failed to update order status: " + error.message);
        return;
      }

      await loadOrders();
      alert(`Order updated to ${newStatus}`);
    } catch (error) {
      console.error("UPDATE ORDER STATUS ERROR:", error);
      alert("Something went wrong while updating the order.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const summary = useMemo(() => {
    const totalOrders = orders.length;
    const newOrders = orders.filter(
      (order) => order.normalizedStatus === "NEW"
    ).length;
    const confirmedOrders = orders.filter(
      (order) => order.normalizedStatus === "CONFIRMED"
    ).length;
    const processingOrders = orders.filter(
      (order) => order.normalizedStatus === "PROCESSING"
    ).length;
    const deliveredOrders = orders.filter(
      (order) => order.normalizedStatus === "DELIVERED"
    ).length;
    const cancelledOrders = orders.filter(
      (order) => order.normalizedStatus === "CANCELLED"
    ).length;

    return {
      totalOrders,
      newOrders,
      confirmedOrders,
      processingOrders,
      deliveredOrders,
      cancelledOrders,
    };
  }, [orders]);

  const renderActionButtons = (order: OrderCard) => {
    const status = order.normalizedStatus;

    return (
      <div className="flex min-w-[120px] flex-col gap-2">
  <button
    type="button"
    onClick={() => openPaymentHistoryModal(order)}
    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
  >
    View Payments
  </button>

  <button
    type="button"
    onClick={() => openPaymentModal(order)}
    className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
  >
    Add Payment
  </button>

        {status === "NEW" && (
          <>
            <button
              type="button"
              onClick={() => updateOrderStatus(order.id, status, "CONFIRMED")}
              disabled={actionLoadingId === order.id}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {actionLoadingId === order.id ? "Updating..." : "Confirm"}
            </button>

            <button
              type="button"
              onClick={() => updateOrderStatus(order.id, status, "CANCELLED")}
              disabled={actionLoadingId === order.id}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {actionLoadingId === order.id ? "Updating..." : "Cancel"}
            </button>
          </>
        )}

        {status === "CONFIRMED" && (
          <>
            <button
              type="button"
              onClick={() => updateOrderStatus(order.id, status, "PROCESSING")}
              disabled={actionLoadingId === order.id}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {actionLoadingId === order.id ? "Updating..." : "Processing"}
            </button>

            <button
              type="button"
              onClick={() => updateOrderStatus(order.id, status, "DELIVERED")}
              disabled={actionLoadingId === order.id}
              className="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {actionLoadingId === order.id ? "Updating..." : "Delivered"}
            </button>

            <button
              type="button"
              onClick={() => updateOrderStatus(order.id, status, "CANCELLED")}
              disabled={actionLoadingId === order.id}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {actionLoadingId === order.id ? "Updating..." : "Cancel"}
            </button>
          </>
        )}

        {status === "PROCESSING" && (
          <>
            <button
              type="button"
              onClick={() => updateOrderStatus(order.id, status, "DELIVERED")}
              disabled={actionLoadingId === order.id}
              className="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {actionLoadingId === order.id ? "Updating..." : "Delivered"}
            </button>

            <button
              type="button"
              onClick={() => updateOrderStatus(order.id, status, "CANCELLED")}
              disabled={actionLoadingId === order.id}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {actionLoadingId === order.id ? "Updating..." : "Cancel"}
            </button>
          </>
        )}

        {(status === "DELIVERED" || status === "CANCELLED") && (
          <span className="text-xs font-medium text-slate-500">No status actions</span>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="p-6">
        <h1 className="text-2xl font-bold text-slate-900">Loading orders...</h1>
      </div>
    );
  }

  if (pageError) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
          {pageError}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Orders</h1>
            <p className="text-slate-600">
              Manage and track all customer orders, statuses, deliveries, and payments.
            </p>
          </div>

          <div className="w-full sm:w-80">
            <input
              type="text"
              placeholder="Search customer, order no, status..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-6">
          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Orders</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {summary.totalOrders}
            </p>
          </div>

          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">New Orders</p>
            <p className="mt-2 text-3xl font-bold text-blue-700">
              {summary.newOrders}
            </p>
          </div>

          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Confirmed Orders</p>
            <p className="mt-2 text-3xl font-bold text-emerald-700">
              {summary.confirmedOrders}
            </p>
          </div>

          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Processing Orders</p>
            <p className="mt-2 text-3xl font-bold text-amber-700">
              {summary.processingOrders}
            </p>
          </div>

          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Delivered Orders</p>
            <p className="mt-2 text-3xl font-bold text-green-700">
              {summary.deliveredOrders}
            </p>
          </div>

          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Cancelled Orders</p>
            <p className="mt-2 text-3xl font-bold text-red-700">
              {summary.cancelledOrders}
            </p>
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="rounded-2xl border bg-white p-8 text-center text-slate-600 shadow-sm">
            No orders found. Try adjusting your search or filters.
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
            <div className="overflow-x-auto rounded-2xl">
              <table className="min-w-full text-sm">
                <thead className="sticky top-0 z-10 bg-slate-100">
                  <tr>
                    <th className="border-b px-4 py-3 text-left font-semibold text-slate-700">
                      S.No
                    </th>
                    <th className="border-b px-4 py-3 text-left font-semibold text-slate-700">
                      Order No
                    </th>
                    <th className="border-b px-4 py-3 text-left font-semibold text-slate-700">
                      Customer
                    </th>
                    <th className="border-b px-4 py-3 text-left font-semibold text-slate-700">
                      Product
                    </th>
                    <th className="border-b px-4 py-3 text-left font-semibold text-slate-700">
                      Qty
                    </th>
                    <th className="border-b px-4 py-3 text-left font-semibold text-slate-700">
                      Price
                    </th>
                    <th className="border-b px-4 py-3 text-left font-semibold text-slate-700">
                      Subtotal
                    </th>
                    <th className="border-b px-4 py-3 text-left font-semibold text-slate-700">
                      Amount
                    </th>
                    <th className="border-b px-4 py-3 text-left font-semibold text-slate-700">
                      Paid
                    </th>
                    <th className="border-b px-4 py-3 text-left font-semibold text-slate-700">
                      Due
                    </th>
                    <th className="border-b px-4 py-3 text-left font-semibold text-slate-700">
                      Payment
                    </th>
                    <th className="border-b px-4 py-3 text-left font-semibold text-slate-700">
                      Status
                    </th>
                    <th className="border-b px-4 py-3 text-left font-semibold text-slate-700">
                      Date
                    </th>
                    <th className="border-b px-4 py-3 text-left font-semibold text-slate-700">
                      Seen
                    </th>
                    <th className="border-b px-4 py-3 text-left font-semibold text-slate-700">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {filteredOrders.map((order, orderIndex) => {
                    const items =
                      order.items.length > 0
                        ? order.items
                        : [
                            {
                              id: `empty-${order.id}`,
                              productName: "—",
                              quantity: 0,
                              price: 0,
                              subtotal: 0,
                            },
                          ];

                    return items.map((item, index) => {
                      const isFirstRow = index === 0;
                      const rowSpanCount = items.length;

                      return (
                        <tr
                          key={`${order.id}-${item.id}`}
                          className="align-top transition-colors hover:bg-slate-50"
                        >
                          {isFirstRow && (
                            <td
                              rowSpan={rowSpanCount}
                              className="border-b px-4 py-4 font-medium text-slate-600"
                            >
                              {orderIndex + 1}
                            </td>
                          )}

                          {isFirstRow && (
                            <td
                              rowSpan={rowSpanCount}
                              className="border-b px-4 py-4 font-semibold text-slate-900"
                            >
                              {order.order_number || "Order"}
                            </td>
                          )}

                          {isFirstRow && (
                            <td
                              rowSpan={rowSpanCount}
                              className="border-b px-4 py-4 text-slate-700"
                            >
                              {order.customerName}
                            </td>
                          )}

                          <td className="border-b px-4 py-4 font-medium text-slate-900">
                            {item.productName}
                          </td>

                          <td className="border-b px-4 py-4 text-slate-700">
                            {item.productName === "—" ? "—" : `${item.quantity} kg`}
                          </td>

                          <td className="border-b px-4 py-4 text-slate-700">
                            {item.productName === "—" ? "—" : formatCurrency(item.price)}
                          </td>

                          <td className="border-b px-4 py-4 text-slate-700">
                            {item.productName === "—"
                              ? "—"
                              : formatCurrency(item.subtotal ?? 0)}
                          </td>

                          {isFirstRow && (
                            <td
                              rowSpan={rowSpanCount}
                              className="border-b px-4 py-4 font-semibold text-slate-900"
                            >
                              {formatCurrency(order.total_amount)}
                            </td>
                          )}

                          {isFirstRow && (
                            <td
                              rowSpan={rowSpanCount}
                              className="border-b px-4 py-4 font-semibold text-emerald-700"
                            >
                              {formatCurrency(order.paid_amount)}
                            </td>
                          )}

                          {isFirstRow && (
                            <td
                              rowSpan={rowSpanCount}
                              className="border-b px-4 py-4 font-semibold text-red-600"
                            >
                              {formatCurrency(order.due_amount)}
                            </td>
                          )}

                          {isFirstRow && (
                            <td
                              rowSpan={rowSpanCount}
                              className="border-b px-4 py-4 text-slate-700"
                            >
                              <span
                                className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${getPaymentBadgeClasses(
                                  order.normalizedPaymentStatus
                                )}`}
                              >
                                {order.normalizedPaymentStatus || "—"}
                              </span>
                            </td>
                          )}

                          {isFirstRow && (
                            <td
                              rowSpan={rowSpanCount}
                              className="border-b px-4 py-4"
                            >
                              <span
                                className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${getStatusBadgeClasses(
                                  order.normalizedStatus
                                )}`}
                              >
                                {order.normalizedStatus || "UNKNOWN"}
                              </span>
                            </td>
                          )}

                          {isFirstRow && (
                            <td
                              rowSpan={rowSpanCount}
                              className="border-b px-4 py-4 text-slate-700"
                            >
                              {formatDate(order.order_date || order.created_at)}
                            </td>
                          )}

                          {isFirstRow && (
                            <td
                              rowSpan={rowSpanCount}
                              className="border-b px-4 py-4 text-slate-700"
                            >
                              {order.is_seen_by_admin ? "Yes" : "No"}
                            </td>
                          )}

                          {isFirstRow && (
                            <td
                              rowSpan={rowSpanCount}
                              className="border-b px-4 py-4"
                            >
                              {renderActionButtons(order)}
                            </td>
                          )}
                        </tr>
                      );
                    });
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {showPaymentModal && selectedOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
              <div className="mb-4">
                <h2 className="text-xl font-bold text-slate-900">Add Payment</h2>
                <p className="mt-1 text-sm text-slate-600">
                  {selectedOrder.order_number || "Order"} • {selectedOrder.customerName}
                </p>
              </div>

              <div className="mb-4 grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3 text-sm">
                <div>
                  <p className="text-slate-500">Total</p>
                  <p className="font-semibold text-slate-900">
                    {formatCurrency(selectedOrder.total_amount)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Paid</p>
                  <p className="font-semibold text-emerald-700">
                    {formatCurrency(selectedOrder.paid_amount)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Due</p>
                  <p className="font-semibold text-red-600">
                    {formatCurrency(selectedOrder.due_amount)}
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Amount
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-blue-500"
                    placeholder="Enter payment amount"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Payment Method
                  </label>
                  <select
  value={paymentMethod}
  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
  className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-blue-500"
>
  <option value="CASH">Cash</option>
  <option value="UPI">UPI</option>
  <option value="BANK_TRANSFER">Bank Transfer</option>
  <option value="CREDIT">Credit</option>
  <option value="unknown">Unknown</option>
</select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Notes
                  </label>
                  <textarea
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    rows={3}
                    className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-blue-500"
                    placeholder="Optional notes"
                  />
                </div>
              </div>

              <div className="mt-6 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={closePaymentModal}
                  disabled={savingPayment}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-60"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleAddPayment}
                  disabled={savingPayment}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {savingPayment ? "Saving..." : "Save Payment"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}