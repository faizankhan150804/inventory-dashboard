import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { openai } from "@/lib/openai";
import { computeInventoryIntelligence } from "@/lib/inventoryIntelligence";

function normalizeText(value: string) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function buildFallbackReply(
  message: string,
  intelligence: ReturnType<typeof computeInventoryIntelligence>
) {
  let reply =
    "Try asking about low stock, overstock, reorder, demand forecast, or top demand products.";

  if (
    message.includes("low stock") ||
    message.includes("lowstock") 
    
  ) {
    const low = intelligence.filter(
      (p) => p.health_status === "low" || p.health_status === "critical"
    );

    reply =
      low.length === 0
        ? "No low stock items right now."
        : `Low stock items: ${low.map((p) => p.product_name).join(", ")}`;
  } else if (
    message.includes("overstock") ||
    message.includes("over stock") ||
    message.includes("extra stock")
  ) {
    const over = intelligence.filter((p) => p.health_status === "overstock");

    reply =
      over.length === 0
        ? "No overstock items right now."
        : `Overstock items: ${over.map((p) => p.product_name).join(", ")}`;
  } else if (
    message.includes("reorder") ||
    message.includes("order again") ||
    message.includes("restock")
  ) {
    const reorder = intelligence.filter((p) => p.reorder_needed);

    reply =
      reorder.length === 0
        ? "No reorder needed right now."
        : reorder
            .map(
              (p) => `${p.product_name}: reorder ${p.suggested_reorder_kg} kg`
            )
            .join("\n");
  } else if (
    message.includes("demand") ||
    message.includes("top demand") ||
    message.includes("highest demand")
  ) {
    const top = [...intelligence]
      .sort((a, b) => b.sold_last_30_days - a.sold_last_30_days)
      .slice(0, 3);

    reply =
      top.length === 0
        ? "No demand data available."
        : `Top demand products: ${top
            .map((p) => `${p.product_name} (${p.sold_last_30_days} kg in 30 days)`)
            .join(", ")}`;
  } else if (
    message.includes("predict") ||
    message.includes("forecast") ||
    message.includes("next 7") ||
    message.includes("next 30")
  ) {
    const product = intelligence.find((p) =>
      message.includes(p.product_name.toLowerCase())
    );

    if (!product) {
      reply = "Please specify a valid product name like onion, garlic, or rice.";
    } else {
      const avg7 = product.sold_last_7_days / 7;
      const avg30 = product.sold_last_30_days / 30;
      const predictedDaily = avg7 * 0.7 + avg30 * 0.3;
      const predicted7 = predictedDaily * 7;
      const predicted30 = predictedDaily * 30;

      reply = `${product.product_name} demand forecast:

Next 7 days: ${Math.round(predicted7)} kg
Next 30 days: ${Math.round(predicted30)} kg

Current stock: ${product.stock_kg} kg`;
    }
  }

  return reply;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const rawMessage = String(body?.message ?? "");
    const message = normalizeText(rawMessage);

    if (!rawMessage.trim()) {
      return NextResponse.json(
        { reply: "Please enter a question.", mode: "error" },
        { status: 400 }
      );
    }

    const today = new Date().toISOString().slice(0, 10);
    const date30 = new Date();
    date30.setDate(date30.getDate() - 29);
    const start30 = date30.toISOString().slice(0, 10);

    const [productsRes, salesRes, ordersRes] = await Promise.all([
      supabaseAdmin
        .from("products")
        .select(
          "id, name, stock_kg, low_stock_threshold, price_per_kg, cost_price, unit_type"
        ),
      supabaseAdmin
        .from("sales")
        .select(
          "id, product_id, sale_date, quantity_kg, selling_price_per_kg, created_at"
        )
        .gte("sale_date", start30)
        .lte("sale_date", today),
      supabaseAdmin
        .from("orders")
        .select("id, status, total_amount, order_date, created_at")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    if (productsRes.error) throw new Error(productsRes.error.message);
    if (salesRes.error) throw new Error(salesRes.error.message);
    if (ordersRes.error) throw new Error(ordersRes.error.message);

    const intelligence = computeInventoryIntelligence({
      products: productsRes.data ?? [],
      sales: salesRes.data ?? [],
    });

    const compactProducts = intelligence
      .map((p) => ({
        product_name: p.product_name,
        stock_kg: p.stock_kg,
        low_stock_threshold: p.low_stock_threshold,
        sold_last_7_days: p.sold_last_7_days,
        sold_last_30_days: p.sold_last_30_days,
        avg_daily_sales_30d: p.avg_daily_sales_30d,
        days_of_inventory: p.days_of_inventory,
        health_status: p.health_status,
        reorder_needed: p.reorder_needed,
        reorder_urgency: p.reorder_urgency,
        suggested_reorder_kg: p.suggested_reorder_kg,
      }))
      .sort((a, b) => b.sold_last_30_days - a.sold_last_30_days);

    const compactOrders = (ordersRes.data ?? []).slice(0, 10);

    try {
      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: `
You are an admin AI assistant for a wholesale inventory system.

Rules:
- Give clear, practical business advice
- Use product names from provided data
- Suggest actions (not just information)
- Identify stock issues (low stock, overstock, demand trends)
- If data is insufficient, say it clearly
- Keep responses short and business-focused
`
            },
          {
            role: "user",
            content: `User question: ${rawMessage}

Business context:
- This is a wholesale inventory and order management system.
- Products include onion, garlic, tamarind, rice, and similar bulk goods.
- Pricing is wholesale and stock is tracked in kg.
- Below is the latest 30-day product intelligence and recent orders.

Product intelligence:
${JSON.stringify(compactProducts, null, 2)}

Recent orders:
${JSON.stringify(compactOrders, null, 2)}

Please answer the user's question in plain text.`,
          },
        ],
        temperature: 0.3,
      });

      const reply =
        completion.choices[0]?.message?.content?.trim() ||
        "I could not generate a response.";

      return NextResponse.json({ reply, mode: "ai" });
    } catch (aiError) {
      console.error("OpenAI ERROR:", aiError);

      const fallbackReply = buildFallbackReply(message, intelligence);

      return NextResponse.json({
        reply: fallbackReply,
        mode: "fallback",
      });
    }
  } catch (error) {
    console.error("Admin assistant route error:", error);

    return NextResponse.json(
      {
        reply: "Failed to process request. Please try again.",
        mode: "error",
      },
      { status: 500 }
    );
  }
}