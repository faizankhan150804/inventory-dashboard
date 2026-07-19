import { MarketPrice } from "./type";
import { quintalToKg } from "./utils";

export function cleanMarketData(records: any[]): MarketPrice[] {
  return records.map((record) => ({
    state: record.state,
    district: record.district,
    market: record.market,
    commodity: record.commodity,
    variety: record.variety,
    grade: record.grade,
    arrival_date: record.arrival_date,

    minPricePerKg: quintalToKg(record.min_price),
    maxPricePerKg: quintalToKg(record.max_price),
    modalPricePerKg: quintalToKg(record.modal_price),
  }));
}