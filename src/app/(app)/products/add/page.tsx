"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useRouter } from "next/navigation";

type WeightMode = "variable" | "fixed";

export default function AddProductPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [email, setEmail] = useState("");

  // Form fields (match your columns)
  const [name, setName] = useState("");
  const [unitType, setUnitType] = useState("kg");
  const [productType, setProductType] = useState("");
  const [sizeLotGrade, setSizeLotGrade] = useState("");

  // Variable vs Fixed weight
  const [weightMode, setWeightMode] = useState<WeightMode>("variable");
  const [packetWeight, setPacketWeight] = useState<string>("");

  const [pricePerKg, setPricePerKg] = useState<string>("");
  const [costPrice, setCostPrice] = useState<string>("");
  const [stockKg, setStockKg] = useState<string>("");
  const [stockPackets, setStockPackets] = useState<string>("");
  const [lowStockThreshold, setLowStockThreshold] = useState<string>("");

  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const calculatedStockKg =
  weightMode === "fixed" &&
  packetWeight.trim() !== "" &&
  stockPackets.trim() !== "" &&
  !Number.isNaN(Number(packetWeight)) &&
  !Number.isNaN(Number(stockPackets))
    ? Number(packetWeight) * Number(stockPackets)
    : null;

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) {
        router.push("/auth");
        return;
      }
      setEmail(data.user.email ?? "");
      setLoading(false);
    };

    init();
  }, [router]);

  const validate = () => {
    if (!name.trim()) return "Product name is required.";

    if (pricePerKg.trim() === "" || Number.isNaN(Number(pricePerKg)))
      return "Price per kg must be a number.";
    if (Number(pricePerKg) < 0) return "Price cannot be negative.";

    if (costPrice.trim() !== "" && Number.isNaN(Number(costPrice)))
      return "Cost price must be a number.";
    if (costPrice.trim() !== "" && Number(costPrice) < 0)
      return "Cost price cannot be negative.";

    if (
      costPrice.trim() !== "" &&
      !Number.isNaN(Number(costPrice)) &&
      Number(costPrice) > Number(pricePerKg)
    ) {
      return "Cost price is greater than selling price.";
    }

   
    if (weightMode === "fixed") {
  if (stockPackets.trim() === "" || Number.isNaN(Number(stockPackets)))
    return "Number of bags/packets is required for fixed weight products.";

  if (Number(stockPackets) < 0)
    return "Number of bags/packets cannot be negative.";
} else {
  if (stockKg.trim() === "" || Number.isNaN(Number(stockKg)))
    return "Stock (kg) must be a number.";
 if (Number(stockKg) < 0) return "Stock cannot be negative.";
}
    if (
      lowStockThreshold.trim() !== "" &&
      Number.isNaN(Number(lowStockThreshold))
    )
      return "Low stock threshold must be a number (or empty).";
    if (
      lowStockThreshold.trim() !== "" &&
      Number(lowStockThreshold) < 0
    )
      return "Low stock threshold cannot be negative.";

    if (weightMode === "fixed") {
      if (packetWeight.trim() === "" || Number.isNaN(Number(packetWeight)))
        return "Packet weight is required for Fixed weight products.";
      if (Number(packetWeight) <= 0)
        return "Packet weight must be greater than 0.";
    } else {
      if (
        packetWeight.trim() !== "" &&
        Number.isNaN(Number(packetWeight))
      )
        return "Packet weight must be a number (or empty).";
    }

    return null;
  };

  const resetForm = () => {
    setName("");
    setUnitType("kg");
    setProductType("");
    setSizeLotGrade("");
    setWeightMode("variable");
    setPacketWeight("");
    setPricePerKg("");
    setCostPrice("");
    setStockKg("");
    setLowStockThreshold("");
    setStockPackets("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const v = validate();
    if (v) {
      setError(v);
      return;
    }

    setSaving(true);

    const payload = {
      name: name.trim(),
      unit_type: unitType.trim() || null,
      product_type: productType.trim() || null,
      size_lot_grade: sizeLotGrade.trim() || null,
      weight_mode: weightMode,
      packet_weight: weightMode === "fixed" ? Number(packetWeight) : null,
      price_per_kg: Number(pricePerKg),
      cost_price: costPrice.trim() === "" ? null : Number(costPrice),
      stock_packets: weightMode === "fixed" ? Number(stockPackets) : null,
stock_kg:
  weightMode === "fixed"
    ? Number(packetWeight) * Number(stockPackets)
    : Number(stockKg),
      low_stock_threshold:
        lowStockThreshold.trim() === "" ? null : Number(lowStockThreshold),
    };
const response = await fetch("/api/products", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
  },
  body: JSON.stringify(payload),
});

const result = await response.json();

if (!response.ok) {
  alert(result.error || "Failed to create product");
  return;
}

alert("Product created successfully");
    

    setMessage("Product added successfully!");
    setSaving(false);
    resetForm();

    router.push("/products/view");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B1220] text-white flex items-center justify-center">
        <div className="text-white/60">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B1220] text-white">
      <div className="pointer-events-none fixed inset-0 opacity-40">
        <div className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl" />
        <div className="absolute top-24 -right-24 h-72 w-72 rounded-full bg-purple-500/20 blur-3xl" />
        <div className="absolute -bottom-24 left-24 h-72 w-72 rounded-full bg-emerald-500/20 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-4xl px-4 py-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/80">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Add Product
            </div>
            <h1 className="mt-3 text-2xl font-bold sm:text-3xl">
              Add New Product
            </h1>
            <p className="mt-1 text-sm text-white/60">
              Choose weight type (variable/fixed), then save to your inventory.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium">{email}</p>
              <p className="text-xs text-white/50">Signed in</p>
            </div>

            <button
              onClick={() => router.push("/dashboard")}
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 transition hover:bg-white/10"
            >
              Back
            </button>

            <button
              onClick={() => router.push("/products/view")}
              className="rounded-xl bg-white px-4 py-2 font-semibold text-black transition hover:bg-white/90"
            >
              View Products
            </button>
          </div>
        </div>

        <div className="mt-6 rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur-xl sm:p-8">
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Product Name *">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Onion"
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </Field>

              <Field label="Unit Type">
                <select
                  value={unitType}
                  onChange={(e) => setUnitType(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="kg">kg</option>
                  <option value="packet">packet</option>
                  <option value="bag">bag</option>
                  <option value="box">box</option>
                  <option value="other">other</option>
                </select>
              </Field>

              <Field label="Weight Type *">
                <select
                  value={weightMode}
                  onChange={(e) => setWeightMode(e.target.value as WeightMode)}
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="variable">
                    Variable weight (packets differ)
                  </option>
                  <option value="fixed">
                    Fixed weight (same per bag/packet)
                  </option>
                </select>
              </Field>

              <Field
                label={
                  weightMode === "fixed"
                    ? "Packet Weight (Required for Fixed)"
                    : "Packet Weight (Optional)"
                }
              >
                <input
                  value={packetWeight}
                  onChange={(e) => setPacketWeight(e.target.value)}
                  placeholder={
                    weightMode === "fixed"
                      ? "e.g. 30"
                      : "leave empty for variable"
                  }
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </Field>

              <Field label="Product Type (optional)">
                <input
                  value={productType}
                  onChange={(e) => setProductType(e.target.value)}
                  placeholder="e.g. vegetable / spice"
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </Field>

              <Field label="Size / Lot / Grade (optional)">
                <input
                  value={sizeLotGrade}
                  onChange={(e) => setSizeLotGrade(e.target.value)}
                  placeholder="e.g. 40-60, A grade"
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </Field>

              <Field label="Price per Kg (₹) *">
                <input
                  value={pricePerKg}
                  onChange={(e) => setPricePerKg(e.target.value)}
                  placeholder="e.g. 120"
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </Field>

              <Field label="Cost Price per Kg (₹) (Buying Price)">
                <input
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  placeholder="e.g. 90"
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </Field>

              {weightMode === "fixed" ? (
  <Field label="Stock Bags / Packets *">
    <input
      value={stockPackets}
      onChange={(e) => setStockPackets(e.target.value)}
      placeholder="e.g. 340"
      className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
      required
    />

    {calculatedStockKg !== null && (
      <p className="mt-2 text-xs text-white/50">
        Total stock = {stockPackets} × {packetWeight} kg ={" "}
        {calculatedStockKg} kg
      </p>
    )}
  </Field>
) : (
  <Field label="Stock (Kg) *">
    <input
      value={stockKg}
      onChange={(e) => setStockKg(e.target.value)}
      placeholder="e.g. 17000"
      className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
      required
    />
  </Field>
)}
              <Field label="Low Stock Threshold (optional)">
                <input
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(e.target.value)}
                  placeholder="e.g. 10"
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </Field>
            </div>

            {error && (
              <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                {error}
              </div>
            )}

            {message && (
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
                {message}
              </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => router.push("/dashboard")}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 transition hover:bg-white/10"
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="rounded-xl bg-white px-4 py-3 font-semibold text-black transition hover:bg-white/90"
                disabled={saving}
              >
                {saving ? "Saving..." : "Save Product"}
              </button>
            </div>
          </form>
        </div>

        <div className="mt-8 text-xs text-white/40">
          © {new Date().getFullYear()} Inventory Dashboard • Add Product
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1 block text-sm text-white/70">{label}</label>
      {children}
    </div>
  );
}