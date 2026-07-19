import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: orderId } = await context.params;


    if (!orderId) {
      return NextResponse.json(
        { error: "Order ID is required" },
        { status: 400 }
      );
    }

    const { data: currentOrder, error: currentOrderError } = await supabaseAdmin
      .from("orders")
      .select("id, status, customer_id, order_date")
      .eq("id", orderId)
      .single();

    if (currentOrderError || !currentOrder) {
      return NextResponse.json(
        { error: "Order not found" },
        { status: 404 }
      );
    }

    const dbStatus = (currentOrder.status ?? "").trim().toUpperCase();

    if (dbStatus === "DELIVERED") {
      return NextResponse.json(
        { error: "This order is already delivered." },
        { status: 400 }
      );
    }

    const { data: orderItems, error: orderItemsError } = await supabaseAdmin
      .from("order_items")
      .select("product_id, quantity, price")
      .eq("order_id", orderId);

    if (orderItemsError || !orderItems) {
      return NextResponse.json(
        { error: "Failed to fetch order items." },
        { status: 500 }
      );
    }

    for (const item of orderItems) {
      const qty = Number(item.quantity ?? 0);
      const price = Number(item.price ?? 0);

      if (!item.product_id || qty <= 0) continue;

      const { data: existingSale, error: existingSaleError } =
        await supabaseAdmin
          .from("sales")
          .select("id")
          .eq("order_id", orderId)
          .eq("product_id", item.product_id)
          .eq("sale_source", "app")
          .maybeSingle();

      if (existingSaleError) {
        return NextResponse.json(
          { error: "Failed to check existing app sales." },
          { status: 500 }
        );
      }

      if (!existingSale) {
        const { error: insertSaleError } = await supabaseAdmin
          .from("sales")
          .insert([
            {
              customer_id: currentOrder.customer_id,
              product_id: item.product_id,
              sale_date:
                currentOrder.order_date || new Date().toISOString().slice(0, 10),
              quantity_kg: qty,
              selling_price_per_kg: price,
              sale_source: "app",
              order_id: orderId,
              notes: "Auto-created from delivered app order",
            },
          ]);

        if (insertSaleError) {
          return NextResponse.json(
            { error: "Failed to create app sale: " + insertSaleError.message },
            { status: 500 }
          );
        }
      }
    }

    const { error: rpcError } = await supabaseAdmin.rpc(
      "mark_order_delivered_once",
      {
        p_order_id: orderId,
      }
    );

    if (rpcError) {
      return NextResponse.json(
        { error: "Failed to process delivery: " + rpcError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Order delivered successfully",
    });
  } catch (error) {
    console.error("Deliver order API error:", error);

    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}