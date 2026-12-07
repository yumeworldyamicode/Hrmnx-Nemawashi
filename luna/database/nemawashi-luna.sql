create table if not exists public.nemawashi_luna_tutorials (
  id uuid primary key default gen_random_uuid(),
  service_slug text not null default 'clear' check (service_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (char_length(title) between 2 and 140),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  summary text not null default '',
  status text not null default 'draft' check (status in ('draft','published')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(service_slug, slug)
);

create table if not exists public.nemawashi_luna_slides (
  id uuid primary key default gen_random_uuid(),
  tutorial_id uuid not null references public.nemawashi_luna_tutorials(id) on delete cascade,
  sort_order integer not null default 0 check (sort_order >= 0),
  heading text not null default '',
  body text not null default '',
  step_number integer check (step_number is null or step_number > 0),
  step_label text not null default 'Step',
  image_url text,
  image_path text,
  image_position text not null default 'right' check (image_position in ('left','right')),
  theme text not null default 'luna' check (theme in ('luna','clear')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_nm_luna_tutorials_service_status
  on public.nemawashi_luna_tutorials(service_slug, status, updated_at desc);
create index if not exists idx_nm_luna_slides_tutorial_order
  on public.nemawashi_luna_slides(tutorial_id, sort_order);

alter table public.nemawashi_luna_tutorials enable row level security;
alter table public.nemawashi_luna_slides enable row level security;

drop policy if exists "Public or staff can read Luna tutorials" on public.nemawashi_luna_tutorials;
create policy "Public or staff can read Luna tutorials"
on public.nemawashi_luna_tutorials for select to anon, authenticated
using (
  status = 'published'
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_staff = true
  )
);

drop policy if exists "Staff can create Luna tutorials" on public.nemawashi_luna_tutorials;
create policy "Staff can create Luna tutorials"
on public.nemawashi_luna_tutorials for insert to authenticated
with check (
  created_by = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_staff = true
  )
);

drop policy if exists "Staff can update Luna tutorials" on public.nemawashi_luna_tutorials;
create policy "Staff can update Luna tutorials"
on public.nemawashi_luna_tutorials for update to authenticated
using (
  exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_staff = true)
)
with check (
  exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_staff = true)
);

drop policy if exists "Staff can delete Luna tutorials" on public.nemawashi_luna_tutorials;
create policy "Staff can delete Luna tutorials"
on public.nemawashi_luna_tutorials for delete to authenticated
using (
  exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_staff = true)
);

drop policy if exists "Public or staff can read Luna slides" on public.nemawashi_luna_slides;
create policy "Public or staff can read Luna slides"
on public.nemawashi_luna_slides for select to anon, authenticated
using (
  exists (
    select 1 from public.nemawashi_luna_tutorials t
    where t.id = tutorial_id
      and (
        t.status = 'published'
        or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_staff = true)
      )
  )
);

drop policy if exists "Staff can create Luna slides" on public.nemawashi_luna_slides;
create policy "Staff can create Luna slides"
on public.nemawashi_luna_slides for insert to authenticated
with check (
  exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_staff = true)
);

drop policy if exists "Staff can update Luna slides" on public.nemawashi_luna_slides;
create policy "Staff can update Luna slides"
on public.nemawashi_luna_slides for update to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_staff = true))
with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_staff = true));

drop policy if exists "Staff can delete Luna slides" on public.nemawashi_luna_slides;
create policy "Staff can delete Luna slides"
on public.nemawashi_luna_slides for delete to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_staff = true));

grant select on public.nemawashi_luna_tutorials, public.nemawashi_luna_slides to anon, authenticated;
grant insert, update, delete on public.nemawashi_luna_tutorials, public.nemawashi_luna_slides to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nemawashi-luna-images', 'nemawashi-luna-images', true, 15728640, array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update set public = true, file_size_limit = 15728640, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read Luna tutorial images" on storage.objects;
create policy "Public read Luna tutorial images"
on storage.objects for select to anon, authenticated
using (bucket_id = 'nemawashi-luna-images');

drop policy if exists "Staff upload Luna tutorial images" on storage.objects;
create policy "Staff upload Luna tutorial images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'nemawashi-luna-images'
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_staff = true)
);

drop policy if exists "Staff update Luna tutorial images" on storage.objects;
create policy "Staff update Luna tutorial images"
on storage.objects for update to authenticated
using (
  bucket_id = 'nemawashi-luna-images'
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_staff = true)
)
with check (
  bucket_id = 'nemawashi-luna-images'
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_staff = true)
);

drop policy if exists "Staff delete Luna tutorial images" on storage.objects;
create policy "Staff delete Luna tutorial images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'nemawashi-luna-images'
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_staff = true)
);
