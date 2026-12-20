"use client";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { createClient } from "@/lib/supabase/client";
import { localDay, type Item } from "@/lib/life";
export type Save = (changes: Item[], after?: () => void) => Promise<boolean>;
type State = {
  notice: string;
  rows: Item[];
  today: string;
  save: Save;
  edit: (r: Item | null) => void;
  open: (id: string) => void;
  go: (p: string) => void;
};
const Context = createContext<State | null>(null);
export function useLife() {
  return useContext(Context)!;
}
export function Provider({
  children,
  user,
  navigation,
}: {
  children: ReactNode;
  user: string;
  navigation: Pick<State, "edit" | "open" | "go">;
}) {
  const [rows, set] = useState<Item[] | null>(null),
    [today, day] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [retry, again] = useState(0);
  const lock = useRef(false),
    attempt = useRef({ key: "", op: "" });
  useEffect(() => {
    let active = true;
    const tick = () => day(localDay());
    tick();
    const timer = setInterval(tick, 30000);
    const db = createClient();
    const { data } = db.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_OUT" || (s && s.user.id !== user))
        window.location.replace("/auth/login");
    });
    async function load() {
      let from = 0;
      const result: Item[] = [];
      while (active) {
        const page = await db
          .from("life_records")
          .select("*")
          .eq("owner_id", user)
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, from + 499);
        if (page.error) {
          fail(
            "Could not load your workspace. Check the connection and database setup.",
          );
          return;
        }
        result.push(...(page.data as Item[]));
        if (page.data.length < 500) break;
        from += 500;
      }
      if (active) set(result);
    }
    load().catch(() => fail("Connection failed. Try again."));
    return () => {
      active = false;
      clearInterval(timer);
      data.subscription.unsubscribe();
    };
  }, [user, retry]);
  const save: Save = async (changes, after) => {
    if (lock.current || !changes.length) return false;
    lock.current = true;
    wait(true);
    fail("");
    try {
      const db = createClient();
      const { data } = await db.auth.getUser();
      if (data.user?.id !== user) {
        fail("Session expired. Sign in again in another tab and retry.");
        return false;
      }
      const key = JSON.stringify(changes);
      if (attempt.current.key !== key)
        attempt.current = { key, op: crypto.randomUUID() };
      const { error } = await db.rpc("save_life", {
        operation_id: attempt.current.op,
        changes,
      });
      if (error) {
        fail(
          ["40001", "23505"].includes(error.code)
            ? "This record changed or already exists. Reload before editing."
            : "Save failed. Keep this window open and retry.",
        );
        return false;
      }
      const ids = new Set(changes.map((r) => r.id));
      set((old) => [
        ...changes.map((r) => ({ ...r, version: r.version + 1 })),
        ...(old || []).filter((r) => !ids.has(r.id)),
      ]);
      attempt.current = { key: "", op: "" };
      after?.();
      return true;
    } catch {
      fail("Could not confirm save. Retry before closing.");
      return false;
    } finally {
      wait(false);
      lock.current = false;
    }
  };
  return (
    <Context.Provider
      value={{
        notice: error || (busy ? "Saving…" : ""),
        rows: rows || [],
        today,
        save,
        ...navigation,
      }}
    >
      {rows ? (
        children
      ) : (
        <div className="p-10">
          {error ? (
            <button
              onClick={() => {
                fail("");
                again(retry + 1);
              }}
            >
              Try again
            </button>
          ) : (
            "Preparing your workspace…"
          )}
        </div>
      )}
      {(error || busy) && (
        <div className="notice" role="status">
          {error || "Saving…"}{" "}
          {error && <button onClick={() => fail("")}>Dismiss</button>}
        </div>
      )}
    </Context.Provider>
  );
}
