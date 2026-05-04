"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import DashboardShell from "@/components/DashboardShell";
import { supabase } from "@/lib/supabaseClient";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const checkAccess = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      // Not logged in
      if (!user) {
        router.replace("/auth");
        return;
      }

      const adminEmail = "mayanafaizanahamedkhan123@gmail.com";

      // Logged in but not admin
      if (user.email?.toLowerCase() !== adminEmail.toLowerCase()) {
        router.replace("/shop");
        return;
      }

      setChecking(false);
    };

    checkAccess();
  }, [router]);

  if (checking) {
    return <div className="p-6">Checking access...</div>;
  }

  return <DashboardShell>{children}</DashboardShell>;
}