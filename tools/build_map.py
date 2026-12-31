#!/usr/bin/env python3
"""Wandelt einen Overpass-Auszug (OpenStreetMap, ODbL) in data/map.js um.
Aufruf: python3 build_map.py area.json ../data/map.js"""
import json, math, sys, collections
LAT0, LON0 = 51.4705, 11.9765
KY = 111240.0; KX = 111320.0*math.cos(math.radians(LAT0))
X0, X1, Z0, Z1 = -470, 640, -470, 530
def P(g): return (round((g['lon']-LON0)*KX, 2), round(-(g['lat']-LAT0)*KY, 2))
els = json.load(open(sys.argv[1]))['elements']
T = lambda e: e.get('tags', {})
inb = lambda p, m=0: X0-m <= p[0] <= X1+m and Z0-m <= p[1] <= Z1+m
def area(p): return sum(p[i-1][0]*p[i][1]-p[i][0]*p[i-1][1] for i in range(len(p)))/2
def cen(p): return (sum(a[0] for a in p)/len(p), sum(a[1] for a in p)/len(p))
def inside(p, x, z):
    c = False; j = len(p)-1
    for i in range(len(p)):
        a, b = p[i], p[j]
        if (a[1] > z) != (b[1] > z) and x < (b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]: c = not c
        j = i
    return c
def segd(x, z, a, b):
    dx, dz = b[0]-a[0], b[1]-a[1]; L = dx*dx+dz*dz or 1e-9
    t = max(0, min(1, ((x-a[0])*dx+(z-a[1])*dz)/L)); q = (a[0]+t*dx, a[1]+t*dz)
    return math.hypot(x-q[0], z-q[1]), q, t
def clean(p):
    p = [q for i, q in enumerate(p) if q != p[i-1]]
    ch = True
    while ch and len(p) > 3:           # kollineare Punkte raus
        ch = False
        for i in range(len(p)):
            a, b, c = p[i-1], p[i], p[(i+1) % len(p)]
            d = math.hypot(c[0]-a[0], c[1]-a[1]) or 1e-9
            if abs((c[0]-a[0])*(b[1]-a[1])-(b[0]-a[0])*(c[1]-a[1]))/d < .06:
                p.pop(i); ch = True; break
    return p
def outer(e):
    if e['type'] == 'way': return [P(g) for g in e['geometry']]
    ws = [[P(g) for g in m['geometry']] for m in e['members'] if m['type'] == 'way' and m.get('role') != 'inner' and 'geometry' in m]
    if not ws: return []
    r = ws.pop(0)
    while ws and r[0] != r[-1]:
        for i, w in enumerate(ws):
            if w[0] == r[-1]: r += w[1:]; ws.pop(i); break
            if w[-1] == r[-1]: r += w[::-1][1:]; ws.pop(i); break
        else: break
    return r
# ---- Strassen
W = {'primary': 7.2, 'primary_link': 5, 'secondary': 8.5, 'tertiary': 7.6, 'residential': 6.6, 'living_street': 5.5, 'service': 3.6, 'pedestrian': 5}
streets, sidx, roads, paths, rails = [], {}, [], [], []
def si(n):
    if n not in sidx: sidx[n] = len(streets); streets.append(n)
    return sidx[n]
for e in els:
    if e['type'] != 'way': continue
    t = T(e); h = t.get('highway'); pts = [P(g) for g in e.get('geometry', [])]
    if not any(inb(p, 60) for p in pts): continue
    if h in W and t.get('area') != 'yes':
        if h == 'service' and t.get('tunnel'): continue
        w = W[h]
        if t.get('oneway') == 'yes' and h == 'residential': w = 5.6
        s = t.get('surface', '')
        roads.append({'n': si(t['name']) if 'name' in t else -1, 'c': h[0] if h != 'secondary' else 'S', 'w': w,
          's': 1 if s in ('sett', 'cobblestone', 'pebblestone', 'unhewn_cobblestone') else 2 if s in ('paving_stones', 'concrete') else 0,
          'o': 1 if t.get('oneway') == 'yes' else 0, 'p': pts, 'k': h})
    elif h in ('footway', 'path', 'cycleway', 'steps') and t.get('footway') not in ('sidewalk', 'crossing'):
        paths.append(pts)
    if t.get('railway') == 'tram': rails.append(pts)
seg = collections.defaultdict(list)
for ri, r in enumerate(roads):
    if r['k'] in ('service',): continue
    for a, b in zip(r['p'], r['p'][1:]):
        for gx in range(int(min(a[0], b[0])-32)//32, int(max(a[0], b[0])+32)//32+1):
            for gz in range(int(min(a[1], b[1])-32)//32, int(max(a[1], b[1])+32)//32+1):
                seg[gx, gz].append((ri, a, b))
def near_road(x, z, name=None):
    best = (1e9, None, None)
    for ri, a, b in seg.get((int(x//32), int(z//32)), []):
        if name is not None and roads[ri]['n'] != name: continue
        d, q, _ = segd(x, z, a, b)
        if d < best[0]: best = (d, q, ri)
    return best
# ---- Haeuser
blds = []
for e in els:
    t = T(e)
    if e['type'] == 'node' or 'building' not in t or t['building'] in ('no', 'roof') or t.get('location') == 'underground': continue
    p = outer(e)
    if len(p) < 4: continue
    if p[0] == p[-1]: p = p[:-1]
    p = clean(p)
    if len(p) < 3 or not inb(cen(p), 25): continue
    if area(p) < 0: p.reverse()
    A = abs(area(p))
    if A < 6: continue
    def num(k):
        try: return float(t[k].replace(',', '.').split(';')[0].replace('m', ''))
        except Exception: return None
    blds.append({'p': p, 'A': A, 'k': t['building'], 'l': num('building:levels'), 'h': num('height'), 'rl': num('roof:levels'),
                 'r': t.get('roof:shape', ''), 'name': t.get('name', ''), 't': t, 'id': e['id'], 'y': t.get('start_date', '')})
grid = collections.defaultdict(list)
for i, b in enumerate(blds):
    xs = [q[0] for q in b['p']]; zs = [q[1] for q in b['p']]
    for gx in range(int(min(xs)-1)//32, int(max(xs)+1)//32+1):
        for gz in range(int(min(zs)-1)//32, int(max(zs)+1)//32+1): grid[gx, gz].append(i)
def at(x, z, skip=-1):
    for i in grid.get((int(x//32), int(z//32)), []):
        if i != skip and inside(blds[i]['p'], x, z): return i
    return -1
for i, b in enumerate(blds):
    b['e'] = []; p = b['p']; n = len(p); front = 0
    for j in range(n):
        a, c = p[j], p[(j+1) % n]; L = math.hypot(c[0]-a[0], c[1]-a[1]); nx, nz = (c[1]-a[1])/L, -(c[0]-a[0])/L
        nb = [at(a[0]+(c[0]-a[0])*f+nx*.4, a[1]+(c[1]-a[1])*f+nz*.4, i) for f in (.15, .5, .85)]
        if nb[0] >= 0 and nb[0] == nb[1] == nb[2]: b['e'].append(100+nb[1]); continue
        mx, mz = (a[0]+c[0])/2, (a[1]+c[1])/2; d, q, ri = near_road(mx, mz); f = 1
        if d < 24 and ((q[0]-mx)*nx+(q[1]-mz)*nz)/max(d, .1) > .55:
            if all(at(mx+(q[0]-mx)*k, mz+(q[1]-mz)*k, i) < 0 for k in (.1, .3, .5, .7, .9)): f = 2; front = max(front, L)
        b['e'].append(f)
    b['front'] = front
for b in blds:
    if b['l'] is None:
        k = b['k']; ns = [blds[x-100]['l'] for x in b['e'] if x >= 100 and blds[x-100]['l']]
        if k in ('garage', 'garages', 'shed', 'carport', 'service') or b['A'] < 45: b['l'] = 1
        elif k == 'apartments' and b['front'] > 0: b['l'] = round(sum(ns)/len(ns)) if ns else 4
        elif k in ('house', 'detached', 'terrace', 'semidetached_house'): b['l'] = 2
        elif k in ('industrial', 'retail', 'commercial'): b['l'] = 2
        elif b['front'] > 0: b['l'] = max(ns) if ns else 3
        else: b['l'] = 2
# ---- Adressen
addr, seen = [], set()
def add(t, bi, x=None, z=None):
    s, n = t.get('addr:street'), t.get('addr:housenumber')
    if not s or not n or ',' in n or ';' in n or (s, n) in seen or s not in sidx: return
    b = blds[bi]; p = b['p']; best = None
    for j, f in enumerate(b['e']):
        if f >= 100: continue
        a, c = p[j], p[(j+1) % len(p)]; L = math.hypot(c[0]-a[0], c[1]-a[1])
        if L < 2.2: continue
        if x is None: q = ((a[0]+c[0])/2, (a[1]+c[1])/2); dd = 0
        else:
            dd, q, tt = segd(x, z, a, c); tt = max(1.1/L, min(1-1.1/L, tt)); q = (a[0]+(c[0]-a[0])*tt, a[1]+(c[1]-a[1])*tt)
        d, rq, ri = near_road(q[0], q[1], sidx[s])
        sc = d+(0 if f == 2 else 25)+dd*1.5-min(L, 14)*.3
        if best is None or sc < best[0]: best = (sc, q, (c[1]-a[1])/L, -(c[0]-a[0])/L, d, f, j)
    if best and best[4] < 30 and best[5] == 2 and inb(best[1], -15):
        seen.add((s, n)); addr.append([sidx[s], n, round(best[1][0], 2), round(best[1][1], 2), round(best[2], 3), round(best[3], 3), bi, best[6]])
for i, b in enumerate(blds): add(b['t'], i)
for e in els:
    if e['type'] == 'node' and 'addr:housenumber' in T(e):
        x, z = P(e); bi = at(x, z)
        if bi < 0:
            c = [(min(segd(x, z, blds[i]['p'][j-1], blds[i]['p'][j])[0] for j in range(len(blds[i]['p']))), i) for i in grid.get((int(x//32), int(z//32)), [])]
            if c and min(c)[0] < 5: bi = min(c)[1]
        if bi >= 0: add(T(e), bi, x, z)
# ---- Laeden (nur Gattung, keine echten Firmennamen)
KIND = {'bakery': 'Bäckerei', 'butcher': 'Fleischerei', 'pharmacy': 'Apotheke', 'hairdresser': 'Friseur', 'florist': 'Blumen', 'kiosk': 'Kiosk', 'convenience': 'Spätkauf', 'cafe': 'Eiscafé', 'fast_food': 'Imbiss', 'restaurant': 'Gaststätte', 'pub': 'Kneipe', 'bar': 'Kneipe', 'bicycle': 'Fahrräder', 'laundry': 'Waschsalon', 'stationery': 'Papeterie', 'pet': 'Tierbedarf', 'beauty': 'Kosmetik', 'supermarket': 'Supermarkt', 'dentist': 'Zahnarzt', 'doctors': 'Arztpraxis', 'computer': 'PC-Service', 'second_hand': 'Trödel', 'toys': 'Spielwaren', 'confectionery': 'Süßwaren'}
shops = []
for e in els:
    k = KIND.get(T(e).get('shop')) or KIND.get(T(e).get('amenity'))
    if not k or 'building' in T(e): continue
    if e['type'] == 'node': x, z = P(e)
    elif 'geometry' in e: x, z = cen([P(g) for g in e['geometry']])
    else: continue
    bi = at(x, z)
    if bi < 0: continue
    b = blds[bi]; best = None
    for j, f in enumerate(b['e']):
        if f != 2: continue
        a, c = b['p'][j], b['p'][(j+1) % len(b['p'])]; L = math.hypot(c[0]-a[0], c[1]-a[1])
        if L < 4: continue
        d, q, tt = segd(x, z, a, c); tt = max(2.4/L, min(1-2.4/L, tt)) if L > 5 else .5
        if best is None or d < best[0]: best = (d, a[0]+(c[0]-a[0])*tt, a[1]+(c[1]-a[1])*tt, (c[1]-a[1])/L, -(c[0]-a[0])/L)
    if best: shops.append([k]+[round(v, 2) for v in best[1:]])
# ---- Gruen & Baeume
areas = []
for e in els:
    t = T(e); k = None
    if t.get('landuse') in ('grass', 'meadow', 'allotments', 'recreation_ground', 'village_green') or t.get('leisure') in ('park', 'garden', 'dog_park') or t.get('natural') in ('scrub', 'wood', 'grassland'): k = 'g'
    elif t.get('leisure') in ('playground',): k = 's'
    elif t.get('leisure') == 'pitch' or t.get('leisure') == 'track': k = 'p'
    elif t.get('amenity') == 'parking': k = 'a'
    if not k or e['type'] == 'node': continue
    p = outer(e)
    if len(p) > 3 and any(inb(q) for q in p): areas.append([k, p])
trees = [P(e) for e in els if e['type'] == 'node' and T(e).get('natural') == 'tree' and inb(P(e))]
for e in els:
    if e['type'] == 'way' and T(e).get('natural') == 'tree_row':
        pts = [P(g) for g in e['geometry']]
        for a, b in zip(pts, pts[1:]):
            L = math.hypot(b[0]-a[0], b[1]-a[1]); n = max(1, int(L/8))
            trees += [(round(a[0]+(b[0]-a[0])*i/n, 1), round(a[1]+(b[1]-a[1])*i/n, 1)) for i in range(n) if inb(a)]
walls = [[T(e)['barrier'][0], [P(g) for g in e['geometry']]] for e in els if e['type'] == 'way' and T(e).get('barrier') in ('wall', 'fence', 'hedge') and any(inb(P(g)) for g in e['geometry'])]
stops = [[T(e).get('name', ''), *P(e)] for e in els if e['type'] == 'node' and T(e).get('railway') == 'tram_stop' and inb(P(e))]
fl = lambda p: [v for q in p for v in q]
out = {'b': [], 'streets': streets, 'bounds': [X0, X1, Z0, Z1],
  'roads': [[r['n'], r['c'], r['w'], r['s'], r['o'], fl(r['p'])] for r in roads], 'paths': [fl(p) for p in paths], 'rails': [fl(p) for p in rails],
  'addr': addr, 'shops': shops, 'areas': [[k, fl(p)] for k, p in areas], 'trees': fl(trees), 'walls': [[k, fl(p)] for k, p in walls], 'stops': stops}
KC = {'church': 'C', 'garage': 'G', 'garages': 'G', 'shed': 'G', 'industrial': 'I', 'commercial': 'O', 'office': 'O', 'retail': 'R', 'supermarket': 'R', 'school': 'S', 'civic': 'S', 'public': 'S'}
for b in blds:
    k = 'C' if b['id'] == 32686763 else KC.get(b['k'], 'H' if b['k'] in ('house', 'detached', 'terrace', 'semidetached_house') else 'A')
    out['b'].append([fl(b['p']), b['e'], k, b['l'], b['rl'] if b['rl'] is not None else -1, b['r'], b['h'] or 0])
open(sys.argv[2], 'w').write('// Kartendaten: (c) OpenStreetMap-Mitwirkende, ODbL 1.0\nexport const MAP='+json.dumps(out, ensure_ascii=False, separators=(',', ':'))+';\n')
print('Haeuser', len(blds), 'Adressen', len(addr), 'Laeden', len(shops), 'Baeume', len(trees), 'Strassen', len(roads), 'Schienen', len(rails), 'Flaechen', len(areas), 'Mauern', len(walls), stops)
c = collections.Counter(streets[a[0]] for a in addr if math.hypot(a[2], a[3]) < 330); print(c.most_common(40))
ch = [b for b in blds if b['id'] == 32686763][0]; print('Kirche', ch['p'])
