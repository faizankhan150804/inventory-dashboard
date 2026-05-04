"use client";

import { useEffect, useState } from "react";

type InsightCard = {
  title: string;
  priority: "high" | "medium" | "low";
  category:
    | "inventory"
    | "reorder"
    | "sales"
    | "profit"
    | "risk"
    | "operations";
     product_name: string | null;
  message: string;
  action: string;
};

type AIInsightResponse = {
  summary: {
    total_products: number;
    total_inventory_value: number;
    low_stock_count: number;
    critical_stock_count: number;
    overstock_count: number;
  };
  insights: InsightCard[];
};

export default function AISmartInsights() {
  const [data, setData] = useState<AIInsightResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fetchInsights(showRefresh = false) {
    try {
      setError(null);

      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const res = await fetch("/api/ai/smart-insights", {
        method: "GET",
        cache: "no-store",
      });

      const json = await res.json();

      if (!res.ok) {
        throw new Error(json?.error || "Failed to load AI smart insights.");
      }

      setData(json);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load AI smart insights."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    fetchInsights();
  }, []);

  return (
    <section className="rounded-[28px] border border-white/70 bg-white/85 p-5 shadow-[0_12px_40px_-18px_rgba(15,23,42,0.25)] backdrop-blur">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            AI Smart Insights
          </h2>
          <p className="text-sm text-slate-500">
            AI-powered ERP recommendations from stock and recent sales
          </p>
        </div>

        <button
          onClick={() => fetchInsights(true)}
          disabled={refreshing}
          className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {refreshing ? "Refreshing..." : "Refresh AI"}
        </button>
      </div>

      {loading ? (
        <div className="rounded-[24px] border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
          Loading AI insights...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : !data ? (
        <div className="rounded-[24px] border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
          No AI insights available.
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <SmallStatCard
              label="Products"
              value={String(data.summary.total_products)}
            />
            <SmallStatCard
              label="Inventory Value"
              value={`₹ ${formatINR(data.summary.total_inventory_value)}`}
            />
            <SmallStatCard
              label="Low Stock"
              value={String(data.summary.low_stock_count)}
            />
            <SmallStatCard
              label="Critical"
              value={String(data.summary.critical_stock_count)}
            />
            <SmallStatCard
              label="Overstock"
              value={String(data.summary.overstock_count)}
            />
          </div>

          {data.insights.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
              No recommendations generated right now.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {data.insights.map((insight, index) => (
                <div
                  key={`${insight.title}-${index}`}
                  className="rounded-[24px] border border-slate-200 bg-slate-50 p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <PriorityBadge priority={insight.priority} />
                    <CategoryBadge category={insight.category} />
                    {insight.product_name ? (
                      <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
                        {insight.product_name}
                      </span>
                    ) : null}
                  </div>

                  <h3 className="text-base font-semibold text-slate-900">
                    {insight.title}
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {insight.message}
                  </p>

                  <div className="mt-4 rounded-2xl bg-white px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Recommended action
                    </p>
                    <p className="mt-1 text-sm font-medium text-slate-900">
                      {insight.action}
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

function SmallStatCard({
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

function PriorityBadge({
  priority,
}: {
  priority: "high" | "medium" | "low";
}) {
  let cls = "bg-slate-100 text-slate-700 border-slate-200";

  if (priority === "high") {
    cls = "bg-red-50 text-red-700 border-red-200";
  } else if (priority === "medium") {
    cls = "bg-amber-50 text-amber-700 border-amber-200";
  } else if (priority === "low") {
    cls = "bg-emerald-50 text-emerald-700 border-emerald-200";
  }

  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${cls}`}
    >
      {priority.toUpperCase()}
    </span>
  );
}

function CategoryBadge({
  category,
}: {
  category: InsightCard["category"];
}) {
  return (
    <span className="inline-flex rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
      {category}
    </span>
  );
}

function formatINR(value: number) {
  return Math.round(value).toLocaleString("en-IN");
}