-- 0010: Hệ thống khoá học (online + offline), video HLS trên R2, enrollment, tiến độ, thanh toán chung.
-- Idempotent: chạy lại nhiều lần không lỗi, seed dùng "on conflict do nothing".
-- Áp: ssh M1 'bash ~/kai-web/app/current/ops/selfhost/db.sh psql' < supabase/migrations/0010_courses.sql
--
-- Ghi chú:
--  - Bảng video_assets đã tồn tại (0008, dùng cho AI video tool) nên video bài học dùng tên course_video_assets.
--  - user_id = Clerk user id (text). Không khoá ngoại sang public.users vì webhook Clerk có thể chưa đồng bộ.
--  - RLS bật, không policy => deny-all với anon/authenticated; server dùng service_role.

create extension if not exists "uuid-ossp";

-- ─────────────────────────────────────────────────────────────
-- courses
-- ─────────────────────────────────────────────────────────────
create table if not exists public.courses (
  id               uuid primary key default uuid_generate_v4(),
  slug             text not null unique,
  kind             text not null default 'online' check (kind in ('online','offline')),
  title            text not null,
  subtitle         text,
  cover_url        text,
  description_json jsonb,
  description_html text,
  highlights       jsonb not null default '[]'::jsonb,   -- string[]
  faq              jsonb not null default '[]'::jsonb,   -- {q,a}[]
  price            integer not null default 0,           -- VND
  sale_price       integer,                              -- VND, null = không giảm
  status           text not null default 'draft' check (status in ('draft','published')),
  seo_title        text,
  seo_description  text,
  sort             integer not null default 0,
  meta             jsonb not null default '{}'::jsonb,   -- duration_text, audience, level...
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists courses_status_idx on public.courses(status, sort);

-- ─────────────────────────────────────────────────────────────
-- course_sections (chương / module)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.course_sections (
  id          uuid primary key default uuid_generate_v4(),
  course_id   uuid not null references public.courses(id) on delete cascade,
  title       text not null,
  meta        jsonb not null default '{}'::jsonb,   -- color, key
  sort        integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists course_sections_course_idx on public.course_sections(course_id, sort);

-- ─────────────────────────────────────────────────────────────
-- course_video_assets (video bài học, HLS trên R2)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.course_video_assets (
  id                     uuid primary key default uuid_generate_v4(),
  r2_prefix              text,                       -- videos/<id>/
  status                 text not null default 'uploading'
                           check (status in ('uploading','processing','ready','failed')),
  duration_sec           integer,
  renditions             jsonb not null default '[]'::jsonb,  -- [{name,height,width,bandwidth}]
  source_path            text,                       -- đường dẫn file gốc trong KAI_VIDEO_INBOX
  original_filename      text,
  size_bytes             bigint,
  error                  text,
  processing_started_at  timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index if not exists course_video_assets_status_idx on public.course_video_assets(status);

-- ─────────────────────────────────────────────────────────────
-- lessons
-- ─────────────────────────────────────────────────────────────
create table if not exists public.lessons (
  id              uuid primary key default uuid_generate_v4(),
  section_id      uuid not null references public.course_sections(id) on delete cascade,
  slug            text not null,
  title           text not null,
  type            text not null default 'video' check (type in ('video','text','file')),
  video_asset_id  uuid references public.course_video_assets(id) on delete set null,
  content_json    jsonb,
  content_html    text,
  file_url        text,
  duration_sec    integer,
  is_preview      boolean not null default false,
  meta            jsonb not null default '{}'::jsonb,   -- offline: no, week, presentation
  sort            integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists lessons_section_idx on public.lessons(section_id, sort);
create index if not exists lessons_video_idx on public.lessons(video_asset_id);
create unique index if not exists lessons_section_slug_uq on public.lessons(section_id, slug);

-- ─────────────────────────────────────────────────────────────
-- payments (chung, hiện dùng cho kind = 'course')
-- ─────────────────────────────────────────────────────────────
create sequence if not exists public.payments_order_code_seq start with 260001;

create table if not exists public.payments (
  id                     uuid primary key default uuid_generate_v4(),
  kind                   text not null default 'course',
  ref_id                 uuid,                         -- courses.id khi kind = 'course'
  user_id                text,
  email                  text,
  name                   text,
  amount                 integer not null,
  method                 text not null default 'bank' check (method in ('payos','bank')),
  status                 text not null default 'pending' check (status in ('pending','paid','cancelled','expired')),
  order_code             bigint not null unique default nextval('public.payments_order_code_seq'),
  payos_payment_link_id  text,
  payos_checkout_url     text,
  bank_memo              text,
  paid_at                timestamptz,
  expires_at             timestamptz,
  confirmed_by           text,                         -- 'payos' | 'cron' | email admin
  raw                    jsonb,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index if not exists payments_user_idx on public.payments(user_id, created_at desc);
create index if not exists payments_status_idx on public.payments(status, created_at desc);
create index if not exists payments_ref_idx on public.payments(kind, ref_id);

-- ─────────────────────────────────────────────────────────────
-- enrollments (quyền học)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.enrollments (
  id          uuid primary key default uuid_generate_v4(),
  user_id     text not null,
  course_id   uuid not null references public.courses(id) on delete cascade,
  email       text,
  source      text not null default 'purchase',   -- purchase | manual | gift
  payment_id  uuid references public.payments(id) on delete set null,
  granted_at  timestamptz not null default now(),
  expires_at  timestamptz,
  note        text,
  unique (user_id, course_id)
);
create index if not exists enrollments_course_idx on public.enrollments(course_id);

-- ─────────────────────────────────────────────────────────────
-- lesson_progress
-- ─────────────────────────────────────────────────────────────
create table if not exists public.lesson_progress (
  user_id       text not null,
  lesson_id     uuid not null references public.lessons(id) on delete cascade,
  position_sec  integer not null default 0,
  completed_at  timestamptz,
  updated_at    timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create index if not exists lesson_progress_lesson_idx on public.lesson_progress(lesson_id);

-- ─────────────────────────────────────────────────────────────
-- class_runs (các lớp offline)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.class_runs (
  id            uuid primary key default uuid_generate_v4(),
  course_id     uuid not null references public.courses(id) on delete cascade,
  name          text not null,
  start_date    date,
  schedule_text text,
  sessions      integer,
  location      text,
  capacity_min  integer,
  capacity_max  integer,
  price         integer not null default 0,
  sale_price    integer,
  price_note    text,
  status        text not null default 'open' check (status in ('open','full','closed','done')),
  sort          integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists class_runs_course_idx on public.class_runs(course_id, sort);
create unique index if not exists class_runs_course_name_uq on public.class_runs(course_id, name);

-- course_applications.class_run_id
alter table public.course_applications
  add column if not exists class_run_id uuid references public.class_runs(id) on delete set null;
create index if not exists course_apps_run_idx on public.course_applications(class_run_id);

-- ─────────────────────────────────────────────────────────────
-- updated_at triggers (touch_updated_at có từ 0001)
-- ─────────────────────────────────────────────────────────────
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['courses','course_sections','course_video_assets','lessons','payments','class_runs'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;

-- ─────────────────────────────────────────────────────────────
-- RLS deny-all (không tạo policy); service_role bỏ qua RLS
-- ─────────────────────────────────────────────────────────────
alter table public.courses             enable row level security;
alter table public.course_sections     enable row level security;
alter table public.course_video_assets enable row level security;
alter table public.lessons             enable row level security;
alter table public.payments            enable row level security;
alter table public.enrollments         enable row level security;
alter table public.lesson_progress     enable row level security;
alter table public.class_runs          enable row level security;

grant all on public.courses, public.course_sections, public.course_video_assets, public.lessons,
  public.payments, public.enrollments, public.lesson_progress, public.class_runs to service_role;
grant usage, select on sequence public.payments_order_code_seq to service_role;
revoke all on public.courses, public.course_sections, public.course_video_assets, public.lessons,
  public.payments, public.enrollments, public.lesson_progress, public.class_runs from anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- SEED
-- ─────────────────────────────────────────────────────────────

-- 1) Foundation Ecommerce (offline)
insert into public.courses (slug, kind, title, subtitle, description_html, highlights, faq, price, sale_price, status, seo_title, seo_description, sort, meta)
values (
  'ecom-foundation', 'offline', 'Foundation Ecommerce',
  'Tư duy thật, Thực chiến thật. 12 buổi · 6 tuần · 100% offline tại Thanh Xuân, Hà Nội.',
  '<p>Khoá foundation về thương mại điện tử cho người mới và marketer trẻ - không dạy tool lẻ, không hứa hẹn ngắn hạn. Xây tư duy đúng từ đầu để bước vào ngành làm thật.</p><p>Lớp nhỏ 5-7 người, học trực tiếp với trainer, có bài thu hoạch sau mỗi buổi và 3 tháng mentoring 1-1 sau khoá.</p>',
  '[
    "Hiểu tư duy kinh doanh sàn TMĐT - Đọc thị trường, hành vi shopper, công thức từng sàn",
    "Tự lập được Plan 1 năm - Cho TikTok Shop + Shopee, kèm P&L chi tiết",
    "Đọc và đánh giá performance - Phân tích data -> đưa được giải pháp cơ bản",
    "Setup + vận hành full module - Một gian hàng từ 0 đến chạy ổn định",
    "Bonus: tư duy career - Apply công việc, phát triển sự nghiệp, làm việc đúng",
    "Network học viên vĩnh viễn - Zalo group hỗ trợ + connect các khoá sau"
  ]'::jsonb,
  '[
    {"q":"Khoá này phù hợp với ai?","a":"Sinh viên muốn vào ngành TMĐT, người mới đi làm chuyển sang Ecom, marketer trẻ đang làm sàn nhưng muốn nâng tư duy. Đặc biệt phù hợp nếu bạn đang muốn làm thật chứ không phải học cho biết."},
    {"q":"Khoá này KHÔNG phù hợp với ai?","a":"Người đã có hơn 3 năm Ecom expertise - nội dung sẽ quá cơ bản. Người tìm short-cut/mánh khoé. Người không cam kết được lịch 2 buổi/tuần × 6 tuần. Người muốn dạy tool lẻ thay vì tư duy."},
    {"q":"Học phí bao nhiêu?","a":"Giá gốc 6.000.000đ. Khoá 1 đang giảm còn 4.000.000đ cho cả 12 buổi, đã gồm slide, template và 3 tháng mentoring 1-1 sau khoá. Chỉ chuyển khoản sau khi quick meet và 2 bên cùng xác nhận phù hợp."},
    {"q":"Có hoàn tiền không nếu nghỉ giữa chừng?","a":"Không. Đây là trách nhiệm của người học. Đó cũng là lý do mình có quick meet 15 phút trước khi nhận tiền - để chắc chắn 2 bên cùng phù hợp và cam kết."},
    {"q":"Học xong có giới thiệu việc làm không?","a":"Không cam kết, nhưng 3 tháng mentoring sau khoá sẽ hỗ trợ định hướng career, review CV, và apply công việc. Network của mình ở UpBase + các brand đã làm có thể là cầu nối khi phù hợp."},
    {"q":"Có quay lại học khoá sau miễn phí không?","a":"Có. Học viên khoá cũ có thể tham dự lại bất kỳ buổi nào của khoá sau miễn phí, miễn là còn slot trong phòng học."},
    {"q":"Lịch học cụ thể thế nào?","a":"2 buổi/tuần × 6 tuần, buổi tối ngoài giờ hành chính. Lịch chốt sau khi đủ 5-7 học viên + quick meet xong, để align với cả nhóm. Mỗi buổi 2-3 tiếng."},
    {"q":"Địa điểm cụ thể ở đâu?","a":"Khu Thanh Xuân, Hà Nội. Chỗ cụ thể chốt sau khi đủ học viên - sẽ chọn không gian thoải mái cho lớp nhỏ 5-7 người."}
  ]'::jsonb,
  6000000, 4000000, 'published',
  'Foundation Ecommerce - Khoá học TMĐT offline Hà Nội',
  'Khoá foundation về thương mại điện tử cho người mới và marketer trẻ. 12 buổi · 6 tuần · 100% offline Thanh Xuân, Hà Nội. Lớp 5-7 người, học phí 4.000.000đ (giá gốc 6.000.000đ).',
  10,
  '{"duration_text":"12 buổi · 6 tuần · 2-3h/buổi","audience":"Sinh viên, người mới đi làm, marketer trẻ muốn làm Ecom thật","landing_path":"/ecom-foundation","accent":"#146ef5"}'::jsonb
)
on conflict (slug) do nothing;

insert into public.class_runs (course_id, name, start_date, schedule_text, sessions, location, capacity_min, capacity_max, price, sale_price, price_note, status, sort)
select c.id, 'Khoá 1', null, '2 buổi/tuần × 6 tuần · 19h-22h ngoài giờ hành chính', 12,
  'Khu Thanh Xuân, Hà Nội (chốt địa điểm sau khi đủ học viên)', 5, 7, 6000000, 4000000,
  'Khai giảng khi đủ 5 học viên. Chuyển khoản sau quick meet 15 phút.', 'open', 1
from public.courses c where c.slug = 'ecom-foundation'
on conflict (course_id, name) do nothing;

-- Giáo trình Foundation Ecommerce: section = module, lesson = buổi học (type text)
with c as (select id from public.courses where slug = 'ecom-foundation'),
mods(key, title, color, sort) as (values
  ('M1','Tư duy thị trường','#4ad6ff',1),
  ('M2','Chiến lược SP','#7da9ff',2),
  ('M3','Vận hành sàn','#a78bff',3),
  ('M4','Performance','#ed52cb',4),
  ('M5','Data & Plan','#ffae13',5),
  ('Final','Capstone','#5fffaa',6))
insert into public.course_sections (course_id, title, meta, sort)
select c.id, m.title, jsonb_build_object('key', m.key, 'color', m.color), m.sort
from c, mods m
where not exists (
  select 1 from public.course_sections s where s.course_id = c.id and s.meta->>'key' = m.key
);

with c as (select id from public.courses where slug = 'ecom-foundation'),
sess(no, mkey, week, title, html, presentation) as (values
  (1,'M1','Tuần 1 · Buổi 1','Tư duy thương mại + Sharing kinh nghiệm + Lộ trình hành trình',
   '<ul><li>Tư duy về thương mại và TMĐT trong thị trường Việt Nam hiện nay</li><li>Sharing kinh nghiệm 5+ năm thực chiến cả Agency lẫn Client</li><li>Lộ trình hành trình từ Junior -> DM Manager - bài học rút ra</li><li>Cách định hình tư duy đúng từ đầu cho người mới</li></ul>', false),
  (2,'M1','Tuần 1 · Buổi 2','Chiến lược kinh doanh đa sàn',
   '<ul><li>Thị phần & cơ cấu doanh thu các sàn TMĐT VN/SEA</li><li>So sánh đặc thù TikTok Shop · Shopee · Lazada · Website · Direct</li><li>Hành vi shopper từng kênh + customer journey omni</li><li>Cách chọn kênh ưu tiên cho từng giai đoạn brand</li></ul>', true),
  (3,'M2','Tuần 2 · Buổi 1','Chiến lược SP, phân tích đối thủ, định vị, USP, SWOT, thị trường',
   '<ul><li>Phương pháp phân tích thị trường và đối thủ</li><li>Cách build USP cho sản phẩm mới + định vị brand</li><li>SWOT thực dụng - không phải template trên slide</li><li>Case study định vị thực tế từ brand đã làm</li></ul>', false),
  (4,'M3','Tuần 2 · Buổi 2','Setup gian hàng A->Z',
   '<ul><li>Logo · Banner · Decor - chuẩn về visual identity trên sàn</li><li>Cấu trúc danh mục sản phẩm tối ưu cho conversion</li><li>Policy gian hàng: vận chuyển, đổi trả, bảo hành</li><li>Setup gian hàng từ 0 trên TikTok Shop và Shopee</li></ul>', false),
  (5,'M3','Tuần 3 · Buổi 1','Tư duy giá · Tồn kho · Điểm gian hàng',
   '<ul><li>Tư duy về phí sàn - bóc tách từng loại phí, cost thực sự là gì</li><li>Các mức giá: gốc, sale, A+, voucher · cách setup giá đúng nhịp sàn</li><li>Forecast tồn kho + tiêu chuẩn vận chuyển của sàn (SLA)</li><li>Yếu tố ảnh hưởng điểm gian hàng - Mall vs non-Mall</li><li>Tiêu chuẩn vận hành để giữ điểm gian hàng > 4.8</li></ul>', true),
  (6,'M4','Tuần 3 · Buổi 2','Traffic + thuật toán TikTok Shop & Shopee',
   '<ul><li>Các nguồn traffic của 1 gian hàng: organic, ads, KOC, live</li><li>Thuật toán phân phối TikTok Shop · Shopee Discovery</li><li>Yếu tố ảnh hưởng tới traffic - đào sâu logic</li><li>Cách tăng traffic cho gian hàng giai đoạn 0->1</li></ul>', false),
  (7,'M4','Tuần 4 · Buổi 1','Bộ chỉ số Marketing + logic sử dụng chỉ số',
   '<ul><li>Bản đồ chỉ số - chỉ số nào key, chỉ số nào supporting</li><li>Logic đọc chỉ số: tìm vấn đề từ chỉ số nào trước</li><li>Cách test chỉ số - A/B mindset thực tế</li><li>Đào sâu: từ 1 chỉ số bất thường ra được giải pháp</li></ul>', false),
  (8,'M4','Tuần 4 · Buổi 2','Setup TikTok Ads + Shopee Ads + KOC/KOL chọn lọc',
   '<ul><li>TikTok Ads: VSA · LSA · Live Ads - chọn loại nào khi nào</li><li>Shopee Ads: Search · Discovery · Affiliate - combo tối ưu</li><li>Pixel · Conversion tracking · Integrity</li><li>KOC/KOL: chọn lọc, brief, đo hiệu quả thực tế</li></ul>', true),
  (9,'M4','Tuần 5 · Buổi 1','Facebook Ads + bán hàng qua Website + Direct Sale',
   '<ul><li>Facebook Ads cho Ecom: CPAS · Catalogue · Lead Gen</li><li>Bán hàng qua Website: stack tối thiểu, conversion funnel</li><li>Direct Sale + chatbot - mô hình + cách triển khai</li><li>Khi nào nên đầu tư Web/Direct vs sàn</li></ul>', false),
  (10,'M5','Tuần 5 · Buổi 2','Lập plan tháng/quý + IMC plan thực chiến',
   '<ul><li>Cấu trúc 1 plan tháng/quý cho gian hàng - template chuẩn</li><li>Cách lên IMC plan kết hợp performance + branding</li><li>Phân bổ ngân sách theo mục tiêu growth</li><li>Kết nối plan với KPI và checkpoint</li></ul>', false),
  (11,'Final','Tuần 6 · Buổi 1','Plan 1 năm + P&L cho 1 brand thật',
   '<ul><li>Mỗi học viên trình bày Plan 1 năm cho brand mình chọn</li><li>P&L chi tiết: doanh thu mục tiêu, chi phí, profit</li><li>Trainer + lớp phản biện 1-1, đưa feedback cụ thể</li><li>Đây là sản phẩm cuối - dùng để pitch khi xin việc</li></ul>', true),
  (12,'M5','Tuần 6 · Buổi 2','Phân tích data -> giải pháp + P&L gian hàng',
   '<ul><li>Cách đọc data gian hàng theo nhịp ngày · tuần · tháng</li><li>Từ vấn đề data -> đưa giải pháp triển khai cụ thể</li><li>P&L gian hàng nâng cao - biên lợi nhuận theo SKU</li><li>Chuẩn bị tư duy cho 3 tháng mentoring sau khoá</li></ul>', false))
insert into public.lessons (section_id, slug, title, type, content_html, meta, sort)
select s.id, 'buoi-' || x.no, x.title, 'text', x.html,
  jsonb_build_object('no', x.no, 'week', x.week, 'presentation', x.presentation), x.no
from sess x
join c on true
join public.course_sections s on s.course_id = c.id and s.meta->>'key' = x.mkey
on conflict (section_id, slug) do nothing;

-- 2) Vibe Code (offline, nháp)
insert into public.courses (slug, kind, title, subtitle, description_html, highlights, faq, price, sale_price, status, sort, meta)
values (
  'vibe-code', 'offline', 'Vibe Code',
  'Tự làm sản phẩm số với AI - không cần nền tảng lập trình.',
  '<p>Nội dung đang được hoàn thiện. Kai sẽ cập nhật giáo trình, lịch học và học phí sớm.</p>',
  '["Dùng AI để dựng website và tool nhỏ cho công việc","Hiểu đủ để tự sửa, tự deploy","Làm ra 1 sản phẩm thật sau khoá"]'::jsonb,
  '[]'::jsonb, 0, null, 'draft', 20,
  '{"duration_text":"Đang cập nhật","accent":"#a78bff"}'::jsonb
)
on conflict (slug) do nothing;

-- 3) Các khoá online cũ: giữ ở trạng thái nháp, không hiện ra ngoài
insert into public.courses (slug, kind, title, subtitle, highlights, price, status, sort, meta) values
  ('tiktok-ads', 'online', 'TikTok Ads từ A-Z', 'Mini course tự học cho junior marketer',
   '["Setup TikTok Ads Manager + Business Center từ 0","Cấu trúc campaign · target audience · bidding · creative testing","Phân tích metric ROAS, CIR, CPM - biết khi nào scale, khi nào pause","Case study 3 brand thực: FMCG, Beauty, Tech"]'::jsonb,
   499000, 'draft', 100, '{"duration_text":"15 video · ~4-6h","audience":"Marketer fresher + chủ shop muốn tự chạy TikTok Ads","accent":"#ff5a72"}'::jsonb),
  ('shopee-performance', 'online', 'Shopee Performance trong 14 ngày', 'Mini course tự học',
   '["Setup gian hàng + xếp hạng category + chính sách Shopee Mall","Shopee Ads - Discovery vs Search · bidding strategy","Optimize listing: title · image · description theo Shopee algorithm","Voucher · Flash Sale · Live · KOL Affiliate - khi nào dùng cái nào"]'::jsonb,
   399000, 'draft', 110, '{"duration_text":"12 video · ~4h","audience":"Seller mới + Marketing assistant đang quản gian hàng Shopee","accent":"#ee4d2d"}'::jsonb),
  ('pnl-for-newbie', 'online', 'P&L gian hàng cho người mới', 'Mini course tự học - đọc + làm được P&L',
   '["Net Revenue -> Gross -> Contribution -> Marketing -> EBITDA: từng tầng nghĩa là gì","Phân biệt phí sàn cố định vs variable · cost mở rộng kênh","Excel template kèm theo - fill số là ra ngay","Áp dụng trên 2 case TikTok Shop + Shopee thực tế"]'::jsonb,
   299000, 'draft', 120, '{"duration_text":"8 video · ~2h","audience":"Marketer + seller mới cần đọc/làm P&L","accent":"#5fffaa"}'::jsonb),
  ('career-marketing', 'online', 'MBTI x Career - Chọn nghề Marketing đúng', 'Mini course tự học cho sinh viên + new grad',
   '["5 archetype career trong Marketing/Ecom Việt Nam - bạn fit cái nào","Lương + lộ trình thăng tiến 1-3-5 năm theo từng archetype","Skill cần học - ưu tiên gì cho 6 tháng đầu","CV template + interview question theo từng nhánh"]'::jsonb,
   299000, 'draft', 130, '{"duration_text":"10 video · ~3h","audience":"Sinh viên năm 3-4 + new grad","accent":"#a78bff"}'::jsonb)
on conflict (slug) do nothing;

notify pgrst, 'reload schema';
