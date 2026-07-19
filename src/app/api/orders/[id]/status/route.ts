import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
){
  try {
    const { id: orderId } = await context.params;
    const body = await request.json();
    const newStatus = String(body.status ?? "").trim().toUpperCase();

    const allowedStatuses = ["CONFIRMED", "PROCESSING"];

    if (!orderId) {
      return NextResponse.json({ error: "Order ID is required" }, { status: 400 });
    }

    if (!allowedStatuses.includes(newStatus)) {
      return NextResponse.json({ error: "Invalid status update" }, { status: 400 });
    }

    const { data: currentOrder, error: orderError } = await supabaseAdmin
      .from("orders")
      .select("id, status")
      .eq("id", orderId)
      .single();

    if (orderError || !currentOrder) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const currentStatus = String(currentOrder.status ?? "").trim().toUpperCase();

    const isValidMove =
      (currentStatus === "NEW" && newStatus === "CONFIRMED") ||
      (currentStatus === "CONFIRMED" && newStatus === "PROCESSING");

    if (!isValidMove) {
      return NextResponse.json(
        { error: `Cannot change order from ${currentStatus} to ${newStatus}` },
        { status: 400 }
      );
    }

    const { error: updateError } = await supabaseAdmin
      .from("orders")
      .update({
        status: newStatus,
        is_seen_by_admin: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", orderId);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: `Order updated to ${newStatus}`,
    });
  } catch (error) {
    console.error("Update order status API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}