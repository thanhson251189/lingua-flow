-- Tách hạn mức AI theo từng tính năng (word / chapter / story) để tra 50 từ không khóa tạo truyện.
-- Giữ nguyên bảng ai_usage cũ và RPC consume_ai_quota cho tương thích ngược.

create table if not exists public.ai_usage_by_feature (
	user_id uuid not null references auth.users (id) on delete cascade,
	usage_day date not null default current_date,
	feature text not null check (feature in ('word', 'chapter', 'story')),
	calls integer not null default 0,
	primary key (user_id, usage_day, feature)
);

alter table public.ai_usage_by_feature enable row level security;

drop policy if exists "ai_usage_by_feature_select_own" on public.ai_usage_by_feature;
create policy "ai_usage_by_feature_select_own" on public.ai_usage_by_feature
	for select using (auth.uid() = user_id);

create or replace function public.consume_ai_quota_by_feature(
	p_feature text,
	p_limit integer default 300
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
	current_calls integer;
begin
	if auth.uid() is null then
		raise exception 'unauthenticated';
	end if;

	insert into public.ai_usage_by_feature (user_id, usage_day, feature, calls)
	values (auth.uid(), current_date, p_feature, 1)
	on conflict (user_id, usage_day, feature)
	do update set calls = public.ai_usage_by_feature.calls + 1
	returning calls into current_calls;

	if current_calls > p_limit then
		raise exception 'ai_quota_exceeded';
	end if;

	return greatest(p_limit - current_calls, 0);
end;
$$;

revoke all on function public.consume_ai_quota_by_feature(text, integer) from public;
grant execute on function public.consume_ai_quota_by_feature(text, integer) to authenticated;
