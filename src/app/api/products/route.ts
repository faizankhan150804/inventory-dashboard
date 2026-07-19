import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const name = String(body.name ?? "").trim();
    const price_per_kg = Number(body.price_per_kg ?? 0);
    const stock_kg = Number(body.stock_kg ?? 0);
    const unit_type = String(body.unit_type ?? "kg").trim();

    if (!name) {
      return NextResponse.json({ error: "Product name is required" }, { status: 400 });
    }

    if (price_per_kg <= 0) {
      return NextResponse.json({ error: "Selling price is required" }, { status: 400 });
    }

    if (stock_kg < 0) {
      return NextResponse.json({ error: "Stock cannot be negative" }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
      .from("products")
      .insert({
        ...body,
        name,
        price_per_kg,
        stock_kg,
        unit_type,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Failed to create product: " + error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      product: data,
    });
  } catch (error) {
    console.error("Create product API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}