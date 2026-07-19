import type {
  CleanMarketRecord,
  MarketPriceHistoryRow,
} from "@/lib/market/type";

import { convertArrivalDateToISO } from "@/lib/market/utils";
import { createAdminClient } from "@/lib/supabase/admin";

export function convertToHistoryRows(
  records: CleanMarketRecord[]
): MarketPriceHistoryRow[] {
  if (!Array.isArray(records)) {
    return [];
  }

  return records
    .map((record): MarketPriceHistoryRow | null => {
      const arrivalDate = convertArrivalDateToISO(
        record.arrival_date
      );

      if (!arrivalDate) {
        console.warn(
          "Skipping invalid arrival date:",
          record.arrival_date,
          record.market
        );

        return null;
      }

      const averagePrice =
        record.modalPricePerKg > 0
          ? record.modalPricePerKg
          : Number(
              (
                (record.minPricePerKg +
                  record.maxPricePerKg) /
                2
              ).toFixed(2)
            );

      return {
        state: record.state,
        district: record.district,
        market: record.market,
        commodity: record.commodity,
        variety: record.variety || "Unknown",
        grade: record.grade || "Unknown",
        arrival_date: arrivalDate,
        min_price: record.minPricePerKg,
        max_price: record.maxPricePerKg,
        modal_price: record.modalPricePerKg,
        average_price: averagePrice,
        source: "AGMARKNET",
      };
    })
    .filter(
      (record): record is MarketPriceHistoryRow =>
        record !== null
    );
}

export async function saveMarketPriceHistory(
  records: CleanMarketRecord[]
): Promise<{
  saved: number;
  skipped: number;
}> {
  const historyRows = convertToHistoryRows(records);

  if (historyRows.length === 0) {
    return {
      saved: 0,
      skipped: records.length,
    };
  }

  const supabase = createAdminClient();

  const { error } = await supabase
    .from("market_price_history")
    .upsert(historyRows, {
      onConflict:
        "state,district,market,commodity,variety,grade,arrival_date",
    });

  if (error) {
    console.error("History upsert error:", error);

    throw new Error(error.message);
  }

  return {
    saved: historyRows.length,
    skipped: records.length - historyRows.length,
  };
}