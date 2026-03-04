import Link from "next/link";

export default function AnalyticsPage() {
  return (
    <div className="space-y-6">

      <h1 className="text-2xl font-bold">Analytics</h1>

      <div className="grid grid-cols-3 gap-6 max-w-3xl">

        <Link href="/analytics/kpi-engine">
          <div className="border rounded-xl p-6 hover:bg-slate-50 cursor-pointer">
            <h2 className="font-semibold">KPI Engine</h2>
            <p className="text-sm text-slate-500">
              Inventory performance metrics
            </p>
          </div>
        </Link>

        <Link href="/analytics/smart-kpis">
          <div className="border rounded-xl p-6 hover:bg-slate-50 cursor-pointer">
            <h2 className="font-semibold">Smart KPIs</h2>
            <p className="text-sm text-slate-500">
              Product intelligence insights
            </p>
          </div>
        </Link>

      </div>

    </div>
  );
}