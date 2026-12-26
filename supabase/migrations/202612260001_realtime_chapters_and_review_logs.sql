-- Bổ sung chapters và word_review_logs vào supabase_realtime (idempotent).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'chapters'
    ) then
      alter publication supabase_realtime add table public.chapters;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'word_review_logs'
    ) then
      alter publication supabase_realtime add table public.word_review_logs;
    end if;
  end if;
end $$;
