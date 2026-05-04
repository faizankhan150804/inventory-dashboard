"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Vendor = {
  id: string;
  user_id: string | null;
  company_name: string;
  phone: string | null;
  location: string | null;
  notes: string | null;
  created_at: string;
};

type Product = {
  id: string;
  name: string;
};

type VendorPurchase = {
  id: string;
  vendor_id: string;
  product_id: string;
  quantity_kg: number;
  price_per_kg: number;
  total_amount: number;
  purchase_date: string;
  payment_status: "Pending" | "Partial" | "Settled";
  notes: string | null;
  created_at: string;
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
  created_at: string;
};

const TAB_OPTIONS = [
  { key: "vendor-list", label: "Vendor List" },
  { key: "new-purchase", label: "New Purchase" },
  { key: "purchase-history", label: "Purchase History" },
  { key: "vendor-payments", label: "Vendor Payments" },
] as const;

type TabKey = (typeof TAB_OPTIONS)[number]["key"];

const initialVendorForm = {
  company_name: "",
  phone: "",
  location: "",
  notes: "",
};

export default function VendorsPage() {
  const [activeTab, setActiveTab] = useState<TabKey>("vendor-list");

  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [purchases, setPurchases] = useState<VendorPurchase[]>([]);
  const [vendorPayments, setVendorPayments] = useState<VendorPayment[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState("");
  const [vendorFilter, setVendorFilter] = useState("all");
  const [productFilter, setProductFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");

  const [formVendor, setFormVendor] = useState(initialVendorForm);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [vendorMessage, setVendorMessage] = useState<string | null>(null);
  const [vendorError, setVendorError] = useState<string | null>(null);

  const [purchaseForm, setPurchaseForm] = useState({
    vendor_id: "",
    product_id: "",
    quantity_kg: "",
    price_per_kg: "",
    purchase_date: new Date().toISOString().slice(0, 10),
    payment_status: "Pending",
    notes: "",
  });
  const [purchaseMessage, setPurchaseMessage] = useState<string | null>(null);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);

  const [paymentForm, setPaymentForm] = useState({
    vendor_id: "",
    purchase_id: "",
    amount: "",
    payment_date: new Date().toISOString().slice(0, 10),
    method: "Bank Transfer",
    notes: "",
  });
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  useEffect(() => {
    loadAllData();
  }, []);

  const loadAllData = async () => {
    setLoading(true);

    const [vendorsRes, productsRes, purchasesRes, paymentsRes] = await Promise.all([
      supabase.from("vendors").select("*").order("created_at", { ascending: false }),
      supabase.from("products").select("id,name").order("name", { ascending: true }),
      supabase.from("vendor_purchases").select("*").order("purchase_date", { ascending: false }),
      supabase.from("vendor_payments").select("*").order("payment_date", { ascending: false }),
    ]);

    if (vendorsRes.error) console.error("vendors load error", vendorsRes.error.message);
    if (productsRes.error) console.error("products load error", productsRes.error.message);
    if (purchasesRes.error) console.error("purchases load error", purchasesRes.error.message);
    if (paymentsRes.error) console.error("payments load error", paymentsRes.error.message);

    setVendors(vendorsRes.data ?? []);
    setProducts(productsRes.data ?? []);
    setPurchases(purchasesRes.data ?? []);
    setVendorPayments(paymentsRes.data ?? []);
    setLoading(false);
  };

  const paymentSummaryByPurchase = useMemo(() => {
    return vendorPayments.reduce<Record<string, number>>((map, item) => {
      map[item.purchase_id] = (map[item.purchase_id] || 0) + Number(item.amount || 0);
      return map;
    }, {});
  }, [vendorPayments]);

  const enrichedPurchases = useMemo(() => {
    return purchases.map((purchase) => {
      const vendor = vendors.find((v) => v.id === purchase.vendor_id);
      const product = products.find((p) => p.id === purchase.product_id);
      const amountPaid = Number(paymentSummaryByPurchase[purchase.id] || 0);
      const outstanding = Math.max(0, Number(purchase.total_amount || 0) - amountPaid);
      const payment_status: "Pending" | "Partial" | "Settled" =
        amountPaid <= 0 ? "Pending" : outstanding > 0 ? "Partial" : "Settled";

      return {
        ...purchase,
        vendor_name: vendor?.company_name ?? "Unknown",
        product_name: product?.name ?? "Unknown",
        amount_paid: amountPaid,
        outstanding_amount: outstanding,
        computed_status: payment_status,
      };
    });
  }, [purchases, vendors, products, paymentSummaryByPurchase]);

  const filteredVendors = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return vendors;
    return vendors.filter((vendor) =>
      `${vendor.company_name} ${vendor.phone ?? ""} ${vendor.location ?? ""} ${vendor.notes ?? ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [vendors, searchTerm]);

  const filteredPurchaseHistory = useMemo(() => {
    return enrichedPurchases.filter((row) => {
      const vendorMatch = vendorFilter === "all" || row.vendor_id === vendorFilter;
      const productMatch = productFilter === "all" || row.product_id === productFilter;
      const statusMatch = paymentFilter === "all" || row.computed_status === paymentFilter;
      const dateMatch = !dateFilter || row.purchase_date === dateFilter;
      return vendorMatch && productMatch && statusMatch && dateMatch;
    });
  }, [enrichedPurchases, vendorFilter, productFilter, paymentFilter, dateFilter]);

  const totalPurchasesValue = useMemo(
    () => purchases.reduce((sum, p) => sum + Number(p.total_amount || 0), 0),
    [purchases]
  );

  const outstandingAmountTotal = useMemo(
    () => enrichedPurchases.reduce((sum, item) => sum + Number(item.outstanding_amount || 0), 0),
    [enrichedPurchases]
  );

  const vendorAggregated = useMemo(() => {
    return filteredVendors.map((vendor) => {
      const vendorPurchases = enrichedPurchases.filter((p) => p.vendor_id === vendor.id);
      const totalPurchased = vendorPurchases.reduce((sum, p) => sum + Number(p.total_amount || 0), 0);
      const totalOutstanding = vendorPurchases.reduce((sum, p) => sum + Number(p.outstanding_amount || 0), 0);
      const status = vendorPurchases.length === 0
        ? "Pending"
        : vendorPurchases.every((p) => p.computed_status === "Settled")
        ? "Settled"
        : vendorPurchases.some((p) => p.computed_status === "Pending")
        ? "Pending"
        : "Partial";

      return { ...vendor, totalPurchased, totalOutstanding, status };
    });
  }, [filteredVendors, enrichedPurchases]);

  const vendorPurchaseOptions = useMemo(() => {
    return purchases.map((p) => {
      const vendor = vendors.find((v) => v.id === p.vendor_id);
      return { ...p, vendor_name: vendor?.company_name ?? "Unknown" };
    });
  }, [purchases, vendors]);

  const filteredPurchasesByVendor = useMemo(() => {
    if (!paymentForm.vendor_id) return [];
    return vendorPurchaseOptions.filter((p) => p.vendor_id === paymentForm.vendor_id);
  }, [paymentForm.vendor_id, vendorPurchaseOptions]);

  const getBadgeClass = (status: string) => {
    if (status === "Settled") return "bg-green-100 text-green-700";
    if (status === "Partial") return "bg-yellow-100 text-yellow-700";
    if (status === "Pending") return "bg-red-100 text-red-700";
    return "bg-gray-100 text-gray-700";
  };

  const resetVendorForm = () => {
    setFormVendor(initialVendorForm);
    setEditingVendor(null);
    setVendorError(null);
    setVendorMessage(null);
  };

  const handleVendorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVendorError(null);
    setVendorMessage(null);

    if (!formVendor.company_name.trim()) {
      setVendorError("Company name is required");
      return;
    }

    const payload = {
      company_name: formVendor.company_name.trim(),
      phone: formVendor.phone.trim() || null,
      location: formVendor.location.trim() || null,
      notes: formVendor.notes.trim() || null,
    };

    if (editingVendor) {
      const { error } = await supabase.from("vendors").update(payload).eq("id", editingVendor.id);
      if (error) {
        setVendorError(error.message);
        return;
      }
      setVendorMessage("Vendor updated successfully");
    } else {
      const { error } = await supabase.from("vendors").insert([payload]);
      if (error) {
        setVendorError(error.message);
        return;
      }
      setVendorMessage("Vendor added successfully");
    }

    resetVendorForm();
    await loadAllData();
  };

  const handleVendorEdit = (vendor: Vendor) => {
    setEditingVendor(vendor);
    setFormVendor({
      company_name: vendor.company_name,
      phone: vendor.phone ?? "",
      location: vendor.location ?? "",
      notes: vendor.notes ?? "",
    });
    setVendorMessage(null);
    setVendorError(null);
  };

  const handleVendorDelete = async (vendorId: string) => {
    if (!confirm("Delete this vendor and all related purchases/payments?")) return;

    const res = await supabase.from("vendor_payments").delete().eq("vendor_id", vendorId);
    if (res.error) {
      setVendorError(res.error.message);
      return;
    }

    const res2 = await supabase.from("vendor_purchases").delete().eq("vendor_id", vendorId);
    if (res2.error) {
      setVendorError(res2.error.message);
      return;
    }

    const res3 = await supabase.from("vendors").delete().eq("id", vendorId);
    if (res3.error) {
      setVendorError(res3.error.message);
      return;
    }

    setVendorMessage("Vendor deleted successfully");
    await loadAllData();
  };

  const handlePurchaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPurchaseError(null);
    setPurchaseMessage(null);

    const vendorId = purchaseForm.vendor_id;
    const productId = purchaseForm.product_id;
    const qty = Number(purchaseForm.quantity_kg);
    const price = Number(purchaseForm.price_per_kg);

    if (!vendorId || !productId) {
      setPurchaseError("Vendor and product are required.");
      return;
    }
    if (!qty || qty <= 0) {
      setPurchaseError("Quantity must be a positive number.");
      return;
    }
    if (!price || price <= 0) {
      setPurchaseError("Price per kg must be a positive number.");
      return;
    }

    const totalAmount = Number((qty * price).toFixed(2));

    const { error } = await supabase.from("vendor_purchases").insert([
      {
        vendor_id: vendorId,
        product_id: productId,
        quantity_kg: qty,
        price_per_kg: price,
        total_amount: totalAmount,
        purchase_date: purchaseForm.purchase_date,
        payment_status: purchaseForm.payment_status as "Pending" | "Partial" | "Settled",
        notes: purchaseForm.notes.trim() || null,
      },
    ]);

    if (error) {
      setPurchaseError(error.message);
      return;
    }

    setPurchaseMessage("Purchase created successfully.");
    setPurchaseForm((prev) => ({
      ...prev,
      quantity_kg: "",
      price_per_kg: "",
      notes: "",
      payment_status: "Pending",
    }));

    await loadAllData();
  };

  const uploadReceipt = async (): Promise<string | null> => {
    if (!receiptFile) return null;
    const fileName = `${Date.now()}-${receiptFile.name}`;
    const path = `vendor-payments/${fileName}`;
    const { data, error } = await supabase.storage
      .from("vendor-payment-receipts")
      .upload(path, receiptFile, { cacheControl: "3600", upsert: false, contentType: receiptFile.type });

    if (error) {
      setPaymentError(error.message);
      return null;
    }

    return supabase.storage.from("vendor-payment-receipts").getPublicUrl(data.path).data.publicUrl;
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentError(null);
    setPaymentMessage(null);

    const vendorId = paymentForm.vendor_id;
    const purchaseId = paymentForm.purchase_id;
    const amount = Number(paymentForm.amount);

    if (!vendorId || !purchaseId || !amount) {
      setPaymentError("Vendor, purchase and amount are required.");
      return;
    }

    if (amount <= 0) {
      setPaymentError("Amount must be a positive number.");
      return;
    }

    const purchase = purchases.find((p) => p.id === purchaseId);
    if (!purchase) {
      setPaymentError("Selected purchase not found.");
      return;
    }

    const paidSoFar = paymentSummaryByPurchase[purchaseId] || 0;
    const newPaid = paidSoFar + amount;
    if (newPaid > Number(purchase.total_amount) * 1.05) {
      setPaymentError("Total payment would exceed purchase total by more than 5%.");
      return;
    }

    const receiptUrl = await uploadReceipt();

    const { error } = await supabase.from("vendor_payments").insert([
      {
        vendor_id: vendorId,
        purchase_id: purchaseId,
        amount,
        payment_date: paymentForm.payment_date,
        method: paymentForm.method,
        receipt_url: receiptUrl,
        notes: paymentForm.notes.trim() || null,
      },
    ]);

    if (error) {
      setPaymentError(error.message);
      return;
    }

    const status = newPaid <= 0 ? "Pending" : newPaid >= Number(purchase.total_amount) ? "Settled" : "Partial";
    await supabase.from("vendor_purchases").update({ payment_status: status }).eq("id", purchaseId);

    setPaymentMessage("Payment recorded successfully.");
    setPaymentForm((prev) => ({ ...prev, amount: "", notes: "", method: "Bank Transfer" }));
    setReceiptFile(null);

    await loadAllData();
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Vendors</h1>
        <p className="text-sm text-slate-500">Manage your vendors, purchases, and payments in one place.</p>
      </div>

      <div className="flex flex-wrap gap-2 rounded-2xl bg-white p-2 shadow-sm">
        {TAB_OPTIONS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-xl px-4 py-2 text-sm font-medium ${
              activeTab === tab.key
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border bg-white p-5 shadow-sm">
        {activeTab === "vendor-list" && (
          <>
            <div className="grid gap-4 xl:grid-cols-3">
              <div className="xl:col-span-2">
                <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <input
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full rounded-xl border px-3 py-2 text-sm md:w-80"
                    placeholder="Search vendors by name, phone, location"
                  />
                  <div className="flex gap-2">
                    <span className="rounded-xl bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700">
                      Vendors: {vendors.length}
                    </span>
                    <span className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                      Total Purchase: ₹{totalPurchasesValue.toLocaleString()}
                    </span>
                    <span className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
                      Outstanding: ₹{outstandingAmountTotal.toLocaleString()}
                    </span>
                  </div>
                </div>

                {filteredVendors.length === 0 ? (
                  <p className="text-sm text-slate-500">No vendor matches found.</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {vendorAggregated.map((vendor) => (
                      <div key={vendor.id} className="rounded-xl border p-4">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="text-base font-semibold text-slate-900">{vendor.company_name}</h3>
                          <span className={`rounded-full px-2 py-1 text-xs font-semibold ${getBadgeClass(vendor.status)}`}>
                            {vendor.status}
                          </span>
                        </div>
                        <p className="text-sm text-slate-600">{vendor.phone ?? "No phone"}</p>
                        <p className="text-sm text-slate-600">{vendor.location ?? "No location"}</p>
                        <p className="mt-2 text-sm text-slate-700">{vendor.notes ?? "No notes"}</p>

                        <div className="mt-3 space-y-1 text-sm">
                          <p>
                            <span className="font-semibold">Total Supplied:</span> ₹{vendor.totalPurchased.toLocaleString()}
                          </p>
                          <p>
                            <span className="font-semibold">Outstd:</span> ₹{vendor.totalOutstanding.toLocaleString()}
                          </p>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            onClick={() => handleVendorEdit(vendor)}
                            className="rounded-xl bg-yellow-500 px-3 py-1 text-xs font-medium text-white hover:bg-yellow-600"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleVendorDelete(vendor.id)}
                            className="rounded-xl bg-red-500 px-3 py-1 text-xs font-medium text-white hover:bg-red-600"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border bg-slate-50 p-4">
                <h3 className="text-lg font-semibold">Add / Edit Vendor</h3>
                <p className="text-sm text-slate-500">Fill fields and save.</p>

                <form onSubmit={handleVendorSubmit} className="mt-3 space-y-3">
                  <input
                    value={formVendor.company_name}
                    onChange={(e) => setFormVendor((prev) => ({ ...prev, company_name: e.target.value }))}
                    placeholder="Company name*"
                    className="w-full rounded-xl border px-3 py-2 text-sm"
                    required
                  />
                  <input
                    value={formVendor.phone}
                    onChange={(e) => setFormVendor((prev) => ({ ...prev, phone: e.target.value }))}
                    placeholder="Phone"
                    className="w-full rounded-xl border px-3 py-2 text-sm"
                  />
                  <input
                    value={formVendor.location}
                    onChange={(e) => setFormVendor((prev) => ({ ...prev, location: e.target.value }))}
                    placeholder="Location"
                    className="w-full rounded-xl border px-3 py-2 text-sm"
                  />
                  <textarea
                    value={formVendor.notes}
                    onChange={(e) => setFormVendor((prev) => ({ ...prev, notes: e.target.value }))}
                    placeholder="Notes"
                    className="w-full rounded-xl border px-3 py-2 text-sm"
                    rows={3}
                  />

                  {vendorError && <p className="text-sm text-red-600">{vendorError}</p>}
                  {vendorMessage && <p className="text-sm text-green-600">{vendorMessage}</p>}

                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700"
                    >
                      {editingVendor ? "Update Vendor" : "Add Vendor"}
                    </button>
                    {editingVendor && (
                      <button type="button" onClick={resetVendorForm} className="rounded-xl border px-4 py-2 text-sm">
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              </div>
            </div>
          </>
        )}

        {activeTab === "new-purchase" && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Create Vendor Purchase</h2>
            <form onSubmit={handlePurchaseSubmit} className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">Vendor</label>
                <select
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  value={purchaseForm.vendor_id}
                  onChange={(e) => setPurchaseForm((p) => ({ ...p, vendor_id: e.target.value }))}
                >
                  <option value="">Select vendor</option>
                  {vendors.map((vendor) => (
                    <option key={vendor.id} value={vendor.id}>
                      {vendor.company_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Product</label>
                <select
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  value={purchaseForm.product_id}
                  onChange={(e) => setPurchaseForm((p) => ({ ...p, product_id: e.target.value }))}
                >
                  <option value="">Select product</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Quantity (kg)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={purchaseForm.quantity_kg}
                  onChange={(e) => setPurchaseForm((p) => ({ ...p, quantity_kg: e.target.value }))}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Price per kg</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={purchaseForm.price_per_kg}
                  onChange={(e) => setPurchaseForm((p) => ({ ...p, price_per_kg: e.target.value }))}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Purchase date</label>
                <input
                  type="date"
                  value={purchaseForm.purchase_date}
                  onChange={(e) => setPurchaseForm((p) => ({ ...p, purchase_date: e.target.value }))}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Payment status</label>
                <select
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  value={purchaseForm.payment_status}
                  onChange={(e) => setPurchaseForm((p) => ({ ...p, payment_status: e.target.value }))}
                >
                  <option value="Pending">Pending</option>
                  <option value="Partial">Partial</option>
                  <option value="Settled">Settled</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700">Notes</label>
                <textarea
                  value={purchaseForm.notes}
                  onChange={(e) => setPurchaseForm((p) => ({ ...p, notes: e.target.value }))}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  rows={4}
                />
              </div>

              <div className="md:col-span-2">
                <p className="text-sm text-slate-600">
                  Total: ₹{(Number(purchaseForm.quantity_kg || 0) * Number(purchaseForm.price_per_kg || 0)).toFixed(2)}
                </p>
                {purchaseError && <p className="text-sm text-red-600">{purchaseError}</p>}
                {purchaseMessage && <p className="text-sm text-green-600">{purchaseMessage}</p>}
                <button
                  type="submit"
                  className="mt-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Save Purchase
                </button>
              </div>
            </form>
          </div>
        )}

        {activeTab === "purchase-history" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div>
                <label className="text-sm font-medium text-slate-700">Filter by vendor</label>
                <select
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  value={vendorFilter}
                  onChange={(e) => setVendorFilter(e.target.value)}
                >
                  <option value="all">All vendors</option>
                  {vendors.map((vendor) => (
                    <option key={vendor.id} value={vendor.id}>
                      {vendor.company_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Filter by product</label>
                <select
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  value={productFilter}
                  onChange={(e) => setProductFilter(e.target.value)}
                >
                  <option value="all">All products</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Payment status</label>
                <select
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value)}
                >
                  <option value="all">All statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="Partial">Partial</option>
                  <option value="Settled">Settled</option>
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Purchase date</label>
                <input
                  type="date"
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-xl border bg-slate-50 p-3">
                <p className="text-xs uppercase tracking-wide text-slate-500">Total purchases</p>
                <p className="text-xl font-semibold">₹{totalPurchasesValue.toLocaleString()}</p>
              </div>
              <div className="rounded-xl border bg-slate-50 p-3">
                <p className="text-xs uppercase tracking-wide text-slate-500">Outstanding</p>
                <p className="text-xl font-semibold">₹{outstandingAmountTotal.toLocaleString()}</p>
              </div>
              <div className="rounded-xl border bg-slate-50 p-3">
                <p className="text-xs uppercase tracking-wide text-slate-500">Purchases</p>
                <p className="text-xl font-semibold">{filteredPurchaseHistory.length}</p>
              </div>
              <div className="rounded-xl border bg-slate-50 p-3">
                <p className="text-xs uppercase tracking-wide text-slate-500">Vendors</p>
                <p className="text-xl font-semibold">{vendors.length}</p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border bg-white p-1">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-100 text-left text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Vendor</th>
                    <th className="px-3 py-2">Product</th>
                    <th className="px-3 py-2">Qty (kg)</th>
                    <th className="px-3 py-2">Price/kg</th>
                    <th className="px-3 py-2">Total</th>
                    <th className="px-3 py-2">Paid</th>
                    <th className="px-3 py-2">Outstanding</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPurchaseHistory.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-3 py-4 text-center text-slate-500">
                        No matching purchase history.
                      </td>
                    </tr>
                  ) : (
                    filteredPurchaseHistory.map((row) => (
                      <tr key={row.id} className="border-t">
                        <td className="px-3 py-2">{row.purchase_date}</td>
                        <td className="px-3 py-2">{row.vendor_name}</td>
                        <td className="px-3 py-2">{row.product_name}</td>
                        <td className="px-3 py-2">{Number(row.quantity_kg).toLocaleString()}</td>
                        <td className="px-3 py-2">₹{Number(row.price_per_kg).toLocaleString()}</td>
                        <td className="px-3 py-2">₹{Number(row.total_amount).toLocaleString()}</td>
                        <td className="px-3 py-2">₹{Number(row.amount_paid).toLocaleString()}</td>
                        <td className="px-3 py-2">₹{Number(row.outstanding_amount).toLocaleString()}</td>
                        <td className="px-3 py-2">
                          <span className={`rounded-full px-2 py-1 text-xs font-semibold ${getBadgeClass(row.computed_status)}`}>
                            {row.computed_status}
                          </span>
                        </td>
                        <td className="px-3 py-2">{row.notes || "-"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "vendor-payments" && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Record Vendor Payment</h2>

            <form onSubmit={handlePaymentSubmit} className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">Vendor</label>
                <select
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  value={paymentForm.vendor_id}
                  onChange={(e) => setPaymentForm((p) => ({ ...p, vendor_id: e.target.value, purchase_id: "" }))}
                >
                  <option value="">Select vendor</option>
                  {vendors.map((vendor) => (
                    <option key={vendor.id} value={vendor.id}>
                      {vendor.company_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Purchase</label>
                <select
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  value={paymentForm.purchase_id}
                  onChange={(e) => setPaymentForm((p) => ({ ...p, purchase_id: e.target.value }))}
                >
                  <option value="">Select purchase</option>
                  {filteredPurchasesByVendor.map((purchase) => (
                    <option key={purchase.id} value={purchase.id}>
                      {purchase.purchase_date} — ₹{purchase.total_amount.toLocaleString()} — {purchase.payment_status}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Amount</label>
                <input
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  type="number"
                  min="0"
                  step="0.01"
                  value={paymentForm.amount}
                  onChange={(e) => setPaymentForm((p) => ({ ...p, amount: e.target.value }))}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Payment date</label>
                <input
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  type="date"
                  value={paymentForm.payment_date}
                  onChange={(e) => setPaymentForm((p) => ({ ...p, payment_date: e.target.value }))}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Method</label>
                <select
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  value={paymentForm.method}
                  onChange={(e) => setPaymentForm((p) => ({ ...p, method: e.target.value }))}
                >
                  <option>Bank Transfer</option>
                  <option>Cash</option>
                  <option>Cheque</option>
                  <option>UPI</option>
                  <option>Other</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Receipt upload</label>
                <input
                  className="mt-1 w-full text-sm"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700">Notes</label>
                <textarea
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm((p) => ({ ...p, notes: e.target.value }))}
                  rows={3}
                />
              </div>

              <div className="md:col-span-2">
                {paymentError && <p className="text-sm text-red-600">{paymentError}</p>}
                {paymentMessage && <p className="text-sm text-green-600">{paymentMessage}</p>}
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Add Payment
                </button>
              </div>
            </form>

            <div className="overflow-x-auto rounded-xl border bg-white p-2">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-100 text-left text-slate-600">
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
                  {vendorPayments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-4 text-center text-slate-500">
                        No payment records.
                      </td>
                    </tr>
                  ) : (
                    vendorPayments.map((payment) => {
                      const vendor = vendors.find((v) => v.id === payment.vendor_id);
                      const purchase = purchases.find((p) => p.id === payment.purchase_id);
                      const productName = purchase
                        ? products.find((prod) => prod.id === purchase.product_id)?.name
                        : "Unknown";
                      return (
                        <tr key={payment.id} className="border-t">
                          <td className="px-3 py-2">{payment.payment_date}</td>
                          <td className="px-3 py-2">{vendor?.company_name || "Unknown"}</td>
                          <td className="px-3 py-2">
                            {purchase ? `${productName} // ₹${purchase.total_amount}` : "Unknown"}
                          </td>
                          <td className="px-3 py-2">₹{payment.amount.toLocaleString()}</td>
                          <td className="px-3 py-2">{payment.method}</td>
                          <td className="px-3 py-2">
                            {payment.receipt_url ? (
                              <a href={payment.receipt_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">
                                View
                              </a>
                            ) : (
                              "-"
                            )}
                          </td>
                          <td className="px-3 py-2">{payment.notes || "-"}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border bg-white p-4 text-sm">
          <p className="text-slate-500">Vendors</p>
          <p className="text-2xl font-bold">{vendors.length}</p>
        </div>
        <div className="rounded-xl border bg-white p-4 text-sm">
          <p className="text-slate-500">Total Purchases</p>
          <p className="text-2xl font-bold">₹{totalPurchasesValue.toLocaleString()}</p>
        </div>
        <div className="rounded-xl border bg-white p-4 text-sm">
          <p className="text-slate-500">Outstanding</p>
          <p className="text-2xl font-bold">₹{outstandingAmountTotal.toLocaleString()}</p>
        </div>
        <div className="rounded-xl border bg-white p-4 text-sm">
          <p className="text-slate-500">Purchases</p>
          <p className="text-2xl font-bold">{purchases.length}</p>
        </div>
      </div>
    </div>
  );
}

