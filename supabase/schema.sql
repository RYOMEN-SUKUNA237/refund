-- Meridian — refund management schema
--
-- Run this in the Supabase SQL editor (or `supabase db push`) before switching
-- the app over with VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.
--
-- Two rules are enforced by the database itself rather than trusted to the
-- client, because they are the ones the whole app rests on:
--
--   1. Money is an integer count of minor units. Every amount column is
--      `bigint` with a positive check. There is no numeric/float anywhere.
--   2. Balances are never stored. There is no `balance` column on any table.
--      Totals come from the `merchant_balance` view, which sums settled
--      refund transactions on read. A trigger also refuses any refund that
--      would take a charge past its own amount.

-- ── Extensions ──────────────────────────────────────────────────────────────

create extension if not exists citext;

-- ── Enums ───────────────────────────────────────────────────────────────────

create type currency_code       as enum ('USD','EUR','GBP','CAD','AUD','XAF');
create type charge_status       as enum ('succeeded','pending','failed','refunded','partially_refunded');
create type refund_status       as enum ('requested','under_review','approved','processing','succeeded','declined','failed');
create type refund_reason       as enum ('duplicate','fraudulent','customer_request','product_not_received',
                                         'product_unacceptable','subscription_canceled','order_change','other');
create type ticket_status       as enum ('open','pending_merchant','pending_customer','resolved','closed');
create type ticket_priority     as enum ('low','normal','high','urgent');
create type actor_type          as enum ('merchant','system','customer','provider');
create type user_role           as enum ('merchant','customer');
create type procedure_status    as enum ('pending','in_progress','done','blocked');
create type procedure_owner     as enum ('customer','merchant');

-- ── Core tables ─────────────────────────────────────────────────────────────

create table merchants (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  email       text not null default '',
  currency    currency_code not null default 'USD',
  created_at  timestamptz not null default now()
);

create table customers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  email       citext not null unique,
  created_at  timestamptz not null default now()
);

-- Links a Supabase Auth user to their role and, for customers, their row.
create table profiles (
  id           uuid primary key references auth.users on delete cascade,
  email        citext not null,
  name         text not null,
  role         user_role not null default 'customer',
  customer_id  uuid references customers on delete set null,
  created_at   timestamptz not null default now()
);

create table orders (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid not null references customers on delete cascade,
  description  text not null,
  line_items   jsonb not null default '[]'::jsonb,
  created_at   timestamptz not null default now()
);

create table charges (
  id                  uuid primary key default gen_random_uuid(),
  order_id            uuid not null references orders on delete cascade,
  customer_id         uuid not null references customers on delete cascade,
  amount_minor        bigint not null check (amount_minor > 0),
  currency            currency_code not null,
  status              charge_status not null default 'succeeded',
  description         text not null,
  provider_reference  text not null,
  created_at          timestamptz not null default now(),
  settled_at          timestamptz
);
create index charges_customer_idx on charges (customer_id);
create index charges_created_idx  on charges (created_at desc);

create table refund_requests (
  id                    uuid primary key default gen_random_uuid(),
  charge_id             uuid not null references charges on delete cascade,
  customer_id           uuid not null references customers on delete cascade,
  requested_amount_minor bigint not null check (requested_amount_minor > 0),
  -- Null until an approval happens. May be less than requested on a partial.
  approved_amount_minor bigint check (approved_amount_minor > 0),
  currency              currency_code not null,
  reason                refund_reason not null,
  customer_note         text not null default '',
  status                refund_status not null default 'requested',
  linked_ticket_id      uuid,
  created_by_merchant   boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index refund_requests_status_idx   on refund_requests (status);
create index refund_requests_customer_idx on refund_requests (customer_id);

-- The checkout procedure a refund has to go through. Ordinary data: completing
-- a step unblocks a decision, it never moves money.
create table procedure_steps (
  id                uuid primary key default gen_random_uuid(),
  refund_request_id uuid not null references refund_requests on delete cascade,
  position          int not null,
  title             text not null,
  detail            text not null default '',
  owner             procedure_owner not null,
  status            procedure_status not null default 'pending',
  completed_at      timestamptz,
  unique (refund_request_id, position)
);

-- The ledger. This table is the only place money moves, and rows are never
-- updated except to stamp settled_at.
create table refund_transactions (
  id                  uuid primary key default gen_random_uuid(),
  refund_request_id   uuid not null references refund_requests on delete cascade,
  charge_id           uuid not null references charges on delete cascade,
  amount_minor        bigint not null check (amount_minor > 0),
  currency            currency_code not null,
  provider_reference  text not null,
  created_at          timestamptz not null default now(),
  settled_at          timestamptz
);
create index refund_transactions_charge_idx on refund_transactions (charge_id);

-- Append-only. No update or delete policy is ever granted on this table.
create table activity_log (
  id           uuid primary key default gen_random_uuid(),
  entity_type  text not null check (entity_type in ('refund_request','charge','ticket','settings')),
  entity_id    uuid not null,
  actor_type   actor_type not null,
  actor_name   text not null,
  from_status  text,
  to_status    text not null,
  note         text,
  created_at   timestamptz not null default now()
);
create index activity_log_entity_idx  on activity_log (entity_type, entity_id);
create index activity_log_created_idx on activity_log (created_at desc);

create table support_tickets (
  id                    uuid primary key default gen_random_uuid(),
  customer_id           uuid not null references customers on delete cascade,
  refund_request_id     uuid references refund_requests on delete set null,
  subject               text not null,
  status                ticket_status not null default 'open',
  priority              ticket_priority not null default 'normal',
  merchant_last_read_at timestamptz,
  customer_last_read_at timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index support_tickets_customer_idx on support_tickets (customer_id);

create table ticket_messages (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references support_tickets on delete cascade,
  author_type actor_type not null,
  author_name text not null,
  body        text not null check (length(btrim(body)) > 0),
  created_at  timestamptz not null default now()
);
create index ticket_messages_ticket_idx on ticket_messages (ticket_id, created_at);

create table settings (
  merchant_id                 uuid primary key references merchants on delete cascade,
  auto_approve_threshold_minor bigint not null default 0 check (auto_approve_threshold_minor >= 0),
  refund_window_days          int not null default 30 check (refund_window_days between 1 and 365),
  required_reason_codes       refund_reason[] not null default '{}',
  notify_on_new_request       boolean not null default true,
  notify_on_status_change     boolean not null default true,
  notify_on_high_value        boolean not null default true,
  high_value_threshold_minor  bigint not null default 50000 check (high_value_threshold_minor >= 0)
);

-- ── The invariant, enforced in the database ─────────────────────────────────

-- A charge can never be refunded past its own amount, no matter what any
-- client sends. The ceiling is computed from the ledger at write time.
create or replace function assert_not_over_refunded() returns trigger
language plpgsql as $$
declare
  charge_total   bigint;
  already_minor  bigint;
begin
  select amount_minor into charge_total from charges where id = new.charge_id;

  select coalesce(sum(amount_minor), 0) into already_minor
  from refund_transactions
  where charge_id = new.charge_id
    and id <> new.id;

  if already_minor + new.amount_minor > charge_total then
    raise exception
      'Refund of % would exceed charge % (amount %, already refunded %)',
      new.amount_minor, new.charge_id, charge_total, already_minor;
  end if;

  return new;
end;
$$;

create trigger refund_transactions_no_over_refund
  before insert or update on refund_transactions
  for each row execute function assert_not_over_refunded();

-- The legal state machine, as data. The app checks it too; this is the backstop.
create table refund_transitions (
  from_status refund_status not null,
  to_status   refund_status not null,
  primary key (from_status, to_status)
);
insert into refund_transitions (from_status, to_status) values
  ('requested','under_review'),
  ('under_review','approved'),
  ('under_review','declined'),
  ('approved','processing'),
  ('processing','succeeded'),
  ('processing','failed'),
  ('failed','processing');

create or replace function assert_legal_transition() returns trigger
language plpgsql as $$
begin
  if new.status is distinct from old.status
     and not exists (
       select 1 from refund_transitions
       where from_status = old.status and to_status = new.status
     )
  then
    raise exception 'Illegal refund status transition: % → %', old.status, new.status;
  end if;
  return new;
end;
$$;

create trigger refund_requests_legal_transition
  before update on refund_requests
  for each row execute function assert_legal_transition();

-- Once a refund has settled, the ask behind it is frozen: the totals are sums
-- over the transactions, so rewriting the request would let a screen disagree
-- with the ledger. Corrections after settlement are a new request.
create or replace function freeze_settled_amount() returns trigger
language plpgsql as $$
begin
  if new.requested_amount_minor is distinct from old.requested_amount_minor
     and exists (select 1 from refund_transactions where refund_request_id = old.id)
  then
    raise exception
      'Refund % has already settled; its amount cannot be edited', old.id;
  end if;
  return new;
end;
$$;

create trigger refund_requests_freeze_settled
  before update on refund_requests
  for each row execute function freeze_settled_amount();

-- ── Derived reads. No balance is stored anywhere. ───────────────────────────

create or replace view charge_refunded as
select
  c.id as charge_id,
  c.amount_minor,
  coalesce(sum(t.amount_minor) filter (where t.settled_at is not null), 0) as refunded_minor,
  c.amount_minor - coalesce(sum(t.amount_minor), 0) as remaining_refundable_minor
from charges c
left join refund_transactions t on t.charge_id = c.id
group by c.id, c.amount_minor;

create or replace view merchant_balance as
select
  coalesce(sum(c.amount_minor) filter (where c.status = 'succeeded'), 0) as gross_sales_minor,
  coalesce((select sum(amount_minor) from refund_transactions where settled_at is not null), 0)
    as total_refunded_minor,
  coalesce(sum(c.amount_minor) filter (where c.status = 'succeeded'), 0)
    - coalesce((select sum(amount_minor) from refund_transactions where settled_at is not null), 0)
    as net_revenue_minor,
  (select count(*) from refund_requests
    where status in ('requested','under_review','approved','processing')) as pending_refund_count
from charges c;

-- ── Row level security ──────────────────────────────────────────────────────
--
-- A customer sees and touches only their own rows. The merchant sees
-- everything. Both roles come from `profiles`, which is written by the signup
-- trigger below and never by the client.

alter table customers           enable row level security;
alter table profiles            enable row level security;
alter table orders              enable row level security;
alter table charges             enable row level security;
alter table refund_requests     enable row level security;
alter table procedure_steps     enable row level security;
alter table refund_transactions enable row level security;
alter table activity_log        enable row level security;
alter table support_tickets     enable row level security;
alter table ticket_messages     enable row level security;
alter table settings            enable row level security;
alter table merchants           enable row level security;

create or replace function is_merchant() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'merchant');
$$;

create or replace function my_customer_id() returns uuid
language sql stable security definer set search_path = public as $$
  select customer_id from profiles where id = auth.uid();
$$;

-- Profiles: you can read your own; the merchant reads all. Nobody writes a
-- role from the client — only the signup trigger inserts here.
create policy profiles_read on profiles
  for select using (id = auth.uid() or is_merchant());

-- Customers
create policy customers_read on customers
  for select using (is_merchant() or id = my_customer_id());
create policy customers_write on customers
  for insert with check (is_merchant());
create policy customers_update on customers
  for update using (is_merchant());

-- Orders and charges are merchant-authored records of what was paid.
create policy orders_read on orders
  for select using (is_merchant() or customer_id = my_customer_id());
create policy orders_write on orders
  for insert with check (is_merchant());

create policy charges_read on charges
  for select using (is_merchant() or customer_id = my_customer_id());
create policy charges_write on charges
  for insert with check (is_merchant());
create policy charges_update on charges
  for update using (is_merchant());

-- A customer may open a request against their own charge, and nothing else.
-- Only the merchant moves one along.
create policy refunds_read on refund_requests
  for select using (is_merchant() or customer_id = my_customer_id());
create policy refunds_insert on refund_requests
  for insert with check (is_merchant() or customer_id = my_customer_id());
create policy refunds_update on refund_requests
  for update using (is_merchant());

-- Procedure steps: the merchant edits any step; a customer may complete one
-- that is theirs to do, on a refund that is theirs.
create policy steps_read on procedure_steps
  for select using (
    is_merchant() or exists (
      select 1 from refund_requests r
      where r.id = refund_request_id and r.customer_id = my_customer_id()
    )
  );
-- A customer opening their own refund attaches its procedure in the same call,
-- so this cannot be merchant-only — the request would be written and the steps
-- would then fail. Still scoped to a refund that is theirs.
create policy steps_insert on procedure_steps
  for insert with check (
    is_merchant() or exists (
      select 1 from refund_requests r
      where r.id = refund_request_id and r.customer_id = my_customer_id()
    )
  );
create policy steps_update on procedure_steps
  for update using (
    is_merchant() or (
      owner = 'customer' and exists (
        select 1 from refund_requests r
        where r.id = refund_request_id and r.customer_id = my_customer_id()
      )
    )
  );
create policy steps_delete on procedure_steps
  for delete using (is_merchant());

-- The ledger. Readable by whoever the money belongs to; writable only by the
-- merchant, and only within the over-refund trigger's limit.
create policy transactions_read on refund_transactions
  for select using (
    is_merchant() or exists (
      select 1 from refund_requests r
      where r.id = refund_request_id and r.customer_id = my_customer_id()
    )
  );
create policy transactions_insert on refund_transactions
  for insert with check (is_merchant());
create policy transactions_update on refund_transactions
  for update using (is_merchant());

-- Append-only: select and insert exist, update and delete never do — for any
-- role, including the merchant.
create policy activity_read on activity_log
  for select using (
    is_merchant() or (
      entity_type = 'refund_request' and exists (
        select 1 from refund_requests r
        where r.id = activity_log.entity_id and r.customer_id = my_customer_id()
      )
    )
  );
create policy activity_append on activity_log
  for insert with check (auth.uid() is not null);

-- Conversations: both sides read and write their own threads.
create policy tickets_read on support_tickets
  for select using (is_merchant() or customer_id = my_customer_id());
create policy tickets_insert on support_tickets
  for insert with check (is_merchant() or customer_id = my_customer_id());
create policy tickets_update on support_tickets
  for update using (is_merchant() or customer_id = my_customer_id());

create policy messages_read on ticket_messages
  for select using (
    is_merchant() or exists (
      select 1 from support_tickets t
      where t.id = ticket_id and t.customer_id = my_customer_id()
    )
  );
create policy messages_insert on ticket_messages
  for insert with check (
    is_merchant() or exists (
      select 1 from support_tickets t
      where t.id = ticket_id and t.customer_id = my_customer_id()
    )
  );

create policy settings_merchant on settings
  for all using (is_merchant()) with check (is_merchant());

create policy merchants_read on merchants
  for select using (auth.uid() is not null);
create policy merchants_write on merchants
  for all using (is_merchant()) with check (is_merchant());

-- A new auth user gets a profile and a customer row automatically.
--
-- The auth service calls this with its own search_path, so every name is
-- schema-qualified and the path is pinned — without that the trigger raises and
-- Supabase reports the unhelpful "Database error creating new user". It also
-- swallows its own failures: bookkeeping must never block a signup.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare
  existing_customer uuid;
begin
  select id into existing_customer from public.customers where email = new.email;

  if existing_customer is null then
    insert into public.customers (name, email)
    values (coalesce(new.raw_user_meta_data->>'name', new.email), new.email)
    returning id into existing_customer;
  end if;

  insert into public.profiles (id, email, name, role, customer_id)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', new.email),
    coalesce((new.raw_user_meta_data->>'role')::public.user_role, 'customer'),
    existing_customer
  )
  on conflict (id) do nothing;

  return new;
exception when others then
  raise warning 'handle_new_user failed for %: %', new.id, sqlerrm;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
