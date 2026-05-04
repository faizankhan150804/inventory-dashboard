import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import razorpay from "@/lib/razorpay/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

type CreateOrderRequest = {
  order_id: string;
};

export async function POST(req: NextRequest) {
  try {
    const body: CreateOrderRequest = await req.json();
    const { order_id } = body;

    if (!order_id) {
      return NextResponse.json(
        { success: false, message: "order_id is required" },
        { status: 400 }
      );
    }

    // 1. Fetch real order from your DB
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id, total_amount, customer_id, payment_status")
      .eq("id", order_id)
      .single();

    if (orderError || !order) {
      return NextResponse.json(
        { success: false, message: "Order not found" },
        { status: 404 }
      );
    }

    // Optional: block duplicate payment creation if already paid
    if (order.payment_status === "PAID") {
      return NextResponse.json(
        { success: false, message: "Order is already paid" },
        { status: 400 }
      );
    }

    const amount = Number(order.total_amount);

    if (!amount || isNaN(amount) || amount <= 0) {
      return NextResponse.json(
        { success: false, message: "Invalid order total amount" },
        { status: 400 }
      );
    }

    const amountInPaise = Math.round(amount * 100);
    const receipt = `order_${uuidv4().replace(/-/g, "").slice(0, 20)}`;

    // 2. Create Razorpay order
    const razorpayOrder = await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt,
      notes: {
        order_id: order.id,
        customer_id: order.customer_id ?? "",
      },
    });

    // 3. Save transaction log
    const { error: transactionError } = await supabase
      .from("transactions")
      .insert({
        order_id: order.id,
        razorpay_order_id: razorpayOrder.id,
        razorpay_payment_id: null,
        razorpay_signature: null,
        amount: amountInPaise,
        amount_display: amount,
        currency: "INR",
        receipt,
        status: "created",
        method: "unknown",
        user_id: order.customer_id ?? null,
        user_email: null,
        user_contact: null,
        order_reference: order.id,
        notes: {
          source: "order_payment",
        },
        error_code: null,
        error_description: null,
        webhook_received: false,
        webhook_event: null,
      });

    if (transactionError) {
      console.error("[create-order] Transaction insert error:", transactionError);
      return NextResponse.json(
        { success: false, message: "Failed to save transaction" },
        { status: 500 }
      );
    }

    // 4. Update main order with Razorpay order id + payment status
    const { error: updateOrderError } = await supabase
      .from("orders")
      .update({
        razorpay_order_id: razorpayOrder.id,
        payment_status: "PENDING",
      })
      .eq("id", order.id);

    if (updateOrderError) {
      console.error("[create-order] Order update error:", updateOrderError);
      return NextResponse.json(
        { success: false, message: "Failed to update order payment state" },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        order: {
          id: razorpayOrder.id,
          amount: razorpayOrder.amount,
          currency: razorpayOrder.currency,
          receipt: razorpayOrder.receipt,
        },
        app_order_id: order.id,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[create-order] Error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create payment order",
        error:
          process.env.NODE_ENV === "development"
            ? (error as Error).message
            : undefined,
      },
      { status: 500 }
    );
  }
}