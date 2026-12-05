import Icon from "@/components/icons/Icon";
import { CLASS_RUN_STATUS, classRunCapacityText, classRunStartText } from "@/lib/courses/format";
import type { ClassRun } from "@/lib/courses/types";

export type ClassRunLite = Pick<
  ClassRun,
  "id" | "name" | "start_date" | "schedule_text" | "sessions" | "location" | "capacity_min" | "capacity_max" | "price" | "sale_price" | "price_note" | "status"
>;

/**
 * Trạng thái lớp offline (thay CohortStatus hard-code tháng). Dữ liệu từ bảng class_runs.
 * variant: "default" thẻ đầy đủ · "compact" 1 dòng gọn (popup, card nhỏ)
 */
export default function ClassRunStatus({ run, variant = "default" }: { run: ClassRunLite | null; variant?: "default" | "compact" }) {
  if (!run) {
    return (
      <div className="rounded-xl p-4" style={{ background: "var(--st-03)", border: "1px solid var(--st-10)" }}>
        <div className="text-[0.85rem]" style={{ color: "var(--st-70)" }}>
          Chưa mở lớp mới. Để lại thông tin để được báo khi có lịch khai giảng.
        </div>
      </div>
    );
  }
  const st = CLASS_RUN_STATUS[run.status];
  const start = classRunStartText(run);
  const cap = classRunCapacityText(run);

  if (variant === "compact") {
    return (
      <div className="rounded-lg p-3 flex items-center gap-3" style={{ background: `${st.color}12`, border: `1px solid ${st.color}38` }}>
        <span className="w-2 h-2 rounded-full animate-pulse flex-shrink-0" style={{ background: st.color }} />
        <div className="flex-1 min-w-0">
          <div className="text-[0.62rem] font-bold uppercase tracking-[0.14em]" style={{ color: st.color }}>
            {st.label} · {run.name}
          </div>
          <div className="text-[0.78rem] mt-0.5" style={{ color: "var(--st-78)" }}>
            {start}
            {cap ? ` · ${cap}` : ""}
          </div>
        </div>
      </div>
    );
  }

  const rows: Array<{ icon: "clock" | "calendar" | "users" | "map-pin"; label: string; val: string; sub?: string }> = [];
  if (run.schedule_text) rows.push({ icon: "clock", label: "Lịch học", val: run.schedule_text });
  rows.push({ icon: "calendar", label: "Khai giảng", val: start, sub: run.status === "open" && cap ? cap : undefined });
  if (run.location) rows.push({ icon: "map-pin", label: "Địa điểm", val: run.location });

  return (
    <div className="rounded-xl p-4 md:p-5" style={{ background: "var(--dg-50)", border: "1px solid rgba(74,214,255,0.25)" }}>
      <div className="flex items-center gap-2 mb-4">
        <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: st.color }} />
        <span className="text-[0.65rem] font-bold uppercase tracking-[0.16em]" style={{ color: st.color }}>
          {st.label} · {run.name}
        </span>
      </div>
      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.label} className="flex items-start gap-3">
            <span className="w-8 h-8 rounded-md flex items-center justify-center flex-shrink-0" style={{ background: "rgba(20,110,245,0.12)", border: "1px solid rgba(20,110,245,0.2)", color: "#7da9ff" }}>
              <Icon name={r.icon} size={14} />
            </span>
            <div className="min-w-0">
              <div className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] mb-0.5" style={{ color: "var(--st-50)" }}>{r.label}</div>
              <div className="text-[0.88rem] font-semibold text-white">{r.val}</div>
              {r.sub && <div className="text-[0.74rem] mt-0.5" style={{ color: "var(--st-55)" }}>{r.sub}</div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
