-- LinguaFlow MVP Schema + Row Level Security (RLS)
-- Thiết kế sẵn các trường SRS trên saved_words để mở rộng Flashcard ở v2.

create extension if not exists "pgcrypto";

create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  title text not null,
  author text not null default 'AI Studio',
  description text not null default '',
  level text not null check (level in ('A1', 'A2', 'B1', 'B2', 'C1')),
  source_lang text not null default 'en',
  target_lang text not null default 'vi',
  cover_accent text not null default 'amber',
  created_at timestamptz not null default now()
);

create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books (id) on delete cascade,
  order_index integer not null default 0,
  title text not null,
  -- Mảng JSON: [{ "id": "s1", "original": "...", "translation": "..." }]
  sentences jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.saved_words (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  word text not null,
  normalized_word text not null,
  translation text not null,
  ipa text not null default '',
  part_of_speech text not null default '',
  context_sentence text not null default '',
  book_id uuid references public.books (id) on delete set null,
  mastery_level integer not null default 0 check (mastery_level between 0 and 5),
  next_review_at timestamptz not null default now(),
  interval_days integer not null default 1,
  ease_factor real not null default 2.5,
  created_at timestamptz not null default now(),
  unique (user_id, normalized_word)
);

create table if not exists public.reading_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  chapter_id uuid references public.chapters (id) on delete set null,
  sentence_index integer not null default 0,
  percent integer not null default 0 check (percent between 0 and 100),
  updated_at timestamptz not null default now(),
  primary key (user_id, book_id)
);

create table if not exists public.word_cache (
  id uuid primary key default gen_random_uuid(),
  normalized_word text not null,
  context_hash text not null,
  source_lang text not null default 'en',
  target_lang text not null default 'vi',
  translation text not null,
  ipa text not null default '',
  part_of_speech text not null default '',
  example text not null default '',
  created_at timestamptz not null default now(),
  unique (normalized_word, context_hash, source_lang, target_lang)
);

-- Indexes cho truy vấn thường xuyên
create index if not exists idx_books_user_id on public.books (user_id);
create index if not exists idx_chapters_book_order on public.chapters (book_id, order_index);
create index if not exists idx_saved_words_user_review on public.saved_words (user_id, next_review_at);
create index if not exists idx_word_cache_lookup on public.word_cache (normalized_word, context_hash);

-- Bật RLS
alter table public.books enable row level security;
alter table public.chapters enable row level security;
alter table public.saved_words enable row level security;
alter table public.reading_progress enable row level security;
alter table public.word_cache enable row level security;

-- Chính sách bảng books: user xem được sách mẫu (user_id is null) và sách của chính mình
create policy "books_select_own_or_public" on public.books
  for select using (user_id is null or auth.uid() = user_id);

create policy "books_insert_own" on public.books
  for insert with check (auth.uid() = user_id);

create policy "books_update_own" on public.books
  for update using (auth.uid() = user_id);

create policy "books_delete_own" on public.books
  for delete using (auth.uid() = user_id);

-- Chính sách bảng chapters: kế thừa quyền truy cập từ bảng books
create policy "chapters_select_accessible_books" on public.chapters
  for select using (
    exists (
      select 1 from public.books b
      where b.id = chapters.book_id
        and (b.user_id is null or b.user_id = auth.uid())
    )
  );

create policy "chapters_mutate_own_books" on public.chapters
  for all using (
    exists (
      select 1 from public.books b
      where b.id = chapters.book_id
        and b.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.books b
      where b.id = chapters.book_id
        and b.user_id = auth.uid()
    )
  );

-- Chính sách bảng saved_words
create policy "saved_words_all_own" on public.saved_words
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Chính sách bảng reading_progress
create policy "reading_progress_all_own" on public.reading_progress
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Chính sách bảng word_cache: mọi user đã đăng nhập được đọc cache; ghi qua Edge Function (service role)
create policy "word_cache_select_authenticated" on public.word_cache
  for select to authenticated using (true);
