import json
import sqlite3
import sys

TABLES = ["users", "replays", "replay_players", "comments", "reviews", "review_requests", "inquiries", "player_claims", "matches", "match_players"]
con = sqlite3.connect("file:%s?mode=ro" % sys.argv[1], uri=True)
con.row_factory = sqlite3.Row
out = {}
for t in TABLES:
    try:
        rows = [dict(r) for r in con.execute("select * from %s" % t)]
    except sqlite3.OperationalError:
        rows = []
    for r in rows:
        r.pop("parsed", None)
        r.pop("api_token_hash", None)
    out[t] = rows
json.dump(out, open(sys.argv[2], "w"))
print(" ".join("%s=%d" % (t, len(v)) for t, v in out.items()))
