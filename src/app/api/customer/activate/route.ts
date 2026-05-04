import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const phone = String(body.phone || "").trim().replace(/\s+/g, "");

    if (!phone) {
      return NextResponse.json(
        { error: "Phone number is required." },
        { status: 400 }
      );
    }

    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return NextResponse.json(
        { error: "Unauthorized. Please login first." },
        { status: 401 }
      );
    }

    const supabaseUser = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: {
          headers: {
            Authorization: authHeader,
          },
        },
      }
    );

    const {
      data: { user },
      error: userError,
    } = await supabaseUser.auth.getUser();

    if (userError || !user) {
      return NextResponse.json(
        { error: "Invalid login session. Please login again." },
        { status: 401 }
      );
    }

    const authUserId = user.id;

    const { data: existingLinkedCustomer, error: linkedError } =
      await supabaseAdmin
        .from("customers")
        .select("id")
        .eq("auth_user_id", authUserId)
        .maybeSingle();

    if (linkedError) {
      return NextResponse.json(
        { error: linkedError.message },
        { status: 400 }
      );
    }

    if (existingLinkedCustomer) {
      return NextResponse.json(
        { error: "This login account is already linked to a customer." },
        { status: 409 }
      );
    }

    const { data: customer, error: customerError } = await supabaseAdmin
      .from("customers")
      .select("id, auth_user_id, is_blocked")
      .eq("phone", phone)
      .maybeSingle();

    if (customerError) {
      return NextResponse.json(
        { error: customerError.message },
        { status: 400 }
      );
    }

    if (!customer) {
      return NextResponse.json(
        { error: "Customer record not found. Please contact admin." },
        { status: 404 }
      );
    }

    if (customer.is_blocked) {
      return NextResponse.json(
        { error: "Your account is blocked. Please contact admin." },
        { status: 403 }
      );
    }

    if (customer.auth_user_id) {
      return NextResponse.json(
        { error: "This customer is already activated. Please login." },
        { status: 409 }
      );
    }

    const { error: updateError } = await supabaseAdmin
      .from("customers")
      .update({
        auth_user_id: authUserId,
        is_approved: true,
      })
      .eq("id", customer.id)
      .is("auth_user_id", null);

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Customer account activated successfully.",
    });
  } catch (error) {
    console.error("CUSTOMER ACTIVATE ERROR:", error);

    return NextResponse.json(
      { error: "Something went wrong while activating account." },
      { status: 500 }
    );
  }
}