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

-- v4: a draw has 1..7 custom wheels ("fields"), e.g. Cuisine, City, Movie, Snack...
create table if not exists draw_fields (
  id uuid primary key default gen_random_uuid(),
  draw_id uuid not null references draws(id) on delete cascade,
  name text not null,
  allow_duplicates boolean not null default false, -- true: a label may be listed twice = two slots (like a repeated city)
  exclude_own boolean not null default false,      -- true: nobody gets the value listed for them in field_own
  sort int not null default 0
);
create index if not exists draw_fields_draw_idx on draw_fields(draw_id, sort);

-- Wheel options = slots. Each slot goes to at most one friend; a label listed twice (when allowed) = two slots.
create table if not exists draw_options (
  id uuid primary key default gen_random_uuid(),
  draw_id uuid not null references draws(id) on delete cascade,
  field_id uuid references draw_fields(id) on delete cascade,
  kind text check (kind in ('cuisine','city')),    -- legacy (v3), unused from v4
  label text not null,
  sort int not null default 0
);
alter table draw_options add column if not exists field_id uuid references draw_fields(id) on delete cascade;
alter table draw_options alter column kind drop not null;
create index if not exists draw_options_draw_idx on draw_options(draw_id, sort);
create index if not exists draw_options_field_idx on draw_options(field_id, sort);

-- "Own value" per friend per wheel, only used when the wheel has exclude_own (e.g. a friend's own cuisine).
create table if not exists field_own (
  field_id uuid not null references draw_fields(id) on delete cascade,
  friend_id uuid not null references friends(id) on delete cascade,
  value text not null,
  primary key (field_id, friend_id)
);

-- One row per friend per draw, created atomically on the first spin. spun_at = revealed.
create table if not exists draw_results (
  id uuid primary key default gen_random_uuid(),
  draw_id uuid not null references draws(id) on delete cascade,
  friend_id uuid not null references friends(id) on delete cascade,
  cuisine_option_id uuid references draw_options(id) on delete set null, -- legacy (v3)
  city_option_id uuid references draw_options(id) on delete set null,    -- legacy (v3)
  cuisine text,                                                          -- legacy (v3)
  city text,                                                             -- legacy (v3)
  spun_at timestamptz,
  unique (draw_id, friend_id)   -- one spin per friend per draw
);
alter table draw_results alter column cuisine drop not null;
alter table draw_results alter column city drop not null;
alter table draw_results drop constraint if exists draw_results_draw_id_cuisine_city_key;
create unique index if not exists draw_results_cuisine_slot_uq on draw_results(draw_id, cuisine_option_id) where cuisine_option_id is not null;
create unique index if not exists draw_results_city_slot_uq on draw_results(draw_id, city_option_id) where city_option_id is not null;

-- What each friend drew on each wheel.
create table if not exists draw_picks (
  id uuid primary key default gen_random_uuid(),
  result_id uuid not null references draw_results(id) on delete cascade,
  draw_id uuid not null references draws(id) on delete cascade,
  field_id uuid not null references draw_fields(id) on delete cascade,
  option_id uuid references draw_options(id) on delete set null,
  label text not null,
  unique (result_id, field_id)
);
create index if not exists draw_picks_draw_idx on draw_picks(draw_id);
create unique index if not exists draw_picks_option_uq on draw_picks(option_id) where option_id is not null; -- a slot goes to one friend

-- v3 -> v4 data migration (idempotent): turn existing cuisine/city options + results into custom wheels.
do $$
declare d record; f uuid;
begin
  for d in select distinct o.draw_id, dr.exclude_own from draw_options o join draws dr on dr.id = o.draw_id
           where o.field_id is null and o.kind is not null loop
    if exists (select 1 from draw_options where draw_id = d.draw_id and kind = 'cuisine' and field_id is null) then
      insert into draw_fields(draw_id, name, allow_duplicates, exclude_own, sort) values (d.draw_id, 'Cuisine', true, d.exclude_own, 0) returning id into f;
      update draw_options set field_id = f where draw_id = d.draw_id and kind = 'cuisine' and field_id is null;
      if d.exclude_own then
        insert into field_own(field_id, friend_id, value)
          select f, fr.id, fr.own_cuisine from friends fr join draws dd on dd.group_id = fr.group_id
          where dd.id = d.draw_id and fr.own_cuisine is not null on conflict do nothing;
      end if;
    end if;
    if exists (select 1 from draw_options where draw_id = d.draw_id and kind = 'city' and field_id is null) then
      insert into draw_fields(draw_id, name, allow_duplicates, exclude_own, sort) values (d.draw_id, 'City', true, false, 1) returning id into f;
      update draw_options set field_id = f where draw_id = d.draw_id and kind = 'city' and field_id is null;
    end if;
  end loop;
  insert into draw_picks(result_id, draw_id, field_id, option_id, label)
    select r.id, r.draw_id, o.field_id, r.cuisine_option_id, r.cuisine from draw_results r join draw_options o on o.id = r.cuisine_option_id
    where r.cuisine is not null and o.field_id is not null
      and not exists (select 1 from draw_picks p where p.result_id = r.id and p.field_id = o.field_id);
  insert into draw_picks(result_id, draw_id, field_id, option_id, label)
    select r.id, r.draw_id, o.field_id, r.city_option_id, r.city from draw_results r join draw_options o on o.id = r.city_option_id
    where r.city is not null and o.field_id is not null
      and not exists (select 1 from draw_picks p where p.result_id = r.id and p.field_id = o.field_id);
end $$;

-- Server-only access (service role). RLS on with no policies blocks the public API.
alter table groups enable row level security;
alter table friends enable row level security;
alter table draws enable row level security;
alter table draw_fields enable row level security;
alter table draw_options enable row level security;
alter table field_own enable row level security;
alter table draw_picks enable row level security;
alter table draw_results enable row level security;
