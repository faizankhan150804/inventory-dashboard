import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  computeInventoryIntelligence,
  type InventoryProductRow,
  type InventorySaleRow,
} from "@/lib/inventoryIntelligence";

type ReorderResponse = {
  summary: {
    total_products: number;
    reorder_needed_count: number;
    high_urgency_count: number;
  };
  suggestions: ReturnType<typeof computeInventoryIntelligence>;
};

function getUrgencyRank(value: "high" | "medium" | "low") {
  if (value === "high") return 0;
  if (value === "medium") return 1;
  return 2;
}

function formatDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export async function GET() {
  try {
    const today = new Date();
    const todayStr = formatDate(today);

    const date30 = new Date();
    date30.setDate(date30.getDate() - 29);
    const start30 = formatDate(date30);

    const [productsRes, salesRes] = await Promise.all([
      supabaseAdmin
        .from("products")
        .select("id, name, stock_kg, low_stock_threshold, price_per_kg, unit_type")
        .order("created_at", { ascending: false }),

      supabaseAdmin
        .from("sales")
        .select("id, product_id, sale_date, quantity_kg")
        .gte("sale_date", start30)
        .lte("sale_date", todayStr)
        .order("sale_date", { ascending: true }),
    ]);

    if (productsRes.error) {
      throw new Error(`Products fetch failed: ${productsRes.error.message}`);
    }

    if (salesRes.error) {
      throw new Error(`Sales fetch failed: ${salesRes.error.message}`);
    }

    const products = (productsRes.data ?? []) as InventoryProductRow[];
    const sales = (salesRes.data ?? []) as InventorySaleRow[];

    const intelligence = computeInventoryIntelligence({ products, sales });

    const suggestions = [...intelligence].sort((a, b) => {
      if (getUrgencyRank(a.reorder_urgency) !== getUrgencyRank(b.reorder_urgency)) {
        return getUrgencyRank(a.reorder_urgency) - getUrgencyRank(b.reorder_urgency);
      }

      if (a.reorder_needed !== b.reorder_needed) {
        return a.reorder_needed ? -1 : 1;
      }

      return b.suggested_reorder_kg - a.suggested_reorder_kg;
    });

    const response: ReorderResponse = {
      summary: {
        total_products: suggestions.length,
        reorder_needed_count: suggestions.filter((s) => s.reorder_needed).length,
        high_urgency_count: suggestions.filter((s) => s.reorder_urgency === "high").length,
      },
      suggestions,
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error("AI Reorder Suggestions API error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to load reorder suggestions.",
      },
      { status: 500 }
    );
  }
}