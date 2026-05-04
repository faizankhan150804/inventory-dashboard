"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Vendor = { id: string; company_name: string };
type Product = { id: string; name: string };
type VendorPurchase = {
  id: string;
  vendor_id: string;
  product_id: string;
  purchase_date: string;
  quantity_kg: number;
  price_per_kg: number;
  total_amount: number;
  payment_status: string;
  notes: string | null;
};
type VendorPayment = { purchase_id: string; amount: number };

export default function PurchaseHistoryPage() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [purchases, setPurchases] = useState<VendorPurchase[]>([]);
  const [payments, setPayments] = useState<VendorPayment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [vRes, pRes, ppRes, payRes] = await Promise.all([
        supabase.from("vendors").select("id, company_name"),
        supabase.from("products").select("id, name"),
        supabase.from("vendor_purchases").select("*").order("purchase_date", { ascending: false }),
        supabase.from("vendor_payments").select("purchase_id, amount"),
      ]);

      if (vRes.data) setVendors(vRes.data);
      if (pRes.data) setProducts(pRes.data);
      if (ppRes.data) setPurchases(ppRes.data);
      if (payRes.data) setPayments(payRes.data);
      setLoading(false);
    };
    load();
  }, []);

  const paymentByPurchase = payments.reduce<Record<string, number>>((acc, pay) => {
    acc[pay.purchase_id] = (acc[pay.purchase_id] || 0) + pay.amount;
    return acc;
  }, {});

  const getBadge = (row: VendorPurchase) => {
    const paid = paymentByPurchase[row.id] || 0;
    if (paid <= 0) return "bg-red-100 text-red-700";
    if (paid < row.total_amount) return "bg-yellow-100 text-yellow-700";
    return "bg-green-100 text-green-700";
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Purchase History</h1>
        <Link href="/vendors" className="rounded-xl bg-slate-200 px-3 py-2 text-sm">Back</Link>
      </div>
      {loading ? (
        <div>Loading...</div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-white p-3">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Vendor</th>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2">Total</th>
                <th className="px-3 py-2">Paid</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {purchases.map((row) => {
                const vendor = vendors.find((v) => v.id === row.vendor_id)?.company_name || "Unknown";
                const product = products.find((p) => p.id === row.product_id)?.name || "Unknown";
                const paid = paymentByPurchase[row.id] || 0;
                const status = paid <= 0 ? "Pending" : paid < row.total_amount ? "Partial" : "Settled";
                return (
                  <tr key={row.id} className="border-t">
                    <td className="px-3 py-2">{row.purchase_date}</td>
                    <td className="px-3 py-2">{vendor}</td>
                    <td className="px-3 py-2">{product}</td>
                    <td className="px-3 py-2">₹ {row.total_amount}</td>
                    <td className="px-3 py-2">₹ {paid}</td>
                    <td className={`px-3 py-2 rounded-full text-xs font-semibold ${getBadge(row)}`}>{status}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
