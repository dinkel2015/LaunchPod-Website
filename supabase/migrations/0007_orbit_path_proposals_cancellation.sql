-- =====================================================================
-- 0007 — Orbit-only path, proposal links, and contract cancellation.
--
-- * 'orbit' package path: Orbit (+ Pods) with no Launch package, reachable
--   only from a PropDoc proposal that left Launch out (enforced in
--   /api/checkout).
-- * subscriptions.proposal_id: the PropDoc proposal a package came from.
-- * Cancellation: a client ends their contract from the dashboard with the
--   TOS's 30-day notice. The request is recorded here; the billing cron
--   stops charging once the effective date arrives and marks the
--   subscription canceled. A client can withdraw the request before then.
-- =====================================================================

alter type public.package_path add value if not exists 'orbit';

alter table public.subscriptions
  add column if not exists proposal_id          text,
  add column if not exists cancel_requested_at  timestamptz,
  add column if not exists cancel_effective_on  date,
  add column if not exists cancel_reason        text,
  add column if not exists canceled_at          timestamptz;

-- Every cancellation request and withdrawal, kept as a history the
-- client cannot edit (the subscription row only holds the current one).
create table if not exists public.cancellation_requests (
  id               uuid primary key default gen_random_uuid(),
  subscription_id  uuid not null references public.subscriptions(id) on delete cascade,
  client_id        uuid not null references public.clients(id) on delete cascade,
  reason           text,
  details          text,
  requested_at     timestamptz not null default now(),
  effective_on     date not null,
  withdrawn_at     timestamptz,
  ip_address       inet,
  user_agent       text
);

create index if not exists cancellation_requests_sub_idx
  on public.cancellation_requests (subscription_id);

alter table public.cancellation_requests enable row level security;

create policy cancellation_requests_select_own on public.cancellation_requests
  for select to authenticated using (client_id = (select auth.uid()));
