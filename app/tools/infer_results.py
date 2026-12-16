import json
import os
import subprocess
import sys
import urllib.request
import concurrent.futures as cf
from collections import defaultdict

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://dow4central.com"
CACHE = os.path.expanduser("~/.cache/dow4central/metas")
TPS = 16
MAX_GAP_TICKS = 3 * TPS
DRY = "--dry" in sys.argv


def d1(sql):
    out = subprocess.run(["npx", "wrangler", "d1", "execute", "dow4central", "--remote", "--json", "--command", sql],
                         cwd=APP, capture_output=True, text=True, check=True).stdout
    return json.loads(out[out.index("["):])


def meta(rid):
    p = os.path.join(CACHE, rid + ".json")
    if not os.path.exists(p):
        req = urllib.request.Request(f"{SITE}/api/replays/{rid}", headers={"User-Agent": "dow4central-maint", "Accept-Encoding": "identity"})
        with urllib.request.urlopen(req, timeout=60) as r:
            data = r.read()
        with open(p, "wb") as f:
            f.write(data)
    with open(p) as f:
        return json.load(f)


def infer(d):
    k = d.get("killlog")
    if not k:
        return None
    ticks = d["ticks"]
    if k.get("to", 0) < ticks - 40:
        return None
    teams = {p["slot"]: p["team"] for p in d["players"]}
    if len(set(teams.values())) != 2 or len(teams) != len(d["players"]):
        return None
    squads = {s[0]: s for s in k["squads"]}
    dead = []
    for x in k["kills"]:
        s = squads.get(x[2])
        if s and "_hq_" in s[2] and s[1] in teams:
            dead.append((x[0], s[1]))
    if not dead:
        return None
    tick, slot = max(dead)
    if ticks - tick > MAX_GAP_TICKS:
        return None
    lost = teams[slot]
    gone = {s for _, s in dead}
    if not all(s in gone for s in teams if teams[s] == lost):
        return None
    winner = next(t for t in set(teams.values()) if t != lost)
    return {"how": "objective", "winner_team": winner, "loser_slot": slot, "loser_team": lost, "tick": tick, "inferred": "hq"}


def main():
    os.makedirs(CACHE, exist_ok=True)
    rows = d1("select id from replays where winner_team is null")[0]["results"]
    ids = [r["id"] for r in rows if r["id"].isalnum()]
    with cf.ThreadPoolExecutor(6) as ex:
        metas = dict(zip(ids, ex.map(meta, ids)))
    found = {rid: res for rid, res in ((rid, infer(m)) for rid, m in metas.items()) if res}
    print(f"{len(ids)} replays without a result, {len(found)} decided by the last HQ falling")
    if DRY or not found:
        return
    stmts = []
    for rid, res in found.items():
        js = json.dumps(res).replace("'", "''")
        stmts.append(f"update replays set winner_team={int(res['winner_team'])}, lite=json_set(lite, '$.result', json('{js}')) where id='{rid}' and winner_team is null;")
    for i in range(0, len(stmts), 50):
        d1(" ".join(stmts[i:i + 50]))
    print("updated", len(found))


main()
