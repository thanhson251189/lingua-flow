-- Trạng thái học tập dạng JSON theo người dùng (hiện dùng cho tiến độ khóa học EWA).
-- Mỗi người dùng chỉ đọc/ghi được bản ghi của mình; app vẫn chạy bình thường nếu không có bảng này.
create table if not exists public.user_state (
	user_id uuid not null references auth.users (id) on delete cascade,
	key text not null,
	data jsonb not null default '{}'::jsonb,
	updated_at timestamptz not null default now(),
	primary key (user_id, key)
);

alter table public.user_state enable row level security;

drop policy if exists "user_state_select_own" on public.user_state;
create policy "user_state_select_own" on public.user_state
	for select using (auth.uid() = user_id);

drop policy if exists "user_state_upsert_own" on public.user_state;
create policy "user_state_upsert_own" on public.user_state
	for insert with check (auth.uid() = user_id);

drop policy if exists "user_state_update_own" on public.user_state;
create policy "user_state_update_own" on public.user_state
	for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "user_state_delete_own" on public.user_state;
create policy "user_state_delete_own" on public.user_state
	for delete using (auth.uid() = user_id);

create index if not exists user_state_updated_at_idx on public.user_state (updated_at desc);
