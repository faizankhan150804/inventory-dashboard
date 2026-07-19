import { MarketAnalytics, MarketPrice } from "./type";

function roundToTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calculateMarketAnalytics(
  records: MarketPrice[]
): MarketAnalytics {
  if (records.length === 0) {
    return {
      averagePricePerKg: 0,
      lowestPricePerKg: 0,
      highestPricePerKg: 0,
      cheapestMarket: null,
      mostExpensiveMarket: null,
      totalRecords: 0,
      totalStates: 0,
      totalDistricts: 0,
      totalMarkets: 0,
    };
  }

  let totalModalPrice = 0;
  let cheapestMarket = records[0];
  let mostExpensiveMarket = records[0];

  const states = new Set<string>();
  const districts = new Set<string>();
  const markets = new Set<string>();

  for (const record of records) {
    totalModalPrice += record.modalPricePerKg;

    if (
      record.modalPricePerKg <
      cheapestMarket.modalPricePerKg
    ) {
      cheapestMarket = record;
    }

    if (
      record.modalPricePerKg >
      mostExpensiveMarket.modalPricePerKg
    ) {
      mostExpensiveMarket = record;
    }

    states.add(record.state);

    districts.add(
      `${record.state}-${record.district}`
    );

    markets.add(
      `${record.state}-${record.district}-${record.market}`
    );
  }

  const averagePrice =
    totalModalPrice / records.length;

  return {
    averagePricePerKg: roundToTwoDecimals(averagePrice),

    lowestPricePerKg:
      cheapestMarket.modalPricePerKg,

    highestPricePerKg:
      mostExpensiveMarket.modalPricePerKg,

    cheapestMarket,
    mostExpensiveMarket,

    totalRecords: records.length,
    totalStates: states.size,
    totalDistricts: districts.size,
    totalMarkets: markets.size,
  };
}