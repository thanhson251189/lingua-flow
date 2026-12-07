-- Bật Supabase Realtime cho các bảng đồng bộ người dùng để Web và Android
-- nhận ngay tiến độ đọc, sổ từ, thống kê và sách cá nhân khi thiết bị kia cập nhật.
do $$
declare
	tbl text;
begin
	foreach tbl in array array['user_state', 'saved_words', 'books'] loop
		if not exists (
			select 1
			from pg_publication_tables
			where pubname = 'supabase_realtime'
				and schemaname = 'public'
				and tablename = tbl
		) then
			execute format('alter publication supabase_realtime add table public.%I', tbl);
		end if;
	end loop;
end $$;
