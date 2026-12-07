-- PixelPort owner-only administration policies
-- Run after supabase-setup.sql in the same Supabase project.
-- The owner UUID is fixed to the verified PixelPort owner account.
-- This file uses RLS; no service-role key is used in the browser.

drop policy if exists "PixelPort owner can manage all community games" on public.community_games;
create policy "PixelPort owner can manage all community games"
  on public.community_games
  for update
  to authenticated
  using ((select auth.uid()) = 'd781af49-cead-4216-bb4b-4196be945808'::uuid)
  with check ((select auth.uid()) = 'd781af49-cead-4216-bb4b-4196be945808'::uuid);

drop policy if exists "PixelPort owner can delete any community game" on public.community_games;
create policy "PixelPort owner can delete any community game"
  on public.community_games
  for delete
  to authenticated
  using ((select auth.uid()) = 'd781af49-cead-4216-bb4b-4196be945808'::uuid);

grant select, update, delete on public.community_games to authenticated;

drop policy if exists "PixelPort owner can view game reports" on public.community_game_reports;
create policy "PixelPort owner can view game reports"
  on public.community_game_reports
  for select
  to authenticated
  using ((select auth.uid()) = 'd781af49-cead-4216-bb4b-4196be945808'::uuid);

drop policy if exists "PixelPort owner can dismiss game reports" on public.community_game_reports;
create policy "PixelPort owner can dismiss game reports"
  on public.community_game_reports
  for delete
  to authenticated
  using ((select auth.uid()) = 'd781af49-cead-4216-bb4b-4196be945808'::uuid);

grant select, delete on public.community_game_reports to authenticated;

drop policy if exists "PixelPort owner can delete any game asset" on storage.objects;
create policy "PixelPort owner can delete any game asset"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'pixelport-games'
    and (select auth.uid()) = 'd781af49-cead-4216-bb4b-4196be945808'::uuid
  );
