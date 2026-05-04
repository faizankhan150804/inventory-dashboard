import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { openai } from "@/lib/openai";

type ProductRow = {
  id: string;
  name: string | null;
  stock_kg: number | null;
  low_stock_threshold: number | null;
  price_per_kg: number | null;
  cost_price: number | null;
  unit_type: string | null;
};

type SaleRow = {
  id: string;
  product_id: string | null;
  sale_date: string | null;
  quantity_kg: number | null;
  selling_price_per_kg: number | null;
  created_at: string | null;
};

type ProductSummary = {
  product_id: string;
  name: string;
  stock_kg: number;
  low_stock_threshold: number;
  price_per_kg: number;
  cost_price: number;
  inventory_value: number;
  sold_last_7_days: number;
  sold_last_30_days: number;
  avg_daily_sales_7d: number;
  avg_daily_sales_30d: number;
  days_of_inventory: number | null;
  health_status: "critical" | "low" | "healthy" | "overstock";
};

type InsightCard = {
  title: string;
  priority: "high" | "medium" | "low";
  category:
    | "inventory"
    | "reorder"
    | "sales"
    | "profit"
    | "risk"
    | "operations";
  product_name: string | null;
  message: string;
  action: string;
};

type AIInsightResponse = {
  summary: {
    total_products: number;
    total_inventory_value: number;
    low_stock_count: number;
    critical_stock_count: number;
    overstock_count: number;
  };
  insights: InsightCard[];
};

function formatDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function safeNumber(value: number | null | undefined) {
  return Number(value ?? 0);
}

function computeHealthStatus(params: {
  stockKg: number;
  lowStockThreshold: number;
  daysOfInventory: number | null;
}): "critical" | "low" | "healthy" | "overstock" {
  const { stockKg, lowStockThreshold, daysOfInventory } = params;

  if (stockKg <= 0) return "critical";

  if (lowStockThreshold > 0 && stockKg <= lowStockThreshold) {
    return "low";
  }

  // Align AI Insights with KPI-style movement logic
  if (daysOfInventory !== null && daysOfInventory > 90) {
    return "overstock";
  }

  return "healthy";
}

export async function GET() {
  try {
    const today = new Date();
    const todayStr = formatDate(today);

    const date7 = new Date();
    date7.setDate(date7.getDate() - 6);
    const start7 = formatDate(date7);

    const date30 = new Date();
    date30.setDate(date30.getDate() - 29);
    const start30 = formatDate(date30);

    const [productsRes, salesRes] = await Promise.all([
      supabaseAdmin
        .from("products")
        .select(
          "id, name, stock_kg, low_stock_threshold, price_per_kg, cost_price, unit_type"
        )
        .order("created_at", { ascending: false }),

      supabaseAdmin
        .from("sales")
        .select(
          "id, product_id, sale_date, quantity_kg, selling_price_per_kg, created_at"
        )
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

    const products = (productsRes.data ?? []) as ProductRow[];
    const sales = (salesRes.data ?? []) as SaleRow[];

    const productSummaries: ProductSummary[] = products.map((product) => {
      const stockKg = safeNumber(product.stock_kg);
      const lowStockThreshold = safeNumber(product.low_stock_threshold);
      const pricePerKg = safeNumber(product.price_per_kg);
      const costPrice = safeNumber(product.cost_price);

      const productSales = sales.filter((sale) => sale.product_id === product.id);

      const soldLast7Days = productSales
        .filter(
          (sale) =>
            sale.sale_date && sale.sale_date >= start7 && sale.sale_date <= todayStr
        )
        .reduce((sum, sale) => sum + safeNumber(sale.quantity_kg), 0);

      const soldLast30Days = productSales
        .filter(
          (sale) =>
            sale.sale_date && sale.sale_date >= start30 && sale.sale_date <= todayStr
        )
        .reduce((sum, sale) => sum + safeNumber(sale.quantity_kg), 0);

      const avgDailySales7d = soldLast7Days / 7;
      const avgDailySales30d = soldLast30Days / 30;

      const daysOfInventory =
        avgDailySales30d > 0 ? round2(stockKg / avgDailySales30d) : null;

      const healthStatus = computeHealthStatus({
        stockKg,
        lowStockThreshold,
        daysOfInventory,
      });

      return {
        product_id: product.id,
        name: product.name ?? "Unnamed Product",
        stock_kg: round2(stockKg),
        low_stock_threshold: round2(lowStockThreshold),
        price_per_kg: round2(pricePerKg),
        cost_price: round2(costPrice),
        inventory_value: round2(stockKg * pricePerKg),
        sold_last_7_days: round2(soldLast7Days),
        sold_last_30_days: round2(soldLast30Days),
        avg_daily_sales_7d: round2(avgDailySales7d),
        avg_daily_sales_30d: round2(avgDailySales30d),
        days_of_inventory: daysOfInventory,
        health_status: healthStatus,
      };
    });

    const totalInventoryValue = productSummaries.reduce(
      (sum, item) => sum + item.inventory_value,
      0
    );

    const lowStockCount = productSummaries.filter(
      (item) => item.health_status === "low"
    ).length;

    const criticalStockCount = productSummaries.filter(
      (item) => item.health_status === "critical"
    ).length;

    const overstockCount = productSummaries.filter(
      (item) => item.health_status === "overstock"
    ).length;

    const compactSummary = productSummaries
      .sort((a, b) => {
        const aRisk =
          a.health_status === "critical"
            ? 0
            : a.health_status === "low"
            ? 1
            : a.health_status === "overstock"
            ? 2
            : 3;

        const bRisk =
          b.health_status === "critical"
            ? 0
            : b.health_status === "low"
            ? 1
            : b.health_status === "overstock"
            ? 2
            : 3;

        if (aRisk !== bRisk) return aRisk - bRisk;
        return a.stock_kg - b.stock_kg;
      })
      .slice(0, 20);

    const promptPayload = {
      business_type:
        "Wholesale inventory and order management for onions, tamarind, garlic, rice, and red chilli.",
      rules: [
        "This is a wholesale business, not a small retail shop.",
        "Some items have variable packet weights, so recommendations should think in kg and sales velocity.",
        "Prioritize stock risk, reorder urgency, inventory blockage, demand movement, and operational actions.",
        "Return actionable ERP-style recommendations for dashboard cards.",
        "Do not mention unknown data. Use only the provided summary.",
      ],
      summary: {
        total_products: productSummaries.length,
        total_inventory_value: round2(totalInventoryValue),
        low_stock_count: lowStockCount,
        critical_stock_count: criticalStockCount,
        overstock_count: overstockCount,
      },
      products: compactSummary,
    };

    try {
      const response = await openai.responses.create({
        model: "gpt-5.4",
        input: [
          {
            role: "system",
            content: [
              {
                type: "input_text",
                text:
                  "You are an ERP inventory intelligence assistant for a wholesale business. Generate concise, practical, business-safe recommendations in strict JSON.",
              },
            ],
          },
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: JSON.stringify(promptPayload),
              },
            ],
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "ai_smart_insights",
            strict: true,
            schema: {
              type: "object",
              additionalProperties: false,
              properties: {
                summary: {
                  type: "object",
                  additionalProperties: false,
                  properties: {
                    total_products: { type: "number" },
                    total_inventory_value: { type: "number" },
                    low_stock_count: { type: "number" },
                    critical_stock_count: { type: "number" },
                    overstock_count: { type: "number" },
                  },
                  required: [
                    "total_products",
                    "total_inventory_value",
                    "low_stock_count",
                    "critical_stock_count",
                    "overstock_count",
                  ],
                },
                insights: {
                  type: "array",
                  items: {
                    type: "object",
                    additionalProperties: false,
                    properties: {
                      title: { type: "string" },
                      priority: {
                        type: "string",
                        enum: ["high", "medium", "low"],
                      },
                      category: {
                        type: "string",
                        enum: [
                          "inventory",
                          "reorder",
                          "sales",
                          "profit",
                          "risk",
                          "operations",
                        ],
                      },
                      product_name: { type: ["string", "null"] },
                      message: { type: "string" },
                      action: { type: "string" },
                    },
                    required: [
                      "title",
                      "priority",
                      "category",
                      "product_name",
                      "message",
                      "action",
                    ],
                  },
                },
              },
              required: ["summary", "insights"],
            },
          },
        },
      });

      const raw = response.output_text;
      const parsed = JSON.parse(raw) as AIInsightResponse;

      return NextResponse.json(parsed);
    } catch (error) {
      console.error("AI Smart Insights API error:", error);

      const fallbackInsights: AIInsightResponse = {
        summary: {
          total_products: productSummaries.length,
          total_inventory_value: round2(totalInventoryValue),
          low_stock_count: lowStockCount,
          critical_stock_count: criticalStockCount,
          overstock_count: overstockCount,
        },
        insights: [
          ...productSummaries
            .filter((p) => p.health_status === "critical")
            .slice(0, 2)
            .map((p) => ({
              title: "Critical Stock Alert",
              priority: "high" as const,
              category: "inventory" as const,
              product_name: p.name,
              message: `${p.name} will run out soon based on current sales.`,
              action: "Reorder stock immediately.",
            })),

          ...productSummaries
            .filter((p) => p.health_status === "overstock")
            .map((p) => ({
              title: "Overstock Warning",
              priority: "medium" as const,
              category: "inventory" as const,
              product_name: p.name,
              message: `${p.name} has excess stock and low movement.`,
              action: "Consider discount or faster sales.",
            })),
        ],
      };

      if (fallbackInsights.insights.length === 0) {
        fallbackInsights.insights.push({
          title: "Inventory looks stable",
          priority: "low",
          category: "operations",
          product_name: null,
          message:
            "No critical or overstock items were found from current product movement.",
          action: "Continue monitoring stock and daily sales.",
        });
      }

      return NextResponse.json(fallbackInsights);
    }
  } catch (error) {
    console.error("Smart insights route error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to load smart insights.",
      },
      { status: 500 }
    );
  }
}