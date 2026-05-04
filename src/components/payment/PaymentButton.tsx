"use client";

import { usePayment } from "@/hooks/usePayment";

type Props = {
  orderId: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
};

export default function PaymentButton({
  orderId,
  customerName,
  customerEmail,
  customerPhone,
}: Props) {
  const { initiatePayment, status } = usePayment({
    onSuccess: () => {
      alert("Payment successful ✅");
      window.location.reload();
    },
    onFailure: ({ message }) => {
      alert("Payment failed ❌: " + message);
    },
  });

  const handleClick = async () => {
    await initiatePayment({
      order_id: orderId,
      user: {
        name: customerName,
        email: customerEmail,
        contact: customerPhone,
      },
    });
  };

  return (
    <button
      onClick={handleClick}
      disabled={status === "loading"}
      className="rounded-xl bg-green-600 px-4 py-2 text-white hover:bg-green-700 disabled:opacity-50"
    >
      {status === "loading" ? "Processing..." : "Pay Now"}
    </button>
  );
}