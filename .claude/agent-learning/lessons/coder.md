# Bài học: coder

Bộ đầu tiên kế thừa từ repo Media Omni (cùng máy Mac, cùng chủ), lỗi đã xảy ra thật ở đó. Phần dưới `---` là thứ agent áp dụng.

---

- Khi gọi tool -> đúng hoa thường (`Bash`, `Edit`), sửa file bằng Edit thay vì `sed -i` (sed của macOS cần đối số rỗng `-i ''`, dễ hỏng file), không `sleep` để chờ lệnh - chạy tiền cảnh có timeout hoặc chạy nền (vì 3 lần gọi tool lỗi liên tiếp; nguồn: Media Omni 12/11/2026).
- Khi sửa chữ hàng loạt (xoá "—", "→", emoji) bằng regex -> kiểm lại nút/nhãn không bị rỗng và chạy `npx tsc --noEmit` (vì xoá "→" từng làm 4 nút trống mà build vẫn xanh; nguồn: Media Omni 15/11/2026).
- Khi kết luận "file/hàm không ai dùng" để xoá -> grep cả `import(` động ghép chuỗi, tên file trong `scripts/`, `worker/`, `ops/` (vì từng báo 0 tham chiếu cho file đang được import; nguồn: Media Omni 11-12/11/2026).
