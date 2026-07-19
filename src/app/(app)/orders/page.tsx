"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
 // change path if needed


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
  const [activeTab, setActiveTab] = useState("ALL");
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<OrderCard | null>(null);
  const [showOrderDetailsModal, setShowOrderDetailsModal] = useState(false);
  const [openActionsId, setOpenActionsId] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);
  const [showPaymentHistoryModal, setShowPaymentHistoryModal] = useState(false);
  const [paymentHistory, setPaymentHistory] = useState<PaymentRow[]>([]);
  const [paymentHistoryLoading, setPaymentHistoryLoading] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState("ALL");
const [statusFilter, setStatusFilter] = useState("ALL");
const [fromDate, setFromDate] = useState("");
const [toDate, setToDate] = useState("");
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
  let result = orders;

  if (activeTab === "PENDING") {
    result = result.filter(
      (order) => Number(order.paid_amount ?? 0) === 0 && Number(order.due_amount ?? 0) > 0
    );
  }

  if (activeTab === "PARTIAL") {
    result = result.filter((order) => {
      const paid = Number(order.paid_amount ?? 0);
      const due = Number(order.due_amount ?? 0);
      return paid > 0 && due > 0;
    });
  }

  if (activeTab === "PAID") {
    result = result.filter((order) => Number(order.due_amount ?? 0) <= 0);
  }

  if (activeTab === "DELIVERED") {
    result = result.filter((order) => order.normalizedStatus === "DELIVERED");
  }

  if (activeTab === "CANCELLED") {
    result = result.filter((order) => order.normalizedStatus === "CANCELLED");
  }
  if (activeTab === "OVERDUE") {
  result = result.filter((order) => isOverdueOrder(order));
}

  if (!searchTerm.trim()) return result;

  const q = searchTerm.toLowerCase();

  return result.filter((order) => {
    const itemNames = order.items
      .map((item) => item.productName)
      .join(" ")
      .toLowerCase();

    return (
      order.customerName.toLowerCase().includes(q) ||
      (order.order_number || "").toLowerCase().includes(q) ||
      order.id.toLowerCase().includes(q) ||
      order.normalizedStatus.toLowerCase().includes(q) ||
      order.normalizedPaymentStatus.toLowerCase().includes(q) ||
      itemNames.includes(q)
    );
  });
}, [orders, searchTerm, activeTab]);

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
const response = await fetch("/api/payments", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    order_id: selectedOrder.id,
    customer_id: selectedOrder.customer_id,
    amount,
    payment_method: paymentMethod,
  }),
});

const result = await response.json();

if (!response.ok) {
  alert(result.error || "Failed to save payment");
  return;
}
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
  const response = await fetch(`/api/orders/${orderId}/deliver`, {
    method: "POST",
  });

  const result = await response.json();

  if (!response.ok) {
    alert(result.error || "Failed to deliver order");
    return;
  }

  await loadOrders();
  alert("Order delivered successfully");
  return;
}

     
 if (newStatus === "CANCELLED") {
  const response = await fetch(`/api/orders/${orderId}/cancel`, {
    method: "POST",
  });

  const result = await response.json();

  if (!response.ok) {
    alert(result.error || "Failed to cancel order");
    return;
  }

  await loadOrders();
  alert("Order cancelled successfully");
  return;
}
const response = await fetch(`/api/orders/${orderId}/status`, {
  method: "PATCH",
  headers: {
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ status: newStatus }),
});

const result = await response.json();

if (!response.ok) {
  alert(result.error || "Failed to update order status");
  return;
}

await loadOrders();
alert(`Order updated to ${newStatus}`);


      

      await loadOrders();
      alert(`Order updated to ${newStatus}`);
    } catch (error) {
      console.error("UPDATE ORDER STATUS ERROR:", error);
      alert("Something went wrong while updating the order.");
    } finally {
      setActionLoadingId(null);
    }
  };

  function isOverdueOrder(order: OrderCard) {
  const due = Number(order.due_amount ?? 0);

  if (due <= 0) return false;
  if (order.normalizedStatus === "CANCELLED") return false;

  const orderDate = new Date(order.order_date || order.created_at);
  const today = new Date();

  const diffDays =
    (today.getTime() - orderDate.getTime()) / (1000 * 60 * 60 * 24);

  return diffDays > 7;
}
   const summary = useMemo(() => {
  const totalOrders = orders.length;

  const totalAmount = orders.reduce(
    (sum, order) => sum + Number(order.total_amount ?? 0),
    0
  );

  const totalPaid = orders.reduce(
    (sum, order) => sum + Number(order.paid_amount ?? 0),
    0
  );

  const totalDue = orders.reduce(
    (sum, order) => sum + Number(order.due_amount ?? 0),
    0
  );

  const pendingPayments = orders.filter(
    (order) => Number(order.paid_amount ?? 0) === 0 && Number(order.due_amount ?? 0) > 0
  ).length;

  const partialPayments = orders.filter((order) => {
    const paid = Number(order.paid_amount ?? 0);
    const due = Number(order.due_amount ?? 0);
    return paid > 0 && due > 0;
  }).length;

  const paidOrders = orders.filter(
    (order) => Number(order.due_amount ?? 0) <= 0
  ).length;

  const deliveredOrders = orders.filter(
    (order) => order.normalizedStatus === "DELIVERED"
  ).length;

  const cancelledOrders = orders.filter(
    (order) => order.normalizedStatus === "CANCELLED"
  ).length;
  const overdueOrders = orders.filter((order) =>
  isOverdueOrder(order)
).length;

  return {
    totalOrders,
    totalAmount,
    totalPaid,
    totalDue,
    pendingPayments,
    partialPayments,
    paidOrders,
    deliveredOrders,
    cancelledOrders,
    overdueOrders,
  };
}, [orders]);

const openOrderDetailsModal = (order: OrderCard) => {
  setSelectedOrder(order);
  setShowOrderDetailsModal(true);
  setOpenActionsId(null);
};

const closeOrderDetailsModal = () => {
  setShowOrderDetailsModal(false);
  setSelectedOrder(null);
};

const handleStatusFromDropdown = (
  order: OrderCard,
  newStatus: string
) => {



  setOpenActionsId(null);
  updateOrderStatus(order.id, order.normalizedStatus, newStatus);
};
const renderActionButtons = (order: OrderCard) => {
  const status = order.normalizedStatus;
  const isOpen = openActionsId === order.id;

  return (
    <div className="relative flex items-center gap-2">
      <button
        type="button"
        onClick={() => openOrderDetailsModal(order)}
        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
      >
        View
      </button>

      <button
        type="button"
        onClick={() => openPaymentModal(order)}
        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
      >
        Payment
      </button>

      <button
        type="button"
        onClick={() => setOpenActionsId(isOpen ? null : order.id)}
        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
      >
        ⋮
      </button>

      {isOpen && (
        <div className="absolute right-0 top-9 z-30 w-44 rounded-xl border bg-white p-2 shadow-lg">
          <button
            type="button"
            onClick={() => openPaymentHistoryModal(order)}
            className="w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            View Payments
          </button>

          {status === "NEW" && (
            <>
              <button
                type="button"
                onClick={() => handleStatusFromDropdown(order, "CONFIRMED")}
                className="w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-blue-700 hover:bg-blue-50"
              >
                Confirm Order
              </button>

              <button
                type="button"
                onClick={() => handleStatusFromDropdown(order, "CANCELLED")}
                className="w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-red-700 hover:bg-red-50"
              >
                Cancel Order
              </button>
            </>
          )}

          {status === "CONFIRMED" && (
            <>
              <button
                type="button"
                onClick={() => handleStatusFromDropdown(order, "PROCESSING")}
                className="w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-amber-700 hover:bg-amber-50"
              >
                Mark Processing
              </button>

              <button
                type="button"
                onClick={() => handleStatusFromDropdown(order, "DELIVERED")}
                className="w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-green-700 hover:bg-green-50"
              >
                Mark Delivered
              </button>

              <button
                type="button"
                onClick={() => handleStatusFromDropdown(order, "CANCELLED")}
                className="w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-red-700 hover:bg-red-50"
              >
                Cancel Order
              </button>
            </>
          )}

          {status === "PROCESSING" && (
            <>
              <button
                type="button"
                onClick={() => handleStatusFromDropdown(order, "DELIVERED")}
                className="w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-green-700 hover:bg-green-50"
              >
                Mark Delivered
              </button>

              <button
                type="button"
                onClick={() => handleStatusFromDropdown(order, "CANCELLED")}
                className="w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-red-700 hover:bg-red-50"
              >
                Cancel Order
              </button>
            </>
          )}

          {(status === "DELIVERED" || status === "CANCELLED") && (
            <p className="px-3 py-2 text-xs text-slate-400">
              No status actions
            </p>
          )}
        </div>
      )}
    </div>
  );
};
  const tabs = [
  { key: "ALL", label: "All Orders", count: summary.totalOrders },
  { key: "PENDING", label: "Pending Payment", count: summary.pendingPayments },
  { key: "PARTIAL", label: "Partial Payment", count: summary.partialPayments },
  { key: "PAID", label: "Paid", count: summary.paidOrders },
  { key: "OVERDUE", label: "Overdue", count: summary.overdueOrders },
  { key: "DELIVERED", label: "Delivered", count: summary.deliveredOrders },
  { key: "CANCELLED", label: "Cancelled", count: summary.cancelledOrders },
];

function getItemsText(order: OrderCard) {
  if (!order.items.length) return "—";

  return order.items
    .map((item) => `${item.productName} (${item.quantity} kg)`)
    .join(", ");
}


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
    <p className="text-sm font-medium text-slate-500">Total Orders</p>
    <p className="mt-2 text-3xl font-bold text-slate-900">{summary.totalOrders}</p>
    <p className="mt-1 text-xs text-slate-500">All orders</p>
  </div>

  <div className="rounded-2xl border bg-white p-5 shadow-sm">
    <p className="text-sm font-medium text-slate-500">Total Amount</p>
    <p className="mt-2 text-3xl font-bold text-slate-900">
      {formatCurrency(summary.totalAmount)}
    </p>
    <p className="mt-1 text-xs text-slate-500">Order value</p>
  </div>

  <div className="rounded-2xl border bg-white p-5 shadow-sm">
    <p className="text-sm font-medium text-slate-500">Paid Amount</p>
    <p className="mt-2 text-3xl font-bold text-emerald-700">
      {formatCurrency(summary.totalPaid)}
    </p>
    <p className="mt-1 text-xs text-slate-500">{summary.paidOrders} paid orders</p>
  </div>

  <div className="rounded-2xl border bg-white p-5 shadow-sm">
    <p className="text-sm font-medium text-slate-500">Due Amount</p>
    <p className="mt-2 text-3xl font-bold text-red-600">
      {formatCurrency(summary.totalDue)}
    </p>
    <p className="mt-1 text-xs text-slate-500">Pending collection</p>
  </div>

  <div className="rounded-2xl border bg-white p-5 shadow-sm">
    <p className="text-sm font-medium text-slate-500">Pending Payments</p>
    <p className="mt-2 text-3xl font-bold text-orange-600">
      {summary.pendingPayments}
    </p>
    <p className="mt-1 text-xs text-slate-500">No payment received</p>
  </div>

  <div className="rounded-2xl border bg-white p-5 shadow-sm">
    <p className="text-sm font-medium text-slate-500">Partial Payments</p>
    <p className="mt-2 text-3xl font-bold text-purple-600">
      {summary.partialPayments}
    </p>
    <p className="mt-1 text-xs text-slate-500">Some amount received</p>
  </div>
  <div className="rounded-2xl border bg-white p-5 shadow-sm">
  <p className="text-sm font-medium text-slate-500">Overdue</p>

  <p className="mt-2 text-3xl font-bold text-red-700">
    {summary.overdueOrders}
  </p>

  <p className="mt-1 text-xs text-slate-500">
    Due for more than 7 days
  </p>
</div>
</div>

   <div className="mb-4 overflow-hidden rounded-2xl border bg-white shadow-sm">
  <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
    {tabs.map((tab) => (
      <button
        key={tab.key}
        type="button"
        onClick={() => setActiveTab(tab.key)}
        className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
          activeTab === tab.key
            ? "bg-blue-600 text-white"
            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
        }`}
      >
        {tab.label}
        <span
          className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
            activeTab === tab.key
              ? "bg-white/20 text-white"
              : "bg-white text-slate-600"
          }`}
        >
          {tab.count}
        </span>
      </button>
    ))}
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
      Items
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
      Actions
    </th>
  </tr>
</thead>
<tbody>
  {filteredOrders.map((order, orderIndex) => (
    <tr
      key={order.id}
      className="align-top transition-colors hover:bg-slate-50"
    >
      <td className="border-b px-4 py-4 font-medium text-slate-600">
        {orderIndex + 1}
      </td>

      <td className="border-b px-4 py-4 font-semibold text-slate-900">
        {order.order_number || order.id.slice(0, 8)}
      </td>

      <td className="border-b px-4 py-4 text-slate-700">
        {order.customerName}
      </td>

      <td className="border-b px-4 py-4">
        {order.items.length === 0 ? (
          <span className="text-slate-400">No items</span>
        ) : (
          <div className="space-y-2">
            {order.items.map((item) => (
              <div key={item.id} className="rounded-xl bg-slate-50 p-3">
                <p className="font-semibold text-slate-900">
                  {item.productName}
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  {item.quantity} kg × {formatCurrency(item.price)} ={" "}
                  <span className="font-semibold text-slate-700">
                    {formatCurrency(item.subtotal ?? 0)}
                  </span>
                </p>
              </div>
            ))}
          </div>
        )}
      </td>

      <td className="border-b px-4 py-4 font-semibold text-slate-900">
        {formatCurrency(order.total_amount)}
      </td>

      <td className="border-b px-4 py-4 font-semibold text-emerald-700">
        {formatCurrency(order.paid_amount)}
      </td>

      <td className="border-b px-4 py-4 font-semibold text-red-600">
        <div>
          <p>{formatCurrency(order.due_amount)}</p>

          {isOverdueOrder(order) && (
            <span className="mt-1 inline-flex rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
              Overdue
            </span>
          )}
        </div>
      </td>

      <td className="border-b px-4 py-4 text-slate-700">
        <span
          className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${getPaymentBadgeClasses(
            order.normalizedPaymentStatus
          )}`}
        >
          {order.normalizedPaymentStatus || "—"}
        </span>
      </td>

      <td className="border-b px-4 py-4">
        <span
          className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${getStatusBadgeClasses(
            order.normalizedStatus
          )}`}
        >
          {order.normalizedStatus || "UNKNOWN"}
        </span>
      </td>

      <td className="border-b px-4 py-4 text-slate-700">
        {formatDate(order.order_date || order.created_at)}
      </td>

     

      <td className="border-b px-4 py-4">
        {renderActionButtons(order)}
      </td>
    </tr>
  ))}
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
        {showOrderDetailsModal && selectedOrder && (
  <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
    <div className="h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-xl">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Order Details
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {selectedOrder.order_number || selectedOrder.id.slice(0, 8)}
          </p>
        </div>

        <button
          type="button"
          onClick={closeOrderDetailsModal}
          className="rounded-lg border px-3 py-1.5 text-sm font-semibold text-slate-700"
        >
          Close
        </button>
      </div>

      <div className="mb-5 rounded-2xl border bg-slate-50 p-4">
        <p className="text-sm text-slate-500">Customer</p>
        <p className="mt-1 text-lg font-bold text-slate-900">
          {selectedOrder.customerName}
        </p>
      </div>

      <div className="mb-5 grid grid-cols-3 gap-3">
        <div className="rounded-2xl border bg-white p-4">
          <p className="text-xs text-slate-500">Total</p>
          <p className="mt-1 text-lg font-bold text-slate-900">
            {formatCurrency(selectedOrder.total_amount)}
          </p>
        </div>

        <div className="rounded-2xl border bg-white p-4">
          <p className="text-xs text-slate-500">Paid</p>
          <p className="mt-1 text-lg font-bold text-emerald-700">
            {formatCurrency(selectedOrder.paid_amount)}
          </p>
        </div>

        <div className="rounded-2xl border bg-white p-4">
          <p className="text-xs text-slate-500">Due</p>
          <p className="mt-1 text-lg font-bold text-red-600">
            {formatCurrency(selectedOrder.due_amount)}
          </p>
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3">
        <div className="rounded-2xl border bg-white p-4">
          <p className="text-xs text-slate-500">Payment Status</p>
          <span
            className={`mt-2 inline-flex rounded-full px-3 py-1 text-xs font-semibold ${getPaymentBadgeClasses(
              selectedOrder.normalizedPaymentStatus
            )}`}
          >
            {selectedOrder.normalizedPaymentStatus || "—"}
          </span>
        </div>

        <div className="rounded-2xl border bg-white p-4">
          <p className="text-xs text-slate-500">Order Status</p>
          <span
            className={`mt-2 inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${getStatusBadgeClasses(
              selectedOrder.normalizedStatus
            )}`}
          >
            {selectedOrder.normalizedStatus || "UNKNOWN"}
          </span>
        </div>
      </div>

      <div className="mb-5 rounded-2xl border bg-white">
        <div className="border-b px-4 py-3">
          <h3 className="font-bold text-slate-900">Items</h3>
        </div>

        <div className="divide-y">
          {selectedOrder.items.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">No items found.</p>
          ) : (
            selectedOrder.items.map((item) => (
              <div key={item.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {item.productName}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {item.quantity} kg × {formatCurrency(item.price)}
                    </p>
                  </div>

                  <p className="font-bold text-slate-900">
                    {formatCurrency(item.subtotal ?? 0)}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="rounded-2xl border bg-white p-4">
        <p className="text-xs text-slate-500">Order Date</p>
        <p className="mt-1 font-semibold text-slate-900">
          {formatDate(selectedOrder.order_date || selectedOrder.created_at)}
        </p>
      </div>
    </div>
  </div>
)}
      </div>
    </div>
  );
}