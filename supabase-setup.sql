-- PixelPort Community backend setup
-- Run this whole script once in Supabase Dashboard > SQL Editor.
-- It creates a public HTML-game catalogue and a public storage bucket.
-- Accounts/passwords are handled by Supabase Auth (not by this table).

create extension if not exists pgcrypto;

create table if not exists public.community_games (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  creator_name text not null default 'PixelPort Player' check (char_length(creator_name) between 1 and 32),
  title text not null check (char_length(title) between 2 and 60),
  description text not null default '' check (char_length(description) <= 280),
  category text not null default 'arcade' check (category in ('arcade','action','puzzle','strategy','casual','other')),
  storage_path text not null unique,
  file_size integer not null check (file_size > 0 and file_size <= 2097152),
  created_at timestamptz not null default now(),
  show_in_arcade boolean not null default true,
  cover_image_path text
);

alter table public.community_games add column if not exists show_in_arcade boolean not null default true;
alter table public.community_games add column if not exists cover_image_path text;

create index if not exists community_games_created_at_idx
  on public.community_games (created_at desc);
create index if not exists community_games_creator_idx
  on public.community_games (creator_id);

grant usage on schema public to anon, authenticated;

alter table public.community_games enable row level security;

drop policy if exists "Anyone can view community games" on public.community_games;
create policy "Anyone can view community games"
  on public.community_games for select
  using (true);

drop policy if exists "Players can publish their own games" on public.community_games;
create policy "Players can publish their own games"
  on public.community_games for insert
  to authenticated
  with check (auth.uid() = creator_id);

drop policy if exists "Players can edit their own games" on public.community_games;
create policy "Players can edit their own games"
  on public.community_games for update
  to authenticated
  using (auth.uid() = creator_id)
  with check (auth.uid() = creator_id);

drop policy if exists "Players can remove their own games" on public.community_games;
create policy "Players can remove their own games"
  on public.community_games for delete
  to authenticated
  using (auth.uid() = creator_id);

-- Grant only the table operations allowed by the policies above.
grant select on public.community_games to anon, authenticated;
grant insert, update, delete on public.community_games to authenticated;

-- Public bucket: uploaded HTML files are intentionally downloadable so the
-- gallery can run them. They are only executed inside a sandboxed iframe.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pixelport-games', 'pixelport-games', true, 2097152, array['text/html','application/xhtml+xml','image/png','image/jpeg','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can read PixelPort game files" on storage.objects;
create policy "Public can read PixelPort game files"
  on storage.objects for select
  using (bucket_id = 'pixelport-games');

drop policy if exists "Players can upload into their own folder" on storage.objects;
create policy "Players can upload into their own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'pixelport-games'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Players can update files in their own folder" on storage.objects;
create policy "Players can update files in their own folder"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'pixelport-games'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'pixelport-games'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Players can delete files in their own folder" on storage.objects;
create policy "Players can delete files in their own folder"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'pixelport-games'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Reports are private to the reporter on insert (for anti-spam) and are
-- inspectable by the site owner in the Supabase dashboard.
create table if not exists public.community_game_reports (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.community_games(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null default 'inappropriate_or_broken'
    check (reason in ('inappropriate_or_broken','copyright_concern','other')),
  created_at timestamptz not null default now(),
  unique (game_id, reporter_id)
);

grant insert on public.community_game_reports to authenticated;

alter table public.community_game_reports enable row level security;
drop policy if exists "Signed-in players can report games" on public.community_game_reports;
create policy "Signed-in players can report games"
  on public.community_game_reports for insert
  to authenticated
  with check (auth.uid() = reporter_id);