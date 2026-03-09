import Link from "next/link";

export default function AnalyticsPage() {
  return (
    <div className="p-6">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">
        Analytics
      </h1>

      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
        <Link
          href="/analytics/kpi-engine"
          className="rounded-2xl border border-slate-300 bg-white p-8 transition hover:bg-slate-50"
        >
          <h2 className="text-2xl font-bold text-slate-900">KPI Engine</h2>
          <p className="mt-2 text-slate-500">
            Inventory performance metrics
          </p>
        </Link>

        <Link
          href="/analytics/smart-kpis"
          className="rounded-2xl border border-slate-300 bg-white p-8 transition hover:bg-slate-50"
        >
          <h2 className="text-2xl font-bold text-slate-900">Smart KPIs</h2>
          <p className="mt-2 text-slate-500">
            Product intelligence insights
          </p>
        </Link>
      </div>
    </div>
  );
}