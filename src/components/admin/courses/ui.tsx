"use client";

// Thành phần UI dùng chung cho admin khoá học.

export async function api<T = Record<string, unknown>>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init || {};
  const r = await fetch(url, {
    ...rest,
    headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...(rest.headers || {}) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    cache: "no-store",
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d as { error?: string }).error || `Lỗi ${r.status}`);
  return d as T;
}

export function Field({ label, children, hint, className }: { label: string; children: React.ReactNode; hint?: string; className?: string }) {
  return (
    <label className={`block ${className || ""}`}>
      <span className="block text-[0.8rem] font-semibold mb-1.5" style={{ color: "var(--st-70)" }}>{label}</span>
      {children}
      {hint && <span className="block mt-1 text-[0.74rem]" style={{ color: "var(--ink-mute)" }}>{hint}</span>}
    </label>
  );
}

export function Card({ title, actions, children }: { title?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl p-5 md:p-6" style={{ background: "var(--st-03)", border: "1px solid var(--line)" }}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
          {title && <h2 className="text-[1.02rem] font-semibold text-white">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </div>
  );
}

const TONES: Record<string, string> = {
  green: "#5fffaa",
  blue: "#7da9ff",
  amber: "#ffb84d",
  red: "#ff8a9b",
  gray: "#9aa3b2",
};

export function Badge({ tone = "gray", children }: { tone?: keyof typeof TONES; children: React.ReactNode }) {
  const c = TONES[tone];
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-[0.7rem] font-bold uppercase tracking-[0.08em] whitespace-nowrap" style={{ background: `${c}18`, color: c, border: `1px solid ${c}44` }}>
      {children}
    </span>
  );
}

export function Notice({ kind, children }: { kind: "error" | "ok"; children: React.ReactNode }) {
  const c = kind === "error" ? "#ff8a9b" : "#5fffaa";
  return (
    <div className="rounded-lg px-3 py-2 text-[0.84rem]" style={{ background: `${c}12`, border: `1px solid ${c}40`, color: c }}>
      {children}
    </div>
  );
}

export function SmallBtn({ children, onClick, disabled, tone, title, type = "button" }: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: "danger" | "primary";
  title?: string;
  type?: "button" | "submit";
}) {
  const color = tone === "danger" ? "#ff8a9b" : tone === "primary" ? "#7ee2ff" : "var(--st-70)";
  return (
    <button
      type={type}
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center justify-center gap-1 min-h-[32px] min-w-[32px] px-2 py-1 rounded-md text-[0.76rem] font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed"
      style={{ background: "var(--st-04)", border: "1px solid var(--st-08)", color }}
    >
      {children}
    </button>
  );
}

export const vnd = (n: number | null | undefined) => (n === null || n === undefined ? "-" : `${Number(n).toLocaleString("vi-VN")}đ`);

export function fmtDateTime(s: string | null | undefined): string {
  if (!s) return "-";
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });
}

export function fmtBytes(n: number | null | undefined): string {
  const v = Number(n) || 0;
  if (v >= 1024 ** 3) return `${(v / 1024 ** 3).toFixed(2)} GB`;
  if (v >= 1024 ** 2) return `${(v / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.round(v / 1024)} KB`;
}
