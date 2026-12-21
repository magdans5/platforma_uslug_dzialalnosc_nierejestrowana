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

  const [entries, setEntries] = useState<RevenueEntry[]>([]);
  const [entriesLoading, setEntriesLoading] = useState(false);
  const [entriesError, setEntriesError] = useState<string | null>(null);

  const [amount, setAmount] = useState("");
  const [earnedAt, setEarnedAt] = useState(getTodayIsoDate());
  const [source, setSource] = useState<RevenueSource>("POZA_PLATFORMA");
  const [saving, setSaving] = useState(false);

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
        setCategories(data ?? []);
        setDbStatus(`Połączono z Supabase (kategorii: ${data?.length ?? 0})`);
      }
    }

    loadCategories();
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

    setSaving(true);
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

    setSaving(false);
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
                disabled={saving}
                className="bg-neutral-900 text-white rounded px-4 py-2 text-sm font-medium cursor-pointer disabled:opacity-50"
              >
                {saving ? "Zapisywanie..." : "Dodaj przychód"}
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
                          <span className="font-medium">{Number(entry.amount).toFixed(2)} PLN</span>{" "}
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
        )}

        <section className="bg-white p-6 rounded-xl border border-neutral-200 space-y-3">
          <h2 className="text-lg font-semibold">Kategorie z bazy</h2>
          {categories.length === 0 ? (
            <p className="text-sm text-neutral-500">
              Brak rekordów w tabeli categories (lub pusta odpowiedź).
            </p>
          ) : (
            <ul className="list-disc pl-5 text-sm space-y-1">
              {categories.map((cat) => (
                <li key={cat.id}>{cat.name ?? cat.slug ?? cat.id}</li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}