import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

type HistoryRow = {
  arrival_date: string;
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety: string;
  grade: string;
  min_price: number | string;
  max_price: number | string;
  modal_price: number | string;
  average_price: number | string;
};

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;

    const commodity = searchParams.get("commodity") || "Onion";
    const market = searchParams.get("market") || "";
    const state = searchParams.get("state") || "";
    const district = searchParams.get("district") || "";

    const requestedDays = Number(searchParams.get("days") || "30");

    const days =
      Number.isInteger(requestedDays) &&
      requestedDays > 0 &&
      requestedDays <= 365
        ? requestedDays
        : 30;

    const fromDate = new Date();

    /*
      days = 30 means:
      today + previous 29 days
    */
    fromDate.setDate(fromDate.getDate() - (days - 1));

    const fromDateString = fromDate.toISOString().split("T")[0];

    const supabase = createAdminClient();

    let query = supabase
      .from("market_price_history")
      .select(
        `
          arrival_date,
          state,
          district,
          market,
          commodity,
          variety,
          grade,
          min_price,
          max_price,
          modal_price,
          average_price
        `
      )
      .eq("commodity", commodity)
      .gte("arrival_date", fromDateString)
      .order("arrival_date", { ascending: true });

    if (market) {
      query = query.eq("market", market);
    }

    if (state) {
      query = query.eq("state", state);
    }

    if (district) {
      query = query.eq("district", district);
    }

    const { data, error } = await query;

    if (error) {
      console.error("Historical-price query failed:", error);

      return NextResponse.json(
        {
          success: false,
          message: "Unable to fetch historical market prices",
          error: error.message,
        },
        { status: 500 }
      );
    }

    const records = ((data || []) as HistoryRow[]).map((row) => ({
      date: row.arrival_date,
      state: row.state,
      district: row.district,
      market: row.market,
      commodity: row.commodity,
      variety: row.variety,
      grade: row.grade,
      minPrice: Number(row.min_price),
      maxPrice: Number(row.max_price),
      modalPrice: Number(row.modal_price),
      averagePrice: Number(row.average_price),
    }));

    const modalPrices = records
      .map((record) => record.modalPrice)
      .filter((price) => Number.isFinite(price) && price > 0);

    const summary =
      modalPrices.length > 0
        ? {
            lowestPrice: Math.min(...modalPrices),
            highestPrice: Math.max(...modalPrices),
            averagePrice: Number(
              (
                modalPrices.reduce((total, price) => total + price, 0) /
                modalPrices.length
              ).toFixed(2)
            ),
          }
        : {
            lowestPrice: 0,
            highestPrice: 0,
            averagePrice: 0,
          };

    return NextResponse.json({
      success: true,
      filters: {
        commodity,
        market: market || null,
        state: state || null,
        district: district || null,
        days,
        fromDate: fromDateString,
      },
      count: records.length,
      summary,
      records,
    });
  } catch (error) {
    console.error("Historical market-price API error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Internal server error while fetching historical prices",
      },
      { status: 500 }
    );
  }
}