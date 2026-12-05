-- 0009 - Content platform: bỏ Sanity, toàn bộ nội dung nằm trong Postgres của site.
-- Idempotent: chạy lại nhiều lần không lỗi, không mất dữ liệu.
--
-- Bảng mới: posts, case_studies, products, product_testimonials (review do admin nhập),
-- testimonials, brands, timeline_items, vouchers, site_settings, media.
-- Storage: bucket `media` (public) + `private-files` (không public, file sản phẩm bán).
-- RLS bật, không có policy => anon/authenticated bị chặn hoàn toàn; server dùng service role.
--
-- Kèm: sửa schema drift video_payments (các cột payos_* dùng trong code nhưng thiếu migration).

create extension if not exists "uuid-ossp";
create extension if not exists unaccent;

-- unaccent() không IMMUTABLE nên bọc lại để dùng trong trigger/index.
create or replace function public.immutable_unaccent(text)
returns text
language sql
immutable
parallel safe
set search_path = public, extensions, pg_temp
as $$ select unaccent($1) $$;

-- ─────────────────────────────────────────────────────────────
-- 1. posts
-- ─────────────────────────────────────────────────────────────
create table if not exists public.posts (
  id               uuid primary key default uuid_generate_v4(),
  slug             text not null unique,
  title            text not null,
  excerpt          text,
  category         text,
  tags             text[] not null default '{}',
  cover_url        text,
  cover_alt        text,
  seo_title        text,
  seo_description  text,
  content_json     jsonb,                 -- TipTap/ProseMirror JSON
  content_html     text,                  -- render sẵn (heading có id)
  content_text     text,                  -- plain text (search, đếm chữ, FAQ)
  search           tsvector,
  read_time        int,
  featured         boolean not null default false,
  featured_order   int,
  status           text not null default 'draft'
    check (status in ('draft','scheduled','published')),
  published_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  view_count       int not null default 0,
  like_count       int not null default 0,
  sanity_id        text unique
);
create index if not exists posts_status_published_idx on public.posts(status, published_at desc);
create index if not exists posts_category_idx on public.posts(category);
create index if not exists posts_tags_idx on public.posts using gin(tags);
create index if not exists posts_search_idx on public.posts using gin(search);
create index if not exists posts_featured_idx on public.posts(featured_order) where featured = true;
create index if not exists posts_view_count_idx on public.posts(view_count desc);

create or replace function public.posts_search_update()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.search :=
    setweight(to_tsvector('simple', public.immutable_unaccent(lower(coalesce(new.title, '')))), 'A') ||
    setweight(to_tsvector('simple', public.immutable_unaccent(lower(array_to_string(coalesce(new.tags, '{}'), ' ')))), 'B') ||
    setweight(to_tsvector('simple', public.immutable_unaccent(lower(coalesce(new.excerpt, '')))), 'B') ||
    setweight(to_tsvector('simple', public.immutable_unaccent(lower(coalesce(new.content_text, '')))), 'C');
  return new;
end $$;

drop trigger if exists posts_search_trg on public.posts;
create trigger posts_search_trg before insert or update of title, tags, excerpt, content_text on public.posts
  for each row execute function public.posts_search_update();

drop trigger if exists posts_touch on public.posts;
create trigger posts_touch before update on public.posts
  for each row execute function public.touch_updated_at();

-- Tăng view/like nguyên tử (gọi qua supabase.rpc từ server).
create or replace function public.increment_post_counter(p_post_id uuid, p_field text, p_delta int default 1)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v int;
begin
  if p_field = 'view' then
    update public.posts set view_count = greatest(0, view_count + p_delta) where id = p_post_id returning view_count into v;
  elsif p_field = 'like' then
    update public.posts set like_count = greatest(0, like_count + p_delta) where id = p_post_id returning like_count into v;
  else
    raise exception 'invalid field %', p_field;
  end if;
  return v;
end $$;
revoke execute on function public.increment_post_counter(uuid, text, int) from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- 2. case_studies
-- ─────────────────────────────────────────────────────────────
create table if not exists public.case_studies (
  id              uuid primary key default uuid_generate_v4(),
  slug            text not null unique,
  title           text not null,
  brand           text,
  cover_url       text,
  platforms       text[] not null default '{}',
  category        text,                -- performance | team | strategy
  role            text,
  headline        text,
  headline_label  text,
  description     text,
  award           text,
  tags            text[] not null default '{}',
  sort_order      int not null default 0,
  featured        boolean not null default false,
  published       boolean not null default true,
  content_json    jsonb,
  content_html    text,
  content_text    text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  sanity_id       text unique
);
create index if not exists case_studies_order_idx on public.case_studies(sort_order);
drop trigger if exists case_studies_touch on public.case_studies;
create trigger case_studies_touch before update on public.case_studies
  for each row execute function public.touch_updated_at();

-- ─────────────────────────────────────────────────────────────
-- 3. products (shop sản phẩm số)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.products (
  id                  uuid primary key default uuid_generate_v4(),
  slug                text not null unique,
  title               text not null,
  short_description   text,
  content_json        jsonb,           -- mô tả dài (TipTap)
  content_html        text,
  bullets             text[] not null default '{}',
  price               numeric(12,2) not null default 0,
  sort_order          int not null default 0,
  active              boolean not null default true,
  category            text,            -- excel | pdf | templates | bundle
  cover_url           text,
  mockup_urls         text[] not null default '{}',
  master_file_path    text,            -- object path trong bucket private-files
  master_file_name    text,
  preview_file_url    text,            -- public (bucket media)
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  sanity_id           text unique
);
create index if not exists products_active_order_idx on public.products(active, sort_order);
drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

-- Review sản phẩm do admin nhập tay (thay productReview Sanity). UGC review vẫn ở product_reviews.
create table if not exists public.product_testimonials (
  id               uuid primary key default uuid_generate_v4(),
  product_id       uuid not null references public.products(id) on delete cascade,
  reviewer_name    text not null,
  reviewer_role    text,
  reviewer_avatar  text,
  rating           int not null default 5 check (rating between 1 and 5),
  content          text not null,
  verified         boolean not null default false,
  featured         boolean not null default false,
  review_date      timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  sanity_id        text unique
);
create index if not exists product_testimonials_product_idx on public.product_testimonials(product_id, featured desc, review_date desc);

-- ─────────────────────────────────────────────────────────────
-- 4. testimonials / brands / timeline
-- ─────────────────────────────────────────────────────────────
create table if not exists public.testimonials (
  id          uuid primary key default uuid_generate_v4(),
  name        text not null,
  role        text,
  company     text,
  avatar_url  text,
  content     text not null,
  rating      int not null default 5 check (rating between 1 and 5),
  sort_order  int not null default 0,
  published   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  sanity_id   text unique
);
create index if not exists testimonials_order_idx on public.testimonials(sort_order);
drop trigger if exists testimonials_touch on public.testimonials;
create trigger testimonials_touch before update on public.testimonials
  for each row execute function public.touch_updated_at();

create table if not exists public.brands (
  id          uuid primary key default uuid_generate_v4(),
  name        text not null,
  logo_url    text,
  url         text,
  sort_order  int not null default 0,
  featured    boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  sanity_id   text unique
);
create index if not exists brands_order_idx on public.brands(featured, sort_order);
drop trigger if exists brands_touch on public.brands;
create trigger brands_touch before update on public.brands
  for each row execute function public.touch_updated_at();

create table if not exists public.timeline_items (
  id           uuid primary key default uuid_generate_v4(),
  year         text not null,
  title        text not null,
  description  text,
  current      boolean not null default false,
  sort_order   int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  sanity_id    text unique
);
create index if not exists timeline_items_order_idx on public.timeline_items(sort_order);
drop trigger if exists timeline_items_touch on public.timeline_items;
create trigger timeline_items_touch before update on public.timeline_items
  for each row execute function public.touch_updated_at();

-- ─────────────────────────────────────────────────────────────
-- 5. vouchers (định nghĩa; lịch sử dùng vẫn ở voucher_usage)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.vouchers (
  id               uuid primary key default uuid_generate_v4(),
  code             text not null,
  display_name     text,
  description      text,
  type             text not null default 'percent' check (type in ('percent','fixed')),
  value            numeric(12,2) not null default 0,
  visibility       text not null default 'private' check (visibility in ('public','private')),
  active           boolean not null default true,
  expires_at       timestamptz,
  max_uses         int,
  used_count       int not null default 0,
  min_order_value  numeric(12,2),
  internal_note    text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  sanity_id        text unique
);
create unique index if not exists vouchers_code_upper_idx on public.vouchers(upper(code));
drop trigger if exists vouchers_touch on public.vouchers;
create trigger vouchers_touch before update on public.vouchers
  for each row execute function public.touch_updated_at();

-- Dùng voucher nguyên tử: chỉ tăng khi còn lượt + còn hạn. Trả về true nếu giữ chỗ thành công.
create or replace function public.consume_voucher(p_code text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare n int;
begin
  update public.vouchers
     set used_count = used_count + 1
   where upper(code) = upper(p_code)
     and active = true
     and (expires_at is null or expires_at > now())
     and (max_uses is null or used_count < max_uses);
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke execute on function public.consume_voucher(text) from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- 6. site_settings (đúng 1 dòng, id = 1)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.site_settings (
  id                  int primary key default 1 check (id = 1),
  name                text,
  alt_names           text[] not null default '{}',
  tagline             text,
  hero_title          text,           -- 3 dòng, tách bằng |
  hero_subtitle       text,
  email               text,
  zalo                text,
  photo_url           text,
  cv_file_url         text,
  available_for_work  boolean not null default true,
  social_links        jsonb not null default '{}'::jsonb,  -- { linkedin, facebook, tiktok, youtube, ... }
  extra               jsonb not null default '{}'::jsonb,
  updated_at          timestamptz not null default now()
);
insert into public.site_settings (id) values (1) on conflict (id) do nothing;
drop trigger if exists site_settings_touch on public.site_settings;
create trigger site_settings_touch before update on public.site_settings
  for each row execute function public.touch_updated_at();

-- ─────────────────────────────────────────────────────────────
-- 7. media (thư viện file đã upload)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.media (
  id          uuid primary key default uuid_generate_v4(),
  bucket      text not null default 'media',
  path        text not null,
  url         text,                -- URL public (null với private-files)
  mime        text,
  width       int,
  height      int,
  alt         text,
  size        bigint,
  created_by  text,                -- Clerk user id / 'migration'
  source_url  text,                -- URL gốc (vd cdn.sanity.io) để chạy lại idempotent
  created_at  timestamptz not null default now(),
  unique (bucket, path)
);
create index if not exists media_created_idx on public.media(created_at desc);
create unique index if not exists media_source_url_idx on public.media(source_url) where source_url is not null;

-- ─────────────────────────────────────────────────────────────
-- 8. Cột tham chiếu cũ (giữ tên *_sanity_id cho tương thích; từ nay lưu uuid mới dạng text)
-- ─────────────────────────────────────────────────────────────
create index if not exists order_items_product_idx on public.order_items(product_sanity_id);

-- ─────────────────────────────────────────────────────────────
-- 9. RLS deny-all cho bảng nội dung (service role bỏ qua RLS)
-- ─────────────────────────────────────────────────────────────
alter table public.posts                 enable row level security;
alter table public.case_studies          enable row level security;
alter table public.products              enable row level security;
alter table public.product_testimonials  enable row level security;
alter table public.testimonials          enable row level security;
alter table public.brands                enable row level security;
alter table public.timeline_items        enable row level security;
alter table public.vouchers              enable row level security;
alter table public.site_settings         enable row level security;
alter table public.media                 enable row level security;

-- ─────────────────────────────────────────────────────────────
-- 10. Storage buckets (supabase storage-api self-hosted)
-- ─────────────────────────────────────────────────────────────
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit)
      values ('media', 'media', true, 52428800)
      on conflict (id) do update set public = true;
    insert into storage.buckets (id, name, public, file_size_limit)
      values ('private-files', 'private-files', false, 524288000)
      on conflict (id) do update set public = false;
  else
    raise notice 'storage.buckets chưa có - bỏ qua tạo bucket (tạo sau qua storage-api).';
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- 11. Schema drift: video_payments thiếu các cột PayOS dùng trong code
--     (src/app/api/video/topup, payos-webhook, cron/payos-reconcile, tools/video/topup/[id])
-- ─────────────────────────────────────────────────────────────
alter table public.video_payments add column if not exists payos_order_code      bigint;
alter table public.video_payments add column if not exists payos_payment_link_id text;
alter table public.video_payments add column if not exists checkout_url          text;
alter table public.video_payments add column if not exists payos_account_number  text;
alter table public.video_payments add column if not exists payos_account_name    text;
alter table public.video_payments add column if not exists payos_bin             text;
create unique index if not exists video_payments_payos_order_idx
  on public.video_payments(payos_order_code) where payos_order_code is not null;
