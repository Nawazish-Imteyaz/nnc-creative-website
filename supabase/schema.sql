-- NNC.CREATIVE portfolio database + Row Level Security
-- Run this entire file in Supabase Dashboard -> SQL Editor -> New query.

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  description text,
  project_details text,
  client_name text,
  category_id uuid references public.categories(id) on delete set null,
  media_url text not null,
  media_path text not null,
  media_type text not null check (media_type in ('image','video')),
  is_featured boolean not null default false,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists projects_public_listing_idx
  on public.projects (is_published, is_featured desc, sort_order, created_at desc);
create index if not exists projects_category_idx on public.projects (category_id);

-- Runs with the function owner's permissions so RLS checks do not recurse
-- through admin_users. The only admin assignment is made manually in SQL Editor.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = auth.uid()
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

grant usage on schema public to anon, authenticated;
grant select on public.categories to anon, authenticated;
revoke insert, update, delete on public.projects, public.categories from anon;
grant select on public.projects to anon, authenticated;
grant insert, update, delete on public.projects, public.categories to authenticated;
grant select on public.admin_users to authenticated;

alter table public.admin_users enable row level security;
alter table public.categories enable row level security;
alter table public.projects enable row level security;

drop policy if exists "Admin can read own allow-list row" on public.admin_users;
create policy "Admin can read own allow-list row"
  on public.admin_users for select to authenticated
  using (user_id = auth.uid());

-- Categories are public to read; only allow-listed admins can change them.
drop policy if exists "Anyone can read categories" on public.categories;
create policy "Anyone can read categories"
  on public.categories for select to anon, authenticated using (true);
drop policy if exists "Admins manage categories" on public.categories;
create policy "Admins manage categories"
  on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Public visitors only see published projects. Admins can manage all projects.
drop policy if exists "Public can read published projects" on public.projects;
create policy "Public can read published projects"
  on public.projects for select to anon, authenticated
  using (is_published = true or public.is_admin());
drop policy if exists "Admins manage projects" on public.projects;
create policy "Admins manage projects"
  on public.projects for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Public-read bucket for portfolio media; writing/deleting still requires admin status.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'portfolio',
  'portfolio',
  true,
  52428800,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view portfolio media" on storage.objects;
create policy "Public can view portfolio media"
  on storage.objects for select to authenticated
  using (bucket_id = 'portfolio' and public.is_admin());
drop policy if exists "Admins upload portfolio media" on storage.objects;
create policy "Admins upload portfolio media"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'portfolio' and public.is_admin());
drop policy if exists "Admins update portfolio media" on storage.objects;
create policy "Admins update portfolio media"
  on storage.objects for update to authenticated
  using (bucket_id = 'portfolio' and public.is_admin())
  with check (bucket_id = 'portfolio' and public.is_admin());
drop policy if exists "Admins delete portfolio media" on storage.objects;
create policy "Admins delete portfolio media"
  on storage.objects for delete to authenticated
  using (bucket_id = 'portfolio' and public.is_admin());

insert into public.categories (name, slug) values
  ('Graphic Design', 'graphic-design'),
  ('Video Editing', 'video-editing'),
  ('Website Development', 'website-development'),
  ('AI & AI Automation', 'ai-automation'),
  ('Social Media', 'social-media'),
  ('SEO', 'seo'),
  ('Digital Marketing', 'digital-marketing'),
  ('Performance Marketing', 'performance-marketing'),
  ('Branding', 'branding')
on conflict (slug) do nothing;

-- IMPORTANT: After creating your admin Auth user in the Supabase Dashboard,
-- copy that user's UUID and run this separately (replace the example UUID):
-- insert into public.admin_users (user_id)
-- values ('00000000-0000-0000-0000-000000000000'::uuid)
-- on conflict do nothing;

-- Extra hardening (safe to run again)
revoke all on public.admin_users from anon, authenticated;
grant select on public.admin_users to authenticated;
revoke truncate, references, trigger on public.projects, public.categories from anon, authenticated;
alter table public.projects drop constraint if exists projects_safe_input;
alter table public.projects add constraint projects_safe_input check (
  media_url like 'https://%'
  and char_length(coalesce(description,'')) <= 1200
  and char_length(coalesce(project_details,'')) <= 4000
  and char_length(coalesce(client_name,'')) <= 120
);
alter table public.categories drop constraint if exists categories_name_length;
alter table public.categories add constraint categories_name_length check (char_length(name) between 1 and 50);
