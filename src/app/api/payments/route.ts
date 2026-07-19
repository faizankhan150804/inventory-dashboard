import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { recalculateOrderPayment } from "@/lib/recalculateOrderPayment";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const orderId = body.order_id;
    const customerId = body.customer_id;
    const amount = Number(body.amount);
    const paymentMethod = body.payment_method ?? "CASH";

    if (!orderId) {
      return NextResponse.json({ error: "Order ID is required" }, { status: 400 });
    }

    if (!amount || amount <= 0) {
      return NextResponse.json({ error: "Valid amount is required" }, { status: 400 });
    }

    const { error: paymentInsertError } = await supabaseAdmin
      .from("payments")
      .insert({
        order_id: orderId,
        customer_id: customerId,
        amount,
        payment_method: paymentMethod,
        payment_date: new Date().toISOString().slice(0, 10),
      });

    if (paymentInsertError) {
      return NextResponse.json(
        { error: "Failed to save payment: " + paymentInsertError.message },
        { status: 500 }
      );
    }

    await recalculateOrderPayment(orderId);

    return NextResponse.json({
      success: true,
      message: "Payment added successfully",
    });
  } catch (error) {
    console.error("Add payment API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}