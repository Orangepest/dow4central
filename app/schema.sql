create table if not exists users(
  steam_id text primary key, name text, avatar text, created real, last_login real,
  api_token_hash text, banned integer default 0, bio text, main_faction text, twitch text, youtube text, discord text);
create table if not exists sessions(
  token_hash text primary key, steam_id text, csrf text, created real, expires real);
create table if not exists admins(steam_id text primary key);
create table if not exists replays(
  id text primary key, sha256 text unique, uploader_id text, uploaded real, played real,
  title text, version text, scenario text, map text, duration integer, single integer,
  balance text, spectator integer, size integer, stored integer, downloads integer default 0,
  source text default 'upload', match_id text, winner_team integer, lite text, stream text, kcover integer default -1,
  tournament_id integer, t_round text, fp text);
create index if not exists r_tour on replays(tournament_id);
create index if not exists r_stream on replays(stream);
create index if not exists r_played on replays(played);
create index if not exists r_uploader on replays(uploader_id);
create table if not exists replay_players(
  replay_id text, slot integer, team integer, name text, name_key text, faction text,
  commander text, opm real, units integer, lost integer, won integer, steam_id text,
  primary key(replay_id, slot));
create index if not exists rp_name on replay_players(name_key);
create index if not exists rp_faction on replay_players(faction);
create index if not exists rp_steam on replay_players(steam_id);
create table if not exists comments(
  id integer primary key autoincrement, replay_id text, steam_id text, parent_id integer,
  body text, game_time integer, created real, edited real, deleted integer default 0);
create index if not exists c_replay on comments(replay_id);
create index if not exists c_created on comments(created);
create table if not exists matches(
  id text primary key, source text, started real, ended real, map text, ranked integer,
  data text, replay_id text, imported real);
create table if not exists player_claims(
  name_key text primary key, name text, steam_id text, created real);
create index if not exists pc_steam on player_claims(steam_id);
create table if not exists match_players(
  match_id text, slot integer, team integer, steam_id text, profile_id text, name text,
  faction text, result text, rating_before real, rating_after real,
  primary key(match_id, slot));
create table if not exists reviews(
  replay_id text primary key, steam_id text, body text, created real, updated real);
create table if not exists review_requests(
  replay_id text primary key, steam_id text, created real, done integer default 0);
create table if not exists inquiries(
  id integer primary key autoincrement, steam_id text, name text, email text, session text,
  discord text, times text, about text, created real, handled integer default 0);
create table if not exists hits(kind text, key text, t real);
create index if not exists h_k on hits(kind, key, t);
create table if not exists tournaments(
  id integer primary key autoincrement, slug text unique, name text, organizer text, starts real, ends real,
  url text, discord text, about text, open integer default 1, created real);
create table if not exists mod_keys(id integer primary key autoincrement, hash text unique, steam_id text, created real, last_used real, label text, version text);
create index if not exists mk_steam on mod_keys(steam_id);
create index if not exists r_fp on replays(fp);
create table if not exists mod_links(code text primary key, poll text, sid text, t real);
create table if not exists ladder_boards(board text primary key, season text, kind integer, players integer, updated real);
create table if not exists ladder(board text, user_id text, season text, rank integer, name text, name_key text, steam_id text, rating real, won integer, lost integer, pct integer, primary key(board, user_id));
create index if not exists ladder_name on ladder(name_key);
create index if not exists ladder_rank on ladder(board, rank);
create table if not exists replay_logs(id integer primary key autoincrement, replay_id text, steam_id text, note text, size integer, stored integer, created real);
create index if not exists rl_replay on replay_logs(replay_id);
create table if not exists reports(id integer primary key autoincrement, reporter_id text, replay_id text, name_key text, name text, reason text, body text, created real, status text default 'open', handled_by text, handled_at real);
create index if not exists rep_status on reports(status, created);
create unique index if not exists rep_once on reports(reporter_id, replay_id, name_key);
