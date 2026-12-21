"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Category = {
  id: string;
  name?: string;
  slug?: string;
};

const ND_MONTHLY_LIMIT_PLN = 2700; // orientacyjny próg do podglądu — dostosuj do aktualnych przepisów

export default function HomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [dbStatus, setDbStatus] = useState<string>("Sprawdzanie połączenia...");
  const [monthlyRevenue, setMonthlyRevenue] = useState<number>(0);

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
      const { data, error } = await supabase.from("categories").select("*");
      if (error) {
        setDbStatus(`Błąd bazy: ${error.message}`);
      } else {
        setCategories(data ?? []);
        setDbStatus(`Połączono z Supabase (kategorii: ${data?.length ?? 0})`);
      }
    }

    loadData();
  }, []);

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
          <section className="bg-white p-6 rounded-xl border border-neutral-200 space-y-4">
            <h2 className="text-lg font-semibold">Licznik działalności nierejestrowanej (podgląd)</h2>
            <label className="block text-sm text-neutral-700">
              Przychód w tym miesiącu (PLN):
              <input
                type="number"
                min={0}
                value={monthlyRevenue}
                onChange={(e) => setMonthlyRevenue(Number(e.target.value) || 0)}
                className="mt-1 block w-48 border border-neutral-300 rounded px-3 py-1.5"
              />
            </label>
            <div className="w-full bg-neutral-200 h-3 rounded-full overflow-hidden">
              <div
                className="bg-neutral-900 h-full transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="text-sm text-neutral-700">
              Wykorzystano: <strong>{progressPercent}%</strong> | Pozostało do progu:{" "}
              <strong>{remainingLimit} PLN</strong>
            </p>
          </section>
        )}

        <section className="bg-white p-6 rounded-xl border border-neutral-200 space-y-3">
          <h2 className="text-lg font-semibold">Kategorie z bazy</h2>
          {categories.length === 0 ? (
            <p className="text-sm text-neutral-500">Brak rekordów w tabeli categories (lub pusta odpowiedź).</p>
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