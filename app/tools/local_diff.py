import sqlite3, sys, os

base_sql, local_db, out = sys.argv[1], sys.argv[2], sys.argv[3]
skip = {"hits", "_cf_KV", "_cf_METADATA", "d1_migrations", "sqlite_sequence"}

if base_sql.endswith(".sql"):
    base = sqlite3.connect(":memory:")
    base.executescript(open(base_sql).read())
else:
    base = sqlite3.connect(base_sql)
loc = sqlite3.connect(local_db)

def q(v):
    if v is None: return "NULL"
    if isinstance(v, (int, float)): return repr(v)
    if isinstance(v, bytes): return "X'" + v.hex() + "'"
    return "'" + str(v).replace("'", "''") + "'"

stmts, report = [], []
for (t,) in loc.execute("select name from sqlite_master where type='table'"):
    if t in skip or t.startswith("sqlite_"): continue
    cols = [r[1] for r in loc.execute(f'pragma table_info("{t}")')]
    pk = [r[1] for r in sorted(loc.execute(f'pragma table_info("{t}")'), key=lambda r: r[5]) if r[5]]
    if not pk: pk = ["rowid"]
    sel = ", ".join(f'"{c}"' if c != "rowid" else "rowid" for c in (pk if pk == ["rowid"] else []) + cols)
    try:
        b = {tuple(r[:len(pk)] if pk != ["rowid"] else r[:1]): r for r in base.execute(f'select {",".join(pk) if pk!=["rowid"] else "rowid"}, * from "{t}"')}
    except sqlite3.OperationalError:
        b = {}
    l = {tuple(r[:len(pk)] if pk != ["rowid"] else r[:1]): r for r in loc.execute(f'select {",".join(pk) if pk!=["rowid"] else "rowid"}, * from "{t}"')}
    up = [k for k in l if b.get(k) != l[k]]
    gone = [k for k in b if k not in l]
    n = len(pk)
    for k in up:
        row = l[k][n:]
        stmts.append(f'INSERT OR REPLACE INTO "{t}" ({",".join(chr(34)+c+chr(34) for c in cols)}) VALUES ({",".join(q(v) for v in row)});')
    for k in gone:
        if pk == ["rowid"]: continue
        stmts.append(f'DELETE FROM "{t}" WHERE ' + " AND ".join(f'"{c}"={q(v)}' for c, v in zip(pk, k)) + ";")
    if up or gone: report.append(f"{t}: {len(up)} new/changed, {len(gone)} removed")

open(out, "w").write("\n".join(stmts) + "\n")
print("\n".join(report) or "no changes")
