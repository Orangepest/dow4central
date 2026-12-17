import json, os, glob

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
snaps = sorted(glob.glob(os.path.join(APP, 'data', 'snapshots', '*.json')), key=lambda p: int(os.path.basename(p)[:-5]))
manual = json.load(open(os.path.join(APP, 'data', 'patch_manual.json')))
meta = json.load(open(os.path.join(APP, 'data', 'patch_meta.json'))) if os.path.exists(os.path.join(APP, 'data', 'patch_meta.json')) else {}
RES = {'req': 'requisition', 'power': 'power', 'dominion': 'dominion', 'waaagh': 'Waaagh!'}


def cost(c):
    return ', '.join(f'{v} {RES.get(k, k)}' for k, v in c.items()) or 'none'


def diff(a, b):
    out = []
    for uid, nb in b['units'].items():
        na = a['units'].get(uid)
        base = {'id': uid, 'name': nb['name'], 'faction': nb['faction']}
        if not na:
            out.append({**base, 'field': 'New unit', 'old': '', 'new': cost(nb['cost'])})
            continue
        for f, label, fmt in (('cost', 'Cost', cost), ('build_time', 'Build time', lambda v: f'{v:g} s' if v else '–'), ('hp', 'Health', str), ('armor', 'Armour', str),
                              ('invuln', 'Invulnerable save', lambda v: f'{v}%'), ('models', 'Models', str)):
            if na.get(f) != nb.get(f):
                out.append({**base, 'field': label, 'old': fmt(na.get(f)), 'new': fmt(nb.get(f))})
        wa = {(w[0], w[1]): w for w in na['weapons']}
        wb = {(w[0], w[1]): w for w in nb['weapons']}
        for k in sorted(set(wa) | set(wb)):
            x, y = wa.get(k), wb.get(k)
            if x and y:
                if x[2] != y[2]:
                    out.append({**base, 'field': f'{k[0]} DPS', 'old': f'{x[2]:g}', 'new': f'{y[2]:g}'})
                if x[3] != y[3]:
                    out.append({**base, 'field': f'{k[0]} armour pierce', 'old': str(x[3]), 'new': str(y[3])})
            elif y:
                out.append({**base, 'field': f'New weapon: {k[0]}', 'old': '', 'new': f'{y[2]:g} DPS, AP {y[3]}'})
            else:
                out.append({**base, 'field': f'Removed weapon: {k[0]}', 'old': f'{x[2]:g} DPS, AP {x[3]}', 'new': ''})
    for uid, na in a['units'].items():
        if uid not in b['units']:
            out.append({'id': uid, 'name': na['name'], 'faction': na['faction'], 'field': 'Removed unit', 'old': cost(na['cost']), 'new': ''})
    return out


patches = []
loaded = [json.load(open(p)) for p in snaps]
for i, s in enumerate(loaded):
    tag = str(s['build']).split('.')[0]
    m = {**meta.get(tag, {}), **manual.get(tag, {})}
    hide = {(x[0], x[1]) for x in m.get('hide', [])}
    changes = [c for c in (diff(loaded[i - 1], s) if i else []) if (c['id'], c['field']) not in hide] + list(m.get('changes', []))
    unl = {(x[0], x[1]) for x in m.get('unlisted', [])}
    changes = [{**c, 'unlisted': True} if (c['id'], c['field']) in unl else c for c in changes]
    patches.append({'build': tag, 'version': m.get('version', ''), 'date': m.get('date', ''), 'note': m.get('note', ''), 'changes': changes})
patches.reverse()
json.dump(patches, open(os.path.join(APP, 'src', 'patchnotes.json'), 'w'), separators=(',', ':'))
print(len(patches), 'patches,', sum(len(p['changes']) for p in patches), 'changes')
