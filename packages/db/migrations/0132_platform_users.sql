-- People who signed in to the hosted web app, for the operator's admin page.
-- A row is written on sign-in; blocked_at stops further sign-ins and ends open sessions.
create table if not exists platform_users (
  github_user_id bigint primary key check (github_user_id > 0),
  login text not null check (char_length(login) between 1 and 100),
  installation_ids bigint[] not null default '{}',
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  sign_in_count integer not null default 0 check (sign_in_count >= 0),
  blocked_at timestamptz,
  blocked_reason text check (blocked_reason is null or char_length(blocked_reason) <= 500)
);

create index if not exists platform_users_last_seen_idx on platform_users(last_seen_at desc);
