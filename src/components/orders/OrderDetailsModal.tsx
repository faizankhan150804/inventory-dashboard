"use client";

import type { Order } from "@/types/order";

type OrderDetailsModalProps = {
  order: Order | null;
  onClose: () => void;
};

export default function OrderDetailsModal({
  order,
  onClose,
}: OrderDetailsModalProps) {
  if (!order) return null;

  const items = order.order_items ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {order.order_number ?? "Order Details"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Customer: {order.customer?.name ?? "Unknown Customer"}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>

        <div className="space-y-6 p-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500">
                Status
              </p>
              <p className="mt-1 font-semibold text-slate-900">
                {order.status ?? "—"}
              </p>
            </div>

            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500">
                Payment Status
              </p>
              <p className="mt-1 font-semibold text-slate-900">
                {order.payment_status ?? "—"}
              </p>
            </div>

            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500">
                Total Amount
              </p>
              <p className="mt-1 font-semibold text-slate-900">
                ₹ {Number(order.total_amount ?? 0).toLocaleString("en-IN")}
              </p>
            </div>

            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500">
                Order Date
              </p>
              <p className="mt-1 font-semibold text-slate-900">
                {order.order_date ?? order.created_at ?? "—"}
              </p>
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-lg font-semibold text-slate-900">
              Order Items
            </h3>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Product</th>
                    <th className="px-3 py-2">Quantity</th>
                    <th className="px-3 py-2">Price</th>
                    <th className="px-3 py-2">Subtotal</th>
                  </tr>
                </thead>

                <tbody>
                  {items.length > 0 ? (
                    items.map((item) => (
                      <tr key={item.id} className="border-t border-slate-100">
                        <td className="px-3 py-2">
                          {item.product?.name ?? "—"}
                        </td>
                        <td className="px-3 py-2">
                          {Number(item.quantity ?? 0).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-2">
                          ₹ {Number(item.price ?? 0).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-2">
                          ₹ {Number(item.subtotal ?? 0).toLocaleString("en-IN")}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-3 py-4 text-center text-slate-500"
                      >
                        No items in this order.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {order.notes && (
            <div>
              <h3 className="mb-2 text-lg font-semibold text-slate-900">
                Notes
              </h3>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                {order.notes}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}