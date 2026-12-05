# Bộ học của agent (Learn Loop)

Thư mục này **commit** - là trí nhớ dùng chung của các agent ở `.claude/agents/`, trên mọi máy và mọi worktree. Quy trình: `docs/AGENTS.md` mục 6. Mô hình lấy từ repo Media Omni, bản rút gọn: không hook, không chấm điểm tự động.

| File | Ai ghi | Dùng làm gì |
|---|---|---|
| `feedback.md` | Phiên chính, NGAY khi Kai bác / sửa / khen kết quả của một agent | Nguyên liệu để rút bài học |
| `lessons/<agent>.md` | Phiên chính, khi một lỗi lặp ≥ 2 lần hoặc lỗi đắt | Mỗi agent tự Read file của mình lúc bắt đầu (dòng đầu trong file agent) |

## Ghi phản hồi (`feedback.md`)

Thêm 1 dòng ở CUỐI file, không sửa dòng cũ:

```
- DD/MM/YYYY · <agent> · <dung | sua | sai | vi-pham> · <lý do ngắn> · đúng ra: <cách đúng, nếu có>
```

`dung` = Kai chấp nhận; `sua` = Kai phải sửa một phần; `sai` = bỏ kết quả; `vi-pham` = phạm luật (in secret, push khi chưa được bảo, dùng "—"/emoji...).

## Viết bài học (`lessons/<agent>.md`)

Phần trên `---` là ghi chú cho người; phần dưới là bài học, mỗi dòng một câu:

```markdown
# Bài học: coder
Ghi chú cho người.
---
- Khi <tình huống> -> <cách làm đúng> (vì <lý do>; nguồn: phản hồi DD/MM/YYYY).
```

- Chỉ ghi lỗi lặp ≥ 2 lần hoặc lỗi đắt (mất dữ liệu, sai trên prod, lộ secret). Tối đa ~20 dòng/agent, giữ dưới ~3.000 ký tự để không phình ngữ cảnh.
- Dọn: bài học không lặp 4 tuần -> xoá; bài học đúng cho mọi việc -> chuyển vào file agent, `.claude/rules/` hoặc `CLAUDE.md` rồi xoá ở đây.
- Sửa file bài học = đổi hành vi agent: chạy lại đúng việc từng bị bác để chắc agent đã làm đúng.

## Vì sao không có hook

Media Omni dùng hook `SubagentStart` trong `.claude/settings.json` để tự chèn bài học vào agent, cộng hook ghi nhật ký từng lượt agent (`.git/agent-trace/`) và bảng điểm hằng tuần. Repo này chưa bật vì hook là cấu hình quyền/thực thi - Kai tự quyết. Thay bằng: mỗi file agent có dòng "nếu có `.claude/agent-learning/lessons/<tên>.md` thì Read và áp dụng".
