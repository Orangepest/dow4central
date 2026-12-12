import json, os, sys
sys.path.insert(0, sys.argv[1])
os.environ["REPLAYS_DATA"] = sys.argv[2]
import core, server, stats

out = {"trades": {}, "perf": {}, "stats": {}, "profiles": [], "games": []}
with core.db() as con:
    prow = stats.perf_rows(con)
    for r in con.execute("select id, parsed, played, map, version, winner_team, duration from replays"):
        meta = json.loads(r["parsed"])
        out["games"].append({"id": r["id"], "meta": meta, "played": r["played"], "map": r["map"], "version": r["version"],
                             "winner": r["winner_team"], "duration": r["duration"] or 0})
        for p in meta["players"]:
            p["won"] = None if r["winner_team"] is None else p["team"] == r["winner_team"]
        out["trades"][r["id"]] = server.trades_html(meta)
        out["perf"][r["id"]] = server.perf_html(meta, r["id"], prow)
    newest = core.newest_version(con)
    keys = [x[0] for x in con.execute("select distinct name_key from replay_players")]
out["newest"] = newest


class H(server.Handler):
    def __init__(self, path):
        self.path = path
        self._sess = None
        self.captured = None
        self.headers = {}

    def page(self, title, body, code=200, wide=False, og=None):
        self.captured = body

    def session(self):
        return None


for patch in ["", newest]:
    for mode in ["", "1v1", "team"]:
        h = H("/dow4/replays/stats?patch=%s&mode=%s" % (__import__("urllib.parse").parse.quote(patch), mode))
        h.stats_page()
        out["stats"]["%s|%s" % (patch, mode)] = h.captured

orig = server.Handler.profile
for key in keys:
    for f in ["", "adm", "nec", "ork", "spm"]:
        h = H("/dow4/replays/p/x?f=%s" % f)
        rec = {}

        def prof(self, title, ks, user, extra, rec=rec):
            rec.update(title=title, keys=sorted(ks), avatar=(user or {}).get("avatar"), extra=extra)
            return orig(self, title, ks, user, extra)
        h.profile = prof.__get__(h)
        h.player(key)
        if h.captured is None:
            continue
        out["profiles"].append({"cfg": rec, "f": f, "html": h.captured})
json.dump(out, open(sys.argv[3], "w"))
print(len(out["games"]), "games", len(out["profiles"]), "profiles")
