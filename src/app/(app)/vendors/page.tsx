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

type PurchaseRow = VendorPurchase & {
  vendor_name: string;
  vendor_phone: string | null;
  vendor_location: string | null;
  product_name: string;
};

export default function VendorsPage() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [purchases, setPurchases] = useState<VendorPurchase[]>([]);
  const [loading, setLoading] = useState(true);

  const [vendorFilter, setVendorFilter] = useState("all");
  const [productFilter, setProductFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);

    const [{ data: vendorsData, error: vendorsError }, { data: productsData, error: productsError }, { data: purchasesData, error: purchasesError }] =
      await Promise.all([
        supabase
          .from("vendors")
          .select("*")
          .order("created_at", { ascending: false }),

        supabase
          .from("products")
          .select("id, name")
          .order("name", { ascending: true }),

        supabase
          .from("vendor_purchases")
          .select("*")
          .order("purchase_date", { ascending: false }),
      ]);

    if (vendorsError) console.error("Vendors fetch error:", vendorsError.message);
    if (productsError) console.error("Products fetch error:", productsError.message);
    if (purchasesError) console.error("Purchases fetch error:", purchasesError.message);

    setVendors((vendorsData as Vendor[]) || []);
    setProducts((productsData as Product[]) || []);
    setPurchases((purchasesData as VendorPurchase[]) || []);
    setLoading(false);
  }

  const joinedPurchases: PurchaseRow[] = useMemo(() => {
    return purchases.map((purchase) => {
      const vendor = vendors.find((v) => v.id === purchase.vendor_id);
      const product = products.find((p) => p.id === purchase.product_id);

      return {
        ...purchase,
        vendor_name: vendor?.company_name || "Unknown Vendor",
        vendor_phone: vendor?.phone || null,
        vendor_location: vendor?.location || null,
        product_name: product?.name || "Unknown Product",
      };
    });
  }, [purchases, vendors, products]);

  const filteredPurchases = useMemo(() => {
    return joinedPurchases.filter((row) => {
      const vendorMatch =
        vendorFilter === "all" ? true : row.vendor_id === vendorFilter;

      const productMatch =
        productFilter === "all" ? true : row.product_id === productFilter;

      const paymentMatch =
        paymentFilter === "all" ? true : row.payment_status === paymentFilter;

      const dateMatch =
        dateFilter === "" ? true : row.purchase_date === dateFilter;

      return vendorMatch && productMatch && paymentMatch && dateMatch;
    });
  }, [joinedPurchases, vendorFilter, productFilter, paymentFilter, dateFilter]);

  const totalVendors = vendors.length;

  const totalPurchaseValue = purchases.reduce(
    (sum, item) => sum + Number(item.total_amount || 0),
    0
  );

  const pendingPaymentsCount = purchases.filter(
    (item) => item.payment_status !== "Settled"
  ).length;

  const lastPurchaseVendor = useMemo(() => {
    if (joinedPurchases.length === 0) return "No purchases yet";
    return joinedPurchases[0]?.vendor_name || "No purchases yet";
  }, [joinedPurchases]);

  const vendorCardData = useMemo(() => {
    return vendors.map((vendor) => {
      const vendorPurchases = joinedPurchases.filter(
        (purchase) => purchase.vendor_id === vendor.id
      );

      const productsSupplied = Array.from(
        new Set(vendorPurchases.map((p) => p.product_name))
      );

      const totalQuantityBought = vendorPurchases.reduce(
        (sum, item) => sum + Number(item.quantity_kg || 0),
        0
      );

      const latestPurchase = vendorPurchases.sort((a, b) =>
        b.purchase_date.localeCompare(a.purchase_date)
      )[0];

      let paymentStatus: "Pending" | "Partial" | "Settled" | "No Purchases" =
        "No Purchases";

      if (vendorPurchases.length > 0) {
        if (vendorPurchases.some((p) => p.payment_status === "Pending")) {
          paymentStatus = "Pending";
        } else if (vendorPurchases.some((p) => p.payment_status === "Partial")) {
          paymentStatus = "Partial";
        } else {
          paymentStatus = "Settled";
        }
      }

      return {
        ...vendor,
        productsSupplied,
        totalQuantityBought,
        latestPurchaseDate: latestPurchase?.purchase_date || null,
        latestProduct: latestPurchase?.product_name || null,
        paymentStatus,
      };
    });
  }, [vendors, joinedPurchases]);

  function getBadgeClass(status: string) {
    if (status === "Settled") {
      return "bg-green-100 text-green-700";
    }
    if (status === "Partial") {
      return "bg-yellow-100 text-yellow-700";
    }
    if (status === "Pending") {
      return "bg-red-100 text-red-700";
    }
    return "bg-gray-100 text-gray-700";
  }

  return (
    <div className="p-6 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Vendors</h1>
        <p className="text-sm text-gray-500 mt-1">
          Manage vendor details, purchases, payment status, and history.
        </p>
      </div>

      {/* Top Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Total Vendors</p>
          <h2 className="mt-2 text-2xl font-bold">{loading ? "..." : totalVendors}</h2>
        </div>

        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Total Purchase Value</p>
          <h2 className="mt-2 text-2xl font-bold">
            {loading ? "..." : `₹ ${totalPurchaseValue.toLocaleString()}`}
          </h2>
        </div>

        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Pending Payments</p>
          <h2 className="mt-2 text-2xl font-bold">
            {loading ? "..." : pendingPaymentsCount}
          </h2>
        </div>

        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Last Purchase Vendor</p>
          <h2 className="mt-2 text-xl font-bold">
            {loading ? "..." : lastPurchaseVendor}
          </h2>
        </div>
      </div>

      {/* Vendor Cards */}
      <div>
        <h2 className="text-xl font-semibold text-gray-900 mb-4">
          Vendor Cards
        </h2>

        {vendorCardData.length === 0 ? (
          <div className="rounded-2xl border bg-white p-6 text-sm text-gray-500 shadow-sm">
            No vendors found.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {vendorCardData.map((vendor) => (
              <div
                key={vendor.id}
                className="rounded-2xl border bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">
                      {vendor.company_name}
                    </h3>
                    <p className="text-sm text-gray-500 mt-1">
                      📞 {vendor.phone || "No phone"}
                    </p>
                    <p className="text-sm text-gray-500">
                      📍 {vendor.location || "No location"}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${getBadgeClass(
                      vendor.paymentStatus
                    )}`}
                  >
                    {vendor.paymentStatus}
                  </span>
                </div>

                <div className="mt-4 space-y-2 text-sm text-gray-700">
                  <p>
                    <span className="font-medium">Products Supplied:</span>{" "}
                    {vendor.productsSupplied.length > 0
                      ? vendor.productsSupplied.join(", ")
                      : "No purchases yet"}
                  </p>

                  <p>
                    <span className="font-medium">Total Quantity Bought:</span>{" "}
                    {Number(vendor.totalQuantityBought).toLocaleString()} kg
                  </p>

                  <p>
                    <span className="font-medium">Last Purchase Date:</span>{" "}
                    {vendor.latestPurchaseDate || "No purchases yet"}
                  </p>

                  <p>
                    <span className="font-medium">Last Product:</span>{" "}
                    {vendor.latestProduct || "No purchases yet"}
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  <button className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
                    View History
                  </button>

                  <button className="rounded-xl bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700">
                    Add Purchase
                  </button>

                  <button className="rounded-xl bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-black">
                    Edit Vendor
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Purchase History */}
      <div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">
              Purchase History
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              View all vendor purchase transactions and payment status.
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 mb-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Filter by Vendor
            </label>
            <select
              value={vendorFilter}
              onChange={(e) => setVendorFilter(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-sm"
            >
              <option value="all">All Vendors</option>
              {vendors.map((vendor) => (
                <option key={vendor.id} value={vendor.id}>
                  {vendor.company_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Filter by Product
            </label>
            <select
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-sm"
            >
              <option value="all">All Products</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Filter by Payment
            </label>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-sm"
            >
              <option value="all">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Partial">Partial</option>
              <option value="Settled">Settled</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Filter by Date
            </label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-2xl border bg-white shadow-sm">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Vendor</th>
                <th className="px-4 py-3 font-semibold">Phone</th>
                <th className="px-4 py-3 font-semibold">Location</th>
                <th className="px-4 py-3 font-semibold">Product</th>
                <th className="px-4 py-3 font-semibold">Quantity (kg)</th>
                <th className="px-4 py-3 font-semibold">Price/Kg</th>
                <th className="px-4 py-3 font-semibold">Total Amount</th>
                <th className="px-4 py-3 font-semibold">Payment</th>
                <th className="px-4 py-3 font-semibold">Notes / History</th>
              </tr>
            </thead>
            <tbody>
              {filteredPurchases.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    className="px-4 py-6 text-center text-gray-500"
                  >
                    No purchase history found.
                  </td>
                </tr>
              ) : (
                filteredPurchases.map((row) => (
                  <tr key={row.id} className="border-t">
                    <td className="px-4 py-3">{row.purchase_date}</td>
                    <td className="px-4 py-3 font-medium">{row.vendor_name}</td>
                    <td className="px-4 py-3">{row.vendor_phone || "-"}</td>
                    <td className="px-4 py-3">{row.vendor_location || "-"}</td>
                    <td className="px-4 py-3">{row.product_name}</td>
                    <td className="px-4 py-3">
                      {Number(row.quantity_kg).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      ₹ {Number(row.price_per_kg).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      ₹ {Number(row.total_amount).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${getBadgeClass(
                          row.payment_status
                        )}`}
                      >
                        {row.payment_status}
                      </span>
                    </td>
                    <td className="px-4 py-3">{row.notes || "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}