"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type BookingItem = {
  id: string;
  service_id: string;
  scheduled_at: string;
  final_price: number;
  status: string;
};

type ServiceTitle = {
  id: string;
  title: string;
};

export default function MyBookingsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [serviceTitles, setServiceTitles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  async function loadBookings(currentUser: User) {
    setLoading(true);
    setError(null);

    const [bRes, sRes] = await Promise.all([
      supabase
        .from("bookings")
        .select("id, service_id, scheduled_at, final_price, status")
        .eq("client_id", currentUser.id)
        .order("scheduled_at", { ascending: false }),
      supabase.from("services").select("id, title"),
    ]);

    if (bRes.error) {
      setError(`Nie udało się pobrać rezerwacji: ${bRes.error.message}`);
    } else {
      setBookings(
        (bRes.data ?? []).map((row) => ({
          ...row,
          final_price: Number(row.final_price) || 0,
        }))
      );
    }

    const titles: Record<string, string> = {};
    for (const s of (sRes.data ?? []) as ServiceTitle[]) {
      titles[s.id] = s.title;
    }
    setServiceTitles(titles);
    setLoading(false);
  }

  useEffect(() => {
    if (!user) {
      setBookings([]);
      setLoading(false);
      return;
    }
    loadBookings(user);
  }, [user]);

  async function handleCancel(id: string) {
    if (!user) return;
    const { error: updError } = await supabase
      .from("bookings")
      .update({ status: "ANULOWANA" })
      .eq("id", id)
      .eq("client_id", user.id);

    if (updError) {
      setError(`Nie udało się anulować: ${updError.message}`);
    } else {
      setBookings((prev) =>
        prev.map((b) => (b.id === id ? { ...b, status: "ANULOWANA" } : b))
      );
    }
  }

  return (
    <main className="max-w-4xl mx-auto p-4 md:p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Moje rezerwacje</h1>
        <Link href="/" className="text-sm underline text-neutral-700">
          Szukaj usług
        </Link>
      </div>

      {!user ? (
        <div className="bg-white rounded-xl border border-neutral-200 p-6 space-y-3">
          <p className="text-sm text-neutral-600">
            Zaloguj się, aby zobaczyć swoje umówione wizyty i zlecenia.
          </p>
          <Link
            href="/panel"
            className="inline-block px-4 py-2 rounded bg-neutral-900 text-white text-sm font-medium"
          >
            Przejdź do logowania
          </Link>
        </div>
      ) : loading ? (
        <p className="text-sm text-neutral-500">Ładowanie rezerwacji...</p>
      ) : (
        <>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          {bookings.length === 0 ? (
            <div className="bg-white rounded-xl border border-neutral-200 p-6 text-sm text-neutral-500">
              Nie masz jeszcze żadnych rezerwacji.
            </div>
          ) : (
            <ul className="space-y-3">
              {bookings.map((b) => (
                <li
                  key={b.id}
                  className="bg-white rounded-xl border border-neutral-200 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">
                        {serviceTitles[b.service_id] || "Usługa"}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded bg-neutral-100 text-neutral-700">
                        {b.status}
                      </span>
                    </div>
                    <p className="text-neutral-600">
                      {new Date(b.scheduled_at).toLocaleString("pl-PL")} ·{" "}
                      <strong>{b.final_price.toFixed(2)} PLN</strong>
                    </p>
                  </div>

                  {b.status === "OCZEKUJACA" ? (
                    <button
                      type="button"
                      onClick={() => handleCancel(b.id)}
                      className="text-xs text-red-600 hover:underline cursor-pointer self-start sm:self-center"
                    >
                      Anuluj rezerwację
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </main>
  );
}