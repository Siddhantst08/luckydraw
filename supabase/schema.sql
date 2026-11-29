-- Lucky Draw schema v2. Idempotent: safe to re-run.
-- If the v1 schema (admin-based, no groups) is found it is dropped first; v1 held no real data.
do $$
begin
  if to_regclass('public.friends') is not null
     and not exists (select 1 from information_schema.columns
                     where table_name = 'friends' and column_name = 'group_id') then
    drop table if exists draw_results, draw_options, draws, friend_images, friends cascade;
    drop function if exists spin(uuid, uuid);
  end if;
end $$;

create extension if not exists pgcrypto;

-- A "lucky draw" event created by a moderator. moderator_code opens the moderator dashboard.
create table if not exists groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  moderator_code text unique,
  created_at timestamptz not null default now()
);
-- v2 -> v3: the secret link (manage_token) was replaced by a short moderator code.
alter table groups add column if not exists moderator_code text;
do $$ begin
  if exists (select 1 from information_schema.columns where table_name = 'groups' and column_name = 'manage_token') then
    alter table groups alter column manage_token drop not null;
  end if;
end $$;
update groups set moderator_code = upper(substr(md5(random()::text), 1, 4) || '-' || substr(md5(random()::text), 1, 4))
  where moderator_code is null;
create unique index if not exists groups_moderator_code_uq on groups(moderator_code);

create table if not exists friends (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  name text not null,
  nationality text not null,     -- ISO-2 code, drives the personalised page
  own_cuisine text,              -- excluded from this friend's spin when the draw says so
  login_code text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists friends_group_idx on friends(group_id);

create table if not exists draws (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  name text not null,
  exclude_own boolean not null default true,
  assigned_at timestamptz,       -- set when the first friend spins: options & friends lock from then on
  created_at timestamptz not null default now()
);
create index if not exists draws_group_idx on draws(group_id, created_at desc);

-- Wheel options = slots. Each slot goes to one friend; listing a label twice lets two friends get it.
create table if not exists draw_options (
  id uuid primary key default gen_random_uuid(),
  draw_id uuid not null references draws(id) on delete cascade,
  kind text not null check (kind in ('cuisine','city')),
  label text not null,
  sort int not null default 0
);
create index if not exists draw_options_draw_idx on draw_options(draw_id, kind, sort);

-- One pre-computed row per friend, created atomically on the first spin. spun_at = revealed.
create table if not exists draw_results (
  id uuid primary key default gen_random_uuid(),
  draw_id uuid not null references draws(id) on delete cascade,
  friend_id uuid not null references friends(id) on delete cascade,
  cuisine_option_id uuid references draw_options(id) on delete set null,
  city_option_id uuid references draw_options(id) on delete set null,
  cuisine text not null,
  city text not null,
  spun_at timestamptz,
  unique (draw_id, friend_id),
  unique (draw_id, cuisine, city)  -- nobody else gets the same (cuisine, city)
);

-- Server-only access (service role). RLS on with no policies blocks the public API.
alter table groups enable row level security;
alter table friends enable row level security;
alter table draws enable row level security;
alter table draw_options enable row level security;
alter table draw_results enable row level security;
