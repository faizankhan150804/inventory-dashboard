import React from "react";
import { Order } from "@/types/order";
import OrderStatusBadge from "./OrderStatusBadge";
import PaymentStatusBadge from "./PaymentStatusBadge";

type OrdersTableProps = {
  orders: Order[];
  onView: (order: Order) => void;
  emptyText: string;
};

function renderItemsSummary(order: Order) {
  const itemNames = (order.order_items ?? []).map((item) => item.product?.name ?? "Unnamed");
  if (itemNames.length === 0) return "No items";

  if (itemNames.length <= 2) return itemNames.join(", ");

  return `${itemNames.slice(0, 2).join(", ")} +${itemNames.length - 2} more`;
}

export default function OrdersTable({ orders, onView, emptyText }: OrdersTableProps) {
  if (!orders.length) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white/50 p-8 text-center text-sm text-slate-500">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
          <tr>
            <th className="px-4 py-3">Order #</th>
            <th className="px-4 py-3">Customer</th>
            <th className="px-4 py-3">Items</th>
            <th className="px-4 py-3">Order Date</th>
            <th className="px-4 py-3">Delivery Date</th>
            <th className="px-4 py-3">Total</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Payment</th>
            <th className="px-4 py-3">Actions</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => {
            const unseen = !order.is_seen_by_admin;
            return (
              <tr key={order.id} className="border-t border-slate-100 even:bg-slate-50">
                <td className="px-4 py-3 font-semibold text-slate-800">{order.order_number ?? "—"}</td>
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-800">{order.customer?.name ?? "Unknown"}</div>
                  <div className="text-xs text-slate-500">{order.customer?.phone ?? "No phone"}</div>
                </td>
                <td className="px-4 py-3 text-slate-700 text-sm">{renderItemsSummary(order)}</td>
                <td className="px-4 py-3 text-slate-700">{order.order_date ? new Date(order.order_date).toLocaleDateString() : "—"}</td>
                <td className="px-4 py-3 text-slate-700">{order.delivery_date ? new Date(order.delivery_date).toLocaleDateString() : "—"}</td>
                <td className="px-4 py-3 font-semibold text-slate-900">₹ {Number(order.total_amount ?? 0).toLocaleString("en-IN")}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    {unseen && <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">New</span>}
                    <OrderStatusBadge status={order.status} />
                  </div>
                </td>
                <td className="px-4 py-3"><PaymentStatusBadge paymentStatus={order.payment_status} /></td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => onView(order)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                  >
                    View
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
