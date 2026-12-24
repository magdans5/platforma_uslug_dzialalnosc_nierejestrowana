"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export default function Navbar() {
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<"client" | "provider" | null>(null);

  useEffect(() => {
    async function loadRole(currentUser: User | null) {
      if (!currentUser) {
        setRole(null);
        return;
      }

      const { data } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", currentUser.id)
        .maybeSingle();

      setRole(data?.role === "provider" ? "provider" : "client");
    }

    supabase.auth.getSession().then(({ data }) => {
      const currentUser = data.session?.user ?? null;
      setUser(currentUser);
      loadRole(currentUser);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      loadRole(currentUser);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
  }

  const linkClass = (href: string) =>
    `px-3 py-1.5 rounded text-sm font-medium transition ${
      pathname === href
        ? "bg-neutral-900 text-white"
        : "text-neutral-700 hover:bg-neutral-100"
    }`;

  return (
    <header className="sticky top-0 z-20 bg-white border-b border-neutral-200">
      <div className="max-w-5xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-lg font-bold text-neutral-900 tracking-tight">
            Platforma Usług ND
          </Link>
          <nav className="hidden sm:flex items-center gap-1">
            <Link href="/" className={linkClass("/")}>
              Szukaj usług
            </Link>
            <Link href="/moje-rezerwacje" className={linkClass("/moje-rezerwacje")}>
              Moje rezerwacje
            </Link>
            {role === "provider" ? (
              <Link href="/panel" className={linkClass("/panel")}>
                Panel wykonawczyni
              </Link>
            ) : null}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {user ? (
            <>
              <span className="hidden md:inline text-xs text-neutral-500">
                {user.email} ({role === "provider" ? "Wykonawczyni" : "Klientka"})
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-1.5 rounded bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-medium cursor-pointer"
              >
                Wyloguj
              </button>
            </>
          ) : (
            <Link
              href="/panel"
              className="px-3 py-1.5 rounded bg-neutral-900 text-white text-xs font-medium"
            >
              Zaloguj się
            </Link>
          )}
        </div>
      </div>

      {/* Menu mobilne */}
      <nav className="sm:hidden flex items-center gap-1 px-4 pb-2 overflow-x-auto">
        <Link href="/" className={linkClass("/")}>
          Usługi
        </Link>
        <Link href="/moje-rezerwacje" className={linkClass("/moje-rezerwacje")}>
          Rezerwacje
        </Link>
        {role === "provider" ? (
          <Link href="/panel" className={linkClass("/panel")}>
            Panel wykonawczyni
          </Link>
        ) : null}
      </nav>
    </header>
  );
}