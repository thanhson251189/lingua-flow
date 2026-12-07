-- Bật REPLICA IDENTITY FULL cho saved_words và books để sự kiện Realtime DELETE
-- kèm bộ lọc user_id=eq.<id> gửi đủ dữ liệu (user_id, normalized_word) sang thiết bị khác.
alter table public.saved_words replica identity full;
alter table public.books replica identity full;
