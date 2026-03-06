"use client";

export default function SmartKpis() {
  const smartCards = [
    {
      title: "Reorder Suggestions",
      desc: "Future AI logic can suggest which products should be reordered first.",
    },
    {
      title: "Fast Moving Products",
      desc: "Identify products selling faster than expected over recent days.",
    },
    {
      title: "Slow Moving Products",
      desc: "Highlight products locking capital without sufficient movement.",
    },
    {
      title: "Capital Blocking Insights",
      desc: "Show which products occupy high value but generate weak movement.",
    },
  ];

  return (
    <div>
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Smart KPIs
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Intelligent inventory insights and future business recommendations.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {smartCards.map((card) => (
          <div
            key={card.title}
            className="rounded-2xl border border-slate-200 bg-white p-5"
          >
            <div className="text-base font-semibold text-slate-900">
              {card.title}
            </div>
            <p className="mt-2 text-sm text-slate-500">{card.desc}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6">
        <h3 className="text-base font-semibold text-slate-900">
          Future Scope
        </h3>
        <p className="mt-2 text-sm text-slate-600">
          This section is reserved for advanced logic such as reorder intelligence,
          abnormal demand detection, product movement ranking, and AI-based risk recommendations.
        </p>
      </div>
    </div>
  );
}