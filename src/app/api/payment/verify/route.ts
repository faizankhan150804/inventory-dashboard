import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import razorpay from "@/lib/razorpay/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

type VerifyPaymentRequest = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

export async function POST(req: NextRequest) {
  try {
    const body: VerifyPaymentRequest = await req.json();
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json(
        { success: false, message: "Missing payment verification fields" },
        { status: 400 }
      );
    }

    const bodyString = `${razorpay_order_id}|${razorpay_payment_id}`;

    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
      .update(bodyString)
      .digest("hex");

    const isValid = crypto.timingSafeEqual(
      Buffer.from(expectedSignature),
      Buffer.from(razorpay_signature)
    );

    if (!isValid) {
      await supabase
        .from("transactions")
        .update({
          status: "failed",
          error_description: "Signature mismatch",
          razorpay_payment_id,
          razorpay_signature,
        })
        .eq("razorpay_order_id", razorpay_order_id);

      return NextResponse.json(
        { success: false, message: "Invalid payment signature" },
        { status: 400 }
      );
    }

    const payment = await razorpay.payments.fetch(razorpay_payment_id);

    const { data: transaction, error: transactionError } = await supabase
      .from("transactions")
      .select("id, order_id")
      .eq("razorpay_order_id", razorpay_order_id)
      .single();

    if (transactionError || !transaction) {
      console.error("[verify] Transaction lookup error:", transactionError);
      return NextResponse.json(
        { success: false, message: "Transaction not found" },
        { status: 404 }
      );
    }

    const rawMethod =
      typeof payment.method === "string" ? payment.method.toLowerCase() : "unknown";

    const allowedMethods = ["upi", "card", "netbanking", "wallet", "emi", "paylater"];

    const paymentMethod = allowedMethods.includes(rawMethod)
      ? rawMethod
      : "unknown";

    const { error: updateTransactionError } = await supabase
      .from("transactions")
      .update({
        razorpay_payment_id,
        razorpay_signature,
        status: "paid",
        method: paymentMethod,
        error_code: null,
        error_description: null,
      })
      .eq("razorpay_order_id", razorpay_order_id);

    if (updateTransactionError) {
      console.error("[verify] Transaction update error:", updateTransactionError);
      return NextResponse.json(
        { success: false, message: "Failed to update transaction" },
        { status: 500 }
      );
    }

    const { error: updateOrderError } = await supabase
      .from("orders")
      .update({
        payment_status: "PAID",
        razorpay_payment_id,
        razorpay_signature,
        paid_at: new Date().toISOString(),
      })
      .eq("id", transaction.order_id);

    if (updateOrderError) {
      console.error("[verify] Order update error:", updateOrderError);
      return NextResponse.json(
        { success: false, message: "Failed to update order payment status" },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Payment verified successfully",
        payment: {
          id: razorpay_payment_id,
          order_id: razorpay_order_id,
          method: paymentMethod,
          amount: Number(payment.amount) / 100,
          currency: String(payment.currency),
          status: String(payment.status),
        },
        transaction_id: transaction.id,
        app_order_id: transaction.order_id,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[verify] Error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Payment verification failed",
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}