"use client";

import Link from "next/link";
import type { ReactNode, ButtonHTMLAttributes, InputHTMLAttributes, TextareaHTMLAttributes, SelectHTMLAttributes } from "react";
import Icon, { type IconName } from "@/components/icons/Icon";

/** Các khối giao diện dùng chung cho trang quản trị nội dung. */

export function AdminHeader({ title, description, actions, back }: { title: string; description?: string; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="inline-flex items-center gap-1.5 text-[0.8rem] mb-2 hover:underline" style={{ color: "var(--ink-mute)" }}>
            <Icon name="arrow-left" size={14} /> {back.label}
          </Link>
        )}
        <h1 className="t-h2 mb-1" style={{ color: "var(--ink)" }}>{title}</h1>
        {description && <p className="text-[0.9rem]" style={{ color: "var(--ink-mute)" }}>{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

type BtnVariant = "primary" | "ghost" | "danger" | "subtle";

export function AdminButton({
  variant = "ghost",
  icon,
  children,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; icon?: IconName }) {
  return (
    <button type="button" {...rest} className={`adm-btn adm-btn-${variant} ${className}`}>
      {icon && <Icon name={icon} size={15} />}
      {children}
    </button>
  );
}

export function AdminLinkButton({ href, variant = "ghost", icon, children, external }: { href: string; variant?: BtnVariant; icon?: IconName; children: ReactNode; external?: boolean }) {
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={`adm-btn adm-btn-${variant}`}>
        {icon && <Icon name={icon} size={15} />}
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={`adm-btn adm-btn-${variant}`}>
      {icon && <Icon name={icon} size={15} />}
      {children}
    </Link>
  );
}

export function Card({ children, className = "", title, actions }: { children: ReactNode; className?: string; title?: string; actions?: ReactNode }) {
  return (
    <section className={`adm-card ${className}`}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-2 mb-3">
          {title && <h2 className="adm-card-title">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function FieldShell({ label, help, required, children, htmlFor }: { label: string; help?: string; required?: boolean; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="adm-field">
      <label className="adm-label" htmlFor={htmlFor}>
        {label}
        {required && <span className="adm-required">*</span>}
      </label>
      {children}
      {help && <p className="adm-help">{help}</p>}
    </div>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`adm-input ${props.className || ""}`} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`adm-input adm-textarea ${props.className || ""}`} />;
}

export function Select({ children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={`adm-input adm-select ${props.className || ""}`}>
      {children}
    </select>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`adm-toggle${checked ? " is-on" : ""}`}
    >
      <span className="adm-toggle-dot" />
    </button>
  );
}

export function Badge({ children, tone = "default" }: { children: ReactNode; tone?: "default" | "green" | "amber" | "blue" | "red" }) {
  return <span className={`adm-badge adm-badge-${tone}`}>{children}</span>;
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="adm-empty">
      <div className="font-semibold mb-1" style={{ color: "var(--ink)" }}>{title}</div>
      {description && <p className="text-[0.85rem] mb-3" style={{ color: "var(--ink-mute)" }}>{description}</p>}
      {action}
    </div>
  );
}

export function Notice({ tone = "info", children, onClose }: { tone?: "info" | "error" | "success"; children: ReactNode; onClose?: () => void }) {
  return (
    <div className={`adm-notice adm-notice-${tone}`} role={tone === "error" ? "alert" : "status"}>
      <Icon name={tone === "error" ? "alert-triangle" : tone === "success" ? "check" : "info"} size={16} />
      <div className="flex-1 min-w-0">{children}</div>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Đóng" className="opacity-70 hover:opacity-100">
          <Icon name="x" size={14} />
        </button>
      )}
    </div>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="adm-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`adm-modal${wide ? " adm-modal-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="font-bold text-[1.05rem]" style={{ color: "var(--ink)" }}>{title}</div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="adm-icon-btn">
            <Icon name="x" size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function formatDate(v: unknown, withTime = false): string {
  if (!v) return "-";
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) return "-";
  return withTime
    ? d.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function formatBytes(n: unknown): string {
  const b = Number(n) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

/** fetch JSON + ném lỗi tiếng Việt */
export async function api<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json", ...(init?.headers || {}) } : init?.headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || `Lỗi ${res.status}`);
  return data as T;
}
