"use client";

import { useState, useCallback } from "react";
import { loadRazorpayScript } from "@/lib/razorpay/client";

type PaymentHookStatus = "idle" | "loading" | "success" | "failed";

type UsePaymentOptions = {
  onSuccess?: (payment: any) => void;
  onFailure?: (error: { message: string }) => void;
};

type InitiatePaymentParams = {
  order_id: string;
  user?: {
    name?: string;
    email?: string;
    contact?: string;
  };
};

declare global {
  interface Window {
    Razorpay: any;
  }
}

export function usePayment({ onSuccess, onFailure }: UsePaymentOptions = {}) {
  const [status, setStatus] = useState<PaymentHookStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [paymentData, setPaymentData] = useState<any | null>(null);

  const initiatePayment = useCallback(
    async ({ order_id, user = {} }: InitiatePaymentParams) => {
      setStatus("loading");
      setError(null);

      try {
        const loaded = await loadRazorpayScript();

        if (!loaded) {
          throw new Error("Failed to load Razorpay. Check your internet connection.");
        }

        // Step 1: create Razorpay order from your real app order
        const orderRes = await fetch("/api/payment/create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ order_id }),
        });

        const orderData = await orderRes.json();

        if (!orderData.success) {
          throw new Error(orderData.message || "Order creation failed");
        }

        const options = {
          key: orderData.key,
          amount: orderData.order.amount,
          currency: orderData.order.currency,
          name: process.env.NEXT_PUBLIC_APP_NAME || "Inventory App",
          description: `Payment for order ${order_id}`,
          
          order_id: orderData.order.id,

          prefill: {
            name: user.name || "",
            email: user.email || "",
            contact: user.contact || "",
          },

          theme: { color: "#0F172A" },

          handler: async (response: any) => {
            try {
              const verifyRes = await fetch("/api/payment/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                }),
              });

              const verifyData = await verifyRes.json();

              if (!verifyData.success) {
                throw new Error(verifyData.message || "Verification failed");
              }

              setStatus("success");
              setPaymentData(verifyData.payment);
              onSuccess?.(verifyData.payment);
            } catch (err) {
              const message = (err as Error).message;
              setStatus("failed");
              setError(message);
              onFailure?.({ message });
            }
          },
          
          modal: {
            animation: true,
            ondismiss: () => {
              setStatus("idle");
              const message = "Payment cancelled";
              setError(message);
              onFailure?.({ message });
            },
          },
        };

        const rzp = new window.Razorpay(options);
        rzp.open();
      } catch (err) {
        const message = (err as Error).message;
        setStatus("failed");
        setError(message);
        onFailure?.({ message });
      }
    },
    [onSuccess, onFailure]
  );

  const reset = useCallback(() => {
    setStatus("idle");
    setError(null);
    setPaymentData(null);
  }, []);

  return { initiatePayment, status, error, paymentData, reset };
}