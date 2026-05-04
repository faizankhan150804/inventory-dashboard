"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

type Vendor = { id: string; company_name: string };
type Product = { id: string; name: string };

export default function AddPurchasePage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [vendorId, setVendorId] = useState("");
  const [productId, setProductId] = useState("");
  const [quantityKg, setQuantityKg] = useState("");
  const [pricePerKg, setPricePerKg] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("Pending");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    const preVendor = searchParams.get("vendorId");
    if (preVendor) setVendorId(preVendor);
  }, [searchParams]);

  const loadOptions = async () => {
    const [vendorRes, productRes] = await Promise.all([
      supabase.from("vendors").select("id, company_name").order("company_name", { ascending: true }),
      supabase.from("products").select("id, name").order("name", { ascending: true }),
    ]);

    if (vendorRes.error) setError(vendorRes.error.message);
    else setVendors(vendorRes.data ?? []);

    if (productRes.error) setError(productRes.error.message);
    else setProducts(productRes.data ?? []);
  };

  const savePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (!vendorId || !productId) {
      setError("Vendor and product are required.");
      return;
    }

    const q = Number(quantityKg);
    const p = Number(pricePerKg);

    if (Number.isNaN(q) || q <= 0) {
      setError("Quantity must be a positive number.");
      return;
    }
    if (Number.isNaN(p) || p <= 0) {
      setError("Price per kg must be a positive number.");
      return;
    }

    const total_amount = Number((q * p).toFixed(2));

    const { error: insertError } = await supabase.from("vendor_purchases").insert([
      {
        vendor_id: vendorId,
        product_id: productId,
        quantity_kg: q,
        price_per_kg: p,
        total_amount,
        purchase_date: purchaseDate,
        payment_status: paymentStatus as "Pending" | "Partial" | "Settled",
        notes: notes || null,
      },
    ]);

    if (insertError) {
      setError(insertError.message);
      return;
    }

    setMessage("Purchase added successfully.");
    setQuantityKg("");
    setPricePerKg("");
    setNotes("");
    setPaymentStatus("Pending");

    setTimeout(() => {
      router.push("/vendors");
    }, 900);
  };

  return (
    <div className="p-6 space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Add Vendor Purchase</h1>
        <button onClick={() => router.push("/vendors")} className="rounded-xl bg-slate-200 px-3 py-2 text-sm">
          Back
        </button>
      </div>

      <form onSubmit={savePurchase} className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Vendor</label>
          <select value={vendorId} onChange={(e) => setVendorId(e.target.value)} className="w-full rounded-xl border px-3 py-2 text-sm">
            <option value="">Choose vendor</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>{v.company_name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Product</label>
          <select value={productId} onChange={(e) => setProductId(e.target.value)} className="w-full rounded-xl border px-3 py-2 text-sm">
            <option value="">Choose product</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Quantity (kg)</label>
          <input value={quantityKg} onChange={(e) => setQuantityKg(e.target.value)} className="w-full rounded-xl border px-3 py-2 text-sm" placeholder="e.g. 100" />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Price per kg</label>
          <input value={pricePerKg} onChange={(e) => setPricePerKg(e.target.value)} className="w-full rounded-xl border px-3 py-2 text-sm" placeholder="e.g. 45" />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Purchase date</label>
          <input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} className="w-full rounded-xl border px-3 py-2 text-sm" />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Payment status</label>
          <select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)} className="w-full rounded-xl border px-3 py-2 text-sm">
            <option value="Pending">Pending</option>
            <option value="Partial">Partial</option>
            <option value="Settled">Settled</option>
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="mb-1 block text-sm font-medium text-gray-700">Notes</label>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-xl border px-3 py-2 text-sm" rows={3} />
        </div>

        <div className="md:col-span-2 flex items-center gap-3">
          <button type="submit" className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">Save Purchase</button>
          <button type="button" onClick={() => router.push("/vendors/history")} className="rounded-xl border px-4 py-2 text-sm">View History</button>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        {message && <p className="text-sm text-green-600">{message}</p>}
      </form>
    </div>
  );
}
