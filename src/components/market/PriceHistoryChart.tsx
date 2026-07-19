"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type HistoryRecord = {
  date: string;
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety: string;
  grade: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  averagePrice: number;
};

type HistoryResponse = {
  success: boolean;

  filters: {
    commodity: string;
    market: string | null;
    state: string | null;
    district: string | null;
    days: number;
    fromDate: string;
  };

  count: number;

  summary: {
    lowestPrice: number;
    highestPrice: number;
    averagePrice: number;
  };

  records: HistoryRecord[];
};

const commodities = [
  "Onion",
  "Garlic",
  "Tamarind",
];

const dayOptions = [7, 30, 90];

function formatChartDate(date: string): string {
  const parsedDate = new Date(`${date}T00:00:00`);

  return parsedDate.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
}

function formatFullDate(date: string): string {
  const parsedDate = new Date(`${date}T00:00:00`);

  return parsedDate.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export default function PriceHistoryChart() {
  const [commodity, setCommodity] = useState("Onion");
  const [selectedMarket, setSelectedMarket] = useState("");
  const [days, setDays] = useState(30);

  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchHistory() {
      try {
        setLoading(true);
        setError("");

        const params = new URLSearchParams({
          commodity,
          days: String(days),
        });

        if (selectedMarket) {
          params.set("market", selectedMarket);
        }

        const response = await fetch(
          `/api/market-prices/history?${params.toString()}`,
          {
            cache: "no-store",
          }
        );

        const result: HistoryResponse = await response.json();

        if (!response.ok || !result.success) {
          throw new Error("Unable to load historical prices");
        }

        setData(result);
      } catch (fetchError) {
        console.error("Historical-price fetch failed:", fetchError);

        setError(
          fetchError instanceof Error
            ? fetchError.message
            : "Unable to load historical prices"
        );
      } finally {
        setLoading(false);
      }
    }

    fetchHistory();
  }, [commodity, selectedMarket, days]);

  const availableMarkets = useMemo(() => {
    if (!data) {
      return [];
    }

    return Array.from(
      new Set(data.records.map((record) => record.market))
    ).sort();
  }, [data]);

  const chartData = useMemo(() => {
    if (!data) {
      return [];
    }

    return data.records.map((record) => ({
      ...record,
      displayDate: formatChartDate(record.date),
    }));
  }, [data]);

  const latestRecord =
    data && data.records.length > 0
      ? data.records[data.records.length - 1]
      : null;

  return (
    <section className="space-y-6 rounded-xl border bg-white p-5 shadow-sm">
      <div>
        <h2 className="text-xl font-semibold text-gray-900">
          Historical Price Trend
        </h2>

        <p className="mt-1 text-sm text-gray-500">
          View minimum, maximum and modal mandi prices over time.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <label
            htmlFor="history-commodity"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Commodity
          </label>

          <select
            id="history-commodity"
            value={commodity}
            onChange={(event) => {
              setCommodity(event.target.value);
              setSelectedMarket("");
            }}
            className="w-full rounded-lg border px-3 py-2"
          >
            {commodities.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="history-market"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Market
          </label>

          <select
            id="history-market"
            value={selectedMarket}
            onChange={(event) =>
              setSelectedMarket(event.target.value)
            }
            className="w-full rounded-lg border px-3 py-2"
          >
            <option value="">All available markets</option>

            {availableMarkets.map((market) => (
              <option key={market} value={market}>
                {market}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="history-days"
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Date range
          </label>

          <select
            id="history-days"
            value={days}
            onChange={(event) =>
              setDays(Number(event.target.value))
            }
            className="w-full rounded-lg border px-3 py-2"
          >
            {dayOptions.map((option) => (
              <option key={option} value={option}>
                Last {option} days
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading && (
        <div className="flex min-h-72 items-center justify-center rounded-lg bg-gray-50">
          <p className="text-sm text-gray-500">
            Loading historical prices...
          </p>
        </div>
      )}

      {!loading && error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {!loading &&
        !error &&
        data &&
        data.records.length === 0 && (
          <div className="flex min-h-72 items-center justify-center rounded-lg bg-gray-50 p-6 text-center">
            <div>
              <p className="font-medium text-gray-800">
                No historical records found
              </p>

              <p className="mt-1 text-sm text-gray-500">
                Records will appear after this commodity and market
                are saved on multiple dates.
              </p>
            </div>
          </div>
        )}

      {!loading &&
        !error &&
        data &&
        data.records.length > 0 && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SummaryCard
                title="Lowest Price"
                value={`₹${data.summary.lowestPrice.toFixed(2)}/kg`}
              />

              <SummaryCard
                title="Highest Price"
                value={`₹${data.summary.highestPrice.toFixed(2)}/kg`}
              />

              <SummaryCard
                title="Average Price"
                value={`₹${data.summary.averagePrice.toFixed(2)}/kg`}
              />

              <SummaryCard
                title="Historical Records"
                value={String(data.count)}
              />
            </div>

            <div className="h-96 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartData}
                  margin={{
                    top: 10,
                    right: 20,
                    left: 5,
                    bottom: 10,
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" />

                  <XAxis
                    dataKey="displayDate"
                    tick={{ fontSize: 12 }}
                  />

                  <YAxis
                    tick={{ fontSize: 12 }}
                    unit="₹"
                    domain={["auto", "auto"]}
                  />

                  <Tooltip
                    formatter={(value, name) => [
                      `₹${Number(value).toFixed(2)}/kg`,
                      name,
                    ]}
                    labelFormatter={(label) => `Date: ${label}`}
                  />

                  <Legend />

                  <Line
                    type="monotone"
                    dataKey="minPrice"
                    name="Minimum Price"
                    strokeWidth={2}
                    dot
                  />

                  <Line
                    type="monotone"
                    dataKey="maxPrice"
                    name="Maximum Price"
                    strokeWidth={2}
                    dot
                  />

                  <Line
                    type="monotone"
                    dataKey="modalPrice"
                    name="Modal Price"
                    strokeWidth={3}
                    dot
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {latestRecord && (
              <div className="rounded-lg bg-gray-50 p-4 text-sm text-gray-600">
                Latest historical record:{" "}
                <span className="font-medium text-gray-900">
                  {latestRecord.market}
                </span>{" "}
                at ₹{latestRecord.modalPrice.toFixed(2)}/kg on{" "}
                {formatFullDate(latestRecord.date)}.
              </div>
            )}
          </>
        )}
    </section>
  );
}

function SummaryCard({
  title,
  value,
}: {
  title: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border bg-gray-50 p-4">
      <p className="text-sm text-gray-500">{title}</p>

      <p className="mt-1 text-xl font-semibold text-gray-900">
        {value}
      </p>
    </div>
  );
}