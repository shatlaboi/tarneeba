-- Tarneeba database. Safe to run more than once. Works on PostgreSQL 13+ and Supabase.

create table if not exists players (
  id          uuid primary key default gen_random_uuid(),
  token_hash  text not null unique,
  nickname    text not null check (char_length(nickname) between 1 and 16),
  avatar      smallint not null default 0,
  created_at  timestamptz not null default now(),
  last_seen   timestamptz not null default now()
);

create table if not exists player_stats (
  player_id    uuid primary key references players(id) on delete cascade,
  games        integer not null default 0,
  wins         integer not null default 0,
  bids_made    integer not null default 0,
  bids_failed  integer not null default 0,
  kaboots      integer not null default 0,
  streak       integer not null default 0,
  best_streak  integer not null default 0
);

create table if not exists matches (
  id          uuid primary key,
  mode        text not null check (mode in ('classic', 'egyptian')),
  target      smallint not null,
  score_a     smallint not null,
  score_b     smallint not null,
  winner      smallint not null check (winner in (0, 1)),
  hands       jsonb not null,
  started_at  timestamptz not null,
  ended_at    timestamptz not null default now()
);

-- One row per person or bot who finished in a seat, plus people who left early (left_early = true).
create table if not exists match_players (
  match_id    uuid not null references matches(id) on delete cascade,
  seat        smallint not null check (seat between 0 and 3),
  player_id   uuid references players(id) on delete set null,
  nickname    text not null,
  is_bot      boolean not null default false,
  left_early  boolean not null default false,
  won         boolean not null
);
create index if not exists match_players_player on match_players (player_id, match_id);
create index if not exists match_players_match on match_players (match_id);
create index if not exists matches_ended on matches (ended_at desc);

-- On Supabase, tables in "public" are reachable through its web API. Row level security with no
-- policies closes that door; the game server connects as the owner and is not affected.
alter table players enable row level security;
alter table player_stats enable row level security;
alter table matches enable row level security;
alter table match_players enable row level security;
