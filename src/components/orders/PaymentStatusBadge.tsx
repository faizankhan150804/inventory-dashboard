import React from "react";

type PaymentStatusBadgeProps = {
  paymentStatus: string | null;
};

const paymentStyles: Record<string, string> = {
  PAID: "bg-emerald-100 text-emerald-700",
  PENDING: "bg-amber-100 text-amber-700",
  FAILED: "bg-red-100 text-red-700",
  REFUNDED: "bg-purple-100 text-purple-700",
};

export default function PaymentStatusBadge({ paymentStatus }: PaymentStatusBadgeProps) {
  const label = paymentStatus ? paymentStatus.toUpperCase() : "UNKNOWN";
  const style = paymentStyles[label] ?? "bg-slate-100 text-slate-700";

  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${style}`}>
      {label}
    </span>
  );
}
