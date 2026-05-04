"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Product = {
  id: string;
  name: string;
  stock_kg: number;
  price_per_kg: number;
};

type Customer = {
  id: string;
  name: string;
  phone: string | null;
  location: string | null;
  credit_limit: number;
  current_outstanding: number;
  is_blocked: boolean;
  created_at: string;
};

type Sale = {
  id: string;
  product_id: string;
  customer_id: string | null;
  sale_date: string;
  quantity_kg: number;
  selling_price_per_kg: number;
  created_at: string;
  sale_source: "app" | "manual";
  order_id: string | null;
  notes: string | null;
};

const TAB_OPTIONS = [
  { key: "manual-sale", label: "Manual Sale Entry" },
  { key: "sales-history", label: "Sales History" },
  { key: "customer-summary", label: "Customer Summary" },
  { key: "add-customer", label: "Add Customer" },
] as const;

type TabKey = (typeof TAB_OPTIONS)[number]["key"];

export default function SalesPage() {
  const [activeTab, setActiveTab] = useState<TabKey>("manual-sale");
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);

  const [form, setForm] = useState({
    customer_id: "",
    product_id: "",
    quantity_kg: "",
    selling_price_per_kg: "",
    sale_date: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  const [customerForm, setCustomerForm] = useState({
    name: "",
    phone: "",
    location: "",
    credit_limit: "",
    current_outstanding: "",
    is_blocked: false,
  });

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [customerMessage, setCustomerMessage] = useState<string | null>(null);
  const [customerError, setCustomerError] = useState<string | null>(null);
  const [savingCustomer, setSavingCustomer] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    setMessage(null);

    const [productRes, customerRes, salesRes] = await Promise.all([
      supabase.from("products").select("id, name, stock_kg, price_per_kg"),
      supabase.from("customers").select(
        "id, name, phone, location, credit_limit, current_outstanding, is_blocked, created_at"
      ),
      supabase.from("sales").select("*").order("sale_date", { ascending: false }),
    ]);

    if (productRes.error) setError(productRes.error.message);
    else setProducts((productRes.data ?? []) as Product[]);

    if (customerRes.error) setError(customerRes.error.message);
    else setCustomers((customerRes.data ?? []) as Customer[]);

    if (salesRes.error) setError(salesRes.error.message);
    else setSales((salesRes.data ?? []) as Sale[]);

    setLoading(false);
  };

  const clearForm = () => {
    setForm({
      customer_id: "",
      product_id: "",
      quantity_kg: "",
      selling_price_per_kg: "",
      sale_date: new Date().toISOString().slice(0, 10),
      notes: "",
    });
  };

  const clearCustomerForm = () => {
    setCustomerForm({
      name: "",
      phone: "",
      location: "",
      credit_limit: "",
      current_outstanding: "",
      is_blocked: false,
    });
  };

  const saveSale = async () => {
    setError(null);
    setMessage(null);

    const { customer_id, product_id, quantity_kg, selling_price_per_kg, sale_date, notes } = form;
    const qty = Number(quantity_kg);
    const price = Number(selling_price_per_kg);

    if (!customer_id || !product_id || !sale_date) {
      setError("Customer, product, and sale date are required.");
      return;
    }

    if (isNaN(qty) || qty <= 0) {
      setError("Quantity must be greater than 0.");
      return;
    }

    if (isNaN(price) || price <= 0) {
      setError("Selling price must be greater than 0.");
      return;
    }

    const product = products.find((p) => p.id === product_id);
    if (!product) {
      setError("Product not found.");
      return;
    }

    if (qty > Number(product.stock_kg)) {
      setError(`Sale quantity exceeds available stock (${product.stock_kg} kg).`);
      return;
    }

    const insertSale = await supabase.from("sales").insert([
      {
        customer_id,
        product_id,
        sale_date,
        quantity_kg: qty,
        selling_price_per_kg: price,
        sale_source: "manual",
        notes: notes || "Manual sale",
      },
    ]);

    if (insertSale.error) {
      setError(insertSale.error.message);
      return;
    }

    const newStock = Number(product.stock_kg) - qty;

    const updateProduct = await supabase
      .from("products")
      .update({ stock_kg: newStock })
      .eq("id", product_id);

    if (updateProduct.error) {
      setError(updateProduct.error.message);
      return;
    }

    setMessage("Manual sale saved successfully.");
    clearForm();
    loadData();
  };

  const saveCustomer = async () => {
  setCustomerError(null);
  setCustomerMessage(null);
  setSavingCustomer(true);

  const name = customerForm.name.trim();
  const phone = customerForm.phone.trim().replace(/\s+/g, "");
  const location = customerForm.location.trim();
  const creditLimit = customerForm.credit_limit === "" ? 0 : Number(customerForm.credit_limit);
  const currentOutstanding =
    customerForm.current_outstanding === "" ? 0 : Number(customerForm.current_outstanding);

  if (!name) {
    setCustomerError("Customer name is required.");
    setSavingCustomer(false);
    return;
  }

  if (!phone) {
    setCustomerError("Phone is required.");
    setSavingCustomer(false);
    return;
  }

  if (isNaN(creditLimit) || creditLimit < 0) {
    setCustomerError("Credit limit must be 0 or more.");
    setSavingCustomer(false);
    return;
  }

  if (isNaN(currentOutstanding) || currentOutstanding < 0) {
    setCustomerError("Current outstanding must be 0 or more.");
    setSavingCustomer(false);
    return;
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    setCustomerError("You must be logged in as admin.");
    setSavingCustomer(false);
    return;
  }

  const response = await fetch("/api/admin/customers", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      name,
      phone,
      location,
      credit_limit: creditLimit,
      current_outstanding: currentOutstanding,
      is_blocked: customerForm.is_blocked,
      is_approved: true,
    }),
  });

  const result = await response.json();

  if (!response.ok) {
    setCustomerError(result.error || "Failed to add customer.");
    setSavingCustomer(false);
    return;
  }

  setCustomerMessage("Customer added successfully.");
  clearCustomerForm();
  await loadData();
  setSavingCustomer(false);
};

  const salesWithDetails = useMemo(() => {
    return sales
      .map((s) => {
        const product = products.find((p) => p.id === s.product_id);
        const customer = customers.find((c) => c.id === s.customer_id);

        return {
          ...s,
          product_name: product?.name || "Unknown",
          customer_name: customer?.name || "Unknown",
          total_value: Number(s.quantity_kg) * Number(s.selling_price_per_kg),
        };
      })
      .sort((a, b) => {
        if (a.sale_date === b.sale_date) {
          return a.created_at < b.created_at ? 1 : -1;
        }
        return a.sale_date < b.sale_date ? 1 : -1;
      });
  }, [sales, products, customers]);

  const todayString = new Date().toISOString().slice(0, 10);

  const todaySales = useMemo(() => {
    return salesWithDetails.filter((item) => item.sale_date === todayString);
  }, [salesWithDetails, todayString]);

  const todayTotals = useMemo(() => {
    const totalValue = todaySales.reduce((sum, item) => sum + Number(item.total_value || 0), 0);
    const totalQty = todaySales.reduce((sum, item) => sum + Number(item.quantity_kg || 0), 0);
    const appValue = todaySales
      .filter((item) => item.sale_source === "app")
      .reduce((sum, item) => sum + Number(item.total_value || 0), 0);
    const manualValue = todaySales
      .filter((item) => item.sale_source === "manual")
      .reduce((sum, item) => sum + Number(item.total_value || 0), 0);

    return { totalValue, totalQty, appValue, manualValue };
  }, [todaySales]);

  const todayProductSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        product_name: string;
        app_qty: number;
        manual_qty: number;
        total_qty: number;
        total_value: number;
      }
    >();

    for (const item of todaySales) {
      const key = item.product_id;
      const existing = map.get(key) ?? {
        product_name: item.product_name,
        app_qty: 0,
        manual_qty: 0,
        total_qty: 0,
        total_value: 0,
      };

      const qty = Number(item.quantity_kg || 0);
      const value = Number(item.total_value || 0);

      if (item.sale_source === "app") {
        existing.app_qty += qty;
      } else {
        existing.manual_qty += qty;
      }

      existing.total_qty += qty;
      existing.total_value += value;

      map.set(key, existing);
    }

    return Array.from(map.values()).sort((a, b) => b.total_qty - a.total_qty);
  }, [todaySales]);

  const customerSales = useMemo(() => {
    const summaryMap = new Map<
      string,
      {
        customer_name: string;
        total_qty: number;
        total_value: number;
        last_sale: string;
      }
    >();

    salesWithDetails.forEach((item) => {
      const customerKey = item.customer_id ?? "unknown";

      const current = summaryMap.get(customerKey);
      const currentTotalQty = (current?.total_qty ?? 0) + Number(item.quantity_kg);
      const currentTotalValue = (current?.total_value ?? 0) + Number(item.total_value);

      summaryMap.set(customerKey, {
        customer_name: item.customer_name,
        total_qty: currentTotalQty,
        total_value: currentTotalValue,
        last_sale:
          !current || item.sale_date > current.last_sale ? item.sale_date : current.last_sale,
      });
    });

    return Array.from(summaryMap.values()).sort((a, b) => b.total_value - a.total_value);
  }, [salesWithDetails]);

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Sales</h1>
        <p className="text-sm text-slate-600">
          Manage manual sales, app sales history, and customer sales summary in one place.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 rounded-xl bg-white p-2 shadow-sm">
        {TAB_OPTIONS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              activeTab === tab.key
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border bg-white p-5 shadow-sm">
        {activeTab === "manual-sale" && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-800">Manual Sale Entry</h2>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">Customer</label>
                <select
                  value={form.customer_id}
                  onChange={(e) => setForm((prev) => ({ ...prev, customer_id: e.target.value }))}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                >
                  <option value="">Select customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Product</label>
                <select
                  value={form.product_id}
                  onChange={(e) => setForm((prev) => ({ ...prev, product_id: e.target.value }))}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                >
                  <option value="">Select product</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Stock: {p.stock_kg} kg)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Quantity (kg)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.quantity_kg}
                  onChange={(e) => setForm((prev) => ({ ...prev, quantity_kg: e.target.value }))}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Selling Price / kg</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.selling_price_per_kg}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, selling_price_per_kg: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Sale Date</label>
                <input
                  type="date"
                  value={form.sale_date}
                  onChange={(e) => setForm((prev) => ({ ...prev, sale_date: e.target.value }))}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700">Notes (optional)</label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="Phone sale / Walk-in / WhatsApp"
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-end">
                <button
                  onClick={saveSale}
                  disabled={loading}
                  className="w-full rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  Save Manual Sale
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div>
            )}
            {message && (
              <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
                {message}
              </div>
            )}
          </div>
        )}

        {activeTab === "sales-history" && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-800">Sales History</h2>

            {loading ? (
              <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                Loading sales...
              </div>
            ) : salesWithDetails.length === 0 ? (
              <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                No sales recorded yet.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border bg-white p-4 shadow-sm">
                    <p className="text-sm text-slate-500">Today Total Sales</p>
                    <p className="mt-2 text-2xl font-bold text-slate-900">
                      ₹{todayTotals.totalValue.toLocaleString()}
                    </p>
                  </div>

                  <div className="rounded-2xl border bg-white p-4 shadow-sm">
                    <p className="text-sm text-slate-500">Today App Sales</p>
                    <p className="mt-2 text-2xl font-bold text-green-700">
                      ₹{todayTotals.appValue.toLocaleString()}
                    </p>
                  </div>

                  <div className="rounded-2xl border bg-white p-4 shadow-sm">
                    <p className="text-sm text-slate-500">Today Manual Sales</p>
                    <p className="mt-2 text-2xl font-bold text-blue-700">
                      ₹{todayTotals.manualValue.toLocaleString()}
                    </p>
                  </div>

                  <div className="rounded-2xl border bg-white p-4 shadow-sm">
                    <p className="text-sm text-slate-500">Today Total Quantity</p>
                    <p className="mt-2 text-2xl font-bold text-slate-900">
                      {todayTotals.totalQty.toLocaleString()} kg
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border bg-white p-4 shadow-sm">
                  <h3 className="text-base font-semibold text-slate-800">Today Product Summary</h3>

                  {todayProductSummary.length === 0 ? (
                    <div className="mt-3 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                      No sales recorded today.
                    </div>
                  ) : (
                    <div className="mt-3 overflow-x-auto rounded-xl border">
                      <table className="min-w-full text-left text-sm">
                        <thead className="bg-slate-50 text-slate-600">
                          <tr>
                            <th className="px-4 py-2">Product</th>
                            <th className="px-4 py-2">App Qty</th>
                            <th className="px-4 py-2">Manual Qty</th>
                            <th className="px-4 py-2">Total Qty</th>
                            <th className="px-4 py-2">Total Value</th>
                          </tr>
                        </thead>
                        <tbody>
                          {todayProductSummary.map((item) => (
                            <tr key={item.product_name} className="border-t border-slate-100">
                              <td className="px-4 py-2 font-medium text-slate-900">
                                {item.product_name}
                              </td>
                              <td className="px-4 py-2">{item.app_qty.toLocaleString()} kg</td>
                              <td className="px-4 py-2">{item.manual_qty.toLocaleString()} kg</td>
                              <td className="px-4 py-2">{item.total_qty.toLocaleString()} kg</td>
                              <td className="px-4 py-2">₹{item.total_value.toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto rounded-2xl border bg-white p-1">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-4 py-2">Date</th>
                        <th className="px-4 py-2">Customer</th>
                        <th className="px-4 py-2">Product</th>
                        <th className="px-4 py-2">Qty (kg)</th>
                        <th className="px-4 py-2">Price/kg</th>
                        <th className="px-4 py-2">Total Value</th>
                        <th className="px-4 py-2">Source</th>
                        <th className="px-4 py-2">Notes / Order</th>
                      </tr>
                    </thead>
                    <tbody>
                      {salesWithDetails.map((row) => (
                        <tr key={row.id} className="border-t border-slate-100">
                          <td className="px-4 py-2">{row.sale_date}</td>
                          <td className="px-4 py-2">{row.customer_name}</td>
                          <td className="px-4 py-2">{row.product_name}</td>
                          <td className="px-4 py-2">
                            {Number(row.quantity_kg).toLocaleString()}
                          </td>
                          <td className="px-4 py-2">
                            ₹{Number(row.selling_price_per_kg).toLocaleString()}
                          </td>
                          <td className="px-4 py-2">
                            ₹{Number(row.total_value).toLocaleString()}
                          </td>
                          <td className="px-4 py-2">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                                row.sale_source === "app"
                                  ? "bg-green-100 text-green-700"
                                  : "bg-blue-100 text-blue-700"
                              }`}
                            >
                              {row.sale_source === "app" ? "APP" : "MANUAL"}
                            </span>
                          </td>
                          <td className="px-4 py-2">
                            {row.order_id
                              ? `Order: ${row.order_id.slice(0, 8)}...`
                              : row.notes || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === "customer-summary" && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-800">Customer Summary</h2>

            {loading ? (
              <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                Loading customer sales...
              </div>
            ) : customerSales.length === 0 ? (
              <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                No aggregated customer sales yet.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {customerSales.map((item) => (
                    <div
                      key={`${item.customer_name}-${item.last_sale}`}
                      className="rounded-lg border p-3"
                    >
                      <p className="text-sm font-semibold text-slate-800">{item.customer_name}</p>
                      <p className="text-xs text-slate-500">Last: {item.last_sale}</p>
                      <p className="mt-2 text-base font-bold text-slate-900">
                        {item.total_qty.toLocaleString()} kg
                      </p>
                      <p className="text-sm text-slate-600">₹{item.total_value.toLocaleString()}</p>
                    </div>
                  ))}
                </div>

                <div className="overflow-x-auto rounded-2xl border bg-white p-1">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-4 py-2">Customer</th>
                        <th className="px-4 py-2">Total Qty</th>
                        <th className="px-4 py-2">Total Value</th>
                        <th className="px-4 py-2">Last Sale</th>
                      </tr>
                    </thead>
                    <tbody>
                      {customerSales.map((item) => (
                        <tr
                          key={`${item.customer_name}-${item.last_sale}`}
                          className="border-t border-slate-100"
                        >
                          <td className="px-4 py-2">{item.customer_name}</td>
                          <td className="px-4 py-2">{item.total_qty.toLocaleString()} kg</td>
                          <td className="px-4 py-2">₹{item.total_value.toLocaleString()}</td>
                          <td className="px-4 py-2">{item.last_sale}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === "add-customer" && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-800">Add Customer</h2>
            <p className="text-sm text-slate-600">
              Enter new customer details and save them to Supabase.
            </p>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">Customer Name</label>
                <input
                  type="text"
                  value={customerForm.name}
                  onChange={(e) =>
                    setCustomerForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                  placeholder="Enter customer name"
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Phone</label>
                <input
                  type="text"
                  value={customerForm.phone}
                  onChange={(e) =>
                    setCustomerForm((prev) => ({ ...prev, phone: e.target.value }))
                  }
                  placeholder="Enter phone number"
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Location</label>
                <input
                  type="text"
                  value={customerForm.location}
                  onChange={(e) =>
                    setCustomerForm((prev) => ({ ...prev, location: e.target.value }))
                  }
                  placeholder="Enter location"
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">Credit Limit</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={customerForm.credit_limit}
                  onChange={(e) =>
                    setCustomerForm((prev) => ({ ...prev, credit_limit: e.target.value }))
                  }
                  placeholder="0"
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Current Outstanding
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={customerForm.current_outstanding}
                  onChange={(e) =>
                    setCustomerForm((prev) => ({
                      ...prev,
                      current_outstanding: e.target.value,
                    }))
                  }
                  placeholder="0"
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-center pt-7">
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={customerForm.is_blocked}
                    onChange={(e) =>
                      setCustomerForm((prev) => ({
                        ...prev,
                        is_blocked: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Block this customer
                </label>
              </div>

              <div className="md:col-span-2 flex justify-end">
                <button
                  onClick={saveCustomer}
                  disabled={savingCustomer}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {savingCustomer ? "Saving..." : "Save Customer"}
                </button>
              </div>
            </div>

            {customerError && (
              <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
                {customerError}
              </div>
            )}

            {customerMessage && (
              <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
                {customerMessage}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}