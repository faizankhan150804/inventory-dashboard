export type ShopProduct = {
  id: string;
  name: string;
  unit_type: string | null;
  price_per_kg: number | null;
  stock_kg: number | null;
  size_lot_grade: string | null;
  product_type: string | null;
};