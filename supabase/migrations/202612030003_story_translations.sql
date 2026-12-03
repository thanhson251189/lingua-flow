-- Bảng lưu bản dịch song ngữ dùng chung cho kho 500 truyện Public Domain.
-- Dịch 1 lần qua Edge Function translate-chapter (service role) -> mọi thiết bị đọc lại tức thì.

create table if not exists public.story_translations (
  book_slug text not null,
  chapter_index integer not null,
  target_lang text not null default 'vi',
  sentences jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (book_slug, chapter_index, target_lang)
);

alter table public.story_translations enable row level security;

create policy "story_translations_select_public" on public.story_translations
  for select using (true);
