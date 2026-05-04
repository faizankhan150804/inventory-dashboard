import { supabase } from "@/lib/supabaseClient";
import type { ShopProduct } from "@/lib/products/types";

export async function getShopProducts(): Promise<ShopProduct[]> {
  const { data, error } = await supabase
    .from("products")
    .select(`
      id,
      name,
      unit_type,
      price_per_kg,
      stock_kg,
      size_lot_grade,
      product_type
    `)
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []) as ShopProduct[];
}