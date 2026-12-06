create table if not exists public.nemawashi_radio_stations (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check(char_length(name) between 2 and 80), slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 description text not null default '', banner_url text, avatar_url text, genre text not null default 'Mixed',
 is_published boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.nemawashi_radio_station_songs (
 id uuid primary key default gen_random_uuid(), station_id uuid not null references public.nemawashi_radio_stations(id) on delete cascade,
 song_id uuid not null references public.in_music_home_songs(id) on delete cascade, sort_order integer not null default 0,
 enabled boolean not null default true, unique(station_id,song_id)
);
create table if not exists public.nemawashi_radio_station_artists (
 id uuid primary key default gen_random_uuid(), station_id uuid not null references public.nemawashi_radio_stations(id) on delete cascade,
 home_artist_id uuid not null references public.in_music_home_artists(id) on delete cascade, enabled boolean not null default true,
 unique(station_id,home_artist_id)
);
create table if not exists public.nemawashi_radio_station_specials (
 id uuid primary key default gen_random_uuid(), station_id uuid not null references public.nemawashi_radio_stations(id) on delete cascade,
 dem_slug text not null, label text not null default 'Special DEM', starts_at timestamptz, ends_at timestamptz,
 enabled boolean not null default true, unique(station_id,dem_slug)
);
create table if not exists public.nemawashi_radio_artist_highlights (
 id uuid primary key default gen_random_uuid(), station_id uuid not null references public.nemawashi_radio_stations(id) on delete cascade,
 home_artist_id uuid not null references public.in_music_home_artists(id) on delete cascade,
 day_of_week smallint not null check(day_of_week between 0 and 6), unique(station_id,home_artist_id,day_of_week)
);
create index if not exists idx_nm_radio_stations_owner on public.nemawashi_radio_stations(owner_id);
create index if not exists idx_nm_radio_stations_public on public.nemawashi_radio_stations(is_published,updated_at desc);
create index if not exists idx_nm_radio_station_songs_station on public.nemawashi_radio_station_songs(station_id,sort_order);
create index if not exists idx_nm_radio_station_artists_station on public.nemawashi_radio_station_artists(station_id);
create index if not exists idx_nm_radio_specials_station on public.nemawashi_radio_station_specials(station_id,enabled);
create index if not exists idx_nm_radio_highlights_day on public.nemawashi_radio_artist_highlights(station_id,day_of_week);
alter table public.nemawashi_radio_stations enable row level security;
alter table public.nemawashi_radio_station_songs enable row level security;
alter table public.nemawashi_radio_station_artists enable row level security;
alter table public.nemawashi_radio_station_specials enable row level security;
alter table public.nemawashi_radio_artist_highlights enable row level security;
drop policy if exists "Public or owner can view radio stations" on public.nemawashi_radio_stations;
create policy "Public or owner can view radio stations" on public.nemawashi_radio_stations for select to anon,authenticated using(is_published or owner_id=(select auth.uid()));
drop policy if exists "Owners create radio stations" on public.nemawashi_radio_stations;
create policy "Owners create radio stations" on public.nemawashi_radio_stations for insert to authenticated with check(owner_id=(select auth.uid()));
drop policy if exists "Owners update radio stations" on public.nemawashi_radio_stations;
create policy "Owners update radio stations" on public.nemawashi_radio_stations for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
drop policy if exists "Owners delete radio stations" on public.nemawashi_radio_stations;
create policy "Owners delete radio stations" on public.nemawashi_radio_stations for delete to authenticated using(owner_id=(select auth.uid()));
do $$
declare t text;
begin
 foreach t in array array['nemawashi_radio_station_songs','nemawashi_radio_station_artists','nemawashi_radio_station_specials','nemawashi_radio_artist_highlights'] loop
  execute format('drop policy if exists %I on public.%I','Public or owner can view '||t,t);
  execute format('create policy %I on public.%I for select to anon,authenticated using(exists(select 1 from public.nemawashi_radio_stations s where s.id=station_id and (s.is_published or s.owner_id=(select auth.uid()))))','Public or owner can view '||t,t);
  execute format('drop policy if exists %I on public.%I','Owners manage '||t,t);
  execute format('create policy %I on public.%I for all to authenticated using(exists(select 1 from public.nemawashi_radio_stations s where s.id=station_id and s.owner_id=(select auth.uid()))) with check(exists(select 1 from public.nemawashi_radio_stations s where s.id=station_id and s.owner_id=(select auth.uid())))','Owners manage '||t,t);
 end loop;
end $$;
grant select on public.nemawashi_radio_stations,public.nemawashi_radio_station_songs,public.nemawashi_radio_station_artists,public.nemawashi_radio_station_specials,public.nemawashi_radio_artist_highlights to anon,authenticated;
grant insert,update,delete on public.nemawashi_radio_stations,public.nemawashi_radio_station_songs,public.nemawashi_radio_station_artists,public.nemawashi_radio_station_specials,public.nemawashi_radio_artist_highlights to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('nemawashi-radio-artwork','nemawashi-radio-artwork',true,12582912,array['image/jpeg','image/png','image/webp']) on conflict(id) do update set public=true,file_size_limit=12582912,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Public read radio artwork" on storage.objects;
create policy "Public read radio artwork" on storage.objects for select to anon,authenticated using(bucket_id='nemawashi-radio-artwork');
drop policy if exists "Users upload their radio artwork" on storage.objects;
create policy "Users upload their radio artwork" on storage.objects for insert to authenticated with check(bucket_id='nemawashi-radio-artwork' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users update their radio artwork" on storage.objects;
create policy "Users update their radio artwork" on storage.objects for update to authenticated using(bucket_id='nemawashi-radio-artwork' and (storage.foldername(name))[1]=(select auth.uid())::text) with check(bucket_id='nemawashi-radio-artwork' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users delete their radio artwork" on storage.objects;
create policy "Users delete their radio artwork" on storage.objects for delete to authenticated using(bucket_id='nemawashi-radio-artwork' and (storage.foldername(name))[1]=(select auth.uid())::text);
