import React from "react";

type TabKey = "ALL" | "NEW" | "ACTIVE" | "HISTORY";

type OrderTabsProps = {
  activeTab: TabKey;
  onChange: (tab: TabKey) => void;
  counts: {
    all: number;
    newOrders: number;
    activeOrders: number;
    history: number;
  };
};

const tabs: { key: TabKey; label: string }[] = [
  { key: "ALL", label: "All Orders" },
  { key: "NEW", label: "New Orders" },
  { key: "ACTIVE", label: "Active Orders" },
  { key: "HISTORY", label: "Order History" },
];

export function OrderTabs({ activeTab, onChange, counts }: OrderTabsProps) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-3">
      <div className="flex gap-2">
        {tabs.map((tab) => {
          const active = tab.key === activeTab;
          const badge =
            tab.key === "ALL"
              ? counts.all
              : tab.key === "NEW"
              ? counts.newOrders
              : tab.key === "ACTIVE"
              ? counts.activeOrders
              : counts.history;

          return (
            <button
              key={tab.key}
              onClick={() => onChange(tab.key)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                active
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {tab.label}
              <span className="ml-2 inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-slate-200 px-2 text-xs font-bold text-slate-700">
                {badge}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export type { TabKey };
