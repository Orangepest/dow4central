import json, os, re, sys
from PIL import Image

OBS = os.path.expanduser("~/.local/share/Steam/steamapps/common/DawnOfWar4/DawnOfWar4/BepInEx/observer")
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(APP, "public/static/img/i")
SIDE = 64

ALIAS = {"asintercessor": "assaultintercessor", "infiltrat": "infiltrator", "eradic": "eradicator",
         "dreadnoughtrdm": "dreadnought", "repulsorexec": "repulsor", "chflibruniq": "chflibriuniq",
         "skimarshaluniq": "skimarshal", "skivanguard": "skivangaurd", "tchpriestuniq": "magos",
         "chronomancuniq": "chronomancer", "skorpekhlduniq": "skorpekhlord", "tristalker": "triarchstalker",
         "choppaboy": "chopaboy", "deffkopta": "defkopta", "warbossuniq": "warboss", "bbossuniq": "beastboss",
         "wurrboybase": "wurrboy", "wurrboyjaw": "wurrboy", "phoboscptuniq": "cyrus",
         "asintjumppack": "assaultintercessorjumppack", "chflibribase": "chflibriuniq",
         "termcptuniq": "termcptuniq", "chaplainuniq": "chaplainuniq"}

portraits = {os.path.splitext(f)[0] for f in os.listdir(os.path.join(OBS, "icons")) if f.endswith(".png")}
gicons = {os.path.splitext(f)[0] for f in os.listdir(os.path.join(OBS, "gicons")) if f.endswith(".rgba")}


def unit_key(ident):
    m = re.match(r"(?:unit_)?(spm|ork|nec|adm|imp)_([a-z]+)", ident)
    if not m:
        return None
    fac, tok = m.group(1), ALIAS.get(m.group(2), m.group(2))
    for k in (f"{fac}_{tok}", f"{fac}_br_{tok}", f"{fac}_da_{tok}", f"{fac}_sb_{tok}"):
        if k in portraits:
            return "p:" + k
    for k in sorted(portraits):
        if k.startswith(fac + "_") and (k.endswith("_" + tok) or tok.startswith(k.rsplit("_", 1)[1])):
            return "p:" + k
    return None


def g_key(ident):
    tries = [ident, "icon_" + ident]
    if ident.startswith("bdg_"):
        tries.append("icon_con_" + ident[4:])
    for t in tries:
        if t in gicons:
            return "g:" + t
    if ident.startswith("bdg_"):
        stem = "icon_con_" + ident[4:]
        cut = stem.rfind("_s")
        if cut > 0:
            hit = sorted(f for f in gicons if f.startswith(stem[:cut]))
            if hit:
                return "g:" + hit[0]
    if ident.startswith(("upg_", "res_", "strat_")):
        parts = ident.split("_")
        for n in range(len(parts) - 1, 2, -1):
            stem = "icon_" + "_".join(parts[:n])
            hit = sorted(f for f in gicons if f.startswith(stem))
            if hit:
                return "g:" + hit[0]
    return None


def save(key):
    kind, name = key.split(":", 1)
    dst = os.path.join(OUT, name + ".webp")
    if os.path.exists(dst):
        return name
    if kind == "p":
        im = Image.open(os.path.join(OBS, "icons", name + ".png")).convert("RGBA")
    else:
        raw = open(os.path.join(OBS, "gicons", name + ".rgba"), "rb").read()
        side = int((len(raw) // 4) ** 0.5)
        im = Image.frombytes("RGBA", (side, side), raw).transpose(Image.FLIP_TOP_BOTTOM)
    im.resize((SIDE, SIDE), Image.LANCZOS).save(dst, "WEBP", quality=88)
    return name


def main():
    os.makedirs(OUT, exist_ok=True)
    names = json.load(open(os.path.join(APP, "public/static/data/names.json")))
    units = json.load(open(os.path.join(APP, "public/static/data/units.json")))
    idents = sorted(set(names) | set(units))
    out, miss = {}, []
    for i in idents:
        if i.startswith("abi_"):
            continue
        k = unit_key(i) if i.startswith("unit_") else g_key(i)
        if k:
            out[i] = save(k)
        else:
            miss.append(i)
    for r in ("generic_icon_requisition", "generic_icon_power", "generic_icon_dominion", "factionsymbol_spm_m",
              "factionsymbol_ork_m", "factionsymbol_nec_m", "factionsymbol_adm_m"):
        save("g:" + r)
    json.dump(out, open(os.path.join(APP, "public/static/data/icons.json"), "w"), separators=(",", ":"), sort_keys=True)
    print(len(out), "mapped,", len(miss), "without art:", " ".join(m for m in miss if not m.startswith("upg_"))[:1500])


if __name__ == "__main__":
    main()
