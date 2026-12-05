# Spec - quy trình spec -> plan -> làm -> kiểm

> **Trạng thái:** Tham chiếu sống · **Cập nhật:** 05/12/2026 · **Nguồn sự thật:** tài liệu này · **Liên quan:** [`_template.md`](_template.md), [`../AGENTS.md`](../AGENTS.md), [`../../CLAUDE.md`](../../CLAUDE.md)

Mô hình rút từ repo Media Omni (`docs/spec-*.md`, `docs/README.md` mục 0), cắt cho một website cá nhân.

## Khi nào cần spec

| Việc | Cần spec? |
|---|---|
| Sửa chữ, sửa bug rõ nguyên nhân, thêm 1 bài blog, chỉnh 1 trang | Không - làm luôn, ghi lý do trong commit |
| Tính năng mới nhiều file, có bảng DB mới, thanh toán, đăng nhập, đổi hạ tầng (M1, tunnel, DNS), quiz/tool mới | Có |
| Kai muốn chọn giữa nhiều hướng | Có - spec ghi phương án A (khuyên) / B / C |

Brief nội dung lớn (ví dụ `.claude/BRIEF-5-QUIZ-TIER-D.md`) là kế hoạch nội dung; spec là thiết kế kỹ thuật. Việc lớn có thể có cả hai, spec trỏ sang brief.

## Bốn bước

1. **Spec** - phiên chính viết `docs/specs/spec-<slug>.md` từ `_template.md`. Vùng lạ thì gọi 2 `Explore` song song trước để biết code đang có gì. Trạng thái `Đề xuất - chờ duyệt`.
2. **Plan (Kai chốt)** - Kai đọc mục 0 (tóm tắt + quyết định cần chốt), trả lời từng câu. Phiên chính ghi quyết định vào mục "Quyết định đã chốt" kèm ngày, đổi trạng thái `Đang build`. Không code trước khi chốt (trừ khi Kai bảo làm luôn).
3. **Làm** - theo luồng ở `docs/AGENTS.md` mục 5: `migration-writer` (nếu schema) -> `coder` -> soát song song (`code-reviewer` + `security-reviewer`/`seo-reviewer`/`ui-auditor` theo vùng) + `test-runner`. Push một lần `git push origin <branch>:main` -> `npm run deploy:m1` -> áp migration nếu có.
4. **Kiểm** - `release-verifier` + đi từng ô "Nghiệm thu" trong spec, đánh dấu cái đã kiểm, ghi rõ cái chưa. Xong hết: trạng thái `Đã build`, chuyển file vào `docs/specs/archive/`.

Thực tế khác thiết kế: KHÔNG viết lại phần thiết kế gốc - thêm/cập nhật bảng "Thực hiện so với spec" ở đầu file (mẫu của Media Omni `spec-self-host-mac.md`): chỗ nào khác nhau thì bảng đó đúng.

## Trạng thái

| Trạng thái | Nghĩa | Nằm ở |
|---|---|---|
| Đề xuất - chờ duyệt | Chưa có code, chưa chốt | `docs/specs/` |
| Đang build | Đã chốt, một phần có code | `docs/specs/` |
| Đã build | Xong + nghiệm thu; giữ làm lý do thiết kế, **không phải nguồn sự thật** (code mới là) | `docs/specs/archive/` |
| Bỏ | Không làm nữa; ghi 1 dòng vì sao | `docs/specs/archive/` |

## Luật viết

- Dòng trạng thái ngay dưới tiêu đề (khuôn ở `_template.md`). Ngày `DD/MM/YYYY`.
- Tách bạch **đã đo / suy ra / đoán**; số liệu ghi ngày đo và cách đo lại (SQL, lệnh), không chép số cứng đếm được.
- Nêu đường dẫn file thật (`src/...`, `supabase/migrations/...`); file chưa tồn tại thì ghi "(mới)".
- Có mục "Không làm trong spec này" để chặn phình phạm vi, và mục "Kai cần làm" cho việc chỉ Kai làm được (tạo tài khoản, bấm dashboard, nạp tiền, DNS).
- Không ghi secret. Không "—"/"→", không emoji.
- Trạng thái tính năng đọc từ code + cờ, không tin spec cũ.

## Mục lục

| Spec | Trạng thái |
|---|---|
| (chưa có) | |
