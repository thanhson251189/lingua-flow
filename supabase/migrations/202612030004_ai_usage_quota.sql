-- Hạn mức gọi AI theo ngày cho từng user, chống lạm dụng quota Gemini.
-- Client không được ghi trực tiếp; mọi thao tác đi qua RPC consume_ai_quota.

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  usage_day date not null default current_date,
  calls integer not null default 0,
  primary key (user_id, usage_day)
);

alter table public.ai_usage enable row level security;

-- Chỉ cho user xem hạn mức của chính mình; không có policy insert/update để tránh tự nâng quota.
create policy "ai_usage_select_own" on public.ai_usage
  for select using (auth.uid() = user_id);

create or replace function public.consume_ai_quota(p_limit integer default 300)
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

  insert into public.ai_usage (user_id, usage_day, calls)
  values (auth.uid(), current_date, 1)
  on conflict (user_id, usage_day)
  do update set calls = public.ai_usage.calls + 1
  returning calls into current_calls;

  if current_calls > p_limit then
    raise exception 'ai_quota_exceeded';
  end if;

  return greatest(p_limit - current_calls, 0);
end;
$$;

revoke all on function public.consume_ai_quota(integer) from public;
grant execute on function public.consume_ai_quota(integer) to authenticated;
