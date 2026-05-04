import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const ADMIN_EMAIL = "mayanafaizanahamedkhan123@gmail.com";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const supabaseAuth = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    global: {
      headers: {},
    },
  }
);

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");

    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const token = authHeader.replace("Bearer ", "");

    const {
      data: { user },
      error: userError,
    } = await supabaseAuth.auth.getUser(token);

    if (userError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (user.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      return NextResponse.json({ error: "Only admin can add customers." }, { status: 403 });
    }

    const body = await req.json();

    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").trim().replace(/\s+/g, "");
    const location = String(body.location || "").trim();
    const credit_limit = Number(body.credit_limit ?? 0);
    const current_outstanding = Number(body.current_outstanding ?? 0);
    const is_blocked = Boolean(body.is_blocked ?? false);
    const is_approved = Boolean(body.is_approved ?? true);

    if (!name || !phone) {
      return NextResponse.json(
        { error: "Name and phone are required." },
        { status: 400 }
      );
    }

    const { data: existingCustomer } = await supabaseAdmin
      .from("customers")
      .select("id")
      .eq("phone", phone)
      .maybeSingle();

    if (existingCustomer) {
      return NextResponse.json(
        { error: "Customer with this phone already exists." },
        { status: 409 }
      );
    }

    const { error: insertError } = await supabaseAdmin.from("customers").insert([
      {
        name,
        phone,
        location: location || null,
        credit_limit,
        current_outstanding,
        is_blocked,
        is_approved,
        auth_user_id: null,
      },
    ]);

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("ADMIN ADD CUSTOMER ERROR:", error);
    return NextResponse.json(
      { error: "Something went wrong while adding customer." },
      { status: 500 }
    );
  }
}