"use client";

import { useState } from "react";
import InventoryHealth from "./InventoryHealth";
import InventoryValue from "./InventoryValue";
import StockRisk from "./StockRisk";
import DemandIntelligence from "./DemandIntelligence";
import ProfitabilityKPIs from "./ProfitabilityKPIs";

export default function KpiEnginePage() {
  const [activeTab, setActiveTab] = useState<
    "health" | "value" | "risk" | "demand" | "profitability"
  >("health");

  return (
    <div className="p-6">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">
        KPI Engine
      </h1>
      <p className="mt-2 text-slate-500">
        Monitor inventory health, stock value, and operational risk.
      </p>

      <div className="mt-6 flex flex-wrap gap-3 border-b border-slate-200 pb-4">
        <button
          onClick={() => setActiveTab("health")}
          className={`rounded-xl px-5 py-2.5 text-sm font-medium transition ${
            activeTab === "health"
              ? "bg-blue-600 text-white"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          Inventory Health
        </button>

        <button
          onClick={() => setActiveTab("value")}
          className={`rounded-xl px-5 py-2.5 text-sm font-medium transition ${
            activeTab === "value"
              ? "bg-blue-600 text-white"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          Inventory Value
        </button>

        <button
          onClick={() => setActiveTab("risk")}
          className={`rounded-xl px-5 py-2.5 text-sm font-medium transition ${
            activeTab === "risk"
              ? "bg-blue-600 text-white"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          Stock Risk
        </button>

        <button
          onClick={() => setActiveTab("demand")}
          className={`rounded-xl px-5 py-2.5 text-sm font-medium transition ${
            activeTab === "demand"
              ? "bg-blue-600 text-white"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          Demand Intelligence
        </button>

        <button
          onClick={() => setActiveTab("profitability")}
          className={`rounded-xl px-5 py-2.5 text-sm font-medium transition ${
            activeTab === "profitability"
              ? "bg-blue-600 text-white"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          Profitability
        </button>
      </div>

      <div className="mt-6">
        {activeTab === "health" && <InventoryHealth />}
        {activeTab === "value" && <InventoryValue />}
        {activeTab === "risk" && <StockRisk />}
        {activeTab === "demand" && <DemandIntelligence />}
        {activeTab === "profitability" && <ProfitabilityKPIs />}
      </div>
    </div>
  );
}