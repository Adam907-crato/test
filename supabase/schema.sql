-- schema
set check_function_bodies = off;

create table if not exists public.account_deletions (
  id uuid not null default gen_random_uuid(),
  user_id uuid,
  email text,
  name text,
  activity text,
  reason text not null,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.activity_log (
  id bigint generated always as identity not null,
  owner_id uuid not null,
  actor_id uuid not null,
  actor_name text not null default ''::text,
  kind text not null,
  rec_id text not null,
  action text not null,
  label text not null default ''::text,
  at timestamp with time zone not null default now()
);

create table if not exists public.admin_marks (
  kind text not null,
  ref text not null,
  done boolean not null default true,
  updated_at timestamp with time zone not null default now()
);

create table if not exists public.billing_settings (
  id integer not null default 1,
  enabled boolean not null default false,
  note text not null default ''::text,
  updated_at timestamp with time zone not null default now(),
  exempt_emails text[] not null default '{}'::text[],
  dev_features text[] not null default '{webhook,ship}'::text[]
);

create table if not exists public.feedback (
  id uuid not null default gen_random_uuid(),
  user_id uuid,
  email text,
  kind text not null,
  text text not null,
  activity text,
  status text not null default 'new'::text,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.pay_methods (
  id uuid not null default gen_random_uuid(),
  name text not null,
  kind text not null default 'wallet'::text,
  account text not null default ''::text,
  link text not null default ''::text,
  qr text not null default ''::text,
  ask_sender text not null default 'both'::text,
  note text not null default ''::text,
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.plans (
  id uuid not null default gen_random_uuid(),
  name text not null,
  description text not null default ''::text,
  price numeric not null default 0,
  period_days integer not null default 30,
  is_trial boolean not null default false,
  limits jsonb not null default '{}'::jsonb,
  features jsonb not null default '{}'::jsonb,
  visibility text not null default 'all'::text,
  allowed_emails text[] not null default '{}'::text[],
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.records (
  user_id uuid not null default auth.uid(),
  kind text not null,
  id text not null,
  data jsonb not null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create table if not exists public.subscriptions (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  plan_id uuid,
  plan_name text not null default ''::text,
  price numeric not null default 0,
  period_days integer not null default 30,
  is_trial boolean not null default false,
  status text not null default 'pending'::text,
  method_name text not null default ''::text,
  sender_name text not null default ''::text,
  sender_phone text not null default ''::text,
  proof text not null default ''::text,
  admin_note text not null default ''::text,
  starts_at timestamp with time zone,
  ends_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  decided_at timestamp with time zone
);

create table if not exists public.support_messages (
  id uuid not null default gen_random_uuid(),
  thread_id uuid not null,
  role text not null,
  text text not null,
  staff_name text default ''::text,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.support_staff (
  user_id uuid not null,
  email text not null default ''::text,
  name text not null default ''::text,
  perms text[] not null default '{}'::text[],
  active boolean not null default true,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.support_threads (
  id uuid not null default gen_random_uuid(),
  user_id uuid,
  visitor_id text,
  email text default ''::text,
  name text default ''::text,
  activity text default ''::text,
  status text not null default 'ai'::text,
  unread_admin boolean not null default false,
  unread_user boolean not null default false,
  last_at timestamp with time zone not null default now(),
  created_at timestamp with time zone not null default now()
);

create table if not exists public.team_members (
  user_id uuid not null,
  owner_id uuid not null,
  name text not null default ''::text,
  phone text not null default ''::text,
  role_id text not null default 'staff'::text,
  active boolean not null default true,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.webhook_tokens (
  user_id uuid not null,
  token text not null,
  created_at timestamp with time zone not null default now()
);

alter table account_deletions add constraint account_deletions_pkey PRIMARY KEY (id);

alter table account_deletions add constraint account_deletions_reason_check CHECK (((char_length(reason) >= 5) AND (char_length(reason) <= 2000)));

alter table activity_log add constraint activity_log_pkey PRIMARY KEY (id);

alter table admin_marks add constraint admin_marks_pkey PRIMARY KEY (kind, ref);

alter table billing_settings add constraint billing_settings_id_check CHECK ((id = 1));

alter table billing_settings add constraint billing_settings_pkey PRIMARY KEY (id);

alter table feedback add constraint feedback_kind_check CHECK ((kind = ANY (ARRAY['missing'::text, 'dislike'::text, 'idea'::text, 'problem'::text, 'review'::text])));

alter table feedback add constraint feedback_pkey PRIMARY KEY (id);

alter table feedback add constraint feedback_status_check CHECK ((status = ANY (ARRAY['new'::text, 'seen'::text, 'done'::text])));

alter table feedback add constraint feedback_text_check CHECK (((char_length(text) >= 3) AND (char_length(text) <= 2000)));

alter table pay_methods add constraint pay_methods_ask_sender_check CHECK ((ask_sender = ANY (ARRAY['name'::text, 'phone'::text, 'both'::text, 'none'::text])));

alter table pay_methods add constraint pay_methods_pkey PRIMARY KEY (id);

alter table plans add constraint plans_pkey PRIMARY KEY (id);

alter table plans add constraint plans_visibility_check CHECK ((visibility = ANY (ARRAY['all'::text, 'new'::text, 'unsubscribed'::text, 'specific'::text])));

alter table records add constraint records_pkey PRIMARY KEY (user_id, kind, id);

alter table subscriptions add constraint subscriptions_pkey PRIMARY KEY (id);

alter table subscriptions add constraint subscriptions_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'active'::text, 'rejected'::text, 'blocked'::text, 'expired'::text])));

alter table support_messages add constraint support_messages_pkey PRIMARY KEY (id);

alter table support_messages add constraint support_messages_role_check CHECK ((role = ANY (ARRAY['user'::text, 'ai'::text, 'staff'::text, 'system'::text])));

alter table support_staff add constraint support_staff_pkey PRIMARY KEY (user_id);

alter table support_threads add constraint support_threads_pkey PRIMARY KEY (id);

alter table support_threads add constraint support_threads_status_check CHECK ((status = ANY (ARRAY['ai'::text, 'human'::text, 'closed'::text])));

alter table team_members add constraint team_members_pkey PRIMARY KEY (user_id);

alter table webhook_tokens add constraint webhook_tokens_pkey PRIMARY KEY (user_id);

alter table webhook_tokens add constraint webhook_tokens_token_key UNIQUE (token);

alter table activity_log add constraint activity_log_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table feedback add constraint feedback_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

alter table records add constraint records_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table support_messages add constraint support_messages_thread_id_fkey FOREIGN KEY (thread_id) REFERENCES support_threads(id) ON DELETE CASCADE;

alter table team_members add constraint team_members_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table team_members add constraint team_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table webhook_tokens add constraint webhook_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX activity_log_owner_at ON public.activity_log USING btree (owner_id, at DESC);

CREATE INDEX feedback_created_idx ON public.feedback USING btree (created_at DESC);

CREATE INDEX records_user_kind_idx ON public.records USING btree (user_id, kind, created_at);

CREATE INDEX subscriptions_status_idx ON public.subscriptions USING btree (status);

CREATE INDEX subscriptions_user_idx ON public.subscriptions USING btree (user_id, created_at DESC);

CREATE INDEX support_messages_thread ON public.support_messages USING btree (thread_id, created_at);

CREATE INDEX support_threads_last ON public.support_threads USING btree (last_at DESC);

CREATE INDEX support_threads_user ON public.support_threads USING btree (user_id);

CREATE INDEX support_threads_visitor ON public.support_threads USING btree (visitor_id);

CREATE INDEX team_members_owner_idx ON public.team_members USING btree (owner_id);

CREATE OR REPLACE FUNCTION public.admin_user_stats()
 RETURNS TABLE(user_id uuid, kind text, n bigint, last_at timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
        select r.user_id, r.kind, count(*)::bigint, max(r.updated_at)
          from public.records r
            group by r.user_id, r.kind;
            $function$
;

CREATE OR REPLACE FUNCTION public.can_costs(p_owner uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
                      declare
                        perms jsonb;
                          ver int;
                          begin
                            if auth.uid() is null or p_owner = auth.uid() then return true; end if;   -- المالك (أو الخدمة)
                              perms := public.member_perms(p_owner);
                                if perms is null then return false; end if;
                                  select coalesce((s.data ->> 'rolesV')::int, 0) into ver from public.records s
                                     where s.user_id = p_owner and s.kind = 'settings' and s.id = 'main';
                                       if coalesce(ver, 0) < 3 then return true; end if;                          -- لسه المالك ما حدّثش الأدوار
                                         return coalesce(perms ->> 'cost_r', 'false') = 'true';
                                         end;
                                         $function$
;

CREATE OR REPLACE FUNCTION public.can_data(p_owner uuid, p_kind text, p_write boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare perms jsonb; base text; sfx text;
begin
  if p_owner = auth.uid() then return true; end if;
  perms := public.member_perms(p_owner);
  if perms is null then return false; end if;
  if p_kind = 'settings' then return not p_write; end if;
  base := case when p_kind in ('alert', 'inbox', 'held') then 'order' else p_kind end;
  sfx := case when p_write then '_w' else '_r' end;
  if coalesce(perms ->> (base || sfx), 'false') = 'true' then return true; end if;
  if p_kind = 'customer' and coalesce(perms ->> ('order' || sfx), 'false') = 'true' then return true; end if;
  return false;
end; $function$
;

CREATE OR REPLACE FUNCTION public.log_record_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r public.records; who uuid := auth.uid(); nm text;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if who is null or r.kind not in ('order','product','batch','ledger','expense','ticket','payroll','supplier') then return null; end if;
  if tg_op = 'UPDATE' and old.data is not distinct from new.data then return null; end if;
  begin
    if who = r.user_id then nm := 'صاحب الحساب';
    else select name into nm from public.team_members where user_id = who; end if;
    insert into public.activity_log (owner_id, actor_id, actor_name, kind, rec_id, action, label)
    values (r.user_id, who, coalesce(nm, 'غير معروف'), r.kind, r.id, lower(tg_op), left(coalesce(r.data ->> 'no', r.data ->> 'name', r.data ->> 'device', r.data ->> 'note', ''), 80));
  exception when others then null; -- السجل عمره ما يوقف الحفظ
  end;
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.mask_costs(p_kind text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
                                                                 begin
                                                                   if p_kind = 'product' then
                                                                       return p_data - 'baseCost' - 'items';
                                                                         elsif p_kind = 'batch' then
                                                                             p_data := p_data - 'items';
                                                                                 if jsonb_typeof(p_data -> 'products') = 'array' then
                                                                                       p_data := jsonb_set(p_data, '{products}',
                                                                                               (select coalesce(jsonb_agg(x - 'baseCost'), '[]'::jsonb) from jsonb_array_elements(p_data -> 'products') x));
                                                                                                   end if;
                                                                                                       return p_data;
                                                                                                         elsif p_kind = 'order' then
                                                                                                             if jsonb_typeof(p_data -> 'lines') = 'array' then
                                                                                                                   p_data := jsonb_set(p_data, '{lines}',
                                                                                                                           (select coalesce(jsonb_agg(x - 'baseCost' - 'items'), '[]'::jsonb) from jsonb_array_elements(p_data -> 'lines') x));
                                                                                                                               end if;
                                                                                                                                   return p_data;
                                                                                                                                     end if;
                                                                                                                                       return p_data;
                                                                                                                                       end;
                                                                                                                                       $function$
;

CREATE OR REPLACE FUNCTION public.member_delete(p_owner uuid, p_kind text, p_ids text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
                                                                                                                                                                                                                                                                                                                                                                                                                                   begin
                                                                                                                                                                                                                                                                                                                                                                                                                                     if auth.uid() is null then raise exception 'not signed in'; end if;
                                                                                                                                                                                                                                                                                                                                                                                                                                       if not public.can_data(p_owner, p_kind, true) then raise exception 'not allowed: %', p_kind; end if;
                                                                                                                                                                                                                                                                                                                                                                                                                                         delete from public.records where user_id = p_owner and kind = p_kind and id = any(p_ids);
                                                                                                                                                                                                                                                                                                                                                                                                                                         end;
                                                                                                                                                                                                                                                                                                                                                                                                                                         $function$
;

CREATE OR REPLACE FUNCTION public.member_perms(p_owner uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m record;
    perms jsonb;
    begin
      select * into m from public.team_members where user_id = auth.uid() and owner_id = p_owner and active;
        if not found then return null; end if;
          select r -> 'perms' into perms
              from public.records s, jsonb_array_elements(coalesce(s.data -> 'roles', '[]'::jsonb)) r
                 where s.user_id = p_owner and s.kind = 'settings' and s.id = 'main' and r ->> 'id' = m.role_id
                    limit 1;
                      return perms;
                      end;
                      $function$
;

CREATE OR REPLACE FUNCTION public.member_upsert(p_owner uuid, p_rows jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
                                                                                                                                                                                                                                                                                                                                                                                                                 declare r record;
                                                                                                                                                                                                                                                                                                                                                                                                                 begin
                                                                                                                                                                                                                                                                                                                                                                                                                   if auth.uid() is null then raise exception 'not signed in'; end if;
                                                                                                                                                                                                                                                                                                                                                                                                                     for r in select * from jsonb_to_recordset(p_rows) as x(kind text, id text, data jsonb) loop
                                                                                                                                                                                                                                                                                                                                                                                                                         if not public.can_data(p_owner, r.kind, true) then raise exception 'not allowed: %', r.kind; end if;
                                                                                                                                                                                                                                                                                                                                                                                                                             insert into public.records(user_id, kind, id, data, updated_at) values (p_owner, r.kind, r.id, r.data, now())
                                                                                                                                                                                                                                                                                                                                                                                                                                 on conflict (user_id, kind, id) do update set data = excluded.data, updated_at = now();
                                                                                                                                                                                                                                                                                                                                                                                                                                   end loop;
                                                                                                                                                                                                                                                                                                                                                                                                                                   end;
                                                                                                                                                                                                                                                                                                                                                                                                                                   $function$
;

CREATE OR REPLACE FUNCTION public.plan_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  cfg record; sub record; pl record; lim numeric; n bigint; ms numeric; fk text;
begin
  if auth.uid() is null then return new; end if;
  select enabled, exempt_emails into cfg from public.billing_settings where id = 1;
  if not coalesce(cfg.enabled, false) then return new; end if;
  if exists (select 1 from auth.users u where u.id = new.user_id and lower(u.email) = any(cfg.exempt_emails)) then return new; end if;

  select * into sub from public.subscriptions s
   where s.user_id = new.user_id and s.status = 'active' and s.ends_at > now()
   order by s.ends_at desc limit 1;
  if not found then
    if new.kind in ('settings', 'inbox', 'alert') then return new; end if;
    raise exception 'اشتراكك منتهي أو غير مفعّل. جدّد الاشتراك علشان تكمل.';
  end if;

  select * into pl from public.plans where id = sub.plan_id;
  if not found then return new; end if;

  if tg_op = 'INSERT' then
    -- الأساسيات (الكاشير والمطعم والصيانة والمخزون والعملاء والمصروفات والديون) مفتوحة في كل الباقات.
    -- بس المميزات الإضافية بتتقفل حسب الباقة:
    fk := case new.kind when 'supplier' then 'suppliers' when 'attendance' then 'att' when 'payroll' then 'att' when 'transfer' then 'branches' else null end;
    if fk is not null and coalesce(pl.features ->> fk, 'false') <> 'true' then
      raise exception 'الميزة دي مش موجودة في باقتك. رقّي باقتك من "اشتراكي".';
    end if;

    if new.kind = 'product' and pl.limits ? 'products' then
      lim := (pl.limits ->> 'products')::numeric;
      select count(*) into n from public.records r where r.user_id = new.user_id and r.kind = 'product';
      if n >= lim then raise exception 'وصلت للحد الأقصى في باقتك (% منتج). رقّي باقتك من "اشتراكي".', lim::int; end if;
    end if;

    if new.kind = 'order' and pl.limits ? 'orders_month' then
      lim := (pl.limits ->> 'orders_month')::numeric;
      ms := extract(epoch from date_trunc('month', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo') * 1000;
      select count(*) into n from public.records r
       where r.user_id = new.user_id and r.kind = 'order'
         and (r.data ->> 'createdAt') ~ '^[0-9]+(\.[0-9]+)?$' and (r.data ->> 'createdAt')::numeric >= ms;
      if n >= lim then raise exception 'وصلت للحد الأقصى في باقتك (% أوردر في الشهر). رقّي باقتك من "اشتراكي".', lim::int; end if;
    end if;
  end if;

  if new.kind = 'settings' and pl.limits ? 'branches' and jsonb_typeof(new.data -> 'branchList') = 'array' then
    lim := (pl.limits ->> 'branches')::numeric;
    if jsonb_array_length(new.data -> 'branchList') + 1 > lim and (new.data ->> 'branches') = 'true' then
      raise exception 'وصلت للحد الأقصى في باقتك (% فرع). رقّي باقتك من "اشتراكي".', lim::int;
    end if;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.protect_costs()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
                                                                                                                                                                             declare
                                                                                                                                                                               nl jsonb; ol jsonb; i int; res jsonb := '[]'::jsonb; ln jsonb;
                                                                                                                                                                               begin
                                                                                                                                                                                 if auth.uid() is null or new.user_id = auth.uid() then return new; end if;     -- المالك أو الخدمة
                                                                                                                                                                                   if new.kind not in ('product', 'batch', 'order') then return new; end if;
                                                                                                                                                                                     if public.can_costs(new.user_id) then return new; end if;

                                                                                                                                                                                       if tg_op = 'INSERT' then
                                                                                                                                                                                           new.data := public.mask_costs(new.kind, new.data);
                                                                                                                                                                                               if new.kind = 'order' then new.data := new.data || '{"costPending": true}'::jsonb; end if;
                                                                                                                                                                                                   return new;
                                                                                                                                                                                                     end if;

                                                                                                                                                                                                       -- UPDATE: رجّع التكاليف القديمة زي ما هي
                                                                                                                                                                                                         if new.kind = 'product' then
                                                                                                                                                                                                             new.data := public.mask_costs('product', new.data);
                                                                                                                                                                                                                 if old.data ? 'baseCost' then new.data := new.data || jsonb_build_object('baseCost', old.data -> 'baseCost'); end if;
                                                                                                                                                                                                                     if old.data ? 'items' then new.data := new.data || jsonb_build_object('items', old.data -> 'items'); end if;
                                                                                                                                                                                                                       elsif new.kind = 'batch' then
                                                                                                                                                                                                                           new.data := public.mask_costs('batch', new.data);
                                                                                                                                                                                                                               if old.data ? 'items' then new.data := new.data || jsonb_build_object('items', old.data -> 'items'); end if;
                                                                                                                                                                                                                                   if jsonb_typeof(old.data -> 'products') = 'array' and jsonb_typeof(new.data -> 'products') = 'array' then
                                                                                                                                                                                                                                         nl := new.data -> 'products'; ol := old.data -> 'products';
                                                                                                                                                                                                                                               for i in 0 .. jsonb_array_length(nl) - 1 loop
                                                                                                                                                                                                                                                       ln := nl -> i;
                                                                                                                                                                                                                                                               if i < jsonb_array_length(ol) and (ol -> i ->> 'sku') = (ln ->> 'sku') and (ol -> i) ? 'baseCost' then
                                                                                                                                                                                                                                                                         ln := ln || jsonb_build_object('baseCost', ol -> i -> 'baseCost');
                                                                                                                                                                                                                                                                                 end if;
                                                                                                                                                                                                                                                                                         res := res || jsonb_build_array(ln);
                                                                                                                                                                                                                                                                                               end loop;
                                                                                                                                                                                                                                                                                                     new.data := jsonb_set(new.data, '{products}', res);
                                                                                                                                                                                                                                                                                                         end if;
                                                                                                                                                                                                                                                                                                           else
                                                                                                                                                                                                                                                                                                               new.data := public.mask_costs('order', new.data);
                                                                                                                                                                                                                                                                                                                   new.data := new.data - 'costPending';
                                                                                                                                                                                                                                                                                                                       if old.data ? 'costPending' then new.data := new.data || jsonb_build_object('costPending', old.data -> 'costPending'); end if;
                                                                                                                                                                                                                                                                                                                           if jsonb_typeof(old.data -> 'lines') = 'array' and jsonb_typeof(new.data -> 'lines') = 'array' then
                                                                                                                                                                                                                                                                                                                                 nl := new.data -> 'lines'; ol := old.data -> 'lines';
                                                                                                                                                                                                                                                                                                                                       for i in 0 .. jsonb_array_length(nl) - 1 loop
                                                                                                                                                                                                                                                                                                                                               ln := nl -> i;
                                                                                                                                                                                                                                                                                                                                                       if i < jsonb_array_length(ol) and (ol -> i ->> 'sku') = (ln ->> 'sku') then
                                                                                                                                                                                                                                                                                                                                                                 if (ol -> i) ? 'baseCost' then ln := ln || jsonb_build_object('baseCost', ol -> i -> 'baseCost'); end if;
                                                                                                                                                                                                                                                                                                                                                                           if (ol -> i) ? 'items' then ln := ln || jsonb_build_object('items', ol -> i -> 'items'); end if;
                                                                                                                                                                                                                                                                                                                                                                                   end if;
                                                                                                                                                                                                                                                                                                                                                                                           res := res || jsonb_build_array(ln);
                                                                                                                                                                                                                                                                                                                                                                                                 end loop;
                                                                                                                                                                                                                                                                                                                                                                                                       new.data := jsonb_set(new.data, '{lines}', res);
                                                                                                                                                                                                                                                                                                                                                                                                           end if;
                                                                                                                                                                                                                                                                                                                                                                                                             end if;
                                                                                                                                                                                                                                                                                                                                                                                                               return new;
                                                                                                                                                                                                                                                                                                                                                                                                               end;
                                                                                                                                                                                                                                                                                                                                                                                                               $function$
;

CREATE OR REPLACE FUNCTION public.public_dev_features()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select to_jsonb(dev_features) from public.billing_settings where id = 1), '[]'::jsonb);
$function$
;

CREATE OR REPLACE FUNCTION public.public_plans()
 RETURNS TABLE(name text, description text, price numeric, period_days integer, is_trial boolean, limits jsonb, features jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select p.name, p.description, p.price, p.period_days, p.is_trial, p.limits, p.features
  from public.plans p
  where p.active and p.visibility in ('all','new')
  order by p.sort, p.price;
$function$
;

CREATE OR REPLACE FUNCTION public.records_delete(p_owner uuid, p_kind text, p_ids text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             begin
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               if auth.uid() is null then raise exception 'not authenticated'; end if;
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 if not public.can_data(p_owner, p_kind, true) then raise exception 'not allowed: %', p_kind using errcode = '42501'; end if;
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   delete from public.records where user_id = p_owner and kind = p_kind and id = any (p_ids);
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   end;
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   $function$
;

CREATE OR REPLACE FUNCTION public.records_masked(p_owner uuid)
 RETURNS TABLE(kind text, id text, data jsonb, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
                                                                                                                                         select r.kind, r.id,
                                                                                                                                                  case when public.can_costs(p_owner) then r.data else public.mask_costs(r.kind, r.data) end,
                                                                                                                                                           r.created_at
                                                                                                                                                               from public.records r
                                                                                                                                                                  where r.user_id = p_owner and public.can_data(p_owner, r.kind, false);
                                                                                                                                                                  $function$
;

CREATE OR REPLACE FUNCTION public.records_upsert(p_owner uuid, p_rows jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
                                                                                                                                                                                                                                                                                                                                                                                                                                                                             declare r jsonb;
                                                                                                                                                                                                                                                                                                                                                                                                                                                                             begin
                                                                                                                                                                                                                                                                                                                                                                                                                                                                               if auth.uid() is null then raise exception 'not authenticated'; end if;
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 for r in select * from jsonb_array_elements(p_rows) loop
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     if not public.can_data(p_owner, r ->> 'kind', true) then
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           raise exception 'not allowed: %', r ->> 'kind' using errcode = '42501';
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               end if;
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   insert into public.records (user_id, kind, id, data, updated_at)
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       values (p_owner, r ->> 'kind', r ->> 'id', r -> 'data', now())
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           on conflict (user_id, kind, id) do update set data = excluded.data, updated_at = now();
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             end loop;
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             end;
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             $function$
;

CREATE OR REPLACE FUNCTION public.records_write(p_owner uuid, p_rows jsonb, p_del jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
                                                                                                                                                                                                                                                                                                                                                                                                                                         declare
                                                                                                                                                                                                                                                                                                                                                                                                                                           r jsonb;
                                                                                                                                                                                                                                                                                                                                                                                                                                           begin
                                                                                                                                                                                                                                                                                                                                                                                                                                             if auth.uid() is null then raise exception 'not authenticated'; end if;
                                                                                                                                                                                                                                                                                                                                                                                                                                               for r in select * from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
                                                                                                                                                                                                                                                                                                                                                                                                                                                   if not public.can_data(p_owner, r ->> 'kind', true) then raise exception 'not allowed: %', r ->> 'kind'; end if;
                                                                                                                                                                                                                                                                                                                                                                                                                                                       insert into public.records (user_id, kind, id, data, updated_at)
                                                                                                                                                                                                                                                                                                                                                                                                                                                           values (p_owner, r ->> 'kind', r ->> 'id', r -> 'data', now())
                                                                                                                                                                                                                                                                                                                                                                                                                                                               on conflict (user_id, kind, id) do update set data = excluded.data, updated_at = now();
                                                                                                                                                                                                                                                                                                                                                                                                                                                                 end loop;
                                                                                                                                                                                                                                                                                                                                                                                                                                                                   for r in select * from jsonb_array_elements(coalesce(p_del, '[]'::jsonb)) loop
                                                                                                                                                                                                                                                                                                                                                                                                                                                                       if not public.can_data(p_owner, r ->> 'kind', true) then raise exception 'not allowed: %', r ->> 'kind'; end if;
                                                                                                                                                                                                                                                                                                                                                                                                                                                                           delete from public.records where user_id = p_owner and kind = r ->> 'kind' and id = r ->> 'id';
                                                                                                                                                                                                                                                                                                                                                                                                                                                                             end loop;
                                                                                                                                                                                                                                                                                                                                                                                                                                                                             end;
                                                                                                                                                                                                                                                                                                                                                                                                                                                                             $function$
;

CREATE OR REPLACE FUNCTION public.team_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare cfg record; sub record; pl record; lim numeric; n bigint;
begin
  select enabled, exempt_emails into cfg from public.billing_settings where id = 1;
  if not coalesce(cfg.enabled, false) then return new; end if;
  if exists (select 1 from auth.users u where u.id = new.owner_id and lower(u.email) = any(cfg.exempt_emails)) then return new; end if;
  select * into sub from public.subscriptions s where s.user_id = new.owner_id and s.status = 'active' and s.ends_at > now() order by s.ends_at desc limit 1;
  if not found then raise exception 'اشتراكك منتهي أو غير مفعّل.'; end if;
  select * into pl from public.plans where id = sub.plan_id;
  if not found then return new; end if;
  if coalesce(pl.features ->> 'team', 'false') <> 'true' then raise exception 'فريق العمل مش موجود في باقتك. رقّي باقتك من "اشتراكي".'; end if;
  if pl.limits ? 'team' then
    lim := (pl.limits ->> 'team')::numeric;
    select count(*) into n from public.team_members t where t.owner_id = new.owner_id;
    if n >= lim then raise exception 'وصلت للحد الأقصى في باقتك (% موظف). رقّي باقتك من "اشتراكي".', lim::int; end if;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.webhook_allowed(uid uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare cfg record; sub record; pl record; mail text;
begin
  select enabled, exempt_emails, dev_features into cfg from billing_settings where id = 1;
  select lower(email) into mail from auth.users where id = uid;
  if mail is not null and mail = any(select lower(x) from unnest(coalesce(cfg.exempt_emails,'{}')) x) then return true; end if;
  if 'webhook' = any(coalesce(cfg.dev_features,'{}')) then return false; end if;
  if not coalesce(cfg.enabled,false) then return true; end if;
  select * into sub from subscriptions s where s.user_id = uid and s.status='active' and s.ends_at > now() order by s.ends_at desc limit 1;
  if not found then return false; end if;
  select * into pl from plans where id = sub.plan_id;
  if not found then return true; end if;
  return coalesce(pl.features ->> 'webhook','false') = 'true';
end $function$
;

CREATE OR REPLACE FUNCTION public.webhook_dev_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
begin
  if auth.uid() is null then return new; end if;
  if not public.webhook_allowed(new.user_id) then raise exception 'الربط مع المتجر مش متاح في باقتك أو لسه قيد التطوير.'; end if;
  return new;
end $function$
;

CREATE TRIGGER records_activity AFTER DELETE OR UPDATE ON public.records FOR EACH ROW EXECUTE FUNCTION log_record_change();

CREATE TRIGGER records_plan_guard BEFORE INSERT OR UPDATE ON public.records FOR EACH ROW EXECUTE FUNCTION plan_guard();

CREATE TRIGGER records_protect_costs BEFORE INSERT OR UPDATE ON public.records FOR EACH ROW EXECUTE FUNCTION protect_costs();

CREATE TRIGGER team_members_plan_guard BEFORE INSERT ON public.team_members FOR EACH ROW EXECUTE FUNCTION team_guard();

CREATE TRIGGER webhook_tokens_dev_guard BEFORE INSERT OR UPDATE ON public.webhook_tokens FOR EACH ROW EXECUTE FUNCTION webhook_dev_guard();

alter table public.account_deletions enable row level security;

alter table public.activity_log enable row level security;

alter table public.admin_marks enable row level security;

alter table public.billing_settings enable row level security;

alter table public.feedback enable row level security;

alter table public.pay_methods enable row level security;

alter table public.plans enable row level security;

alter table public.records enable row level security;

alter table public.subscriptions enable row level security;

alter table public.support_messages enable row level security;

alter table public.support_staff enable row level security;

alter table public.support_threads enable row level security;

alter table public.team_members enable row level security;

alter table public.webhook_tokens enable row level security;

create policy activity_log_owner_read on public.activity_log as PERMISSIVE for SELECT to authenticated using ((owner_id = ( SELECT auth.uid() AS uid)));

create policy feedback_insert_own on public.feedback as PERMISSIVE for INSERT to authenticated with check ((user_id = auth.uid()));

create policy feedback_select_own on public.feedback as PERMISSIVE for SELECT to authenticated using ((user_id = auth.uid()));

create policy records_delete on public.records as PERMISSIVE for DELETE to authenticated using (can_data(user_id, kind, true));

create policy records_insert on public.records as PERMISSIVE for INSERT to authenticated with check (can_data(user_id, kind, true));

create policy records_select on public.records as PERMISSIVE for SELECT to authenticated using ((can_data(user_id, kind, false) AND ((kind <> ALL (ARRAY['product'::text, 'batch'::text, 'order'::text])) OR can_costs(user_id))));

create policy records_update on public.records as PERMISSIVE for UPDATE to authenticated using (can_data(user_id, kind, true)) with check (can_data(user_id, kind, true));

create policy tm_select on public.team_members as PERMISSIVE for SELECT to authenticated using (((( SELECT auth.uid() AS uid) = user_id) OR (( SELECT auth.uid() AS uid) = owner_id)));

create policy wt_delete_own on public.webhook_tokens as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));

create policy wt_insert_own on public.webhook_tokens as PERMISSIVE for INSERT to authenticated with check ((( SELECT auth.uid() AS uid) = user_id));

create policy wt_select_own on public.webhook_tokens as PERMISSIVE for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));

create policy wt_update_own on public.webhook_tokens as PERMISSIVE for UPDATE to authenticated using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));

revoke all on public.account_deletions from anon, authenticated;

revoke all on public.activity_log from anon, authenticated;

revoke all on public.admin_marks from anon, authenticated;

revoke all on public.billing_settings from anon, authenticated;

revoke all on public.feedback from anon, authenticated;

revoke all on public.pay_methods from anon, authenticated;

revoke all on public.plans from anon, authenticated;

revoke all on public.records from anon, authenticated;

revoke all on public.subscriptions from anon, authenticated;

revoke all on public.support_messages from anon, authenticated;

revoke all on public.support_staff from anon, authenticated;

revoke all on public.support_threads from anon, authenticated;

revoke all on public.team_members from anon, authenticated;

revoke all on public.webhook_tokens from anon, authenticated;

grant SELECT on public.activity_log to authenticated;

grant SELECT, INSERT on public.feedback to authenticated;

grant TRUNCATE, TRIGGER, REFERENCES on public.records to anon;

grant UPDATE, INSERT, SELECT, DELETE, TRUNCATE, REFERENCES, TRIGGER on public.records to authenticated;

grant TRIGGER, REFERENCES, TRUNCATE on public.team_members to anon;

grant TRUNCATE, REFERENCES, TRIGGER, SELECT on public.team_members to authenticated;

grant TRIGGER, TRUNCATE, REFERENCES on public.webhook_tokens to anon;

grant SELECT, TRUNCATE, REFERENCES, TRIGGER, DELETE, INSERT, UPDATE on public.webhook_tokens to authenticated;

revoke all on function admin_user_stats() from public, anon, authenticated;
grant execute on function admin_user_stats() to service_role;

revoke all on function can_costs(uuid) from public, anon, authenticated;
grant execute on function can_costs(uuid) to authenticated;
grant execute on function can_costs(uuid) to service_role;

revoke all on function can_data(uuid,text,boolean) from public, anon, authenticated;
grant execute on function can_data(uuid,text,boolean) to authenticated;
grant execute on function can_data(uuid,text,boolean) to service_role;

revoke all on function log_record_change() from public, anon, authenticated;

revoke all on function mask_costs(text,jsonb) from public, anon, authenticated;
grant execute on function mask_costs(text,jsonb) to anon;
grant execute on function mask_costs(text,jsonb) to authenticated;
grant execute on function mask_costs(text,jsonb) to service_role;

revoke all on function member_delete(uuid,text,text[]) from public, anon, authenticated;
grant execute on function member_delete(uuid,text,text[]) to authenticated;
grant execute on function member_delete(uuid,text,text[]) to service_role;

revoke all on function member_perms(uuid) from public, anon, authenticated;
grant execute on function member_perms(uuid) to authenticated;
grant execute on function member_perms(uuid) to service_role;

revoke all on function member_upsert(uuid,jsonb) from public, anon, authenticated;
grant execute on function member_upsert(uuid,jsonb) to authenticated;
grant execute on function member_upsert(uuid,jsonb) to service_role;

revoke all on function plan_guard() from public, anon, authenticated;
grant execute on function plan_guard() to anon;
grant execute on function plan_guard() to authenticated;
grant execute on function plan_guard() to service_role;

revoke all on function protect_costs() from public, anon, authenticated;
grant execute on function protect_costs() to anon;
grant execute on function protect_costs() to authenticated;
grant execute on function protect_costs() to service_role;

revoke all on function public_dev_features() from public, anon, authenticated;
grant execute on function public_dev_features() to anon;
grant execute on function public_dev_features() to authenticated;

revoke all on function public_plans() from public, anon, authenticated;
grant execute on function public_plans() to anon;
grant execute on function public_plans() to authenticated;

revoke all on function records_delete(uuid,text,text[]) from public, anon, authenticated;
grant execute on function records_delete(uuid,text,text[]) to authenticated;

revoke all on function records_masked(uuid) from public, anon, authenticated;
grant execute on function records_masked(uuid) to authenticated;
grant execute on function records_masked(uuid) to service_role;

revoke all on function records_upsert(uuid,jsonb) from public, anon, authenticated;
grant execute on function records_upsert(uuid,jsonb) to authenticated;

revoke all on function records_write(uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function records_write(uuid,jsonb,jsonb) to authenticated;
grant execute on function records_write(uuid,jsonb,jsonb) to service_role;

revoke all on function team_guard() from public, anon, authenticated;
grant execute on function team_guard() to anon;
grant execute on function team_guard() to authenticated;
grant execute on function team_guard() to service_role;

revoke all on function webhook_allowed(uuid) from public, anon, authenticated;
grant execute on function webhook_allowed(uuid) to service_role;

revoke all on function webhook_dev_guard() from public, anon, authenticated;
grant execute on function webhook_dev_guard() to anon;
grant execute on function webhook_dev_guard() to authenticated;
grant execute on function webhook_dev_guard() to service_role;

insert into public.plans select * from jsonb_populate_record(null::public.plans, '{"id": "1363712e-12d3-49c9-b056-8b9ab5cabadc", "name": "أساسية", "sort": 2, "price": 149, "active": true, "limits": {"team": 0, "branches": 1, "products": 100, "orders_month": 300}, "features": {"att": false, "team": false, "profit": false, "reports": true, "webhook": false, "winners": false, "branches": false, "suppliers": true}, "is_trial": false, "created_at": "2026-12-18T02:44:01.036801+00:00", "visibility": "all", "description": "كل اللي محتاجه نشاطك علشان تبدأ وتنظم شغلك.", "period_days": 30, "allowed_emails": []}'::jsonb);

insert into public.plans select * from jsonb_populate_record(null::public.plans, '{"id": "5f2140b3-223b-49e6-8e99-5b1d7ffd5db1", "name": "تجربة مجانية", "sort": 1, "price": 0, "active": true, "limits": {"team": 0, "branches": 1, "products": 50, "orders_month": 100}, "features": {"att": false, "team": false, "profit": false, "reports": false, "webhook": false, "winners": false, "branches": false, "suppliers": false}, "is_trial": true, "created_at": "2026-12-18T02:44:01.036801+00:00", "visibility": "new", "description": "جرّب الأداة 30 يوم من غير أي دفع.", "period_days": 30, "allowed_emails": []}'::jsonb);

insert into public.plans select * from jsonb_populate_record(null::public.plans, '{"id": "eee65ae7-8d48-4d4a-b8dd-53faebc8e116", "name": "متقدمة", "sort": 4, "price": 699, "active": true, "limits": {"team": 15}, "features": {"att": true, "team": true, "profit": true, "reports": true, "webhook": true, "winners": true, "branches": true, "suppliers": true}, "is_trial": false, "created_at": "2026-12-18T02:44:01.036801+00:00", "visibility": "all", "description": "من غير حدود، وكل المميزات الإضافية.", "period_days": 30, "allowed_emails": []}'::jsonb);

insert into public.plans select * from jsonb_populate_record(null::public.plans, '{"id": "e450e091-02bb-4459-a0c9-6027f772357a", "name": "نمو", "sort": 3, "price": 349, "active": true, "limits": {"team": 3, "branches": 1, "products": 500, "orders_month": 1500}, "features": {"att": false, "team": true, "profit": true, "reports": true, "webhook": false, "winners": true, "branches": false, "suppliers": true}, "is_trial": false, "created_at": "2026-12-18T02:44:01.036801+00:00", "visibility": "all", "description": "للشغل النشيط: فريق عمل، وأرباح شهرية، وتحليلات أعمق.", "period_days": 30, "allowed_emails": []}'::jsonb);

insert into public.billing_settings (id, enabled, exempt_emails, dev_features) values (1, true, '{}', '{webhook,ship}');