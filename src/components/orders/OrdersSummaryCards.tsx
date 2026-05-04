import React from "react";
import { TabKey } from "./OrderTabs";

type OrdersSummaryCardsProps = {
  totalOrders: number;
  newOrders: number;
  activeOrders: number;
  deliveredOrders: number;
  totalOrderValue: number;
  activeTab: TabKey;
  onCardClick: (tab: TabKey) => void;
};

const summaryConfig = [
  { key: "ALL" as const, label: "Total Orders", color: "bg-indigo-100 text-indigo-700" },
  { key: "NEW" as const, label: "New Orders", color: "bg-blue-100 text-blue-700" },
  { key: "ACTIVE" as const, label: "Active Orders", color: "bg-amber-100 text-amber-700" },
  { key: "HISTORY" as const, label: "Delivered Orders", color: "bg-emerald-100 text-emerald-700" },
];

export function OrdersSummaryCards({
  totalOrders,
  newOrders,
  activeOrders,
  deliveredOrders,
  totalOrderValue,
  activeTab,
  onCardClick,
}: OrdersSummaryCardsProps) {
  const stats = {
    ALL: totalOrders,
    NEW: newOrders,
    ACTIVE: activeOrders,
    HISTORY: deliveredOrders,
  } as const;

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
      {summaryConfig.map(({ key, label, color }) => {
        const active = activeTab === key;
        return (
          <button
            key={key}
            onClick={() => onCardClick(key)}
            className={`rounded-2xl border p-4 text-left transition ${
              active
                ? "border-slate-900 bg-slate-900/5"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{stats[key]}</p>
            <span className={`mt-2 inline-flex rounded-full px-2 py-1 text-xs font-semibold ${color}`}>Count</span>
          </button>
        );
      })}

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <p className="text-xs uppercase tracking-wide text-slate-500">Total Order Value</p>
        <p className="mt-1 text-2xl font-bold text-slate-900">
          ₹ {Number(totalOrderValue ?? 0).toLocaleString("en-IN")}
        </p>
      </div>
    </div>
  );
}
