"use client";
import { useState, useEffect } from "react";
import { useLife } from "./store";
import { item, type Item } from "@/lib/life";

const encode = (bytes: Uint8Array) =>
  Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
const decode = (s: string) =>
  Uint8Array.from(s.match(/../g)!, (v) => parseInt(v, 16));
const utf = new TextEncoder();
async function derive(pass: string, salt: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    utf.encode(pass),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: decode(salt), hash: "SHA-256", iterations: 600000 },
    key,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
async function read(key: CryptoKey, r: Item) {
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: decode(r.data.iv!) },
      key,
      decode(r.data.cipher!),
    ),
  );
}
export function Journal() {
  const { rows, save, today, edit } = useLife();
  const entries = rows.filter((x) => x.kind === "Journal");
  const [key, unlock] = useState<CryptoKey | null>(null),
    [note, write] = useState(""),
    [message, say] = useState(""),
    [date, pick] = useState(today);
  const [salt] = useState(
    () =>
      entries[0]?.data.salt ||
      encode(crypto.getRandomValues(new Uint8Array(16))),
  );
  function lock() {
    unlock(null);
    write("");
    say("");
    pick(today);
  }
  useEffect(() => {
    const hide = () => {
      if (document.hidden) lock();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", lock);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", lock);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);
  const entry = entries.find((x) => x.due === date);
  return (
    <div className="panel">
      <h2>Private journal</h2>
      {!key ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            if (!entries.length && f.get("password") !== f.get("again"))
              return say("Passphrases differ.");
            try {
              const k = await derive(String(f.get("password")), salt);
              if (entries[0]) await read(k, entries[0]);
              const body = entry ? await read(k, entry) : "";
              if (!document.hidden) {
                unlock(k);
                write(body);
                say("");
              }
            } catch {
              say("Unable to unlock. Check your passphrase.");
            }
          }}
        >
          <p>
            Encrypted on this device before saving. Keep your passphrase safe. A
            lost passphrase cannot be reset. Switching tabs locks the journal
            and clears unsaved text.
          </p>
          <label>
            Journal passphrase
            <input name="password" required type="password" minLength={12} />
          </label>
          {!entries.length && (
            <label>
              Confirm passphrase
              <input name="again" type="password" required />
            </label>
          )}
          <button className="primary">
            {entries.length ? "Unlock" : "Start journal"}
          </button>
        </form>
      ) : (
        <>
          <select
            aria-label="Entry"
            value={date}
            onChange={async (e) => {
              const d = e.target.value;
              const record = entries.find((x) => x.due === d);
              const text = record ? await read(key, record) : "";
              if (!document.hidden) {
                pick(d);
                write(text);
                say("");
              }
            }}
          >
            {Array.from(new Set([today, ...entries.map((r) => r.due!)])).map(
              (d) => (
                <option key={d}>{d}</option>
              ),
            )}
          </select>
          <label>
            What moved? What got in the way? What’s waiting tomorrow?
            <textarea
              rows={8}
              value={note}
              onChange={(e) => {
                write(e.target.value);
                say("");
              }}
            />
          </label>
          <div className="tools">
            <button
              className="primary"
              disabled={!note.trim()}
              onClick={async () => {
                const iv = crypto.getRandomValues(new Uint8Array(12));
                const cipher = await crypto.subtle.encrypt(
                  { name: "AES-GCM", iv },
                  key,
                  utf.encode(note),
                );
                await save(
                  [
                    {
                      ...(entry ||
                        item("Journal", "Private journal", "Memory", date)),
                      source: "journal:" + date,
                      data: {
                        cipher: encode(new Uint8Array(cipher)),
                        iv: encode(iv),
                        salt,
                      },
                    },
                  ],
                  () => say("Saved"),
                );
              }}
            >
              Save entry
            </button>
            <button onClick={lock}>Lock</button>
            <button onClick={() => edit(item("Action", ""))}>
              New non-private follow-up
            </button>
          </div>
        </>
      )}
      <p role="status">{message}</p>
    </div>
  );
}
export function Transfer() {
  const { rows, save } = useLife();
  const [list, set] = useState<Item[]>([]),
    [info, report] = useState<string[]>([]);
  return (
    <section className="panel">
      <h3>Bring your notes and tasks</h3>
      <p>
        Choose a Notion Markdown & CSV export (.zip), CSV or Markdown. Only
        select non-sensitive material. Files become searchable records. Check
        the preview before saving. Attachments and live formulas are not
        imported.
      </p>
      <input
        aria-label="Import file"
        type="file"
        accept=".zip,.md,.csv"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          set([]);
          if (!file) return;
          report(["Reading…"]);
          try {
            const { preview } = await import("@/lib/import");
            const { staged, warnings } = await preview(file, rows);
            set(staged);
            report([
              staged.length + " new records · " + warnings.length + " warnings",
              ...warnings,
            ]);
          } catch {
            report([
              "Could not read export. Check format and size (10 MB max).",
            ]);
          }
        }}
      />
      <details open>
        <summary>{info[0] || "Preview"}</summary>
        <div style={{ maxHeight: 240, overflow: "auto" }}>
          {info.slice(1).map((line, i) => (
            <p key={i}>{line}</p>
          ))}
          {list.map((r) => (
            <p key={r.id}>
              {r.kind} · {r.title}
            </p>
          ))}
        </div>
      </details>
      {list.length > 500 ? (
        <p>Split into smaller files (500 records per batch).</p>
      ) : (
        list.length > 0 && (
          <button
            className="primary"
            onClick={() =>
              save(list, () => {
                set([]);
                report(["Import complete"]);
              })
            }
          >
            Import {list.length} records
          </button>
        )
      )}
      <button
        onClick={() => {
          const a = document.createElement("a");
          a.download = "life-os.json";
          a.href = URL.createObjectURL(
            new Blob([JSON.stringify(rows)], { type: "application/json" }),
          );
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        }}
      >
        Export my data · JSON
      </button>
    </section>
  );
}
