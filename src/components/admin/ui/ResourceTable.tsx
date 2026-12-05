"use client";

import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Icon from "@/components/icons/Icon";
import { ADMIN_BASE, getResource, type ListColumn, type ResourceKey } from "@/lib/cms/resources";
import { AdminHeader, AdminLinkButton, Badge, EmptyState, Notice, Select, TextInput, Toggle, AdminButton, api, formatDate } from "./primitives";

type Row = Record<string, unknown> & { id: string };

function Cell({ col, row, onToggle }: { col: ListColumn; row: Row; onToggle: (key: string, v: boolean) => void }) {
  const v = row[col.key];
  switch (col.type) {
    case "image":
      return v ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={String(v)} alt="" className="adm-cell-img" loading="lazy" />
      ) : (
        <span className="adm-cell-img adm-cell-img-empty"><Icon name="image" size={14} /></span>
      );
    case "boolean":
      return (
        <span onClick={(e) => e.stopPropagation()}>
          <Toggle checked={!!v} onChange={(nv) => onToggle(col.key, nv)} label={col.label} />
        </span>
      );
    case "date":
      return <span className="whitespace-nowrap">{formatDate(v)}</span>;
    case "number":
      return <span className="tabular-nums">{v === null || v === undefined ? "-" : Number(v).toLocaleString("vi-VN")}</span>;
    case "money":
      return <span className="tabular-nums whitespace-nowrap">{Number(v || 0).toLocaleString("vi-VN")}đ</span>;
    case "status": {
      const label = col.options?.find((o) => o.value === v)?.label || String(v ?? "-");
      const tone = v === "published" ? "green" : v === "scheduled" ? "blue" : "amber";
      const scheduledFuture = v === "published" && row.published_at && new Date(String(row.published_at)).getTime() > Date.now();
      return <Badge tone={scheduledFuture ? "blue" : tone}>{scheduledFuture ? "Hẹn giờ" : label}</Badge>;
    }
    case "select":
      return <span>{col.options?.find((o) => o.value === v)?.label || (v ? String(v) : "-")}</span>;
    case "tags":
      return <span>{Array.isArray(v) ? v.join(", ") : "-"}</span>;
    default:
      return <span className="adm-cell-text">{v === null || v === undefined || v === "" ? "-" : String(v)}</span>;
  }
}

export default function ResourceTable({ resource }: { resource: ResourceKey }) {
  const cfg = getResource(resource)!;
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const query = sp.get("q") || "";
  const [q, setQ] = useState(query);
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pageSize = 50;

  const setParam = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(sp.toString());
      for (const [k, v] of Object.entries(updates)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      if (!("page" in updates)) next.delete("page");
      router.replace(`${pathname}${next.toString() ? `?${next}` : ""}`);
    },
    [router, pathname, sp],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams(sp.toString());
      params.set("pageSize", String(pageSize));
      const data = await api<{ items: Row[]; total: number }>(`/api/admin/content/${resource}?${params}`);
      setRows(data.items);
      setTotal(data.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi tải dữ liệu");
    } finally {
      setLoading(false);
    }
  }, [resource, sp]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(row: Row, key: string, value: boolean) {
    setRows((list) => list.map((r) => (r.id === row.id ? { ...r, [key]: value } : r)));
    try {
      await api(`/api/admin/content/${resource}/${row.id}`, { method: "PATCH", body: JSON.stringify({ [key]: value }) });
    } catch (e) {
      setRows((list) => list.map((r) => (r.id === row.id ? { ...r, [key]: !value } : r)));
      setError(e instanceof Error ? e.message : "Lỗi cập nhật");
    }
  }

  async function remove(row: Row) {
    const name = String(row[cfg.titleField] || "bản ghi này");
    if (!confirm(`Xoá ${cfg.singular} "${name}"? Không thể hoàn tác.`)) return;
    try {
      await api(`/api/admin/content/${resource}/${row.id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi xoá");
    }
  }

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const base = `${ADMIN_BASE}/${resource}`;

  return (
    <div>
      <AdminHeader
        title={cfg.label}
        description={cfg.description}
        actions={<AdminLinkButton href={`${base}/new`} variant="primary" icon="plus">Tạo {cfg.singular}</AdminLinkButton>}
      />

      <div className="flex flex-wrap items-center gap-2 mb-4">
        {cfg.searchFields.length > 0 && (
          <form
            className="flex items-center gap-2 flex-1 min-w-[220px]"
            onSubmit={(e) => {
              e.preventDefault();
              setParam({ q: q.trim() || null });
            }}
          >
            <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Tìm ${cfg.singular}...`} />
            <AdminButton type="submit" icon="search">Tìm</AdminButton>
          </form>
        )}
        {(cfg.filters || []).map((f) => (
          <Select key={f.key} value={sp.get(f.key) || ""} onChange={(e) => setParam({ [f.key]: e.target.value || null })} style={{ width: "auto", minWidth: 150 }} aria-label={f.label}>
            <option value="">{f.label}: tất cả</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        ))}
      </div>

      {error && <div className="mb-3"><Notice tone="error" onClose={() => setError(null)}>{error}</Notice></div>}

      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              {cfg.listColumns.map((c) => (
                <th key={c.key} style={c.width ? { width: c.width } : undefined}>{c.label}</th>
              ))}
              <th style={{ width: 90 }} aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={cfg.listColumns.length + 1}><div className="adm-skeleton h-6" /></td>
                  </tr>
                ))
              : rows.map((row) => (
                  <tr key={row.id} className="adm-row" onClick={() => router.push(`${base}/${row.id}`)}>
                    {cfg.listColumns.map((c) => (
                      <td key={c.key} className={c.key === cfg.titleField ? "adm-cell-title" : undefined}>
                        {c.key === cfg.titleField ? (
                          <Link href={`${base}/${row.id}`} onClick={(e) => e.stopPropagation()}>
                            {String(row[c.key] || "(chưa đặt tên)")}
                          </Link>
                        ) : (
                          <Cell col={c} row={row} onToggle={(k, v) => toggle(row, k, v)} />
                        )}
                      </td>
                    ))}
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1">
                        {cfg.publicPath?.(row) && (
                          <a className="adm-icon-btn" href={cfg.publicPath(row)!} target="_blank" rel="noopener noreferrer" aria-label="Xem trên site" title="Xem trên site">
                            <Icon name="eye" size={15} />
                          </a>
                        )}
                        <button type="button" className="adm-icon-btn adm-icon-danger" onClick={() => remove(row)} aria-label="Xoá" title="Xoá">
                          <Icon name="trash" size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
        {!loading && rows.length === 0 && (
          <EmptyState
            title={query ? "Không tìm thấy kết quả" : `Chưa có ${cfg.singular} nào`}
            action={!query ? <AdminLinkButton href={`${base}/new`} variant="primary" icon="plus">Tạo {cfg.singular}</AdminLinkButton> : undefined}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 mt-4 text-[0.8rem]" style={{ color: "var(--ink-mute)" }}>
        <span>{total.toLocaleString("vi-VN")} {cfg.singular}</span>
        {pages > 1 && (
          <div className="flex items-center gap-2">
            <AdminButton icon="arrow-left" disabled={page <= 1} onClick={() => setParam({ page: String(page - 1) })}>Trước</AdminButton>
            <span>Trang {page}/{pages}</span>
            <AdminButton disabled={page >= pages} onClick={() => setParam({ page: String(page + 1) })}>Sau</AdminButton>
          </div>
        )}
      </div>
    </div>
  );
}
