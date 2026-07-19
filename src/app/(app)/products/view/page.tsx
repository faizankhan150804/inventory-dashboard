"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useRouter } from "next/navigation";

type WeightMode = "variable" | "fixed";

type ProductRow = {
  id: string | number;
  name: string | null;
  unit_type: string | null;
  price_per_kg: number | null;
  stock_kg: number | null;
  stock_packets: number | null;
  low_stock_threshold: number | null;
  size_lot_grade: string | null;
  product_type: string | null;
  packet_weight: number | null;
  weight_mode: WeightMode | null;
};

type SortKey = "name" | "stock" | "value";

export default function ViewProductsPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [rows, setRows] = useState<ProductRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  // UI state
  const [query, setQuery] = useState("");
  const [showLowOnly, setShowLowOnly] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("name");

  // Edit modal state
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [saving, setSaving] = useState(false);

  // Local edit fields
  const [eName, setEName] = useState("");
  const [eUnit, setEUnit] = useState("");
  const [eProductType, setEProductType] = useState("");
  const [eGrade, setEGrade] = useState("");
  const [eWeightMode, setEWeightMode] = useState<WeightMode>("variable");
  const [ePacket, setEPacket] = useState<string>(""); // required if fixed
  const [ePrice, setEPrice] = useState<string>("");
  const [eStock, setEStock] = useState<string>("");
  const [eThreshold, setEThreshold] = useState<string>("");

  const fetchData = async () => {
    setLoading(true);
    setError(null);

    const { data: userRes, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userRes?.user) {
      router.push("/auth");
      return;
    }
    setEmail(userRes.user.email ?? "");

    const { data, error } = await supabase
      .from("products")
      .select(
        "id, name, unit_type, price_per_kg, stock_kg, stock_packets, low_stock_threshold, size_lot_grade, product_type, packet_weight, weight_mode"
      )
      .order("id", { ascending: false });

    if (error) {
      setError(error.message);
      setRows([]);
      setLoading(false);
      return;
    }

    setRows((data ?? []) as ProductRow[]);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = rows;

    if (q) {
      list = list.filter((p) => {
        const name = (p.name ?? "").toLowerCase();
        const type = (p.product_type ?? "").toLowerCase();
        const grade = (p.size_lot_grade ?? "").toLowerCase();
        return name.includes(q) || type.includes(q) || grade.includes(q);
      });
    }

    if (showLowOnly) {
      list = list.filter((p) => {
        const thr = Number(p.low_stock_threshold ?? 0);
        const stock = Number(p.stock_kg ?? 0);
        return thr > 0 && stock <= thr;
      });
    }

    const valueOf = (p: ProductRow) =>
      Number(p.stock_kg ?? 0) * Number(p.price_per_kg ?? 0);

    list = [...list].sort((a, b) => {
      if (sortKey === "name") return (a.name ?? "").localeCompare(b.name ?? "");
      if (sortKey === "stock") return Number(b.stock_kg ?? 0) - Number(a.stock_kg ?? 0);
      return valueOf(b) - valueOf(a);
    });

    return list;
  }, [rows, query, showLowOnly, sortKey]);

  const totalValue = useMemo(() => {
    return filtered.reduce((sum, p) => {
      const stock = Number(p.stock_kg ?? 0);
      const price = Number(p.price_per_kg ?? 0);
      return sum + stock * price;
    }, 0);
  }, [filtered]);

  const openEdit = (p: ProductRow) => {
    setError(null);
    setEditing(p);

    setEName(p.name ?? "");
    setEUnit(p.unit_type ?? "");
    setEProductType(p.product_type ?? "");
    setEGrade(p.size_lot_grade ?? "");

    const wm: WeightMode = (p.weight_mode ?? "variable") as WeightMode;
    setEWeightMode(wm);
    setEPacket(p.packet_weight == null ? "" : String(p.packet_weight));

    setEPrice(p.price_per_kg == null ? "" : String(p.price_per_kg));
    setEStock(p.stock_kg == null ? "" : String(p.stock_kg));
    setEThreshold(p.low_stock_threshold == null ? "" : String(p.low_stock_threshold));
  };

  const closeEdit = () => {
    setEditing(null);
    setSaving(false);
  };

  const validateEdit = () => {
    if (!eName.trim()) return "Name is required.";
    if (ePrice.trim() === "" || Number.isNaN(Number(ePrice))) return "Price must be a number.";
    if (eStock.trim() === "" || Number.isNaN(Number(eStock))) return "Stock must be a number.";
    if (eThreshold.trim() !== "" && Number.isNaN(Number(eThreshold)))
      return "Low stock threshold must be a number (or empty).";

    if (eWeightMode === "fixed") {
      if (ePacket.trim() === "" || Number.isNaN(Number(ePacket))) {
        return "Packet weight is required for Fixed weight products.";
      }
      if (Number(ePacket) <= 0) return "Packet weight must be greater than 0.";
    } else {
      // variable: force packet weight to null
      // (user can leave it empty; even if filled, we will null it while saving)
    }

    return null;
  };

  const saveEdit = async () => {
    if (!editing) return;

    setError(null);
    const v = validateEdit();
    if (v) {
      setError(v);
      return;
    }

    setSaving(true);

    const payload = {
      name: eName.trim(),
      unit_type: eUnit.trim() || null,
      product_type: eProductType.trim() || null,
      size_lot_grade: eGrade.trim() || null,

      // ✅ correct columns for weight logic
      weight_mode: eWeightMode,
      packet_weight: eWeightMode === "fixed" ? Number(ePacket) : null,

      price_per_kg: Number(ePrice),
      stock_kg: Number(eStock),
      low_stock_threshold: eThreshold.trim() === "" ? null : Number(eThreshold),
    };

    const { error } = await supabase.from("products").update(payload).eq("id", editing.id);

    if (error) {
      setError(error.message);
      setSaving(false);
      return;
    }

    await fetchData();
    closeEdit();
  };

  const deleteProduct = async (p: ProductRow) => {
    const ok = confirm(`Delete "${p.name ?? "Unnamed"}"? This cannot be undone.`);
    if (!ok) return;

    setError(null);
    const { error } = await supabase.from("products").delete().eq("id", p.id);
    if (error) {
      setError(error.message);
      return;
    }

    await fetchData();
  };

  const logout = async () => {
    await supabase.auth.signOut();
    router.push("/auth");
  };

  const weightLabel = (p: ProductRow) => {
    const wm = p.weight_mode ?? "variable";
    if (wm === "fixed") {
      const pw = p.packet_weight != null ? ` (${p.packet_weight})` : "";
      return `Fixed${pw}`;
    }
    return "Variable";
  };
  const stockDisplay = (p: ProductRow) => {
  if (p.weight_mode === "fixed") {
    return `${Number(p.stock_packets ?? 0).toLocaleString("en-IN")} bags`;
  }

  return `${Number(p.stock_kg ?? 0).toLocaleString("en-IN")} kg`;
};

const packetInfoDisplay = (p: ProductRow) => {
  if (p.weight_mode !== "fixed") return "—";

  const packetWeight = Number(p.packet_weight ?? 0);
  const pricePerKg = Number(p.price_per_kg ?? 0);
  const pricePerBag = packetWeight * pricePerKg;

  return `1 bag = ${packetWeight} kg • ₹${pricePerKg}/kg • ₹${pricePerBag.toLocaleString("en-IN")}/bag`;
};

  return (
    <div className="min-h-screen bg-[#0B1220] text-white">
      {/* glow */}
      <div className="pointer-events-none fixed inset-0 opacity-40">
        <div className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl" />
        <div className="absolute top-24 -right-24 h-72 w-72 rounded-full bg-purple-500/20 blur-3xl" />
        <div className="absolute -bottom-24 left-24 h-72 w-72 rounded-full bg-emerald-500/20 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-6xl px-4 py-8">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/80">
              <span className="h-2 w-2 rounded-full bg-blue-400" />
              Products
            </div>
            <h1 className="mt-3 text-2xl sm:text-3xl font-bold">View Products</h1>
            <p className="mt-1 text-sm text-white/60">
              Search, edit, delete, and monitor low stock.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push("/dashboard")}
              className="px-4 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition"
            >
              Back
            </button>

            <button
              onClick={() => router.push("/products/add")}
              className="px-4 py-2 rounded-xl bg-white text-black font-semibold hover:bg-white/90 transition"
            >
              + Add Product
            </button>

            <button
              onClick={logout}
              className="px-4 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition"
            >
              Logout
            </button>
          </div>
        </div>

        {/* Toolbar */}
        <div className="mt-6 rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl p-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-6">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name, product type, or grade..."
                className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="md:col-span-3 flex items-center gap-2">
              <button
                onClick={() => setShowLowOnly(false)}
                className={`px-3 py-2 rounded-xl text-sm border transition ${
                  !showLowOnly
                    ? "bg-white text-black border-white"
                    : "bg-transparent text-white/70 border-white/10 hover:border-white/30"
                }`}
              >
                All
              </button>
              <button
                onClick={() => setShowLowOnly(true)}
                className={`px-3 py-2 rounded-xl text-sm border transition ${
                  showLowOnly
                    ? "bg-white text-black border-white"
                    : "bg-transparent text-white/70 border-white/10 hover:border-white/30"
                }`}
              >
                Low stock
              </button>
            </div>

            <div className="md:col-span-3 flex items-center gap-2 justify-between md:justify-end">
              <select
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value as SortKey)}
                className="rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="name">Sort: Name</option>
                <option value="stock">Sort: Stock</option>
                <option value="value">Sort: Value</option>
              </select>

              <button
                onClick={fetchData}
                className="px-4 py-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition text-sm"
              >
                Refresh
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-white/60">
            <span>
              Showing <b className="text-white">{filtered.length}</b> products
            </span>
            <span>
              Value (filtered):{" "}
              <b className="text-white">
                ₹ {Math.round(totalValue).toLocaleString("en-IN")}
              </b>
            </span>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {/* Table */}
        <div className="mt-6 overflow-hidden rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-white/60">
                <tr className="border-b border-white/10">
                  <th className="text-left px-5 py-4 font-medium">Product</th>
                  <th className="text-left px-5 py-4 font-medium">Product Type</th>
                  <th className="text-left px-5 py-4 font-medium">Weight Type</th>
                  <th className="text-left px-5 py-4 font-medium">Unit</th>
                  <th className="text-right px-5 py-4 font-medium">Available Stock</th>
                  <th className="text-right px-5 py-4 font-medium">₹/kg</th>
                  <th className="text-right px-5 py-4 font-medium">Value</th>
                  <th className="text-right px-5 py-4 font-medium">Low stock</th>
                  <th className="text-right px-5 py-4 font-medium">Actions</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td className="px-5 py-6 text-white/60" colSpan={9}>
                      Loading products...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td className="px-5 py-6 text-white/60" colSpan={9}>
                      No products found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((p) => {
                    const stock = Number(p.stock_kg ?? 0);
                    const price = Number(p.price_per_kg ?? 0);
                    const thr = Number(p.low_stock_threshold ?? 0);
                    const value = stock * price;
                    const isLow = thr > 0 && stock <= thr;

                    return (
                      <tr key={String(p.id)} className="border-b border-white/10 last:border-b-0">
                        <td className="px-5 py-4">
                          <div className="font-medium">{p.name ?? "Unnamed"}</div>
                          <div className="text-xs text-white/45">
                            {p.size_lot_grade ? `Grade: ${p.size_lot_grade}` : "—"}
                          </div>
                        </td>

                        <td className="px-5 py-4 text-white/70">{p.product_type ?? "—"}</td>
                        <td className="px-5 py-4 text-white/70">{weightLabel(p)}</td>
                        <td className="px-5 py-4 text-white/70">{p.unit_type ?? "—"}</td>

                       <td className="px-5 py-4 text-right">
  <div className={isLow ? "text-amber-300 font-semibold" : "text-white"}>
    {stockDisplay(p)}
  </div>

  <div className="text-xs text-white/45">
    {packetInfoDisplay(p)}
  </div>
</td>

                        <td className="px-5 py-4 text-right text-white/80">₹ {price}</td>

                        <td className="px-5 py-4 text-right">
                          ₹ {Math.round(value).toLocaleString("en-IN")}
                        </td>

                        <td className="px-5 py-4 text-right">
                          {thr > 0 ? (
                            <span className={isLow ? "text-amber-300" : "text-white/70"}>
                              {thr}
                            </span>
                          ) : (
                            <span className="text-white/40">—</span>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => openEdit(p)}
                              className="px-3 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => deleteProduct(p)}
                              className="px-3 py-2 rounded-xl border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 transition text-red-200"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Edit Modal */}
        {editing && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
            <div className="absolute inset-0 bg-black/70" onClick={closeEdit} />

            <div className="relative w-full max-w-2xl rounded-3xl border border-white/10 bg-[#0B1220] p-6 sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold">Edit Product</h2>
                  <p className="text-sm text-white/60 mt-1">
                    Update stock, price, weight type and thresholds.
                  </p>
                </div>

                <button
                  onClick={closeEdit}
                  className="px-3 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition"
                >
                  Close
                </button>
              </div>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Name *">
                  <input
                    value={eName}
                    onChange={(e) => setEName(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Product name"
                  />
                </Field>

                <Field label="Unit Type">
                  <input
                    value={eUnit}
                    onChange={(e) => setEUnit(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="kg / packet / bag"
                  />
                </Field>

                <Field label="Product Type (category)">
                  <input
                    value={eProductType}
                    onChange={(e) => setEProductType(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="vegetable / spice / grain"
                  />
                </Field>

                <Field label="Size / Lot / Grade (optional)">
                  <input
                    value={eGrade}
                    onChange={(e) => setEGrade(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="A grade / 40-60 / premium"
                  />
                </Field>

                <Field label="Weight Type *">
                  <select
                    value={eWeightMode}
                    onChange={(e) => setEWeightMode(e.target.value as WeightMode)}
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="variable">Variable weight</option>
                    <option value="fixed">Fixed weight</option>
                  </select>
                </Field>

                <Field label={eWeightMode === "fixed" ? "Packet Weight (Required)" : "Packet Weight (Auto cleared)"}>
                  <input
                    value={ePacket}
                    onChange={(e) => setEPacket(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder={eWeightMode === "fixed" ? "e.g. 30" : "leave empty"}
                    disabled={eWeightMode === "variable"}
                  />
                </Field>

                <Field label="Price per kg (₹) *">
                  <input
                    value={ePrice}
                    onChange={(e) => setEPrice(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="e.g. 120"
                  />
                </Field>

                <Field label="Stock (kg) *">
                  <input
                    value={eStock}
                    onChange={(e) => setEStock(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="e.g. 200"
                  />
                </Field>

                <Field label="Low Stock Threshold (optional)">
                  <input
                    value={eThreshold}
                    onChange={(e) => setEThreshold(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="e.g. 10"
                  />
                </Field>
              </div>

              {error && (
                <div className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                  {error}
                </div>
              )}

              <div className="mt-6 flex flex-col sm:flex-row gap-3 sm:justify-end">
                <button
                  onClick={closeEdit}
                  className="px-4 py-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition"
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  onClick={saveEdit}
                  className="px-4 py-3 rounded-xl bg-white text-black font-semibold hover:bg-white/90 transition"
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="mt-8 text-xs text-white/40">
          © {new Date().getFullYear()} Inventory Dashboard • Products view
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm text-white/70 mb-1">{label}</label>
      {children}
    </div>
  );
}