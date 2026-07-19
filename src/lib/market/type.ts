export type CleanMarketRecord = {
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
};

export type MarketPriceHistoryRow = {
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety: string;
  grade: string;
  arrival_date: string;
  min_price: number;
  max_price: number;
  modal_price: number;
  average_price: number;
  source: "AGMARKNET";
};