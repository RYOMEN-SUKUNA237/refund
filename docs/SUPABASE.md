# Supabase

The app is **live on Supabase**. This file records what was set up, and what to
do if you ever rebuild the project from scratch.

Project: `lmoxfmqfvijhtwbakcjy` (eu-central-1), Postgres 17.6.

## How the app picks a backend

Screens import `provider` from `src/lib/providers/index.ts` and only ever see
the `PaymentProvider` interface. That file chooses the adapter:

```ts
provider = isSupabaseConfigured ? createSupabaseProvider(url, key) : localProvider
```

`isSupabaseConfigured` is true when `VITE_SUPABASE_URL` and a browser key are
present. Remove `.env.local` and the whole app falls back to the local adapter
with an empty database — useful for offline work, and the reason none of the
screens know which backend they are talking to.

### Environment

`.env.local` (gitignored) holds **only public values**:

```
VITE_SUPABASE_URL=https://lmoxfmqfvijhtwbakcjy.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
```

Two things worth being exact about:

- The prefix must be `VITE_`. Vite only exposes variables with that prefix to
  the browser; `NEXT_PUBLIC_` does nothing here.
- The **publishable** key belongs in the browser. The **secret** key
  (`sb_secret_…`) and the `DATABASE_URL` password must never appear in a
  `VITE_` variable — they bypass row-level security and would be compiled into
  the bundle. `index.ts` throws in dev if it sees a secret key, as a backstop.

Older Supabase projects call the browser key "anon" rather than "publishable";
`VITE_SUPABASE_ANON_KEY` is accepted too.

## The schema

`supabase/schema.sql` is the whole thing: tables, views, row-level security and
three triggers. It has been applied to the live project. Re-running it needs a
clean `public` schema.

Two rules are enforced **in the database**, not just in the client, because
they are what the app rests on:

| Trigger | Refuses |
| --- | --- |
| `refund_transactions_no_over_refund` | Any refund that would take a charge past its own amount. The ceiling is summed from the ledger at write time. |
| `refund_requests_legal_transition` | Any status change not listed in `refund_transitions`. |
| `refund_requests_freeze_settled` | Editing the requested amount once a transaction exists for it. |

All three are verified working against the live database.

No table has a balance column. Totals come from the `merchant_balance` and
`charge_refunded` views, which sum on read.

## Accounts

Supabase Auth is the identity source. `on_auth_user_created` gives every new
user a `profiles` row and a `customers` row, reusing an existing customer when
the merchant already keyed that email in.

- **Customers** sign up themselves — from the portal (`#/account`) or the
  floating support widget on the marketing site. They get `role = 'customer'`.
- **Merchants** are made by hand. There is exactly one today (the project
  owner's address). To add another, create the auth user and then:

  ```sql
  update profiles set role = 'merchant', customer_id = null
   where email = 'someone@example.com';
  ```

  `customer_id` is cleared because a merchant is not a customer of their own
  store — leaving it set would scope `my_customer_id()` to a real row.

The console (`#/ops-console-7f3a`) now requires a merchant sign-in. It has to:
every console policy is gated on `is_merchant()`, so an anonymous session would
load empty tables and confusing errors. The secret hash still hides the console;
the login is what authorises it.

## Row-level security

Verified by probe, not just by reading the policies. A signed-in customer:

- sees only their own customer row, charges, refunds, and conversations;
- gets `null` when fetching another customer's charge, refund or thread by id;
- **cannot** record a charge or write to the refund ledger;
- **can** open a refund against their own charge and complete their own
  procedure steps;
- **cannot** move their own refund forward — status is the merchant's.

The merchant sees everything.

## Known gap: email confirmation

Email confirmation is **on**, and the project is using Supabase's built-in SMTP,
which is rate-limited to a few messages per hour and is not meant for
production. In practice that means customer signups will intermittently fail
with `email rate limit exceeded`.

Pick one:

1. **Turn confirmation off** while you are testing — Dashboard → Authentication
   → Providers → Email → uncheck *Confirm email*. Signups then work
   immediately. `signUp` in the adapter already handles both cases: with
   confirmation on it raises "Check your email to confirm the account, then
   sign in."
2. **Configure custom SMTP** — Dashboard → Project Settings → Authentication →
   SMTP Settings. This is what you want before real users arrive.

## Operational notes

- Applying SQL: there is no `psql` on this machine. The migration was applied
  over the session-mode pooler (`…pooler.supabase.com:5432`) with `node-postgres`.
  The transaction-mode pooler on `:6543` is for application connections and does
  not support DDL reliably.
- `bigint` comes back from PostgREST as a **string**. `minor()` in the adapter
  converts and range-checks it — `"100" + 1` would otherwise be `"1001"`.
- The activity log is append-only by policy: `select` and `insert` exist,
  `update` and `delete` do not, for any role.
