"use client";

import { useState } from "react";
import InventoryHealth from "./InventoryHealth";
import InventoryValue from "./InventoryValue";
import StockRisk from "./StockRisk";
import SmartKpis from "./SmartKpis";

type TabType = "health" | "value" | "risk" | "smart";

export default function KpiEnginePage() {
  const [activeTab, setActiveTab] = useState<TabType>("health");

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          KPI Engine
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Monitor inventory health, stock value, operational risk, and smart business insights.
        </p>
      </div>

      <div className="mb-8 flex flex-wrap gap-3 border-b border-slate-200 pb-4">
        <button
          onClick={() => setActiveTab("health")}
          className={`rounded-xl px-4 py-2.5 text-sm font-medium transition ${
            activeTab === "health"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          Inventory Health
        </button>

        <button
          onClick={() => setActiveTab("value")}
          className={`rounded-xl px-4 py-2.5 text-sm font-medium transition ${
            activeTab === "value"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          Inventory Value
        </button>

        <button
          onClick={() => setActiveTab("risk")}
          className={`rounded-xl px-4 py-2.5 text-sm font-medium transition ${
            activeTab === "risk"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          Stock Risk
        </button>

        <button
          onClick={() => setActiveTab("smart")}
          className={`rounded-xl px-4 py-2.5 text-sm font-medium transition ${
            activeTab === "smart"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          Smart KPIs
        </button>
      </div>

      {activeTab === "health" && <InventoryHealth />}
      {activeTab === "value" && <InventoryValue />}
      {activeTab === "risk" && <StockRisk />}
      {activeTab === "smart" && <SmartKpis />}
    </div>
  );
}