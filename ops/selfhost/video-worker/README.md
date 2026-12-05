# Video worker (HLS cho khoá online)

Chuyển video bài học admin upload thành HLS 1080p/720p/480p (segment 6s) và đẩy lên Cloudflare R2.

Luồng: admin upload (chunk 8MB) -> `KAI_VIDEO_INBOX/<assetId>/source.<ext>`, `course_video_assets.status = processing`
-> worker ffmpeg -> R2 `videos/<assetId>/master.m3u8`, `<rendition>.m3u8`, `<rendition>_00000.ts`
-> `status = ready` (+ `duration_sec`, `renditions`, cập nhật `lessons.duration_sec`) -> xoá file tạm.
Lỗi -> `status = failed` + `error`, giữ file nguồn để admin bấm "Xử lý lại".

Player gọi `/api/learn/hls/<assetId>/master.m3u8`: route kiểm tra quyền rồi trả playlist với link R2 ký hạn 2 giờ.

## Cài trên M1

```bash
brew install ffmpeg
mkdir -p ~/kai-web/video-inbox

# Env trong ~/kai-web/app/shared/.env.production
#   R2_ACCOUNT_ID=...  R2_ACCESS_KEY_ID=...  R2_SECRET_ACCESS_KEY=...  R2_BUCKET_VIDEO=kai-course-video
#   KAI_VIDEO_INBOX=/Users/Kaiii/kai-web/video-inbox      (web và worker phải cùng đường dẫn)
#   KAI_VIDEO_ENCODER=h264_videotoolbox                    (tuỳ chọn, nhanh hơn libx264)

cp ~/kai-web/app/current/ops/selfhost/launchd/com.kaiweb.video-worker.plist ~/Library/LaunchAgents/
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.kaiweb.video-worker.plist
tail -f ~/kai-web/logs/video-worker.log
```

Sau mỗi lần deploy: `launchctl kickstart -k gui/$(id -u)/com.kaiweb.video-worker`.
Chạy tay 1 lượt: `bash ops/selfhost/run-with-env.sh node ops/selfhost/video-worker/worker.mjs --once`.

## R2

- Bucket riêng tư (không bật public access).
- CORS cho bucket: cho phép `GET`, `HEAD` từ `https://www.nguyenducquang.website` (hls.js tải segment bằng XHR từ link ký hạn).
- Token R2: quyền Object Read & Write trên bucket video.
