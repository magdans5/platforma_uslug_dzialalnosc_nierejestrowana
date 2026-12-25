"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Category = {
  id: string;
  name?: string;
  slug?: string;
};

type ServiceItem = {
  id: string;
  provider_id: string;
  category_id: string | null;
  title: string;
  description: string | null;
  price: number;
  duration_min: number;
  is_active: boolean;
  created_at: string | null;
};

function buildTomorrowDatetimeLocal(): string {
  const now = new Date();
  const tomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    now.getHours() + 1,
    0,
    0,
    0
  );
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}T${pad(tomorrow.getHours())}:00`;
}

export default function HomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("ALL");

  const [bookingServiceId, setBookingServiceId] = useState<string | null>(null);
  const [bookingScheduledAt, setBookingScheduledAt] = useState<string>("");
  const [savingBooking, setSavingBooking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setBookingScheduledAt(buildTomorrowDatetimeLocal());
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      const [catRes, srvRes] = await Promise.all([
        supabase.from("categories").select("*"),
        supabase
          .from("services")
          .select(
            "id, provider_id, category_id, title, description, price, duration_min, is_active, created_at"
          )
          .eq("is_active", true)
          .order("created_at", { ascending: false }),
      ]);

      setCategories(catRes.data ?? []);
      setServices(
        (srvRes.data ?? []).map((row) => ({
          ...row,
          price: Number(row.price) || 0,
          duration_min: Number(row.duration_min) || 0,
        }))
      );
      setLoading(false);
    }

    loadData();
  }, []);

  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      map.set(cat.id, cat.name ?? cat.slug ?? cat.id);
    }
    return map;
  }, [categories]);

  const filteredServices = useMemo(() => {
    if (selectedCategoryId === "ALL") return services;
    return services.filter((srv) => srv.category_id === selectedCategoryId);
  }, [services, selectedCategoryId]);

  const activeBookingService = bookingServiceId
    ? services.find((s) => s.id === bookingServiceId)
    : null;

  async function handleCreateBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !activeBookingService || !bookingScheduledAt) return;

    setSavingBooking(true);
    setMessage(null);

    const { error } = await supabase.from("bookings").insert({
      client_id: user.id,
      provider_id: activeBookingService.provider_id,
      service_id: activeBookingService.id,
      scheduled_at: new Date(bookingScheduledAt).toISOString(),
      final_price: activeBookingService.price,
      status: "OCZEKUJACA",
    });

    if (error) {
      setMessage(`Błąd rezerwacji: ${error.message}`);
    } else {
      setBookingServiceId(null);
      setMessage("Rezerwacja wysłana! Możesz ją sprawdzić w zakładce „Moje rezerwacje”.");
    }

    setSavingBooking(false);
  }

  return (
    <main className="max-w-5xl mx-auto p-4 md:p-6 space-y-6">
      <section className="bg-white rounded-xl border border-neutral-200 p-6 md:p-8 space-y-2">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
          Zarezerwuj sprawdzone usługi lokalne
        </h1>
        <p className="text-neutral-600 text-sm md:text-base">
          Wybierz kategorię, sprawdź cenę i czas trwania, a następnie umów dogodny termin online.
        </p>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategoryId("ALL")}
            className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
              selectedCategoryId === "ALL"
                ? "bg-neutral-900 text-white"
                : "bg-white border border-neutral-200 text-neutral-700"
            }`}
          >
            Wszystkie ({services.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategoryId(cat.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
                selectedCategoryId === cat.id
                  ? "bg-neutral-900 text-white"
                  : "bg-white border border-neutral-200 text-neutral-700"
              }`}
            >
              {cat.name ?? cat.slug ?? cat.id}
            </button>
          ))}
        </div>

        {message ? (
          <div className="p-3 rounded-lg bg-neutral-900 text-white text-sm flex items-center justify-between gap-4">
            <span>{message}</span>
            <Link href="/moje-rezerwacje" className="underline text-xs shrink-0">
              Przejdź do rezerwacji
            </Link>
          </div>
        ) : null}

        {activeBookingService ? (
          <form
            onSubmit={handleCreateBooking}
            className="bg-white p-5 rounded-xl border border-neutral-300 space-y-3"
          >
            <p className="text-sm font-semibold">
              Rezerwacja: {activeBookingService.title} —{" "}
              {activeBookingService.price.toFixed(2)} PLN ({activeBookingService.duration_min} min)
            </p>
            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="space-y-1">
                <label className="block text-xs text-neutral-600">Wybierz datę i godzinę</label>
                <input
                  type="datetime-local"
                  required
                  value={bookingScheduledAt}
                  onChange={(e) => setBookingScheduledAt(e.target.value)}
                  className="border border-neutral-300 rounded px-3 py-2 text-sm bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={savingBooking}
                className="px-4 py-2 rounded bg-neutral-900 text-white text-sm font-medium cursor-pointer disabled:opacity-50"
              >
                {savingBooking ? "Wysyłanie..." : "Potwierdź rezerwację"}
              </button>
              <button
                type="button"
                onClick={() => setBookingServiceId(null)}
                className="px-3 py-2 rounded bg-neutral-100 text-neutral-800 text-sm cursor-pointer"
              >
                Anuluj
              </button>
            </div>
          </form>
        ) : null}

        {loading ? (
          <p className="text-sm text-neutral-500">Ładowanie usług...</p>
        ) : filteredServices.length === 0 ? (
          <div className="bg-white rounded-xl border border-neutral-200 p-6 text-sm text-neutral-500">
            Brak aktywnych usług w tej kategorii.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredServices.map((srv) => {
              const catLabel =
                (srv.category_id && categoryNameById.get(srv.category_id)) || "Usługa";

              return (
                <article
                  key={srv.id}
                  className="bg-white rounded-xl border border-neutral-200 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <span className="inline-block text-xs px-2 py-0.5 rounded bg-neutral-100 text-neutral-600">
                      {catLabel}
                    </span>
                    <h2 className="text-base font-semibold">{srv.title}</h2>
                    {srv.description ? (
                      <p className="text-sm text-neutral-600">{srv.description}</p>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between border-t border-neutral-100 pt-3">
                    <div>
                      <p className="text-base font-bold">{srv.price.toFixed(2)} PLN</p>
                      <p className="text-xs text-neutral-500">{srv.duration_min} min</p>
                    </div>
                    {user ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMessage(null);
                          setBookingScheduledAt((prev) => prev || buildTomorrowDatetimeLocal());
                          setBookingServiceId(srv.id);
                        }}
                        className="px-4 py-2 rounded bg-neutral-900 text-white text-sm font-medium cursor-pointer"
                      >
                        Zarezerwuj
                      </button>
                    ) : (
                      <Link
                        href="/panel"
                        className="px-4 py-2 rounded bg-neutral-100 text-neutral-800 text-sm font-medium"
                      >
                        Zaloguj się, aby zarezerwować
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
