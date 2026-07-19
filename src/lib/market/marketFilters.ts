import { MarketPrice } from "./type";
import { preferredMarketLocations } from "./preferredMarkets";

function normalize(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

export function filterPreferredMarkets(
  records: MarketPrice[]
): MarketPrice[] {
  return records.filter((record) => {
    const recordState = normalize(record.state);
    const searchableLocation = normalize(
      `${record.district} ${record.market}`
    );

    return preferredMarketLocations.some((location) => {
      const requiredState = normalize(location.state);

      if (recordState !== requiredState) {
        return false;
      }

      return location.searchTerms.some((term) =>
        searchableLocation.includes(normalize(term))
      );
    });
  });
}