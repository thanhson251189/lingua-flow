-- Mở rộng bảng books để hỗ trợ thư viện lớn (500+ truyện) tải nhanh theo trang
-- và chống trùng lặp khi nạp dữ liệu (idempotent seed).

alter table public.books
  add column if not exists source_slug text unique,
  add column if not exists chapter_count integer not null default 1,
  add column if not exists sentence_count integer not null default 0;

create index if not exists idx_books_level_title on public.books (level, title);
create index if not exists idx_books_public_level on public.books (level) where user_id is null;
