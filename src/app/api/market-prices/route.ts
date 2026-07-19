import { NextRequest, NextResponse } from "next/server";
import { cleanMarketData } from "@/lib/market/marketService";
import { calculateMarketAnalytics } from "@/lib/market/marketAnalytics";
import { filterPreferredMarkets } from "@/lib/market/marketFilters";
import { saveMarketPriceHistory } from "@/lib/market/marketHistoryService";

const RESOURCE_ID = "9ef84268-d588-465a-a308-a864a43d0070";
const DATA_GOV_URL = `https://api.data.gov.in/resource/${RESOURCE_ID}`;

export async function GET(request: NextRequest) {
  try {
    const apiKey = process.env.DATA_GOV_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        {
          success: false,
          message: "DATA_GOV_API_KEY is missing from .env.local",
        },
        { status: 500 }
      );
    }

    const searchParams = request.nextUrl.searchParams;

    const commodity = searchParams.get("commodity") || "Onion";
    const state = searchParams.get("state") || "";
    const district = searchParams.get("district") || "";
    const market = searchParams.get("market") || "";
    const limit = searchParams.get("limit") || "1000";

    const apiUrl = new URL(DATA_GOV_URL);

    apiUrl.searchParams.set("api-key", apiKey);
    apiUrl.searchParams.set("format", "json");
    apiUrl.searchParams.set("limit", limit);
    apiUrl.searchParams.set("filters[commodity]", commodity);

    if (state) {
      apiUrl.searchParams.set("filters[state]", state);
    }

    if (district) {
      apiUrl.searchParams.set("filters[district]", district);
    }

    if (market) {
      apiUrl.searchParams.set("filters[market]", market);
    }

    const response = await fetch(apiUrl.toString(), {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      const errorText = await response.text();

      console.error("Data.gov.in API error:", errorText);

      return NextResponse.json(
        {
          success: false,
          message: "Unable to fetch market prices",
          status: response.status,
        },
        { status: response.status }
      );
    }

  const data = await response.json();

const cleanedRecords = cleanMarketData(
  data.records || []
);
const targetStates = [
  "Andhra Pradesh",
  "Karnataka",
  "Maharashtra",
  "Madhya Pradesh",
];

const availableTargetMarkets = Array.from(
  new Map(
    cleanedRecords
      .filter((record) =>
        targetStates.some(
          (state) =>
            state.toLowerCase() === record.state.toLowerCase()
        )
      )
      .map((record) => [
        `${record.state}-${record.district}-${record.market}`,
        {
          state: record.state,
          district: record.district,
          market: record.market,
          arrivalDate: record.arrival_date,
        },
      ])
  ).values()
);
const uniqueMarkets = Array.from(
  new Map(
    cleanedRecords.map((record) => [
      `${record.state}-${record.district}-${record.market}`,
      {
        state: record.state,
        district: record.district,
        market: record.market,
      },
    ])
  ).values()
);

console.log("Available markets from API:", uniqueMarkets);

const preferredRecords = filterPreferredMarkets(
  cleanedRecords
);
let historyResult = {
  saved: 0,
  skipped: 0,
  
};

try {
  historyResult = await saveMarketPriceHistory(
    preferredRecords
  );
} catch (historyError) {
  console.error(
    "Historical market-price storage failed:",
    historyError
  );
}

const analytics = calculateMarketAnalytics(
  preferredRecords
);

return NextResponse.json({
  success: true,
  commodity,
  downloadedRecords: cleanedRecords.length,
  matchedRecords: preferredRecords.length,
  totalAvailableRecords: Number(data.total || 0),
  history: historyResult,
  analytics,
  records: preferredRecords,

  // Temporary debugging
  availableTargetMarkets,
});
  } catch (error) {
    console.error("Market price API error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Internal server error while fetching market prices",
      },
      { status: 500 }
    );
  }
}