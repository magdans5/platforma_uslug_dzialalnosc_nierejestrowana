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
  created_at: string | null;
};

const ND_MONTHLY_LIMIT_PLN = 2700; // orientacyjny próg podglądowy — dostosuj do aktualnych przepisów

function getTodayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function getCurrentYearMonth() {
  return new Date().toISOString().slice(0, 7);
}

export default function HomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [dbStatus, setDbStatus] = useState<string>("Sprawdzanie połączenia...");

  // Licznik ND
  const [entries, setEntries] = useState<RevenueEntry[]>([]);
  const [entriesLoading, setEntriesLoading] = useState(false);
  const [entriesError, setEntriesError] = useState<string | null>(null);

  const [amount, setAmount] = useState("");
  const [earnedAt, setEarnedAt] = useState(getTodayIsoDate());
  const [source, setSource] = useState<RevenueSource>("POZA_PLATFORMA");
  const [savingEntry, setSavingEntry] = useState(false);

  // Oferty usług (services)
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [servicesLoading, setServicesLoading] = useState(false);
  const [servicesError, setServicesError] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("ALL");

  const [serviceCategoryId, setServiceCategoryId] = useState<string>("");
  const [serviceTitle, setServiceTitle] = useState("");
  const [servicePrice, setServicePrice] = useState("");
  const [serviceDuration, setServiceDuration] = useState("60");
  const [serviceDescription, setServiceDescription] = useState("");
  const [savingService, setSavingService] = useState(false);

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
    async function loadCategories() {
      const { data, error } = await supabase.from("categories").select("*");
      if (error) {
        setDbStatus(`Błąd bazy: ${error.message}`);
      } else {
        const list = data ?? [];
        setCategories(list);
        setDbStatus(`Połączono z Supabase (kategorii: ${list.length})`);
        if (list.length > 0) {
          setServiceCategoryId((prev) => prev || list[0].id);
        }
      }
    }

    loadCategories();
  }, []);

  async function loadServices() {
    setServicesLoading(true);
    setServicesError(null);

    const { data, error } = await supabase
      .from("services")
      .select("id, provider_id, category_id, title, description, price, duration_min, is_active, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      setServicesError(`Nie udało się pobrać usług: ${error.message}`);
      setServices([]);
    } else {
      setServices(
        (data ?? []).map((row) => ({
          ...row,
          price: Number(row.price) || 0,
          duration_min: Number(row.duration_min) || 0,
        }))
      );
    }

    setServicesLoading(false);
  }

  useEffect(() => {
    loadServices();
  }, []);

  async function loadEntries(currentUser: User) {
    setEntriesLoading(true);
    setEntriesError(null);

    const { data, error } = await supabase
      .from("revenue_entries")
      .select("id, provider_id, booking_id, amount, earned_at, source")
      .eq("provider_id", currentUser.id)
      .order("earned_at", { ascending: false });

    if (error) {
      setEntriesError(`Nie udało się pobrać wpisów: ${error.message}`);
      setEntries([]);
    } else {
      setEntries(
        (data ?? []).map((row) => ({
          ...row,
          amount: Number(row.amount) || 0,
        }))
      );
    }

    setEntriesLoading(false);
  }

  useEffect(() => {
    if (!user) {
      setEntries([]);
      return;
    }
    loadEntries(user);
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
        error
          ? error.message
          : "Konto utworzone. Sprawdź skrzynkę e-mail, jeśli wymagane jest potwierdzenie."
      );
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setAuthMessage("Wylogowano.");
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
      source: source,
    });

    if (error) {
      setEntriesError(`Błąd zapisu: ${error.message}`);
    } else {
      setAmount("");
      await loadEntries(user);
    }

    setSavingEntry(false);
  }

  async function handleDeleteEntry(id: string) {
    if (!user) return;
    setEntriesError(null);

    const { error } = await supabase
      .from("revenue_entries")
      .delete()
      .eq("id", id)
      .eq("provider_id", user.id);

    if (error) {
      setEntriesError(`Nie udało się usunąć wpisu: ${error.message}`);
    } else {
      setEntries((prev) => prev.filter((item) => item.id !== id));
    }
  }

  async function handleAddService(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;

    const trimmedTitle = serviceTitle.trim();
    if (!trimmedTitle) {
      setServicesError("Podaj tytuł usługi.");
      return;
    }

    const numericPrice = Number(servicePrice.replace(",", "."));
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setServicesError("Podaj cenę większą od 0.");
      return;
    }

    const numericDuration = Number(serviceDuration);
    if (!Number.isInteger(numericDuration) || numericDuration <= 0) {
      setServicesError("Podaj czas trwania w minutach (liczba całkowita > 0).");
      return;
    }

    const chosenCategory = serviceCategoryId || categories[0]?.id || null;
    if (!chosenCategory) {
      setServicesError("Brak kategorii w bazie.");
      return;
    }

    setSavingService(true);
    setServicesError(null);

    const { error } = await supabase.from("services").insert({
      provider_id: user.id,
      category_id: chosenCategory,
      title: trimmedTitle,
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
      await loadServices();
    }

    setSavingService(false);
  }

  async function handleDeleteService(id: string) {
    if (!user) return;
    setServicesError(null);

    const { error } = await supabase
      .from("services")
      .delete()
      .eq("id", id)
      .eq("provider_id", user.id);

    if (error) {
      setServicesError(`Nie udało się usunąć usługi: ${error.message}`);
    } else {
      setServices((prev) => prev.filter((item) => item.id !== id));
    }
  }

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

  const currentMonth = getCurrentYearMonth();

  const monthlyRevenue = useMemo(() => {
    return entries
      .filter((item) => item.earned_at?.startsWith(currentMonth))
      .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  }, [entries, currentMonth]);

  const remainingLimit = Math.max(0, ND_MONTHLY_LIMIT_PLN - monthlyRevenue);
  const progressPercent = Math.min(100, Math.round((monthlyRevenue / ND_MONTHLY_LIMIT_PLN) * 100));

  return (
    <main className="min-h-screen bg-neutral-50 text-neutral-900 p-6 md:p-10">
      <div className="max-w-4xl mx-auto space-y-8">
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-neutral-200 pb-6">
          <div>
            <h1 className="text-2xl font-bold">Platforma Usług ND</h1>
            <p className="text-sm text-neutral-600">{dbStatus}</p>
          </div>
          {user ? (
            <div className="flex items-center gap-3">
              <span className="text-sm text-neutral-700">{user.email}</span>
              <button
                onClick={handleLogout}
                className="px-3 py-1.5 rounded bg-neutral-900 text-white text-sm cursor-pointer"
              >
                Wyloguj
              </button>
            </div>
          ) : null}
        </header>

        {!user ? (
          <section className="bg-white p-6 rounded-xl border border-neutral-200 max-w-md space-y-4">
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
        ) : (
          <>
            <section className="bg-white p-6 rounded-xl border border-neutral-200 space-y-6">
              <div className="space-y-3">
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
                  Przychód w tym miesiącu: <strong>{monthlyRevenue.toFixed(2)} PLN</strong> |
                  Wykorzystano: <strong>{progressPercent}%</strong> | Pozostało do progu:{" "}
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

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-neutral-700">Twoje zapisane wpisy</h3>
                {entriesLoading ? (
                  <p className="text-sm text-neutral-500">Ładowanie wpisów...</p>
                ) : entries.length === 0 ? (
                  <p className="text-sm text-neutral-500">Brak wpisów w bazie.</p>
                ) : (
                  <ul className="divide-y divide-neutral-200 border border-neutral-200 rounded-lg">
                    {entries.map((entry) => {
                      const sourceLabel =
                        entry.source === "PLATFORMA"
                          ? "Rezerwacja z platformy"
                          : entry.source === "POZA_PLATFORMA"
                            ? "Poza platformą"
                            : entry.source || "Brak źródła";

                      return (
                        <li
                          key={entry.id}
                          className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm"
                        >
                          <div>
                            <span className="font-medium">
                              {Number(entry.amount).toFixed(2)} PLN
                            </span>{" "}
                            <span className="text-neutral-600">
                              — {sourceLabel} ({entry.earned_at})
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
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>

            <section className="bg-white p-6 rounded-xl border border-neutral-200 space-y-5">
              <div>
                <h2 className="text-lg font-semibold">Dodaj ofertę usługi</h2>
                <p className="text-sm text-neutral-600">
                  Zapisze się w tabeli <code>services</code> i pojawi w katalogu poniżej.
                </p>
              </div>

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
                  placeholder="Nazwa usługi (np. Sprzątanie 2 pokoje)"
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
                  placeholder="Krótki opis usługi (opcjonalnie)"
                  value={serviceDescription}
                  onChange={(e) => setServiceDescription(e.target.value)}
                  className="border border-neutral-300 rounded px-3 py-2 text-sm md:col-span-6"
                />
              </form>

              {servicesError ? <p className="text-sm text-red-600">{servicesError}</p> : null}
            </section>
          </>
        )}

        <section className="bg-white p-6 rounded-xl border border-neutral-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="text-lg font-semibold">Katalog usług</h2>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategoryId("ALL")}
                className={`px-2.5 py-1 rounded text-xs cursor-pointer ${
                  selectedCategoryId === "ALL"
                    ? "bg-neutral-900 text-white"
                    : "bg-neutral-100 text-neutral-700"
                }`}
              >
                Wszystkie ({services.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`px-2.5 py-1 rounded text-xs cursor-pointer ${
                    selectedCategoryId === cat.id
                      ? "bg-neutral-900 text-white"
                      : "bg-neutral-100 text-neutral-700"
                  }`}
                >
                  {cat.name ?? cat.slug ?? cat.id}
                </button>
              ))}
            </div>
          </div>

          {servicesLoading ? (
            <p className="text-sm text-neutral-500">Ładowanie usług...</p>
          ) : filteredServices.length === 0 ? (
            <p className="text-sm text-neutral-500">Brak usług w wybranej kategorii.</p>
          ) : (
            <ul className="divide-y divide-neutral-200 border border-neutral-200 rounded-lg">
              {filteredServices.map((srv) => {
                const isOwner = user?.id === srv.provider_id;
                const catLabel =
                  (srv.category_id && categoryNameById.get(srv.category_id)) || "Bez kategorii";

                return (
                  <li
                    key={srv.id}
                    className="flex items-start justify-between gap-4 px-4 py-3 text-sm"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{srv.title}</span>
                        <span className="text-xs px-2 py-0.5 rounded bg-neutral-100 text-neutral-600">
                          {catLabel}
                        </span>
                        <span className="text-xs font-medium text-neutral-800">
                          {Number(srv.price).toFixed(2)} PLN · {srv.duration_min} min
                        </span>
                      </div>
                      {srv.description ? (
                        <p className="text-neutral-600">{srv.description}</p>
                      ) : null}
                    </div>
                    {isOwner ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteService(srv.id)}
                        className="text-xs text-red-600 hover:underline cursor-pointer shrink-0"
                      >
                        Usuń
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}