"use client";

import { useEffect, useState } from "react";

type ReorderSuggestion = {
  product_id: string;
  product_name: string;
  stock_kg: number;
  low_stock_threshold: number;
  sold_last_7_days: number;
  sold_last_30_days: number;
  avg_daily_sales_30d: number;
  days_of_inventory: number | null;
  reorder_needed: boolean;
   reorder_urgency: "high" | "medium" | "low";
  suggested_reorder_kg: number;
  reorder_reason: string;
  reorder_action: string;
};

type ReorderResponse = {
  summary: {
    total_products: number;
    reorder_needed_count: number;
    high_urgency_count: number;
  };
  suggestions: ReorderSuggestion[];
};

export default function AIReorderSuggestions() {
  const [data, setData] = useState<ReorderResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fetchSuggestions(showRefresh = false) {
    try {
      setError(null);

      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const res = await fetch("/api/ai/reorder-suggestions", {
        method: "GET",
        cache: "no-store",
      });

      const json = await res.json();

      if (!res.ok) {
        throw new Error(json?.error || "Failed to load reorder suggestions.");
      }

      setData(json);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load reorder suggestions."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    fetchSuggestions();
  }, []);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            AI Reorder Suggestions
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Smart reorder decisions based on stock and recent sales movement.
          </p>
        </div>

        <button
          onClick={() => fetchSuggestions(true)}
          disabled={refreshing}
          className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {refreshing ? "Refreshing..." : "Refresh Suggestions"}
        </button>
      </div>

      {loading ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
          Loading reorder suggestions...
        </div>
      ) : error ? (
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : !data ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
          No reorder suggestions available.
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <MiniStatCard
              label="Total Products"
              value={String(data.summary.total_products)}
            />
            <MiniStatCard
              label="Reorder Needed"
              value={String(data.summary.reorder_needed_count)}
            />
            <MiniStatCard
              label="High Urgency"
              value={String(data.summary.high_urgency_count)}
            />
          </div>

          {data.suggestions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
              No products found.
            </div>
          ) : (
            <div className="space-y-4">
              {data.suggestions.map((item) => (
                <div
                  key={item.product_id}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-5"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold text-slate-900">
                          {item.product_name}
                        </h3>
                        <UrgencyBadge urgency={item.reorder_urgency} />
                        <ReorderBadge reorderNeeded={item.reorder_needed} />
                      </div>

                      <p className="mt-3 text-sm leading-6 text-slate-600">
                        {item.reorder_reason}
                      </p>
                    </div>

                    <div className="min-w-[180px] rounded-2xl bg-white px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Suggested reorder
                      </p>
                      <p className="mt-1 text-2xl font-bold text-slate-900">
                        {item.suggested_reorder_kg} kg
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                    <InfoPill label="Stock" value={`${formatNumber(item.stock_kg)} kg`} />
                    <InfoPill
                      label="Low Threshold"
                      value={`${formatNumber(item.low_stock_threshold)} kg`}
                    />
                    <InfoPill
                      label="Sold 7 Days"
                      value={`${formatNumber(item.sold_last_7_days)} kg`}
                    />
                    <InfoPill
                      label="Sold 30 Days"
                      value={`${formatNumber(item.sold_last_30_days)} kg`}
                    />
                    <InfoPill
                      label="Days of Inventory"
                      value={
                        item.days_of_inventory === null
                          ? "N/A"
                          : `${formatNumber(item.days_of_inventory)} days`
                      }
                    />
                  </div>

                  <div className="mt-4 rounded-2xl bg-white px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Recommended action
                    </p>
                    <p className="mt-1 text-sm font-medium text-slate-900">
                     {item.reorder_action}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function MiniStatCard({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
    </div>
  );
}

function InfoPill({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function UrgencyBadge({
  urgency,
}: {
  urgency: "high" | "medium" | "low";
}) {
  let cls = "bg-emerald-50 text-emerald-700 border-emerald-200";

  if (urgency === "high") {
    cls = "bg-red-50 text-red-700 border-red-200";
  } else if (urgency === "medium") {
    cls = "bg-amber-50 text-amber-700 border-amber-200";
  }

  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${cls}`}
    >
      {urgency.toUpperCase()}
    </span>
  );
}

function ReorderBadge({ reorderNeeded }: { reorderNeeded: boolean }) {
  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${
        reorderNeeded
          ? "border-indigo-200 bg-indigo-50 text-indigo-700"
          : "border-slate-200 bg-slate-100 text-slate-700"
      }`}
    >
      {reorderNeeded ? "REORDER NEEDED" : "STABLE"}
    </span>
  );
}

function formatNumber(value: number) {
  return Math.round(value).toLocaleString("en-IN");
}