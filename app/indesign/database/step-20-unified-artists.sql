-- Step 20: consolidate licensed Hrmnx artists into public.artists.
-- The old UUIDs are retained on the matching artists rows for traceability.
begin;

alter table public.artists
  add column if not exists is_in_home_artist boolean not null default false,
  add column if not exists in_home_artist_type text,
  add column if not exists in_home_is_active boolean not null default true,
  add column if not exists in_music_home_legacy_id uuid;

do $$
begin
  if (select count(*) from public.in_music_home_artists) <>
     (select count(*) from public.in_music_home_artists h join public.artists a on a.slug = h.slug) then
    raise exception 'Every In-Home Artist must match exactly one existing artists.slug before migration.';
  end if;
end $$;

update public.artists a
set is_in_home_artist = true,
    in_home_artist_type = case when lower(a.slug) = 'seiun' then 'group' else h.artist_type end,
    in_home_is_active = h.is_active,
    in_music_home_legacy_id = h.id,
    description = coalesce(nullif(a.description, ''), nullif(h.description, '')),
    avatar_url = coalesce(a.avatar_url, h.avatar_url)
from public.in_music_home_artists h
where a.slug = h.slug;

alter table public.artists alter column in_home_artist_type set default 'solo';

alter table public.artists
  add constraint artists_in_home_artist_type_check
  check (in_home_artist_type is null or in_home_artist_type in ('solo','group'));

create unique index if not exists artists_in_music_home_legacy_id_uidx
  on public.artists(in_music_home_legacy_id)
  where in_music_home_legacy_id is not null;

-- Add canonical bigint artist references and map the previous UUIDs.
alter table public.in_music_home_artist_credits add column artist_id bigint;
alter table public.in_music_home_releases add column artist_id bigint;
alter table public.in_music_home_songs add column artist_id bigint;
alter table public.nemawashi_radio_station_artists add column artist_id bigint;
alter table public.nemawashi_radio_artist_highlights add column artist_id bigint;
alter table public.oco_releases add column artist_id bigint;

update public.in_music_home_artist_credits c set artist_id = a.id
from public.artists a where a.in_music_home_legacy_id = c.home_artist_id;
update public.in_music_home_releases r set artist_id = a.id
from public.artists a where a.in_music_home_legacy_id = r.home_artist_id;
update public.in_music_home_songs s set artist_id = a.id
from public.artists a where a.in_music_home_legacy_id = s.home_artist_id;
update public.nemawashi_radio_station_artists r set artist_id = a.id
from public.artists a where a.in_music_home_legacy_id = r.home_artist_id;
update public.nemawashi_radio_artist_highlights h set artist_id = a.id
from public.artists a where a.in_music_home_legacy_id = h.home_artist_id;
update public.oco_releases r set artist_id = a.id
from public.artists a where a.in_music_home_legacy_id = r.home_artist_id;

do $$
begin
  if exists(select 1 from public.in_music_home_artist_credits where artist_id is null)
  or exists(select 1 from public.in_music_home_releases where artist_id is null)
  or exists(select 1 from public.in_music_home_songs where artist_id is null)
  or exists(select 1 from public.nemawashi_radio_station_artists where artist_id is null)
  or exists(select 1 from public.nemawashi_radio_artist_highlights where artist_id is null)
  or exists(select 1 from public.oco_releases where artist_id is null) then
    raise exception 'Artist ID mapping incomplete; no legacy relationships have been removed.';
  end if;
end $$;

-- These are trigger-only SECURITY DEFINER functions, not public RPC endpoints.
revoke execute on function public.in_music_generate_home_artist_songs() from public, anon, authenticated;
revoke execute on function public.oco_sync_clear_catalogue() from public, anon, authenticated;

-- Update the unified search index to source artist identities from public.artists.
create or replace view public.shimei_archive_search with (security_invoker = true) as
 SELECT 'person'::text AS category_id, 'profiles'::text AS source_table,
    p.id::text AS source_record_id,
    COALESCE(NULLIF(p.display_name, ''::text), p.username) AS display_title,
    COALESCE(p.username, ''::text) AS display_subtitle,
    COALESCE(p.bio, ''::text) AS summary, NULL::text AS entry_url
   FROM profiles p WHERE p.profile_type = 'user'::text
UNION ALL
 SELECT 'story'::text, 'kiki_news_posts'::text, n.id::text, n.title,
    COALESCE(n.subtitle, ''::text), ''::text, NULL::text
   FROM kiki_news_posts n WHERE n.is_published = true
UNION ALL
 SELECT 'post'::text, 'posts'::text, po.id::text,
    COALESCE(NULLIF(po.title, ''::text), 'KiKi post #'::text || po.id::text),
    COALESCE(p.username, ''::text), "left"(po.content, 240), NULL::text
   FROM posts po LEFT JOIN profiles p ON p.id = po.author_id
UNION ALL
 SELECT 'demo'::text, 'indesign_dems'::text, d.id::text, d.title, d.artist,
    COALESCE(d.description, ''::text), NULL::text
   FROM indesign_dems d
  WHERE d.visibility = 'public'::text AND d.is_public = true
    AND (d.scheduled_at IS NULL OR d.scheduled_at <= now())
UNION ALL
 SELECT 'demo'::text, 'song_demos'::text, sd.id::text, sd.title,
    COALESCE(a.name, ''::text), sd.demo_type, NULL::text
   FROM song_demos sd LEFT JOIN artists a ON a.id = sd.artist_id
  WHERE sd.visibility = 'public'::text
    AND sd.status = ANY (ARRAY['published'::text,'poll_active'::text,'poll_ended'::text,'under_review'::text,'approved'::text,'released'::text])
UNION ALL
 SELECT 'artist'::text, 'artists'::text, a.id::text, a.name,
    COALESCE(a.in_home_artist_type,''::text), COALESCE(a.description,''::text), NULL::text
   FROM artists a WHERE a.is_in_home_artist = true AND a.in_home_is_active = true
UNION ALL
 SELECT 'songwriter'::text, 'profiles'::text, p.id::text,
    COALESCE(NULLIF(p.display_name, ''::text), p.username),
    COALESCE(p.username, ''::text), COALESCE(p.bio, ''::text), NULL::text
   FROM profiles p WHERE p.profile_type = ANY (ARRAY['songwriter'::text,'composer'::text])
UNION ALL
 SELECT 'song'::text, 'in_music_home_songs'::text, s.id::text, s.title,
    a.name, COALESCE(s.dem_slug, ''::text), NULL::text
   FROM in_music_home_songs s JOIN artists a ON a.id = s.artist_id
UNION ALL
 SELECT 'album'::text, 'in_music_home_releases'::text, r.id::text, r.title,
    a.name, COALESCE(r.description, ''::text), NULL::text
   FROM in_music_home_releases r JOIN artists a ON a.id = r.artist_id
  WHERE lower(r.release_type) = ANY (ARRAY['album'::text,'full album'::text]);

-- Remove old UUID constraints before replacing the FK columns.
alter table public.in_music_home_artist_credits drop constraint in_music_home_artist_credits_home_artist_id_fkey;
alter table public.in_music_home_artist_credits drop constraint in_music_home_artist_credits_dem_slug_home_artist_id_credit_key;
alter table public.in_music_home_releases drop constraint in_music_home_releases_home_artist_id_fkey;
alter table public.in_music_home_songs drop constraint in_music_home_songs_home_artist_id_fkey;
alter table public.in_music_home_songs drop constraint in_music_home_songs_home_artist_id_dem_slug_key;
alter table public.nemawashi_radio_station_artists drop constraint nemawashi_radio_station_artists_home_artist_id_fkey;
alter table public.nemawashi_radio_station_artists drop constraint nemawashi_radio_station_artists_station_id_home_artist_id_key;
alter table public.nemawashi_radio_artist_highlights drop constraint nemawashi_radio_artist_highlights_home_artist_id_fkey;
alter table public.nemawashi_radio_artist_highlights drop constraint nemawashi_radio_artist_highli_station_id_home_artist_id_day_key;
alter table public.oco_releases drop constraint oco_releases_home_artist_id_fkey;

alter table public.in_music_home_artist_credits drop column home_artist_id;
alter table public.in_music_home_releases drop column home_artist_id;
alter table public.in_music_home_songs drop column home_artist_id;
alter table public.nemawashi_radio_station_artists drop column home_artist_id;
alter table public.nemawashi_radio_artist_highlights drop column home_artist_id;
alter table public.oco_releases drop column home_artist_id;

alter table public.in_music_home_artist_credits alter column artist_id set not null;
alter table public.in_music_home_releases alter column artist_id set not null;
alter table public.in_music_home_songs alter column artist_id set not null;
alter table public.nemawashi_radio_station_artists alter column artist_id set not null;
alter table public.nemawashi_radio_artist_highlights alter column artist_id set not null;
alter table public.oco_releases alter column artist_id set not null;

alter table public.in_music_home_artist_credits
  add constraint in_music_home_artist_credits_artist_id_fkey foreign key (artist_id) references public.artists(id) on delete cascade,
  add constraint in_music_home_artist_credits_dem_slug_artist_id_credit_key unique (dem_slug,artist_id,credit_role);
alter table public.in_music_home_releases
  add constraint in_music_home_releases_artist_id_fkey foreign key (artist_id) references public.artists(id) on delete cascade;
alter table public.in_music_home_songs
  add constraint in_music_home_songs_artist_id_fkey foreign key (artist_id) references public.artists(id) on delete cascade,
  add constraint in_music_home_songs_artist_id_dem_slug_key unique (artist_id,dem_slug);
alter table public.nemawashi_radio_station_artists
  add constraint nemawashi_radio_station_artists_artist_id_fkey foreign key (artist_id) references public.artists(id) on delete cascade,
  add constraint nemawashi_radio_station_artists_station_id_artist_id_key unique (station_id,artist_id);
alter table public.nemawashi_radio_artist_highlights
  add constraint nemawashi_radio_artist_highlights_artist_id_fkey foreign key (artist_id) references public.artists(id) on delete cascade,
  add constraint nemawashi_radio_artist_highlights_station_id_artist_id_day_key unique (station_id,artist_id,day_of_week);
alter table public.oco_releases
  add constraint oco_releases_artist_id_fkey foreign key (artist_id) references public.artists(id) on delete restrict;

-- Preserve the existing In-Home Artist management permission, scoped to licensed artists only.
drop policy if exists "Cinnasugar can manage licensed artists" on public.artists;
create policy "Cinnasugar can manage licensed artists"
on public.artists for all to authenticated
using (lower(auth.jwt()->>'email') = 'mollyatkashi@gmail.com' and is_in_home_artist = true)
with check (lower(auth.jwt()->>'email') = 'mollyatkashi@gmail.com' and is_in_home_artist = true);

-- Keep DEM-to-artist song generation working with canonical artist IDs.
create or replace function public.in_music_generate_home_artist_songs()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.visibility = 'public' then
    insert into public.in_music_home_songs(artist_id,title,dem_slug)
    select c.artist_id,new.title,new.slug
    from public.in_music_home_artist_credits c
    join public.artists a on a.id=c.artist_id
      and a.is_in_home_artist = true
      and a.in_home_is_active = true
    where c.dem_slug=new.slug and c.credit_role in ('artist','vocalist')
    on conflict (artist_id,dem_slug) do nothing;
  end if;
  return new;
end; $$;

-- Keep OCO distribution mirrored into Clear using the canonical artist ID.
create or replace function public.oco_sync_clear_catalogue()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $function$
begin
  if new.status = 'distributed' and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    insert into public.in_music_home_songs(id,artist_id,release_id,title,dem_slug,synced_lyrics,oco_track_id,oco_release_id)
    select gen_random_uuid(),new.artist_id,null,t.title,null,t.synced_lyrics,t.id,new.id
    from public.oco_release_tracks t where t.release_id=new.id
    on conflict (oco_track_id) where oco_track_id is not null
    do update set title=excluded.title,synced_lyrics=excluded.synced_lyrics,
      artist_id=excluded.artist_id,oco_release_id=excluded.oco_release_id;
  elsif new.status <> 'distributed' and old.status = 'distributed' then
    delete from public.in_music_home_songs where oco_release_id=new.id;
  end if;
  return new;
end $function$;

-- Remove obsolete policy dependencies on the former home-artist table.
drop policy if exists "Verified artists can create their Clear profile" on public.clear_artist_profiles;
create policy "Verified artists can create their Clear profile"
on public.clear_artist_profiles for insert to authenticated
with check (
 user_id=(select auth.uid()) and (
  exists(select 1 from public.in_music_verified_artists v where v.user_id=(select auth.uid()) and v.verified=true and lower(trim(both '-' from regexp_replace(v.artist_name,'[^a-zA-Z0-9]+','-','g')))=clear_artist_profiles.artist_slug)
  or exists(select 1 from public.artist_users au join public.artists a on a.id=au.artist_id where au.user_id=(select auth.uid()) and a.slug=clear_artist_profiles.artist_slug)
  or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.profile_type in ('artist','producer') and lower(trim(both '-' from regexp_replace(p.username,'[^a-zA-Z0-9]+','-','g')))=clear_artist_profiles.artist_slug)
  or exists(select 1 from public.indesign_producer_submissions ps join public.profiles p on p.id=ps.submitter_id where ps.submitter_id=(select auth.uid()) and lower(trim(both '-' from regexp_replace(p.username,'[^a-zA-Z0-9]+','-','g')))=clear_artist_profiles.artist_slug)
  or exists(select 1 from public.profiles p join public.artists a on lower(p.username)=lower(a.slug) where p.id=(select auth.uid()) and a.slug=clear_artist_profiles.artist_slug)
 )
);
drop policy if exists "Artists can update their own Clear profile" on public.clear_artist_profiles;
create policy "Artists can update their own Clear profile"
on public.clear_artist_profiles for update to authenticated
using (
 user_id=(select auth.uid()) and (
  exists(select 1 from public.in_music_verified_artists v where v.user_id=(select auth.uid()) and v.verified=true and lower(trim(both '-' from regexp_replace(v.artist_name,'[^a-zA-Z0-9]+','-','g')))=clear_artist_profiles.artist_slug)
  or exists(select 1 from public.artist_users au join public.artists a on a.id=au.artist_id where au.user_id=(select auth.uid()) and a.slug=clear_artist_profiles.artist_slug)
  or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.profile_type in ('artist','producer') and lower(trim(both '-' from regexp_replace(p.username,'[^a-zA-Z0-9]+','-','g')))=clear_artist_profiles.artist_slug)
  or exists(select 1 from public.indesign_producer_submissions ps join public.profiles p on p.id=ps.submitter_id where ps.submitter_id=(select auth.uid()) and lower(trim(both '-' from regexp_replace(p.username,'[^a-zA-Z0-9]+','-','g')))=clear_artist_profiles.artist_slug)
  or exists(select 1 from public.profiles p join public.artists a on lower(p.username)=lower(a.slug) where p.id=(select auth.uid()) and a.slug=clear_artist_profiles.artist_slug)
 )
)
with check (
 user_id=(select auth.uid()) and (
  exists(select 1 from public.in_music_verified_artists v where v.user_id=(select auth.uid()) and v.verified=true and lower(trim(both '-' from regexp_replace(v.artist_name,'[^a-zA-Z0-9]+','-','g')))=clear_artist_profiles.artist_slug)
  or exists(select 1 from public.artist_users au join public.artists a on a.id=au.artist_id where au.user_id=(select auth.uid()) and a.slug=clear_artist_profiles.artist_slug)
  or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.profile_type in ('artist','producer') and lower(trim(both '-' from regexp_replace(p.username,'[^a-zA-Z0-9]+','-','g')))=clear_artist_profiles.artist_slug)
  or exists(select 1 from public.indesign_producer_submissions ps join public.profiles p on p.id=ps.submitter_id where ps.submitter_id=(select auth.uid()) and lower(trim(both '-' from regexp_replace(p.username,'[^a-zA-Z0-9]+','-','g')))=clear_artist_profiles.artist_slug)
  or exists(select 1 from public.profiles p join public.artists a on lower(p.username)=lower(a.slug) where p.id=(select auth.uid()) and a.slug=clear_artist_profiles.artist_slug)
 )
);
drop policy if exists "Artists can upload own Clear artwork" on storage.objects;
create policy "Artists can upload own Clear artwork"
on storage.objects for insert to authenticated
with check (
 bucket_id='clear-artist-artwork'
 and (storage.foldername(name))[1]=(select auth.uid())::text
 and (
  exists(select 1 from public.in_music_verified_artists v where v.user_id=(select auth.uid()) and v.verified=true)
  or exists(select 1 from public.artist_users au where au.user_id=(select auth.uid()))
  or exists(select 1 from public.indesign_producer_submissions ps where ps.submitter_id=(select auth.uid()))
  or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.profile_type in ('artist','producer'))
  or exists(select 1 from public.profiles p join public.artists a on lower(p.username)=lower(a.slug) where p.id=(select auth.uid()))
 )
);

-- The former table is no longer an identity source; its UUIDs are retained on artists.
drop table public.in_music_home_artists;

commit;
