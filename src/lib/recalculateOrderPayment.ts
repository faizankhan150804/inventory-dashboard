import { supabase } from "@/lib/supabaseClient";

export async function recalculateOrderPayment(orderId: string) {
  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id, total_amount")
    .eq("id", orderId)
    .single();

  if (orderError) throw orderError;

  const { data: payments, error: paymentsError } = await supabase
    .from("payments")
    .select("amount, payment_status")
    .eq("order_id", orderId);

  if (paymentsError) throw paymentsError;

  const totalPaid = (payments || [])
    .filter((payment) => {
      const status = String(payment.payment_status || "").toLowerCase();
      return status === "completed";
    })
    .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);

  const totalAmount = Number(order.total_amount || 0);
  const dueAmount = Math.max(totalAmount - totalPaid, 0);

  let paymentStatus = "pending";
  if (totalPaid === 0) {
    paymentStatus = "pending";
  } else if (totalPaid < totalAmount) {
    paymentStatus = "partial";
  } else {
    paymentStatus = "paid";
  }

  const { error: updateError } = await supabase
    .from("orders")
    .update({
      paid_amount: totalPaid,
      due_amount: dueAmount,
      payment_status: paymentStatus,
    })
    .eq("id", orderId);

  if (updateError) throw updateError;
}