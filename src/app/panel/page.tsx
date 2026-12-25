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
};

function formatTomorrowLocalInput(baseMs: number) {
  const d = new Date(baseMs + 24 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
}

export default function HomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Stan modalu / formularza rezerwacji
  const [bookingService, setBookingService] = useState<ServiceItem | null>(null);
  const [scheduledAt, setScheduledAt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [bookingMessage, setBookingMessage] = useState<string | null>(null);

  useEffect(() => {
    setScheduledAt(formatTomorrowLocalInput(new Date().getTime()));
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
    async function loadCatalog() {
      setLoading(true);
      setError(null);

      const [catRes, srvRes] = await Promise.all([
        supabase.from("categories").select("*"),
        supabase
          .from("services")
          .select("id, provider_id, category_id, title, description, price, duration_min, is_active")
          .eq("is_active", true)
          .order("created_at", { ascending: false }),
      ]);

      if (catRes.error) {
        setError(`Błąd ładowania kategorii: ${catRes.error.message}`);
      } else {
        setCategories(catRes.data ?? []);
      }

      if (srvRes.error) {
        setError(`Błąd ładowania usług: ${srvRes.error.message}`);
      } else {
        setServices(
          (srvRes.data ?? []).map((row) => ({
            ...row,
            price: Number(row.price) || 0,
            duration_min: Number(row.duration_min) || 0,
          }))
        );
      }

      setLoading(false);
    }

    loadCatalog();
  }, []);

  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.id, c.name ?? c.slug ?? c.id);
    }
    return map;
  }, [categories]);

  const filteredServices = useMemo(() => {
    if (selectedCategoryId === "ALL") return services;
    return services.filter((s) => s.category_id === selectedCategoryId);
  }, [services, selectedCategoryId]);

  function openBooking(service: ServiceItem) {
    setBookingService(service);
    setBookingMessage(null);
    setScheduledAt(formatTomorrowLocalInput(new Date().getTime()));
  }

  async function handleConfirmBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!bookingService) return;

    if (!user) {
      setBookingMessage("Zaloguj się najpierw, aby zarezerwować usługę.");
      return;
    }

    if (!scheduledAt) {
      setBookingMessage("Wybierz datę i godzinę wizyty.");
      return;
    }

    setSubmitting(true);
    setBookingMessage(null);

    const { error: insertError } = await supabase.from("bookings").insert({
      client_id: user.id,
      provider_id: bookingService.provider_id,
      service_id: bookingService.id,
      scheduled_at: new Date(scheduledAt).toISOString(),
      final_price: bookingService.price,
      status: "OCZEKUJACA",
    });

    if (insertError) {
      setBookingMessage(`Nie udało się utworzyć rezerwacji: ${insertError.message}`);
    } else {
      setBookingMessage("Rezerwacja została wysłana! Znajdziesz ją w zakładce Moje rezerwacje.");
      setBookingService(null);
    }

    setSubmitting(false);
  }

  return (
    <main className="max-w-5xl mx-auto p-4 md:p-6 space-y-6">
      <section className="space-y-2">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
          Znajdź sprawdzoną usługę lokalnie
        </h1>
        <p className="text-sm text-neutral-600">
          Rezerwuj wizyty u kobiet świadczących usługi w ramach działalności nierejestrowanej.
        </p>
      </section>

      {/* Filtry kategorii */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSelectedCategoryId("ALL")}
          className={`px-3 py-1.5 rounded-full text-sm font-medium cursor-pointer transition ${
            selectedCategoryId === "ALL"
              ? "bg-neutral-900 text-white"
              : "bg-white border border-neutral-300 text-neutral-700 hover:bg-neutral-100"
          }`}
        >
          Wszystkie ({services.length})
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategoryId(cat.id)}
            className={`px-3 py-1.5 rounded-full text-sm font-medium cursor-pointer transition ${
              selectedCategoryId === cat.id
                ? "bg-neutral-900 text-white"
                : "bg-white border border-neutral-300 text-neutral-700 hover:bg-neutral-100"
            }`}
          >
            {cat.name ?? cat.slug ?? cat.id}
          </button>
        ))}
      </div>

      {bookingMessage && !bookingService ? (
        <div className="p-4 rounded-xl bg-green-50 border border-green-200 text-sm text-green-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span>{bookingMessage}</span>
          <Link href="/moje-rezerwacje" className="font-semibold underline">
            Przejdź do Moje rezerwacje →
          </Link>
        </div>
      ) : null}

      {error ? (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded-lg">
          {error}
        </p>
      ) : null}

      {/* Lista usług */}
      {loading ? (
        <p className="text-sm text-neutral-500">Ładowanie katalogu usług...</p>
      ) : filteredServices.length === 0 ? (
        <div className="bg-white p-6 rounded-xl border border-neutral-200 text-sm text-neutral-600">
          Brak dostępnych usług w tej kategorii.
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredServices.map((srv) => (
            <article
              key={srv.id}
              className="bg-white p-5 rounded-xl border border-neutral-200 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-semibold text-base text-neutral-900">{srv.title}</h2>
                  <span className="font-bold text-neutral-900 whitespace-nowrap">
                    {srv.price.toFixed(2)} PLN
                  </span>
                </div>
                <p className="text-xs text-neutral-500">
                  {srv.category_id ? categoryNameById.get(srv.category_id) ?? "Usługa" : "Usługa"} ·{" "}
                  {srv.duration_min} min
                </p>
                {srv.description ? (
                  <p className="text-sm text-neutral-600 pt-1">{srv.description}</p>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => openBooking(srv)}
                className="w-full py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-sm font-medium cursor-pointer transition"
              >
                Zarezerwuj
              </button>
            </article>
          ))}
        </section>
      )}

      {/* Okno rezerwacji */}
      {bookingService ? (
        <div className="fixed inset-0 z-30 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-xl border border-neutral-200 p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold">Rezerwacja usługi</h2>
                <p className="text-sm text-neutral-600">{bookingService.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setBookingService(null)}
                className="text-sm text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                Zamknij
              </button>
            </div>

            <div className="text-sm text-neutral-700 bg-neutral-50 p-3 rounded-lg">
              Cena: <strong>{bookingService.price.toFixed(2)} PLN</strong> · Czas:{" "}
              <strong>{bookingService.duration_min} min</strong>
            </div>

            {!user ? (
              <div className="space-y-3">
                <p className="text-sm text-neutral-700">
                  Aby dokończyć rezerwację, musisz być zalogowana.
                </p>
                <Link
                  href="/panel"
                  className="block text-center w-full py-2 rounded-lg bg-neutral-900 text-white text-sm font-medium"
                >
                  Zaloguj się / Załóż konto
                </Link>
              </div>
            ) : (
              <form onSubmit={handleConfirmBooking} className="space-y-4">
                <div className="space-y-1">
                  <label htmlFor="scheduled_at" className="block text-xs font-medium text-neutral-700">
                    Wybierz termin wizyty
                  </label>
                  <input
                    id="scheduled_at"
                    type="datetime-local"
                    required
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                {bookingMessage ? <p className="text-sm text-red-600">{bookingMessage}</p> : null}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setBookingService(null)}
                    className="flex-1 py-2 rounded-lg bg-neutral-100 text-neutral-800 text-sm font-medium cursor-pointer"
                  >
                    Anuluj
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2 rounded-lg bg-neutral-900 text-white text-sm font-medium cursor-pointer disabled:opacity-50"
                  >
                    {submitting ? "Wysyłanie..." : "Potwierdź rezerwację"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </main>
  );
}