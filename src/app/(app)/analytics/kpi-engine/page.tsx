"use client";

import { useState } from "react";
import InventoryHealth from "./inventory-health/page";

type TabType = "health" | "value" | "risk" | "smart";

export default function KpiEnginePage() {
  const [activeTab, setActiveTab] = useState<TabType>("health");

  return (
    <div className="p-6">

      <h1 className="text-2xl font-bold mb-4">KPI Engine</h1>

      <div className="flex gap-4 border-b pb-2 mb-6">

        <button
          onClick={() => setActiveTab("health")}
          className={`px-4 py-2 rounded ${
            activeTab === "health" ? "bg-blue-600 text-white" : "bg-gray-100"
          }`}
        >
          Inventory Health
        </button>

        <button
          onClick={() => setActiveTab("value")}
          className={`px-4 py-2 rounded ${
            activeTab === "value" ? "bg-blue-600 text-white" : "bg-gray-100"
          }`}
        >
          Inventory Value
        </button>

        <button
          onClick={() => setActiveTab("risk")}
          className={`px-4 py-2 rounded ${
            activeTab === "risk" ? "bg-blue-600 text-white" : "bg-gray-100"
          }`}
        >
          Stock Risk
        </button>

        <button
          onClick={() => setActiveTab("smart")}
          className={`px-4 py-2 rounded ${
            activeTab === "smart" ? "bg-blue-600 text-white" : "bg-gray-100"
          }`}
        >
          Smart KPIs
        </button>

      </div>

      {activeTab === "health" && <InventoryHealth />}

      {activeTab === "value" && (
        <div>
          <h2 className="text-xl font-semibold">Inventory Value Analysis</h2>
          <p className="text-gray-500 mt-2">
            This section will show capital distribution and top value products.
          </p>
        </div>
      )}

      {activeTab === "risk" && (
        <div>
          <h2 className="text-xl font-semibold">Stock Risk</h2>
          <p className="text-gray-500 mt-2">
            This section will show stockout predictions and risk alerts.
          </p>
        </div>
      )}

      {activeTab === "smart" && (
        <div>
          <h2 className="text-xl font-semibold">Smart KPIs</h2>
          <p className="text-gray-500 mt-2">
            AI-driven insights like reorder suggestions will appear here.
          </p>
        </div>
      )}

    </div>
  );
}