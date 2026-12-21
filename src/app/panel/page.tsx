"use client";

import { useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Category = {
  id: string;
  name?: string;
  slug?: string;
};

type RevenueSource = "PLATFORMA" | "POZA_PLATFORMA";

type RevenueEntry = {
  id: string;
  provider_id: string;
  booking_id: string | null;
  amount: number;
  earned_at: string;
  source: RevenueSource | string | null;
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

type BookingItem = {
  id: string;
  client_id: string;
  provider_id: string;
  service_id: string;
  scheduled_at: string;
  final_price: number;
  status: string;
};

const ND_MONTHLY_LIMIT_PLN = 2700; // orientacyjny próg podglądowy — dostosuj do aktualnych przepisów

function getTodayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function getCurrentYearMonth() {
  return new Date().toISOString().slice(0, 7);
}

export default function ProviderPanelPage() {
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);

  // Licznik ND
  const [entries, setEntries] = useState<RevenueEntry[]>([]);
  const [entriesError, setEntriesError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [earnedAt, setEarnedAt] = useState(getTodayIsoDate());
  const [source, setSource] = useState<RevenueSource>("POZA_PLATFORMA");
  const [savingEntry, setSavingEntry] = useState(false);

  // Moje usługi
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [servicesError, setServicesError] = useState<string | null>(null);
  const [serviceCategoryId, setServiceCategoryId] = useState("");
  const [serviceTitle, setServiceTitle] = useState("");
  const [servicePrice, setServicePrice] = useState("");
  const [serviceDuration, setServiceDuration] = useState("60");
  const [serviceDescription, setServiceDescription] = useState("");
  const [savingService, setSavingService] = useState(false);

  // Przychodzące rezerwacje
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [bookingsError, setBookingsError] = useState<string | null>(null);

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
    supabase
      .from("categories")
      .select("*")
      .then(({ data }) => {
        const list = data ?? [];
        setCategories(list);
        if (list.length > 0) setServiceCategoryId(list[0].id);
      });
  }, []);

  async function loadProviderData(currentUser: User) {
    const [eRes, sRes, bRes] = await Promise.all([
      supabase
        .from("revenue_entries")
        .select("id, provider_id, booking_id, amount, earned_at, source")
        .eq("provider_id", currentUser.id)
        .order("earned_at", { ascending: false }),
      supabase
        .from("services")
        .select("id, provider_id, category_id, title, description, price, duration_min, is_active")
        .eq("provider_id", currentUser.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("bookings")
        .select("id, client_id, provider_id, service_id, scheduled_at, final_price, status")
        .eq("provider_id", currentUser.id)
        .order("scheduled_at", { ascending: false }),
    ]);

    setEntries(
      (eRes.data ?? []).map((row) => ({ ...row, amount: Number(row.amount) || 0 }))
    );
    setServices(
      (sRes.data ?? []).map((row) => ({
        ...row,
        price: Number(row.price) || 0,
        duration_min: Number(row.duration_min) || 0,
      }))
    );
    setBookings(
      (bRes.data ?? []).map((row) => ({ ...row, final_price: Number(row.final_price) || 0 }))
    );
  }

  useEffect(() => {
    if (!user) return;
    loadProviderData(user);
  }, [user]);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthMessage(null);

    if (authMode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      setAuthMessage(error ? error.message : "Zalogowano.");
    } else {
      const { error } = await supabase.auth.signUp({ email, password });
      setAuthMessage(
        error ? error.message : "Konto utworzone. Sprawdź skrzynkę e-mail."
      );
    }
  }

  async function handleAddEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;

    const numericAmount = Number(amount.replace(",", "."));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setEntriesError("Podaj kwotę większą od 0.");
      return;
    }

    setSavingEntry(true);
    setEntriesError(null);

    const { error } = await supabase.from("revenue_entries").insert({
      provider_id: user.id,
      booking_id: null,
      amount: numericAmount,
      earned_at: earnedAt,
      source,
    });

    if (error) {
      setEntriesError(`Błąd zapisu: ${error.message}`);
    } else {
      setAmount("");
      await loadProviderData(user);
    }

    setSavingEntry(false);
  }

  async function handleDeleteEntry(id: string) {
    if (!user) return;
    await supabase.from("revenue_entries").delete().eq("id", id).eq("provider_id", user.id);
    setEntries((prev) => prev.filter((item) => item.id !== id));
  }

  async function handleAddService(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;

    const numericPrice = Number(servicePrice.replace(",", "."));
    const numericDuration = Number(serviceDuration);
    const chosenCategory = serviceCategoryId || categories[0]?.id;

    if (!serviceTitle.trim() || !chosenCategory || numericPrice <= 0 || numericDuration <= 0) {
      setServicesError("Uzupełnij poprawnie nazwę, kategorię, cenę i czas trwania.");
      return;
    }

    setSavingService(true);
    setServicesError(null);

    const { error } = await supabase.from("services").insert({
      provider_id: user.id,
      category_id: chosenCategory,
      title: serviceTitle.trim(),
      description: serviceDescription.trim() || null,
      price: numericPrice,
      duration_min: numericDuration,
      is_active: true,
    });

    if (error) {
      setServicesError(`Błąd zapisu usługi: ${error.message}`);
    } else {
      setServiceTitle("");
      setServicePrice("");
      setServiceDuration("60");
      setServiceDescription("");
      await loadProviderData(user);
    }

    setSavingService(false);
  }

  async function handleDeleteService(id: string) {
    if (!user) return;
    await supabase.from("services").delete().eq("id", id).eq("provider_id", user.id);
    setServices((prev) => prev.filter((s) => s.id !== id));
  }

  async function handleUpdateStatus(bookingId: string, nextStatus: string) {
    if (!user) return;
    setBookingsError(null);

    const { error } = await supabase
      .from("bookings")
      .update({ status: nextStatus })
      .eq("id", bookingId);

    if (error) {
      setBookingsError(`Nie udało się zmienić statusu: ${error.message}`);
    } else {
      await loadProviderData(user);
    }
  }

  async function handleBookToNd(booking: BookingItem) {
    if (!user) return;
    const { error } = await supabase.from("revenue_entries").insert({
      provider_id: user.id,
      booking_id: booking.id,
      amount: booking.final_price,
      earned_at: booking.scheduled_at?.slice(0, 10) || getTodayIsoDate(),
      source: "PLATFORMA",
    });

    if (error) {
      setEntriesError(`Błąd księgowania do ND: ${error.message}`);
    } else {
      await loadProviderData(user);
    }
  }

  const serviceTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of services) map.set(s.id, s.title);
    return map;
  }, [services]);

  const bookedBookingIds = useMemo(
    () => new Set(entries.map((e) => e.booking_id).filter(Boolean) as string[]),
    [entries]
  );

  const currentMonth = getCurrentYearMonth();
  const monthlyRevenue = useMemo(
    () =>
      entries
        .filter((item) => item.earned_at?.startsWith(currentMonth))
        .reduce((sum, item) => sum + item.amount, 0),
    [entries, currentMonth]
  );
  const remainingLimit = Math.max(0, ND_MONTHLY_LIMIT_PLN - monthlyRevenue);
  const progressPercent = Math.min(
    100,
    Math.round((monthlyRevenue / ND_MONTHLY_LIMIT_PLN) * 100)
  );

  if (!user) {
    return (
      <main className="max-w-md mx-auto p-6">
        <section className="bg-white p-6 rounded-xl border border-neutral-200 space-y-4">
          <h1 className="text-xl font-bold">Zaloguj się</h1>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setAuthMode("login")}
              className={`px-3 py-1.5 rounded text-sm cursor-pointer ${
                authMode === "login" ? "bg-neutral-900 text-white" : "bg-neutral-100"
              }`}
            >
              Logowanie
            </button>
            <button
              type="button"
              onClick={() => setAuthMode("signup")}
              className={`px-3 py-1.5 rounded text-sm cursor-pointer ${
                authMode === "signup" ? "bg-neutral-900 text-white" : "bg-neutral-100"
              }`}
            >
              Rejestracja
            </button>
          </div>
          <form onSubmit={handleAuthSubmit} className="space-y-3">
            <input
              type="email"
              required
              placeholder="E-mail"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border border-neutral-300 rounded px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Hasło (min. 6 znaków)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-neutral-300 rounded px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full bg-neutral-900 text-white rounded py-2 text-sm font-medium cursor-pointer"
            >
              {authMode === "login" ? "Zaloguj się" : "Załóż konto"}
            </button>
          </form>
          {authMessage ? <p className="text-sm text-neutral-700">{authMessage}</p> : null}
        </section>
      </main>
    );
  }

  return (
    <main className="max-w-5xl mx-auto p-4 md:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <h1 className="text-2xl font-bold">Panel wykonawczyni</h1>
        <span className="text-xs px-2.5 py-1 rounded-full bg-neutral-200 text-neutral-800 w-fit">
          Plan: Okres próbny (docelowo abonament miesięczny)
        </span>
      </div>

      {/* 1. Licznik ND */}
      <section className="bg-white p-6 rounded-xl border border-neutral-200 space-y-5">
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">
            Licznik działalności nierejestrowanej ({currentMonth})
          </h2>
          <div className="w-full bg-neutral-200 h-3 rounded-full overflow-hidden">
            <div
              className="bg-neutral-900 h-full transition-all"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <p className="text-sm text-neutral-700">
            Przychód: <strong>{monthlyRevenue.toFixed(2)} PLN</strong> | Wykorzystano:{" "}
            <strong>{progressPercent}%</strong> | Pozostało:{" "}
            <strong>{remainingLimit.toFixed(2)} PLN</strong>
          </p>
        </div>

        <form onSubmit={handleAddEntry} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            placeholder="Kwota (PLN)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="border border-neutral-300 rounded px-3 py-2 text-sm"
          />
          <input
            type="date"
            required
            value={earnedAt}
            onChange={(e) => setEarnedAt(e.target.value)}
            className="border border-neutral-300 rounded px-3 py-2 text-sm"
          />
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as RevenueSource)}
            className="border border-neutral-300 rounded px-3 py-2 text-sm bg-white"
          >
            <option value="POZA_PLATFORMA">Poza platformą</option>
            <option value="PLATFORMA">Z platformy</option>
          </select>
          <button
            type="submit"
            disabled={savingEntry}
            className="bg-neutral-900 text-white rounded px-4 py-2 text-sm font-medium cursor-pointer disabled:opacity-50"
          >
            {savingEntry ? "Zapisywanie..." : "Dodaj przychód"}
          </button>
        </form>

        {entriesError ? <p className="text-sm text-red-600">{entriesError}</p> : null}

        <ul className="divide-y divide-neutral-200 border border-neutral-200 rounded-lg">
          {entries.length === 0 ? (
            <li className="px-4 py-3 text-sm text-neutral-500">Brak wpisów w bazie.</li>
          ) : (
            entries.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm"
              >
                <div>
                  <span className="font-medium">{entry.amount.toFixed(2)} PLN</span>{" "}
                  <span className="text-neutral-600">
                    — {entry.source === "PLATFORMA" ? "Z platformy" : "Poza platformą"} (
                    {entry.earned_at})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteEntry(entry.id)}
                  className="text-xs text-red-600 hover:underline cursor-pointer"
                >
                  Usuń
                </button>
              </li>
            ))
          )}
        </ul>
      </section>

      {/* 2. Przychodzące rezerwacje */}
      <section className="bg-white p-6 rounded-xl border border-neutral-200 space-y-4">
        <h2 className="text-lg font-semibold">Przychodzące rezerwacje ({bookings.length})</h2>
        {bookingsError ? <p className="text-sm text-red-600">{bookingsError}</p> : null}
        {bookings.length === 0 ? (
          <p className="text-sm text-neutral-500">Brak rezerwacji od klientek.</p>
        ) : (
          <ul className="divide-y divide-neutral-200 border border-neutral-200 rounded-lg">
            {bookings.map((b) => {
              const alreadyBooked = bookedBookingIds.has(b.id);
              return (
                <li
                  key={b.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div>
                    <span className="font-medium">
                      {serviceTitleById.get(b.service_id) || "Usługa"}
                    </span>{" "}
                    — <strong>{b.final_price.toFixed(2)} PLN</strong>
                    <p className="text-xs text-neutral-600">
                      {new Date(b.scheduled_at).toLocaleString("pl-PL")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={b.status}
                      onChange={(e) => handleUpdateStatus(b.id, e.target.value)}
                      className="border border-neutral-300 rounded px-2 py-1 text-xs bg-white"
                    >
                      <option value="OCZEKUJACA">OCZEKUJACA</option>
                      <option value="POTWIERDZONA">POTWIERDZONA</option>
                      <option value="ZREALIZOWANA">ZREALIZOWANA</option>
                      <option value="ANULOWANA">ANULOWANA</option>
                    </select>
                    <button
                      type="button"
                      disabled={alreadyBooked}
                      onClick={() => handleBookToNd(b)}
                      className="px-2.5 py-1 rounded bg-neutral-900 text-white text-xs cursor-pointer disabled:opacity-40"
                    >
                      {alreadyBooked ? "W liczniku ND" : "Księguj do ND"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 3. Moje usługi */}
      <section className="bg-white p-6 rounded-xl border border-neutral-200 space-y-4">
        <h2 className="text-lg font-semibold">Moje usługi ({services.length})</h2>
        <form onSubmit={handleAddService} className="grid grid-cols-1 md:grid-cols-6 gap-3">
          <select
            value={serviceCategoryId}
            onChange={(e) => setServiceCategoryId(e.target.value)}
            className="border border-neutral-300 rounded px-3 py-2 text-sm bg-white md:col-span-2"
          >
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name ?? cat.slug ?? cat.id}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Nazwa usługi"
            value={serviceTitle}
            onChange={(e) => setServiceTitle(e.target.value)}
            className="border border-neutral-300 rounded px-3 py-2 text-sm md:col-span-4"
          />
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            placeholder="Cena (PLN)"
            value={servicePrice}
            onChange={(e) => setServicePrice(e.target.value)}
            className="border border-neutral-300 rounded px-3 py-2 text-sm md:col-span-2"
          />
          <input
            type="number"
            step="1"
            min="1"
            required
            placeholder="Czas (min)"
            value={serviceDuration}
            onChange={(e) => setServiceDuration(e.target.value)}
            className="border border-neutral-300 rounded px-3 py-2 text-sm md:col-span-2"
          />
          <button
            type="submit"
            disabled={savingService}
            className="bg-neutral-900 text-white rounded px-4 py-2 text-sm font-medium cursor-pointer disabled:opacity-50 md:col-span-2"
          >
            {savingService ? "Zapisywanie..." : "Dodaj usługę"}
          </button>
          <textarea
            rows={2}
            placeholder="Opis usługi (opcjonalnie)"
            value={serviceDescription}
            onChange={(e) => setServiceDescription(e.target.value)}
            className="border border-neutral-300 rounded px-3 py-2 text-sm md:col-span-6"
          />
        </form>

        {servicesError ? <p className="text-sm text-red-600">{servicesError}</p> : null}

        <ul className="divide-y divide-neutral-200 border border-neutral-200 rounded-lg">
          {services.length === 0 ? (
            <li className="px-4 py-3 text-sm text-neutral-500">Nie dodałaś jeszcze usług.</li>
          ) : (
            services.map((srv) => (
              <li
                key={srv.id}
                className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
              >
                <div>
                  <span className="font-medium">{srv.title}</span> — {srv.price.toFixed(2)} PLN ·{" "}
                  {srv.duration_min} min
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteService(srv.id)}
                  className="text-xs text-red-600 hover:underline cursor-pointer"
                >
                  Usuń
                </button>
              </li>
            ))
          )}
        </ul>
      </section>
    </main>
  );
}