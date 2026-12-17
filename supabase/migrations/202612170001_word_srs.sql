-- FSRS-6: trạng thái thẻ SRS lưu cùng saved_words; log ôn tập append-only theo từng user.
-- Cột mới nullable nên không cần backfill; app tự migrate lười từ các field SM-2 cũ.
alter table public.saved_words
	add column if not exists srs jsonb,
	add column if not exists srs_updated_at timestamptz;

create table if not exists public.word_review_logs (
	id uuid primary key,
	user_id uuid not null references auth.users (id) on delete cascade,
	word_key text not null,
	reviewed_at timestamptz not null,
	rating smallint not null check (rating between 1 and 4),
	state_before smallint not null check (state_before between 0 and 3),
	due_before timestamptz not null,
	scheduled_days_before real not null default 0,
	elapsed_days real not null default 0,
	stability_before real not null default 0,
	difficulty_before real not null default 0,
	stability_after real not null default 0,
	difficulty_after real not null default 0,
	due_after timestamptz not null,
	scheduled_days_after real not null default 0,
	duration_ms integer,
	mode text,
	source text not null default 'manual' check (source in ('manual', 'auto')),
	early boolean not null default false,
	undone boolean not null default false,
	created_at timestamptz not null default now()
);

create index if not exists idx_word_review_logs_user_time
	on public.word_review_logs (user_id, reviewed_at desc);
create index if not exists idx_word_review_logs_user_word
	on public.word_review_logs (user_id, word_key);

alter table public.word_review_logs enable row level security;

drop policy if exists "word_review_logs_all_own" on public.word_review_logs;
create policy "word_review_logs_all_own" on public.word_review_logs
	for all using (auth.uid() = user_id)
	with check (auth.uid() = user_id);
