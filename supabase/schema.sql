-- The database of the home screen, as it runs on Supabase. Exported 2026-12-23; the live project is the authority.
-- Nobody reads a table: phones and boxes call the public functions with their own token, of which only a hash is kept.
set check_function_bodies = off;
create schema app;

create table app.homes (
  id uuid primary key default gen_random_uuid(),
  topic text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),  -- the secret name of its live channel
  state jsonb not null default '{}',  -- written by phones: notes, settings, photos, joined
  tv jsonb not null default '{}',     -- written by the box: what is on, volume, apps
  created_at timestamptz not null default now()
);
create table app.devices (
  id uuid primary key default gen_random_uuid(),
  home uuid not null references app.homes on delete cascade,
  hash bytea not null unique,
  role text not null check (role in ('tv', 'phone')),
  name text not null check (length(name) <= 40),
  created_at timestamptz not null default now()
);
create index devices_home_idx on app.devices (home);
create table app.codes (
  code text primary key,
  home uuid not null unique references app.homes on delete cascade,
  expires_at timestamptz not null
);
create table app.misses (at timestamptz not null default now());
create table app.photos (
  home uuid not null references app.homes on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  data text not null check (length(data) < 900000 and data like 'data:image/jpeg;base64,%'),
  primary key (home, id)
);
alter table app.homes enable row level security;
alter table app.devices enable row level security;
alter table app.codes enable row level security;
alter table app.misses enable row level security;
alter table app.photos enable row level security;

CREATE OR REPLACE FUNCTION app.add_device(home uuid, role text, name text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into app.devices (home, role, name, hash) values (add_device.home, add_device.role, add_device.name, sha256(convert_to(token, 'UTF8')));
  return token;
end $function$
;

CREATE OR REPLACE FUNCTION app.device(token text)
 RETURNS app.devices
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare d app.devices;
begin
  select * into d from app.devices where hash = sha256(convert_to(token, 'UTF8'));
  if d.id is null then raise exception 'unknown device' using errcode = '28000'; end if;
  return d;
end $function$
;

CREATE OR REPLACE FUNCTION app.members(h uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_object_agg(id, jsonb_build_object('name', name, 'at', (extract(epoch from created_at) * 1000)::bigint)), '{}')
  from app.devices where home = h and role = 'phone' $function$
;

CREATE OR REPLACE FUNCTION app.now_ms()
 RETURNS bigint
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select (extract(epoch from clock_timestamp()) * 1000)::bigint $function$
;

CREATE OR REPLACE FUNCTION app.put(doc jsonb, path text[], value jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if value = '{"now":true}' then value := to_jsonb(app.now_ms()); end if;
  if jsonb_typeof(value) = 'object' and value->'at' = '{"now":true}' then value := jsonb_set(value, '{at}', to_jsonb(app.now_ms())); end if;
  if value is null or value = 'null' then return doc #- path; end if;
  for i in 1 .. cardinality(path) - 1 loop
    if jsonb_typeof(doc #> path[1:i]) is distinct from 'object' then doc := jsonb_set(doc, path[1:i], '{}'); end if;
  end loop;
  return jsonb_set(doc, path, value);
end $function$
;

CREATE OR REPLACE FUNCTION app.tell(h app.homes, whole boolean)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select realtime.send(case when whole then jsonb_build_object('fetch', true)
    else jsonb_build_object('state', h.state, 'tv', h.tv - 'apps') end, 'changed', h.topic, false) $function$
;

CREATE OR REPLACE FUNCTION public.change_home(token text, changes jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d app.devices := app.device(token); h app.homes; c jsonb; doc jsonb; path text[]; apps boolean := false;
begin
  if jsonb_array_length(changes) > 200 then raise exception 'too many changes'; end if;
  select * into h from app.homes where id = d.home for update;
  doc := case d.role when 'tv' then h.tv else h.state end;
  for c in select * from jsonb_array_elements(changes) loop
    path := array(select jsonb_array_elements_text(c->0));
    if cardinality(path) not between 1 and 4 then raise exception 'bad path'; end if;
    if d.role = 'phone' and path[1] not in ('notes', 'settings', 'photos', 'command') then raise exception 'bad path'; end if;
    if path[1] = 'notes' and length(c->1->>'text') > 300 then raise exception 'note too long'; end if;
    apps := apps or path[1] = 'apps';
    doc := app.put(doc, path, c->1);
  end loop;
  if octet_length(doc::text) > 400000 then raise exception 'too big'; end if;
  if d.role = 'tv' then update app.homes set tv = doc where id = h.id returning * into h;
  else update app.homes set state = doc where id = h.id returning * into h; end if;
  perform app.tell(h, apps or octet_length(h.state::text) > 100000);
end $function$
;

CREATE OR REPLACE FUNCTION public.fetch_home(token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d app.devices := app.device(token); h app.homes;
begin
  select * into h from app.homes where id = d.home;
  return jsonb_build_object('state', h.state, 'tv', h.tv, 'topic', h.topic, 'me', d.id, 'now', app.now_ms(),
    'members', case when d.role = 'phone' then app.members(h.id) end);
end $function$
;

CREATE OR REPLACE FUNCTION public.get_photo(token text, id text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d app.devices := app.device(token);
begin
  return (select p.data from app.photos p where p.home = d.home and p.id = get_photo.id);
end $function$
;

CREATE OR REPLACE FUNCTION public.join_home(code text, name text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare h app.homes; token text;
begin
  delete from app.misses where at < now() - interval '10 minutes';
  if (select count(*) from app.misses) >= 30 then return null; end if;
  select homes.* into h from app.codes c join app.homes on homes.id = c.home where c.code = join_home.code and c.expires_at > now();
  if h.id is null then insert into app.misses default values; return null; end if;
  token := app.add_device(h.id, 'phone', left(name, 40));
  update app.homes set state = app.put(state, '{joined}', '{"now":true}') where id = h.id returning * into h;
  perform app.tell(h, true);
  return token;
end $function$
;

CREATE OR REPLACE FUNCTION public.new_code(token text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d app.devices := app.device(token); fresh text;
begin
  if d.role <> 'tv' then raise exception 'tv only'; end if;
  delete from app.codes where home = d.home or expires_at < now();
  fresh := (100000 + ('x' || left(replace(gen_random_uuid()::text, '-', ''), 8))::bit(32)::bigint % 900000)::text;
  insert into app.codes values (fresh, d.home, now() + interval '5 minutes');
  return fresh;
end $function$
;

CREATE OR REPLACE FUNCTION public.remove_device(token text, id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d app.devices := app.device(token); h app.homes;
begin
  delete from app.devices x where x.home = d.home and x.id = remove_device.id and x.role = 'phone';
  select * into h from app.homes where homes.id = d.home for update;
  update app.homes set topic = default where homes.id = d.home;
  perform app.tell(h, true);
end $function$
;

CREATE OR REPLACE FUNCTION public.remove_photo(token text, id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d app.devices := app.device(token); h app.homes;
begin
  delete from app.photos p where p.home = d.home and p.id = remove_photo.id;
  update app.homes set state = state #- array['photos', remove_photo.id] where homes.id = d.home returning * into h;
  perform app.tell(h, false);
end $function$
;

CREATE OR REPLACE FUNCTION public.save_photo(token text, id text, data text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d app.devices := app.device(token); h app.homes;
begin
  if d.role <> 'phone' then raise exception 'phone only'; end if;
  if (select count(*) from app.photos p where p.home = d.home) >= 40 then raise exception 'too many photos'; end if;
  insert into app.photos values (d.home, save_photo.id, save_photo.data);
  update app.homes set state = app.put(state, array['photos', save_photo.id], '{"now":true}') where homes.id = d.home returning * into h;
  perform app.tell(h, false);
end $function$
;

CREATE OR REPLACE FUNCTION public.start_home()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare h uuid;
begin
  delete from app.homes where created_at < now() - interval '1 day' and not exists (select 1 from app.devices d where d.home = homes.id and d.role = 'phone');
  if (select count(*) from app.homes) >= 20 then raise exception 'too many homes'; end if;
  insert into app.homes default values returning id into h;
  return app.add_device(h, 'tv', 'tv');
end $function$
;

revoke all on schema app from public;
revoke execute on all functions in schema app, public from public, anon, authenticated;
grant execute on function public.start_home(), public.new_code(text), public.join_home(text, text), public.fetch_home(text), public.change_home(text, jsonb),
  public.save_photo(text, text, text), public.remove_photo(text, text), public.get_photo(text, text), public.remove_device(text, uuid) to anon;
