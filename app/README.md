# DoW4 Central

This is the Dawn of War IV replay site with Bikerush's corner (design prototype 2, "Replays first"). It runs on Cloudflare's free plan:

- one Worker,
- a D1 database,
- a KV namespace for the replay files.

It is a port of the Python site in `~/projects/dow4-replays-next`. The pages, numbers and wording are the same.

## How it fits in the free plan

The free plan gives a Worker 10 ms of CPU per request, so heavy work runs in the visitor's browser.

| Work | Where it runs |
|---|---|
| Parsing a replay | Browser, before upload (`public/static/js/parse.js`) |
| Replay list, replay page, comments, corner, guide, account, Steam sign-in | Worker (`src/worker.js`) |
| Performance section and percentiles | Browser (`views.js` `perfHtml`) |
| Trades and army ledger | Browser (`views.js` `tradesHtml`) |
| Stats page | Browser (`views.js` `statsBody`) |
| Player and Steam profiles | Browser (`views.js` `profileBody`) |

The same modules (`lib.js`, `analysis.js`, `kills.js`, `stats.js`, `views.js`) are bundled into the Worker and also served to the browser.

## Storage

- **D1** has the same tables as the Python site, plus:
  - `admins`, which replaces `data/admins`;
  - `hits`, for rate limits;
  - three new `replays` columns:
    - `lite` replaces `parsed`;
    - `kcover` is the last tick the kill log covers, used to replace an upload when the new one covers more;
    - `stream`.
- **`lite`** is a compact summary of the parsed replay. It holds players, perf and build events, with identifiers stored in a string table (`makeLite` / `expandLite` in `lib.js`). It is 1–8 KB per game.
- **KV** holds two keys per replay:
  - `file:<id>`, the original file;
  - `meta:<id>`, the full parse including the kill log.
- **`/api/games?part=N`** returns 200 games per part in one D1 query (`json_group_array`), so the Worker never parses them. The `X-Parts` header gives the number of parts. The ETag changes when replays are added, deleted or get a result.

## Upload

1. The browser parses the file and computes its SHA-256.
2. It posts a multipart form to `/api/upload` with these fields:
   - `file`;
   - `meta`, the full parse;
   - `lite`;
   - `sha`;
   - `kcover`.
3. The Worker checks the session and CSRF token and the shape of `lite`, then refuses duplicates by SHA-256 and by command stream.
4. It stores the file and meta in KV and the rows in D1.

Limits:
- 20 MB per file;
- 900 MB in total, since KV's free storage is 1 GB;
- 40 uploads an hour per user.

Bearer-token uploads from the Python site are not ported.

## Local run

```
npm install
npx wrangler d1 execute dow4central --local --file schema.sql
npx wrangler dev --local --var SITE:http://127.0.0.1:8791 --var INSECURE:1 --port 8791
```

`INSECURE=1` drops the `Secure` cookie flag for plain http. `TEST=1` (set in `wrangler.toml` until launch) shows the preview banner and adds `noindex`.

## Moving data across

`tools/export.py` dumps the Python site's database without sessions or tokens. `tools/migrate.mjs` re-parses each replay file with the JS parser and writes `data.sql` and `kv.json`. Replays under 30 seconds are skipped.

```
python3 -I tools/export.py ~/projects/dow4-replays/data/replays.db dump.json
node tools/migrate.mjs dump.json ~/projects/dow4-replays/data/files out <admin steam id> ...
npx wrangler d1 execute dow4central --remote --file out/data.sql
npx wrangler kv bulk put --binding FILES --remote out/kv.json
```

## Tests

The tests compare this port against the Python code:

- `test/parse_compare.mjs` against `test/py_dump.py`: the parser output on every replay file.
- `test/views_compare.mjs` against `test/py_views.py`: trades, performance, stats and every profile, as HTML.
- `test/lite_roundtrip.mjs`: that `makeLite` then `expandLite` gives back the same players and events.

## Admins

Add someone with `npx wrangler d1 execute dow4central --remote --command "insert into admins values('<steam id>')"`. Admins write Bikerush's takes, see review requests and coaching inquiries, and can delete any replay or comment.
