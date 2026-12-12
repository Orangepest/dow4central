import json, sys
sys.path.insert(0, sys.argv[1])
import parse
out = {}
for f in sys.argv[3:]:
    out[f.rsplit("/", 1)[-1]] = parse.parse(open(f, "rb").read())
json.dump(out, open(sys.argv[2], "w"))
