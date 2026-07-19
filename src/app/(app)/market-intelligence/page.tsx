"use client";

import { useEffect, useState } from "react";
import PriceHistoryChart from "@/components/market/PriceHistoryChart";
interface MarketRecord {
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety: string;
  grade: string;
  arrival_date: string;
  minPricePerKg: number;
  maxPricePerKg: number;
  modalPricePerKg: number;
}

interface MarketAnalytics {
  averagePricePerKg: number;
  lowestPricePerKg: number;
  highestPricePerKg: number;
  cheapestMarket: MarketRecord | null;
  mostExpensiveMarket: MarketRecord | null;
  totalRecords: number;
  totalStates: number;
  totalDistricts: number;
  totalMarkets: number;
}

interface MarketApiResponse {
  success: boolean;
  commodity: string;
  downloadedRecords: number;
  matchedRecords: number;
  totalAvailableRecords: number;
  analytics: MarketAnalytics;
  records: MarketRecord[];
  message?: string;
}

export default function MarketIntelligencePage() {
  const [commodity, setCommodity] = useState("Onion");
  const [data, setData] = useState<MarketApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function fetchMarketPrices(selectedCommodity: string) {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        `/api/market-prices?commodity=${encodeURIComponent(
          selectedCommodity
        )}`,
        {
          cache: "no-store",
        }
      );

      const result: MarketApiResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to fetch market prices"
        );
      }

      setData(result);
    } catch (error) {
      console.error(error);

      setData(null);

      setError(
        error instanceof Error
          ? error.message
          : "Something went wrong"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchMarketPrices(commodity);
  }, [commodity]);

  if (loading) {
    return (
      <div className="p-6">
        <h1 className="text-2xl font-bold">
          Live Market Intelligence
        </h1>

        <p className="mt-4 text-gray-500">
          Loading live mandi prices...
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6">
        <h1 className="text-2xl font-bold">
          Live Market Intelligence
        </h1>

        <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-red-700">
            {error || "Market data is unavailable"}
          </p>

          <button
            onClick={() => fetchMarketPrices(commodity)}
            className="mt-3 rounded-md bg-red-600 px-4 py-2 text-white"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  const { analytics, records } = data;

  return (
    <div className="space-y-6 p-6">
      {/* Page heading */}

      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="text-2xl font-bold">
            Live Market Intelligence
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Live wholesale mandi prices from your preferred
            sourcing markets
          </p>
        </div>

        <div className="flex gap-3">
          <select
            value={commodity}
            onChange={(event) =>
              setCommodity(event.target.value)
            }
            className="rounded-md border px-4 py-2"
          >
            <option value="Onion">Onion</option>
            <option value="Garlic">Garlic</option>
            <option value="Tamarind">Tamarind</option>
          </select>

          <button
            onClick={() => fetchMarketPrices(commodity)}
            className="rounded-md bg-black px-4 py-2 text-white"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Analytics cards */}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">
            Average Modal Price
          </p>

          <p className="mt-2 text-3xl font-bold">
            ₹{analytics.averagePricePerKg.toFixed(2)}
          </p>

          <p className="mt-1 text-sm text-gray-500">
            per kg
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">
            Cheapest Market
          </p>

          <p className="mt-2 text-3xl font-bold">
            ₹{analytics.lowestPricePerKg.toFixed(2)}
          </p>

          <p className="mt-1 text-sm text-gray-500">
            {analytics.cheapestMarket?.market || "Not available"}
          </p>

          <p className="text-xs text-gray-400">
            {analytics.cheapestMarket?.district}
            {analytics.cheapestMarket?.state
              ? `, ${analytics.cheapestMarket.state}`
              : ""}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">
            Highest Market Price
          </p>

          <p className="mt-2 text-3xl font-bold">
            ₹{analytics.highestPricePerKg.toFixed(2)}
          </p>

          <p className="mt-1 text-sm text-gray-500">
            {analytics.mostExpensiveMarket?.market ||
              "Not available"}
          </p>

          <p className="text-xs text-gray-400">
            {analytics.mostExpensiveMarket?.district}
            {analytics.mostExpensiveMarket?.state
              ? `, ${analytics.mostExpensiveMarket.state}`
              : ""}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">
            Markets Covered
          </p>

          <p className="mt-2 text-3xl font-bold">
            {analytics.totalMarkets}
          </p>

          <p className="mt-1 text-sm text-gray-500">
            {analytics.totalStates} states ·{" "}
            {analytics.totalDistricts} districts
          </p>
        </div>
      </div>

      {/* Market prices table */}

      <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="border-b p-5">
          <h2 className="text-lg font-semibold">
            Preferred Market Prices
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            {data.matchedRecords} matching records found for{" "}
            {commodity}
          </p>
        </div>

        {records.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            No live records were found for {commodity} in your
            preferred markets.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left">
                <tr>
                  <th className="px-4 py-3">Market</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Variety</th>
                  <th className="px-4 py-3">Minimum</th>
                  <th className="px-4 py-3">Maximum</th>
                  <th className="px-4 py-3">Modal</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>

              <tbody>
                {records.map((record, index) => (
                  <tr
                    key={`${record.state}-${record.district}-${record.market}-${index}`}
                    className="border-t"
                  >
                    <td className="px-4 py-3 font-medium">
                      {record.market}
                    </td>

                    <td className="px-4 py-3">
                      <p>{record.district}</p>
                      <p className="text-xs text-gray-500">
                        {record.state}
                      </p>
                    </td>

                    <td className="px-4 py-3">
                      {record.variety || "-"}
                    </td>

                    <td className="px-4 py-3">
                      ₹{record.minPricePerKg.toFixed(2)}
                    </td>

                    <td className="px-4 py-3">
                      ₹{record.maxPricePerKg.toFixed(2)}
                    </td>

                    <td className="px-4 py-3 font-semibold">
                      ₹{record.modalPricePerKg.toFixed(2)}
                    </td>

                    <td className="px-4 py-3">
                      {record.arrival_date}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
        {/* Historical Price Chart */}

      <PriceHistoryChart />
    </div>
  );
}