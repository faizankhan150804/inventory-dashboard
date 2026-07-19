"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

type Customer = {
  id: string;
  name: string;
  auth_user_id: string | null;
  is_blocked: boolean | null;
};
type WeightMode = "variable" | "fixed";
type Product = {
  id: string;
  name: string;
  price_per_kg: number;
  stock_kg: number;
  reserved_kg: number;
  unit_type: string | null;
   weight_mode: WeightMode | null;
  packet_weight: number | null;
  stock_packets: number | null;
};

type RecentOrder = {
  id: string;
  order_number: string | null;
  status: string | null;
  total_amount: number | null;
  order_date: string | null;
  created_at?: string | null;
};

export default function CustomerShopPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);

  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [placingOrderId, setPlacingOrderId] = useState<string | null>(null);

  const [pageError, setPageError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(value);
  };

  const formatDate = (value?: string | null) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const getStatusClasses = (status?: string | null) => {
    const normalized = (status || "").toUpperCase();

    if (normalized === "DELIVERED") {
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    }

    if (normalized === "PROCESSING") {
      return "bg-blue-50 text-blue-700 border-blue-200";
    }

    if (normalized === "NEW" || normalized === "PENDING") {
      return "bg-amber-50 text-amber-700 border-amber-200";
    }

    if (normalized === "CANCELLED") {
      return "bg-red-50 text-red-700 border-red-200";
    }

    return "bg-slate-50 text-slate-700 border-slate-200";
  };

 const getStockClasses = (stock: number, product?: Product) => {
  if (stock <= 0) return "text-red-700";

  if (product && isFixedProduct(product)) {
    if (stock <= 5) return "text-red-600";
    if (stock <= 20) return "text-amber-600";
    return "text-emerald-600";
  }

  if (stock <= 100) return "text-red-600";
  if (stock <= 500) return "text-amber-600";
  return "text-emerald-600";
};

const getStockLabel = (stock: number, product?: Product) => {
  if (stock <= 0) return "Out of stock";

  if (product && isFixedProduct(product)) {
    if (stock <= 5) return "Low";
    if (stock <= 20) return "Limited";
    return "Available";
  }

  if (stock <= 100) return "Low";
  if (stock <= 500) return "Limited";
  return "Available";
};

  const loadShopData = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setPageError(null);

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        router.push("/login");
        return;
      }

      const { data: customerData, error: customerError } = await supabase
        .from("customers")
        .select("id, name, auth_user_id, is_blocked")
        .eq("auth_user_id", user.id)
        .maybeSingle();

      if (customerError) {
        setPageError(customerError.message);
        return;
      }

      if (!customerData) {
        setPageError("Customer profile not found.");
        return;
      }

      if (customerData.is_blocked) {
        setPageError("Your customer account is blocked.");
        return;
      }

      setCustomer(customerData);
      setPageError(null);
      const { data: productsData, error: productsError } = await supabase
        .from("products")
        .select("id, name, price_per_kg, stock_kg, reserved_kg, unit_type, weight_mode, packet_weight, stock_packets")
        .order("created_at", { ascending: false });

      if (productsError) {
        setPageError(productsError.message);
        return;
      }

      setProducts(productsData || []);

      const { data: ordersData, error: ordersError } = await supabase
        .from("orders")
        .select("id, order_number, status, total_amount, order_date, created_at")
        .eq("customer_id", customerData.id)
        .order("created_at", { ascending: false })
        .limit(5);

      if (ordersError) {
        setPageError(ordersError.message);
        return;
      }

      setRecentOrders(ordersData || []);
      setPageError(null);
    } catch (error) {
      console.error("SHOP LOAD ERROR:", error);
      setPageError("Something went wrong while loading shop data.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadShopData();
  }, []);

  const handleQuantityChange = (productId: string, value: string) => {
    setQuantities((prev) => ({
      ...prev,
      [productId]: value,
    }));
  };

  const handlePlaceOrder = async (product: Product) => {
  try {
    if (!customer) return;

    setSuccessMessage(null);
    setPageError(null);

    const rawQty = quantities[product.id] ?? "";
    const quantity = Number(rawQty);

    if (!rawQty || Number.isNaN(quantity) || quantity <= 0) {
      setPageError(`Please enter a valid quantity for ${product.name}.`);
      return;
    }

    const availableStock = getAvailableQuantity(product);
const displayUnit = getDisplayUnit(product);

if (quantity > availableStock) {
  setPageError(
    `Only ${availableStock} ${displayUnit} is available for ${product.name}.`
  );
  return;
}

    setPlacingOrderId(product.id);

    const quantityNumber = getOrderQuantityInKg(product, quantity);
    
    const { data: orderId, error } = await supabase.rpc(
      "place_order_with_stock_lock",
      {
        p_customer_id: customer.id,
        p_product_id: product.id,
        p_quantity: quantityNumber,
        p_payment_method: "CASH",
      }
    );

  if (error) {
  console.log("FULL ERROR:", error);
  console.log("fu;; ERROR JSON:", JSON.stringify(error, null, 2));
  setPageError(error.message || "Failed to place order.");
  return;
}
    setSuccessMessage(
      `Order placed successfully for ${product.name}.`
    );

    setQuantities((prev) => ({
      ...prev,
      [product.id]: "",
    }));

    await loadShopData(true);

    setTimeout(() => {
      setSuccessMessage(null);
    }, 10000);
  } catch (error) {
    console.error("PLACE ORDER ERROR:", error);
    setPageError("Something went wrong while placing the order.");
  } finally {
    setPlacingOrderId(null);
  }
};

  const availableProductsCount = useMemo(
    () => products.filter((p) => Number(p.stock_kg) > 0).length,
    [products]
  );

  const activeOrdersCount = useMemo(
    () =>
      recentOrders.filter((o) => {
        const status = (o.status || "").toUpperCase();
        return status === "NEW" || status === "PENDING" || status === "PROCESSING";
      }).length,
    [recentOrders]
  );

  const deliveredOrdersCount = useMemo(
    () =>
      recentOrders.filter((o) => (o.status || "").toUpperCase() === "DELIVERED")
        .length,
    [recentOrders]
  );

  const lastOrderDate = useMemo(() => {
    if (recentOrders.length === 0) return "—";
    return formatDate(recentOrders[0]?.order_date || recentOrders[0]?.created_at);
  }, [recentOrders]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <h1 className="text-2xl font-bold text-slate-900">Loading customer portal...</h1>
            <p className="mt-2 text-sm text-slate-500">
              Please wait while we load products and your recent activity.
            </p>
          </div>
        </div>
      </div>
    );
  }
  const isFixedProduct = (product: Product) => product.weight_mode === "fixed";

const getPacketWeight = (product: Product) => Number(product.packet_weight || 0);
const getStockPackets = (product: Product) => {
  const packetWeight = getPacketWeight(product);
  if (packetWeight <= 0) return 0;

  return Number(product.stock_kg || 0) / packetWeight;
};

const getReservedPackets = (product: Product) => {
  const packetWeight = getPacketWeight(product);
  if (packetWeight <= 0) return 0;

  return Number(product.reserved_kg || 0) / packetWeight;
};

const getAvailablePackets = (product: Product) => {
  return getStockPackets(product) - getReservedPackets(product);
};

const getDisplayUnit = (product: Product) => {
  if (isFixedProduct(product)) return product.unit_type || "bags";
  return "kg";
};

const getDisplayStock = (product: Product) => {
  if (isFixedProduct(product)) {
    return `${getStockPackets(product).toLocaleString("en-IN")} ${getDisplayUnit(product)}`;
  }

  return `${Number(product.stock_kg || 0).toLocaleString("en-IN")} kg`;
};

const getDisplayReserved = (product: Product) => {
  if (isFixedProduct(product)) {
    return `${getReservedPackets(product).toLocaleString("en-IN")} ${getDisplayUnit(product)}`;
  }

  return `${Number(product.reserved_kg || 0).toLocaleString("en-IN")} kg`;
};

const getDisplayAvailable = (product: Product) => {
  if (isFixedProduct(product)) {
    return `${getAvailablePackets(product).toLocaleString("en-IN")} ${getDisplayUnit(product)}`;
  }

  const availableKg = Number(product.stock_kg || 0) - Number(product.reserved_kg || 0);
  return `${availableKg.toLocaleString("en-IN")} kg`;
};

const getAvailableQuantity = (product: Product) => {
  if (isFixedProduct(product)) return getAvailablePackets(product);

  return Number(product.stock_kg || 0) - Number(product.reserved_kg || 0);
};

const getEstimatedTotal = (product: Product, quantity: number) => {
  if (isFixedProduct(product)) {
    return quantity * getPacketWeight(product) * Number(product.price_per_kg || 0);
  }

  return quantity * Number(product.price_per_kg || 0);
};

const getOrderQuantityInKg = (product: Product, quantity: number) => {
  if (isFixedProduct(product)) {
    return quantity * getPacketWeight(product);
  }

  return quantity;
};

  if (pageError && !customer) {
    return (
      <div className="min-h-screen bg-slate-50">
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700 shadow-sm">
            {pageError}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-800 to-blue-900 p-6 text-white shadow-xl sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.25em] text-blue-200">
                Wholesale Customer Portal
              </p>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Customer Ordering Dashboard
              </h1>
              <p className="mt-3 max-w-2xl text-sm text-slate-200 sm:text-base">
                Place orders quickly, check current stock, and track your recent business activity.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => router.push("/my-orders")}
                className="rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-100"
              >
                View My Orders
              </button>

              <button
                type="button"
                onClick={() => loadShopData(true)}
                disabled={refreshing}
                className="rounded-2xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {refreshing ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-white/15 bg-white/10 px-5 py-4 backdrop-blur-sm">
            <p className="text-xs uppercase tracking-widest text-slate-300">Logged in as</p>
            <p className="mt-1 text-2xl font-bold">{customer?.name || "Customer"}</p>
          </div>
        </div>

        {pageError && customer && (
          <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-700 shadow-sm">
            {pageError}
          </div>
        )}

        {successMessage && (
          <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-700 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>{successMessage}</span>

              <button
                type="button"
                onClick={() => router.push("/my-orders")}
                className="rounded-xl bg-white px-4 py-2 text-sm font-medium text-blue-700 shadow-sm ring-1 ring-blue-200 transition hover:bg-blue-50"
              >
                View My Orders
              </button>
            </div>
          </div>
        )}

        <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Available Products</p>
            <h2 className="mt-2 text-3xl font-bold text-slate-900">{availableProductsCount}</h2>
            <p className="mt-1 text-sm text-slate-500">Currently ready for ordering</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">My Active Orders</p>
            <h2 className="mt-2 text-3xl font-bold text-slate-900">{activeOrdersCount}</h2>
            <p className="mt-1 text-sm text-slate-500">New, pending, or processing</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Delivered Orders</p>
            <h2 className="mt-2 text-3xl font-bold text-slate-900">{deliveredOrdersCount}</h2>
            <p className="mt-1 text-sm text-slate-500">Based on recent order activity</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">Last Order Date</p>
            <h2 className="mt-2 text-xl font-bold text-slate-900">{lastOrderDate}</h2>
            <p className="mt-1 text-sm text-slate-500">Most recent order placed</p>
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-4 sm:px-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Quick Order Entry</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Enter quantity and place orders directly from the product table.
                </p>
              </div>

              <button
                type="button"
                onClick={() => router.push("/my-orders")}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                View My Orders
              </button>
            </div>
          </div>

          {products.length === 0 ? (
            <div className="p-8 text-center text-slate-500">No products available.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50">
                  <tr className="border-b border-slate-200 text-left">
                    <th className="px-5 py-4 font-semibold text-slate-600">Product</th>
                    <th className="px-5 py-4 font-semibold text-slate-600">Price / kg</th>
                    <th className="px-5 py-4 font-semibold text-slate-600">Total packets / stock</th>
<th className="px-5 py-4 font-semibold text-slate-600">Reserved</th>
<th className="px-5 py-4 font-semibold text-slate-600">Available packets / stock</th>
                    <th className="px-5 py-4 font-semibold text-slate-600">Unit</th>
                    <th className="px-5 py-4 font-semibold text-slate-600">Quantity</th>
                    <th className="px-5 py-4 font-semibold text-slate-600">Estimated Total</th>
                    <th className="px-5 py-4 font-semibold text-slate-600">Action</th>
                  </tr>
                </thead>

                <tbody>
                  {products.map((product) => {
                    const qtyValue = quantities[product.id] ?? "";
                    const numericQty = Number(qtyValue || 0);
                    const estimatedTotal =
  !Number.isNaN(numericQty) && numericQty > 0
    ? getEstimatedTotal(product, numericQty)
    : 0;

const availableStock = getAvailableQuantity(product);
const displayUnit = getDisplayUnit(product);
                    return (
                      <tr
                        key={product.id}
                        className="border-b border-slate-100 transition hover:bg-slate-50/70"
                      >
                        <td className="px-5 py-4 align-middle">
                          <div>
                            <p className="font-semibold capitalize text-slate-900">
                              {product.name}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              Status:{" "}
                              <span className={`font-semibold ${getStockClasses(Number(availableStock || 0), product)}`}>
                                {getStockLabel(Number(availableStock || 0), product)}
                              </span>
                            </p>
                          </div>
                        </td>

                        <td className="px-5 py-4 align-middle font-medium text-slate-900">
                          {formatCurrency(Number(product.price_per_kg || 0))}
                        </td>

                         <td className="px-5 py-4 align-middle">
  <span className="font-semibold text-slate-900">
   {getDisplayStock(product)}
  </span>
</td>

<td className="px-5 py-4 align-middle">
  <span className="font-semibold text-amber-600">
   {getDisplayReserved(product)}
  </span>
</td>

<td className="px-5 py-4 align-middle">
  <span className={`font-semibold ${getStockClasses(Number(availableStock || 0), product)}`}>
   {getDisplayAvailable(product)}
  </span>
</td>

                        <td className="px-5 py-4 align-middle text-slate-700">
                         {displayUnit}
                        </td>

                        <td className="px-5 py-4 align-middle">
                          <input
                            type="number"
                            min="1"
                            step="0.01"
                            value={qtyValue}
                            onChange={(e) => handleQuantityChange(product.id, e.target.value)}
                           placeholder={isFixedProduct(product) ? `Enter ${displayUnit}` : "Enter kg"}
                            className="w-28 rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                          />
                        </td>

                        <td className="px-5 py-4 align-middle">
                          <div className="font-semibold text-slate-900">
                            {formatCurrency(estimatedTotal)}
                          </div>
                          <div className="mt-1 text-xs text-slate-500">
                           {qtyValue && Number(qtyValue) > 0
  ? isFixedProduct(product)
    ? `${qtyValue} ${displayUnit} × ${getPacketWeight(product)} kg × ${formatCurrency(Number(product.price_per_kg || 0))}`
    : `${qtyValue} kg × ${formatCurrency(Number(product.price_per_kg || 0))}`
  : "Enter quantity"}
                          </div>
                        </td>

                        <td className="px-5 py-4 align-middle">
                          <button
                            onClick={() => handlePlaceOrder(product)}
                            disabled={
                              placingOrderId === product.id || Number(availableStock) <= 0
                            }
                            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {placingOrderId === product.id ? "Placing..." : "Place Order"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="mt-8 rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-4 sm:px-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Recent Orders</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Preview of your latest order activity.
                </p>
              </div>

              <button
                type="button"
                onClick={() => router.push("/my-orders")}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                View All Orders
              </button>
            </div>
          </div>

          {recentOrders.length === 0 ? (
            <div className="p-8 text-center text-slate-500">No orders placed yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50">
                  <tr className="border-b border-slate-200 text-left">
                    <th className="px-5 py-4 font-semibold text-slate-600">Order Number</th>
                    <th className="px-5 py-4 font-semibold text-slate-600">Date</th>
                    <th className="px-5 py-4 font-semibold text-slate-600">Status</th>
                    <th className="px-5 py-4 font-semibold text-slate-600">Amount</th>
                  </tr>
                </thead>

                <tbody>
                  {recentOrders.map((order) => (
                    <tr key={order.id} className="border-b border-slate-100 hover:bg-slate-50/70">
                      <td className="px-5 py-4 font-semibold text-slate-900">
                        {order.order_number || "—"}
                      </td>
                      <td className="px-5 py-4 text-slate-700">
                        {formatDate(order.order_date || order.created_at)}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${getStatusClasses(
                            order.status
                          )}`}
                        >
                          {order.status || "—"}
                        </span>
                      </td>
                      <td className="px-5 py-4 font-medium text-slate-900">
                        {formatCurrency(Number(order.total_amount || 0))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}