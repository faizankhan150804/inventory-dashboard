export type InventoryProductRow = {
  id: string;
  name: string | null;
  stock_kg: number | null;
  stock_packets?: number | null;
  packet_weight?: number | null;
  weight_mode?: "variable" | "fixed" | null;
  low_stock_threshold: number | null;
  price_per_kg?: number | null;
  cost_price?: number | null;
  unit_type?: string | null;
  created_at?: string | null;
};

export type InventorySaleRow = {
  id: string;
  product_id: string | null;
  sale_date: string | null;
  quantity_kg: number | null;
  selling_price_per_kg?: number | null;
  created_at?: string | null;
};

export type InventoryHealthStatus =
  | "critical"
  | "low"
  | "healthy"
  | "slow_moving"
  | "overstock"
  | "new_product";

export type InventoryIntelligenceItem = {
  product_id: string;
  product_name: string;
  stock_kg: number;
  low_stock_threshold: number;
  price_per_kg: number;
  cost_price: number;
  inventory_value: number;
  sold_last_7_days: number;
  sold_last_30_days: number;
  avg_daily_sales_7d: number;
  avg_daily_sales_30d: number;
  days_of_inventory: number | null;
  health_status: InventoryHealthStatus;
  reorder_needed: boolean;
  reorder_urgency: "high" | "medium" | "low";
  suggested_reorder_kg: number;
  reorder_reason: string;
  reorder_action: string;
};

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function safeNumber(value: number | null | undefined) {
  return Number(value ?? 0);
}

function formatDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function isFixedProduct(product: InventoryProductRow) {
  return (
    String(product.weight_mode ?? "").toLowerCase().trim() === "fixed" &&
    safeNumber(product.packet_weight) > 0
  );
}

function getMovementMetrics(
  product: InventoryProductRow,
  avgDailySales30dKg: number
) {
  if (!isFixedProduct(product)) {
    return {
      movementPerDay: avgDailySales30dKg,
      daysPerUnit: avgDailySales30dKg > 0 ? 1 / avgDailySales30dKg : null,
    };
  }

  const packetWeight = safeNumber(product.packet_weight);
  const packetsPerDay = packetWeight > 0 ? avgDailySales30dKg / packetWeight : 0;

  return {
    movementPerDay: packetsPerDay,
    daysPerUnit: packetsPerDay > 0 ? 1 / packetsPerDay : null,
  };
}

export function getInventoryDateRanges() {
  const today = new Date();
  const todayStr = formatDate(today);

  const date7 = new Date();
  date7.setDate(date7.getDate() - 6);
  const start7 = formatDate(date7);

  const date30 = new Date();
  date30.setDate(date30.getDate() - 29);
  const start30 = formatDate(date30);

  return {
    todayStr,
    start7,
    start30,
  };
}

export function computeInventoryIntelligence(params: {
  products: InventoryProductRow[];
  sales: InventorySaleRow[];
}): InventoryIntelligenceItem[] {
  const { products, sales } = params;
  const { todayStr, start7, start30 } = getInventoryDateRanges();

  return products.map((product) => {
    const stockKg = safeNumber(product.stock_kg);
    const lowStockThreshold = safeNumber(product.low_stock_threshold);
    const pricePerKg = safeNumber(product.price_per_kg);
    const costPrice = safeNumber(product.cost_price);

    const productSales = sales.filter(
      (sale) => String(sale.product_id ?? "").trim() === String(product.id).trim()
    );

    const soldLast7Days = productSales
      .filter(
        (sale) =>
          sale.sale_date && sale.sale_date >= start7 && sale.sale_date <= todayStr
      )
      .reduce((sum, sale) => sum + safeNumber(sale.quantity_kg), 0);

    const soldLast30Days = productSales
      .filter(
        (sale) =>
          sale.sale_date &&
          sale.sale_date >= start30 &&
          sale.sale_date <= todayStr
      )
      .reduce((sum, sale) => sum + safeNumber(sale.quantity_kg), 0);

    const avgDailySales7d = soldLast7Days / 7;
    const avgDailySales30d = soldLast30Days / 30;

    const daysOfInventory =
      avgDailySales30d > 0 ? round2(stockKg / avgDailySales30d) : null;

    const movement = getMovementMetrics(product, avgDailySales30d);

    let healthStatus: InventoryHealthStatus = "healthy";

    const createdAt = product.created_at ? new Date(product.created_at) : null;
    const ageDays =
      createdAt !== null
        ? (new Date(todayStr).getTime() - createdAt.getTime()) /
          (1000 * 60 * 60 * 24)
        : null;

    if (stockKg <= 0) {
      healthStatus = "critical";
    } else if (ageDays !== null && ageDays < 7 && soldLast30Days === 0) {
  healthStatus = "new_product";
} 
    else if (lowStockThreshold > 0 && stockKg <= lowStockThreshold * 0.5) {
      healthStatus = "critical";
    } else if (lowStockThreshold > 0 && stockKg <= lowStockThreshold) {
      healthStatus = "low";
    } else if (soldLast30Days === 0) {
      healthStatus = "slow_moving";
    } else if (isFixedProduct(product)) {
      const daysPerPacket = movement.daysPerUnit;

      if (
        daysOfInventory !== null &&
        daysOfInventory > 180 &&
        daysPerPacket !== null &&
        daysPerPacket > 5
      ) {
        healthStatus = "overstock";
      } else if (daysPerPacket !== null && daysPerPacket > 5) {
        healthStatus = "slow_moving";
      } else {
        healthStatus = "healthy";
      }
    } else {
      if (daysOfInventory !== null && daysOfInventory > 180) {
        healthStatus = "overstock";
      } else if (daysOfInventory !== null && daysOfInventory > 60) {
        healthStatus = "slow_moving";
      } else {
        healthStatus = "healthy";
      }
    }

    const safetyStock = avgDailySales30d * 7;
    const targetStockKg = avgDailySales30d * 21 + safetyStock;

    let reorderNeeded = false;
    let reorderUrgency: "high" | "medium" | "low" = "low";
    let reorderReason = "Stock level is stable.";
    let reorderAction = "No reorder needed right now.";

    if (healthStatus === "overstock") {
      reorderNeeded = false;
      reorderUrgency = "low";
      reorderReason =
        "This item has excess inventory compared to recent movement.";
      reorderAction = "Do not reorder now. Focus on selling current stock.";
    } else if (healthStatus === "slow_moving") {
      reorderNeeded = false;
      reorderUrgency = "low";
      reorderReason = "This item is moving slowly based on recent sales.";
      reorderAction = "Avoid reorder until movement improves.";
    } else if (stockKg <= 0) {
      reorderNeeded = true;
      reorderUrgency = "high";
      reorderReason = "Stock is fully exhausted.";
      reorderAction = "Reorder immediately to avoid missed sales.";
    } else if (lowStockThreshold > 0 && stockKg <= lowStockThreshold * 0.5) {
      reorderNeeded = true;
      reorderUrgency = "high";
      reorderReason = "Stock is critically below the safe threshold.";
      reorderAction = "Reorder immediately.";
    } else if (lowStockThreshold > 0 && stockKg <= lowStockThreshold) {
      reorderNeeded = true;
      reorderUrgency = "medium";
      reorderReason = "Stock is at or below low-stock threshold.";
      reorderAction = "Plan reorder soon to maintain safe stock.";
    } else if (daysOfInventory !== null && daysOfInventory <= 7) {
      reorderNeeded = true;
      reorderUrgency = "high";
      reorderReason = `Current stock may last only about ${daysOfInventory} days.`;
      reorderAction = "Reorder soon before stock falls too low.";
    } else if (daysOfInventory !== null && daysOfInventory <= 14) {
      reorderNeeded = true;
      reorderUrgency = "medium";
      reorderReason = `Current stock may last about ${daysOfInventory} days.`;
      reorderAction = "Plan reorder in the next purchase cycle.";
    }

    const suggestedReorderKg = reorderNeeded
      ? Math.max(Math.ceil(targetStockKg - stockKg), 0)
      : 0;

    return {
      product_id: product.id,
      product_name: product.name ?? "Unnamed Product",
      stock_kg: round2(stockKg),
      low_stock_threshold: round2(lowStockThreshold),
      price_per_kg: round2(pricePerKg),
      cost_price: round2(costPrice),
      inventory_value: round2(stockKg * pricePerKg),
      sold_last_7_days: round2(soldLast7Days),
      sold_last_30_days: round2(soldLast30Days),
      avg_daily_sales_7d: round2(avgDailySales7d),
      avg_daily_sales_30d: round2(avgDailySales30d),
      days_of_inventory: daysOfInventory,
      health_status: healthStatus,
      reorder_needed: reorderNeeded,
      reorder_urgency: reorderUrgency,
      suggested_reorder_kg: suggestedReorderKg,
      reorder_reason: reorderReason,
      reorder_action: reorderAction,
    };
  });
}