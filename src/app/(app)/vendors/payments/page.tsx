"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

type Vendor = { id: string; company_name: string };
type VendorPurchase = {
  id: string;
  vendor_id: string;
  product_id: string;
  total_amount: number;
  purchase_date: string;
  quantity_kg: number;
  price_per_kg: number;
  notes: string | null;
};
type VendorPayment = {
  id: string;
  purchase_id: string;
  vendor_id: string;
  amount: number;
  payment_date: string;
  method: string;
  receipt_url: string | null;
  notes: string | null;
};
type Product = { id: string; name: string };

export default function PaymentsPage() {
  const router = useRouter();

  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [purchases, setPurchases] = useState<VendorPurchase[]>([]);
  const [payments, setPayments] = useState<VendorPayment[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [vendorId, setVendorId] = useState("");
  const [purchaseId, setPurchaseId] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState("Bank Transfer");
  const [notes, setNotes] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    loadAll();
  }, []);

  const loadAll = async () => {
    const [vendorRes, purchaseRes, paymentRes, productRes] = await Promise.all([
      supabase.from("vendors").select("id, company_name").order("company_name", { ascending: true }),
      supabase.from("vendor_purchases").select("*").order("purchase_date", { ascending: false }),
      supabase.from("vendor_payments").select("*").order("payment_date", { ascending: false }),
      supabase.from("products").select("id, name").order("name", { ascending: true }),
    ]);

    if (vendorRes.error) setError(vendorRes.error.message);
    else setVendors(vendorRes.data ?? []);

    if (purchaseRes.error) setError(purchaseRes.error.message);
    else setPurchases(purchaseRes.data ?? []);

    if (paymentRes.error) setError(paymentRes.error.message);
    else setPayments(paymentRes.data ?? []);

    if (productRes.error) setError(productRes.error.message);
    else setProducts(productRes.data ?? []);
  };

  const purchaseBalances = useMemo(() => {
    return payments.reduce<Record<string, number>>((acc, pay) => {
      acc[pay.purchase_id] = (acc[pay.purchase_id] || 0) + Number(pay.amount || 0);
      return acc;
    }, {});
  }, [payments]);

  const filteredPurchaseOptions = useMemo(() => {
    return vendorId ? purchases.filter((p) => p.vendor_id === vendorId) : [];
  }, [purchases, vendorId]);

  const uploadReceipt = async (): Promise<string | null> => {
    if (!receiptFile) return null;
    const key = `vendor-payments/${Date.now()}-${receiptFile.name}`;
    const { data, error } = await supabase.storage.from("vendor-payment-receipts").upload(key, receiptFile, {
      cacheControl: "3600",
      upsert: false,
      contentType: receiptFile.type,
    });
    if (error) {
      setError(error.message);
      return null;
    }
    return supabase.storage.from("vendor-payment-receipts").getPublicUrl(data.path).data.publicUrl;
  };

  const recordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (!vendorId || !purchaseId || !amount) {
      setError("Vendor, purchase, and amount are required.");
      return;
    }

    const amountValue = Number(amount);
    if (Number.isNaN(amountValue) || amountValue <= 0) {
      setError("Amount must be a positive number.");
      return;
    }

    const purchase = purchases.find((p) => p.id === purchaseId);
    if (!purchase) {
      setError("Purchase not found.");
      return;
    }

    const paidSoFar = purchaseBalances[purchaseId] || 0;
    if (paidSoFar + amountValue > purchase.total_amount * 1.02) {
      setError("Payment would exceed purchase total (2% tolerance). ");
      return;
    }

    const receipt_url = await uploadReceipt();

    const { error: insertError } = await supabase.from("vendor_payments").insert([
      {
        vendor_id: vendorId,
        purchase_id: purchaseId,
        amount: amountValue,
        payment_date: paymentDate,
        method,
        receipt_url,
        notes: notes || null,
      },
    ]);

    if (insertError) {
      setError(insertError.message);
      return;
    }

    let newStatus: "Pending" | "Partial" | "Settled" = "Pending";
    const newPaid = paidSoFar + amountValue;
    if (newPaid <= 0) newStatus = "Pending";
    else if (newPaid >= purchase.total_amount) newStatus = "Settled";
    else newStatus = "Partial";

    await supabase.from("vendor_purchases").update({ payment_status: newStatus }).eq("id", purchaseId);

    setMessage("Payment recorded successfully.");
    setAmount("");
    setNotes("");
    setReceiptFile(null);
    setMethod("Bank Transfer");

    await loadAll();
  };

  return (
    <div className="p-6 space-y-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Vendor Payments</h1>
          <p className="text-sm text-gray-500">Record bank payments, receipts, and balance details.</p>
        </div>
        <button onClick={() => router.push("/vendors")} className="rounded-xl bg-slate-200 px-3 py-2 text-sm">Back</button>
      </div>

      <form onSubmit={recordPayment} className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Vendor</label>
          <select value={vendorId} onChange={(e) => { setVendorId(e.target.value); setPurchaseId(""); }} className="w-full rounded-xl border px-3 py-2 text-sm">
            <option value="">Select vendor</option>
            {vendors.map((v) => <option key={v.id} value={v.id}>{v.company_name}</option>)}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Purchase</label>
          <select value={purchaseId} onChange={(e) => setPurchaseId(e.target.value)} className="w-full rounded-xl border px-3 py-2 text-sm">
            <option value="">Select purchase</option>
            {filteredPurchaseOptions.map((p) => (
              <option key={p.id} value={p.id}>{`${p.purchase_date} - ₹${p.total_amount}`}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Amount</label>
          <input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-xl border px-3 py-2 text-sm" />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Payment date</label>
          <input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className="w-full rounded-xl border px-3 py-2 text-sm" />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Method</label>
          <select value={method} onChange={(e) => setMethod(e.target.value)} className="w-full rounded-xl border px-3 py-2 text-sm">
            <option>Bank Transfer</option>
            <option>Cash</option>
            <option>Cheque</option>
            <option>UPI</option>
            <option>Other</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Receipt (PDF/JPG/PNG)</label>
          <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)} className="w-full text-sm" />
        </div>

        <div className="md:col-span-2">
          <label className="mb-1 block text-sm font-medium text-gray-700">Notes</label>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-xl border px-3 py-2 text-sm" rows={3} />
        </div>

        <div className="md:col-span-2 flex items-center gap-3">
          <button className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">Save Payment</button>
          <button type="button" onClick={() => loadAll()} className="rounded-xl border px-4 py-2 text-sm">Refresh</button>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        {message && <p className="text-sm text-green-600">{message}</p>}
      </form>

      <div className="rounded-2xl border bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-lg font-semibold">Payment History</h3>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Vendor</th>
                <th className="px-3 py-2">Purchase</th>
                <th className="px-3 py-2">Amount</th>
                <th className="px-3 py-2">Method</th>
                <th className="px-3 py-2">Receipt</th>
                <th className="px-3 py-2">Notes</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((pay) => {
                const purchase = purchases.find((p) => p.id === pay.purchase_id);
                const vendor = vendors.find((v) => v.id === pay.vendor_id);
                const productName = purchase ? products.find((x) => x.id === purchase.product_id)?.name : "";
                return (
                  <tr key={pay.id} className="border-t">
                    <td className="px-3 py-2">{pay.payment_date}</td>
                    <td className="px-3 py-2">{vendor?.company_name || "Unknown"}</td>
                    <td className="px-3 py-2">{purchase ? `${productName} - ${purchase.purchase_date}` : "Unknown"}</td>
                    <td className="px-3 py-2">₹ {pay.amount.toLocaleString()}</td>
                    <td className="px-3 py-2">{pay.method}</td>
                    <td className="px-3 py-2">
                      {pay.receipt_url ? (
                        <a href={pay.receipt_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">View</a>
                      ) : "—"}
                    </td>
                    <td className="px-3 py-2">{pay.notes || "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
