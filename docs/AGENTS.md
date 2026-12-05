# Agent của repo - ai làm gì, khi nào gọi, học thế nào

> Nguồn sự thật: frontmatter trong `.claude/agents/*.md`. Thêm/sửa agent thì sửa cả bảng dưới. Rút gọn từ mô hình của repo Media Omni (12/2026), bỏ phần chấm điểm tự động vì repo này một người làm, ít agent chạy.

## 1. Bốn nhóm

| Màu | Nhóm | Quyền | Model |
|---|---|---|---|
| blue | Tra cứu | Chỉ đọc | Haiku |
| green | Xây (code, bug, migration) | Ghi | Sonnet |
| yellow | Soát trước push | Chỉ đọc (ui-auditor sửa được lỗi giao diện nhỏ) | Sonnet |
| cyan / purple | Chạy lệnh & kiểm / tài liệu | Đọc / ghi docs | Haiku |

## 2. Danh mục

| Agent | Model | Ghi | Gọi khi | Trả về |
|---|---|---|---|---|
| `Explore` (có sẵn của Claude Code) | - | không | "X ở file nào", "đã có hàm Y chưa" | `path:line` + trích đoạn |
| `db-inspector` | haiku | không | Cần số thật / schema từ DB trên M1 | Bảng ≤ 15 dòng + SQL đã chạy |
| `coder` | sonnet | có | Viết/sửa code theo plan ĐÃ chốt | File đã sửa + lệnh kiểm đã chạy |
| `debugger` | sonnet | có | Có triệu chứng, chưa rõ nguyên nhân | Nguyên nhân gốc -> bằng chứng -> đã sửa |
| `migration-writer` | sonnet | có | Mọi thay đổi schema Postgres | File SQL + đường degrade an toàn |
| `code-reviewer` | sonnet | không | Trước MỌI push có code | Chặn / phải sửa / thiếu sót, `path:line` |
| `security-reviewer` | sonnet | không | Diff đụng API ghi, auth Clerk, admin, thanh toán, webhook, cron, seed | CHẶN / NÊN SỬA / OK + kịch bản khai thác |
| `seo-reviewer` | sonnet | không | Diff đụng trang công khai, metadata, schema, sitemap, OG, middleware | Lỗi SEO + cách sửa |
| `ui-auditor` | sonnet | có (nhỏ) | Sau khi đổi giao diện | PASS/FAIL từng mục |
| `test-runner` | haiku | không | Mỗi lần verify (tsc, build) | Chỉ dòng FAIL |
| `release-verifier` | haiku | không | Sau `deploy:m1` | ≤ 6 dòng: sha, health, chứng minh hay chưa |
| `doc-writer` | haiku | có (docs) | Viết docs khi nội dung đã chốt | File đã sửa |

Mọi agent: dòng đầu báo cáo `KẾT QUẢ: <trạng thái> - <1 câu>`. Agent ghi không tự `git commit`/`push`.

Ngoài ra máy đã cài plugin `claude-seo` (agent `claude-seo:*`): dùng cho audit SEO toàn site / có dữ liệu thật (GSC, PageSpeed). `seo-reviewer` của repo chỉ soát diff theo luật riêng của site này.

## 3. Khi nào KHÔNG gọi agent

Việc 2-3 lệnh đã biết đích, sửa 1-2 dòng, hoặc phiên chính đã có sẵn ngữ cảnh. Mỗi lần gọi agent tốn phí khởi động (mô tả tool + brief), chỉ đáng khi agent sẽ đọc/chạy nhiều hơn thứ nó trả về. Lý do chính để dùng agent là **giữ log dài, kết quả grep, SQL ở ngoài ngữ cảnh chính**.

## 4. Kịch bản song song

Agent chỉ đọc chạy song song an toàn (gửi trong CÙNG một lượt); agent ghi song song chỉ khi phạm vi file không chồng nhau.

| Tình huống | Song song | Sau đó |
|---|---|---|
| Việc ở vùng lạ | 2 `Explore` chia vùng (UI / API+lib) + `db-inspector` nếu cần số | Phiên chính chốt plan |
| Có schema mới | `migration-writer` trước | rồi `coder` |
| Trước push | `code-reviewer` ‖ `security-reviewer` (nếu đụng API/auth) ‖ `seo-reviewer` (nếu đụng trang công khai) ‖ `ui-auditor` (nếu đụng UI) ‖ `test-runner` | Phiên chính gom, giao `coder` sửa |
| Bug có số sai | `debugger` ‖ `db-inspector` | `code-reviewer` -> `test-runner` |
| Sau deploy | `release-verifier` chạy nền | - |

## 5. Luồng từ khi Kai giao tới prod

```mermaid
flowchart TD
  K[Kai giao việc] --> C[Phiên chính]
  C --> P{Loại việc?}
  P -->|2-3 lệnh đã biết đích| T[Tự làm]
  P -->|Việc lớn / nhiều vùng| S[Spec ngắn docs/specs/ -> Kai chốt]
  P -->|Bug| D[debugger ‖ db-inspector]
  S --> M[migration-writer nếu có schema]
  M --> CO[coder]
  D --> R
  CO --> R[Soát song song + test-runner]
  R -->|Lỗi| CO
  R -->|Xanh| PUSH[git push origin branch:main]
  PUSH --> DEP[npm run deploy:m1 -> release-verifier]
  DEP --> MIG[Áp migration nếu có -> db-inspector kiểm]
  K -.->|Bác / sửa / khen| FB[Ghi bài học]
```

Thứ tự deploy khi có migration: code chịu được lúc chưa có bảng/cột -> push + deploy -> áp SQL -> kiểm. Quy trình spec: `docs/specs/README.md`.

## 6. Learn Loop - agent học từ lần bị bác

Trí nhớ không tự làm agent giỏi lên; giá trị nằm ở vòng **ghi lý do -> chắt lọc -> áp dụng**.

1. Kai bác / sửa / nói rõ kết quả của agent đúng -> phiên chính ghi NGAY 1 dòng vào `.claude/agent-learning/feedback.md` (khuôn ở `.claude/agent-learning/README.md`), không cần hỏi lại Kai.
2. Lỗi lặp ≥ 2 lần hoặc lỗi đắt (mất dữ liệu, sai trên prod) -> viết 1 dòng bài học vào `.claude/agent-learning/lessons/<agent>.md`.
3. Mỗi agent đọc file bài học của mình lúc bắt đầu (ghi trong file agent). Repo này không có hook tự chèn - xem `README.md` ở thư mục đó.
4. Dọn: bài học không lặp 4 tuần thì xoá; bài học đúng cho mọi việc thì chuyển thành luật trong file agent, `.claude/rules/` hoặc `CLAUDE.md`.
