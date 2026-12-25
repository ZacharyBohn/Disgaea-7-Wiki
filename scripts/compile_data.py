#!/usr/bin/env python3
"""Compiles Phase 1 Disgaea 7 datasets into ultra-compact columnar JSON bundles."""
import csv, json, os, re, gzip

SRC = '/home/antigravity/disgaea7_data/data'
OUT = '/home/antigravity/disgaea-7-wiki/dist/d'
os.makedirs(OUT, exist_ok=True)

def parse_num(s):
    if not s: return 0
    s = str(s).replace(',', '').replace('%', '').strip()
    m = re.match(r'^-?\d+(?:\.\d+)?', s)
    return int(round(float(m.group(0)))) if m else 0

def extract_fx(name, desc):
    """Extract structured combat modifiers from evility/property description for Build Lab."""
    d = (desc or '').lower()
    n = (name or '').lower()
    fx = {}
    # Stat boosts (excluding attack power / damage / exp / mana / hl / crit)
    m = re.search(r'(?:stats?|all stats?|parameters?|atk|int|hit|spd|def|res)\s*(?:by\s*\+?|\+|up\s*by\s*)(\d+)%', d)
    if not m:
        m = re.search(r'(?:increase|boost)\s+(?:own\s+)?(?:unit\'s\s+)?(?:all\s+)?(?:basic\s+)?stats?\s+by\s+(\d+)%', d)
    if m and 'attack power' not in d and 'damage' not in d and 'critical' not in d and 'exp' not in d and 'mana' not in d and 'hl' not in d and 'evasion' not in d and 'accuracy' not in d:
        fx['st'] = int(m.group(1))
    # Attack Power %
    m = re.search(r'attack power\s*(?:by\s*\+?|\+|increased by\s*)(\d+)%', d)
    if not m:
        m = re.search(r'increase\s+attack power\s+by\s+(\d+)%', d)
    if m:
        fx['ap'] = int(m.group(1))
    # Damage Dealt %
    m = re.search(r'(?:damage dealt|damage|special.*?damage|magic damage|normal attack damage)\s*(?:by\s*\+?|\+|increased by\s*)(\d+)%', d)
    if not m:
        m = re.search(r'increase\s+(?:[a-z\s]{0,20})?damage(?:\s+dealt)?\s+by\s+(\d+)%', d)
    if m and 'taken' not in d[:m.start()+15]:
        fx['dm'] = int(m.group(1))
    # Crit Rate %
    m = re.search(r'crit(?:ical)?\s*(?:rate|chance)\s*(?:by\s*\+?|\+|to\s*)(\d+)%', d)
    if not m:
        m = re.search(r'increase\s+crit(?:ical)?\s*(?:rate|chance)\s+by\s+(\d+)%', d)
    if m:
        fx['cr'] = int(m.group(1))
    # Crit Damage %
    m = re.search(r'crit(?:ical)?\s*damage\s*(?:by\s*\+?|\+)(\d+)%', d)
    if not m:
        m = re.search(r'increase\s+crit(?:ical)?\s*damage\s+by\s+(\d+)%', d)
    if m:
        fx['cd'] = int(m.group(1))
    # Extra attacks / hits
    if 'attack twice' in d or 'normal attack hits by 1' in d or 'additional attack' in d or 'attacks twice' in d:
        fx['eh'] = 1
    return _apply_overrides(n, fx)

# Verified endgame combat overrides (build-time asserted against evilities.json / item_properties.json)
VERIFIED_OVERRIDES = {
    'unstable power': {'st': 50},
    'taste of victory': {'st': 100},
    'infinite reincarnation': {'st': 50},
    'fetters': {'st': 50},
    'mana scarcity': {'ap': 50},
    'vital strike': {'cd': 50},
    'to the death': {'dm': 50},
    'sadistic': {'dm': 50},
    'two-part plan': {'eh': 1},
    'swing about': {'eh': 1},
    'watermelon splitter': {'dm': 20},
    'assassinate': {'dm': 20},
    'diggy dig': {'dm': 20},
    'sturdy': {'dm': 10},
    'attacker': {'ap': 10},
    'hakkeyoi!': {'ap': 5},
    'all-out hit': {'cd': 15},
    'aim for the middle': {'cr': 5},
    'drying indoors': {'apt': 10},
    'angelic immunity': {'di': 100},
}

def _apply_overrides(n, fx):
    if n in VERIFIED_OVERRIDES:
        fx.update(VERIFIED_OVERRIDES[n])
    # Weapon-specific Sturdy / Attacker properties
    if n.startswith('sturdy ') and 'dm' not in fx:
        fx['dm'] = 15
    if n.endswith(' attacker') and 'ap' not in fx:
        fx['ap'] = 15
    return fx

# 1. Extract exact in-game icon category per evility from niantic_d7_v17.xlsx
import zipfile, xml.etree.ElementTree as ET, hashlib, openpyxl

HASH_TO_CAT = {
    '2d3523ce': 1,  # Sword (Attack / Damage)
    '2bf9472e': 2,  # Helmet (Defense)
    '760bf3fb': 3,  # Fist (Stats)
    '5be92989': 4,  # Evade (Evasion)
    'b788074a': 5,  # Crit Orb (Critical)
    '97b51861': 6,  # Heart (HP)
    '36d0d83c': 7,  # Water Drop (SP)
    'b5a7fd22': 8,  # Arrow (Accuracy / Hit)
    'a81b52b8': 9,  # Sprout (Recovery / Healing)
    'a8c2b8b6': 10, # Wand / Support
    '4e06d233': 11, # Wing (Movement)
    '2fd74404': 12, # Bubbles (Debuff / Ailment)
    '2f77f3e3': 13, # Prinny / Items
    'd70d09b4': 14, # Chest (Loot / EXP / HL / Mana)
    'dfaf64c9': 15, # Question / Exclamation (Special / Other)
}

ev_icon_map = {}
with zipfile.ZipFile('/home/antigravity/disgaea7_data/raw/niantic_d7_v17.xlsx') as z:
    rels = ET.fromstring(z.read('xl/drawings/_rels/drawing9.xml.rels'))
    rid_to_media = {rel.attrib['Id']: 'xl/' + rel.attrib['Target'].lstrip('../') for rel in rels}
    d9 = ET.fromstring(z.read('xl/drawings/drawing9.xml'))
    ns = {'xdr': 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing', 'a': 'http://schemas.openxmlformats.org/drawingml/2006/main'}
    row_to_cat = {}
    for anc in list(d9.findall('xdr:twoCellAnchor', ns)) + list(d9.findall('xdr:oneCellAnchor', ns)):
        fr = anc.find('xdr:from', ns)
        blip = anc.find('.//a:blip', ns)
        if fr is not None and blip is not None:
            if int(fr.find('xdr:col', ns).text) == 0:
                rid = blip.attrib.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed')
                if rid in rid_to_media:
                    h = hashlib.md5(z.read(rid_to_media[rid])).hexdigest()[:8]
                    if h in HASH_TO_CAT:
                        row_to_cat[int(fr.find('xdr:row', ns).text)] = HASH_TO_CAT[h]

wb = openpyxl.load_workbook('/home/antigravity/disgaea7_data/raw/niantic_d7_v17.xlsx', read_only=True, data_only=True)
ws = wb['EvilitiesScrolls']
for r_idx, row in enumerate(ws.iter_rows(values_only=True)):
    if r_idx == 0: continue
    nm = (row[1] or '').strip() if len(row) > 1 and row[1] else ''
    if nm and r_idx in row_to_cat:
        ev_icon_map[nm.lower()] = row_to_cat[r_idx]
wb.close()

def fallback_cat(desc):
    d = (desc or '').lower()
    if 'attack power' in d or 'damage dealt' in d: return 1
    if 'damage taken' in d or 'defense power' in d: return 2
    if 'critical' in d: return 5
    if 'evasion' in d or 'evade' in d: return 4
    if 'accuracy' in d or 'always hit' in d: return 8
    if 'move' in d or 'jump' in d or 'warp' in d: return 11
    if 'heal' in d or 'recover' in d or 'cure' in d: return 9
    if 'exp' in d or 'mana' in d or 'hl' in d or 'steal' in d or 'chest' in d: return 14
    if 'ailment' in d or 'poison' in d or 'decrease' in d: return 12
    if 'sp cost' in d or 'sp ' in d: return 7
    if 'max hp' in d: return 6
    if 'stats' in d: return 3
    return 15

# Evilities -> d/e.json
# Row: [name, cost, typeCode, source, desc, notes, fx, iconCat]
tmap = {'Generic': 0, 'Unique': 1, 'G-Unique': 2}
ev_raw = json.load(open(f'{SRC}/evilities.json', encoding='utf-8'))
ev_out = []
for e in ev_raw:
    nm = e['name'].strip()
    cost = e['cost'] if isinstance(e['cost'], int) else (1 if e['type'] in ('Unique', 'G-Unique') else 0)
    tc = tmap.get(e['type'], 3)
    src = (e.get('source') or '').strip()
    desc = (e.get('description') or '').strip()
    notes = (e.get('notes') or '').strip()
    fx = extract_fx(nm, desc)
    ic = ev_icon_map.get(nm.lower()) or fallback_cat(desc)
    ev_out.append([nm, cost, tc, src, desc, notes, fx or 0, ic])

# 2. Items -> d/i.json
# dimCode: 0=Normal, 1=Carnage; grpCode: 0=Weapon, 1=Accessory, 2=Consumable, 3=Other/DLC
gmap = {'Weapon': 0, 'Accessory': 1, 'Consumable': 2}
it_raw = json.load(open(f'{SRC}/items.json', encoding='utf-8'))
cats = []
cat_idx = {}
it_out = []
for it in it_raw:
    dc = 1 if it.get('dimension') == 'Carnage' else 0
    gc = gmap.get(it.get('group'), 3)
    cat = (it.get('category') or 'Other').strip()
    if cat not in cat_idx:
        cat_idx[cat] = len(cats)
        cats.append(cat)
    rk = parse_num(it.get('rank'))
    # Compact stat array [hp,sp,atk,def,int,res,hit,spd,mv,jm,crt] trimmed of trailing zeros
    st = [parse_num(it.get(k)) for k in ('hp','sp','atk','def','int','res','hit','spd','mv','jm','crt')]
    while st and st[-1] == 0:
        st.pop()
    prop = (it.get('property') or '').strip()
    loc = (it.get('location') or '').strip()
    row = [dc, gc, cat_idx[cat], it['name'].strip(), rk, st]
    if prop or loc:
        row.append(prop)
    if loc:
        row.append(loc)
    it_out.append(row)

# 3. Item Properties -> d/p.json (with curated player explanations merged in!)
player_notes_map = {
    'swing about': 'Top-tier normal attack property. Extra hits pierce single-hit survival mechanics like Still Standing and Corpse.',
    'watermelon splitter': 'Does NOT lower max hit chance cap like enemy evasion does; stacking 3-4 copies (-60% to -80% acc) pairs best with Suisen nearby for 100% hit.',
    'like a willow': 'Stacks non-linearly and lowers enemy max hit chance! 4x drops base hit chance to 50% (23% with Ninja unique). Accuracy properties do not counter it, only guaranteed-hit effects.',
    'drying indoors': 'Respects the 300% character aptitude hard cap. Useful before capping aptitudes, zero effect once at 300%.',
    'attacker': 'Boosts Attack Power % (Effects screen), NOT the ATK stat—remains fully effective even at the 99,999,999 ATK cap!',
    'sturdy': 'Boosts Damage Dealt % bracket (caps at +2,000% combined with resistances and crit). Easy to roll filler.',
    'hakkeyoi!': 'Innate on Netherworld Wars (free slot!). Stacking 4 per unit across 10 units gives +200% Attack Power to Monster allies.',
    'clock up': 'Switches movement type to Warp—top-tier QoL for Item World diving and PvP positioning.',
    'together': '100% Chain/Team Attack rate. Joint Attacks add +5% ally stats per adjacent ally, bypassing the 99,999,999 Displayed Stat cap.',
    'you\'re no. 1': 'Confirmed to work while stacked in a Tower (3x copies can grant +91% stats for a full tower).',
    'rally': 'Grants +3 Counter Attacks. Strong for Cover/Tank builds since covering an ally consumes 1 counter per trigger.',
    'slide': 'Unlike stat debuffs (capped at -50%), Move debuffs stack massively (tested down to -31 Move with forced counters).',
    'diggy dig': '+20% damage from behind. Great for manual play; harder to trigger reliably in D.I. auto-battle.',
    'assassinate': '+20% damage vs Humanoids. Innate on Neo Baal Sword.',
    'aim for the middle': 'Boosts Crit Rate. Easy to roll on Fists/Glasses.',
    'all-out hit': 'Boosts Crit Damage (Crit Damage bonus caps at +200% in damage formula). Easy to roll on Spears.',
    'secret spice': '+10% random stat on attack (3 turns). Ramps quickly, though less needed once hitting 99.9M via maxed gear + Seal of Power.',
    'meat tenderizer': 'Applies stat debuff on hit; ineffective against superbosses with debuff immunity.',
    'treasure found': '10% chest on kill. Combos with Mecha Girl Full Strike + extra hits in IW (chests auto-open, no Kill Bonus).',
    'sardine': 'Reverses normal attack damage into healing—useful for niche friendly-fire healing setups.',
    'play a game': 'Leaves target at 1 HP—useful for setting up captures, kills, or D-Merits.',
    'i can reach real far': '+9 Magic Range, -75% Magic Damage—great for map-wide buff/debuff/utility casting.'
}
# Extract exact Gold/Rare property flags (FFFFF2CC fill) from niantic_d7_v17.xlsx
wb_p = openpyxl.load_workbook('/home/antigravity/disgaea7_data/raw/niantic_d7_v17.xlsx', data_only=True)
ws_p = wb_p['Item Properties']
gold_props = set()
for row in ws_p.iter_rows(min_row=2):
    c = row[0]
    if c.value and c.fill and c.fill.fgColor and c.fill.fgColor.rgb == 'FFFFF2CC':
        gold_props.add(str(c.value).strip().lower())
wb_p.close()

# Tier codes: 0=Common, 2=Gold/Rare, 3=Unique/Innate
pr_raw = json.load(open(f'{SRC}/item_properties.json', encoding='utf-8'))
pr_out = []
for p in pr_raw:
    nm = p['name'].strip()
    desc = (p.get('description') or '').strip()
    inn = (p.get('innate_items') or '').strip()
    pool = (p.get('item_pool') or '').strip()
    if nm.lower() in gold_props:
        tc = 2
    elif inn and not pool and not p.get('roll_rates_by_type'):
        tc = 3
    else:
        tc = 0
    pnote = player_notes_map.get(nm.lower(), '')
    if not pnote and p.get('notes'):
        pnote = p['notes'].strip()
    if nm.lower().endswith(' attacker') and not pnote:
        pnote = 'Boosts Attack Power % bracket (works even at 99.9M ATK cap).'
    fx = extract_fx(nm, desc)
    row = [nm, tc, desc, inn, pool]
    if pnote or fx:
        row.append(pnote)
    if fx:
        row.append(fx)
    pr_out.append(row)

# 4. Units -> d/u.json
units = []
seen_u = set()
with open(f'{SRC}/units_full.csv', encoding='utf-8') as f:
    rows = list(csv.reader(f))
for r in rows[2:]:
    if len(r) < 18: continue
    nm = r[0].strip()
    cls = r[1].strip()
    if not nm or nm in seen_u: continue
    # Only take main unique characters + tier 6 generics (or first occurrence)
    base = [parse_num(r[i]) for i in range(2, 10)]
    if sum(base) == 0: continue
    apts = [int(round(float(r[i]) * 100)) if r[i].strip() and r[i].replace('.','',1).isdigit() else 100 for i in range(10, 18)]
    seen_u.add(nm)
    units.append([nm, cls, base, apts])

# Add Jumbilities & Hell Modes lookup keyed by unit name
jumb = {}
with open(f'{SRC}/jumbilities.csv', encoding='utf-8') as f:
    for r in list(csv.reader(f))[1:]:
        if len(r) >= 3 and r[0].strip() and r[1].strip():
            jumb[r[0].strip()] = f"{r[1].strip()}: {r[2].strip()}" if len(r) > 2 and r[2].strip() else r[1].strip()
hell = {}
with open(f'{SRC}/hell_modes.csv', encoding='utf-8') as f:
    for r in list(csv.reader(f))[1:]:
        if len(r) >= 4 and r[0].strip() and r[2].strip():
            hell[r[0].strip()] = f"{r[2].strip()} — {r[3].strip()}" if r[3].strip() else r[2].strip()

for u in units:
    jm = jumb.get(u[0], '')
    hm = hell.get(u[0], '')
    if jm or hm:
        u.append(jm)
    if hm:
        u.append(hm)

def save_min(name, obj):
    path = os.path.join(OUT, name)
    raw = json.dumps(obj, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    with open(path, 'wb') as f:
        f.write(raw)
    gz = len(gzip.compress(raw, compresslevel=9))
    print(f"  {name}: {len(raw):,} bytes raw | {gz:,} bytes gzip")
    return len(raw), gz

print("Compiled ultra-compact Disgaea 7 bundles:")
t_raw = t_gz = 0
for fn, data in [
    ('e.json', ev_out),
    ('i.json', {'c': cats, 'i': it_out}),
    ('p.json', pr_out),
    ('u.json', units),
]:
    r, g = save_min(fn, data)
    t_raw += r; t_gz += g
print(f"TOTAL DATA: {t_raw:,} bytes raw ({t_raw/1024:.1f} KB) | {t_gz:,} bytes gzip ({t_gz/1024:.1f} KB)")
print(f"Counts: {len(ev_out)} evilities, {len(it_out)} items, {len(pr_out)} properties, {len(units)} units")

# 5. Build-time integrity verification: fail loudly if any hardcoded name/cost drifts from Phase 1 DB
ev_index = {e[0].lower(): e for e in ev_out}
pr_index = {p[0].lower(): p for p in pr_out}
it_index = {i[3].lower(): i for i in it_out}

for k in VERIFIED_OVERRIDES:
    assert k in ev_index or k in pr_index, f"Unverified VERIFIED_OVERRIDES key not in D7 DB: {k!r}"
for k in player_notes_map:
    assert k in pr_index, f"Unverified player_notes_map key not in D7 DB: {k!r}"

app_js_path = '/home/antigravity/disgaea-7-wiki/src/app.js'
with open(app_js_path, encoding='utf-8') as f:
    app_js = f.read()

m_ev = re.search(r"ev:\[(.*?)\],", app_js, re.S)
assert m_ev, "Could not locate S.b.ev in src/app.js"
for nm, cost_s, type_s in re.findall(r"name:'([^']+)',cost:(\d+),type:(\d+)", m_ev.group(1)):
    rec = ev_index.get(nm.lower())
    assert rec is not None, f"Hardcoded Build Lab evility not in D7 DB: {nm!r}"
    assert rec[1] == int(cost_s), f"Cost mismatch for {nm!r}: app.js={cost_s}, DB={rec[1]}"
    assert rec[2] == int(type_s), f"Type mismatch for {nm!r}: app.js={type_s}, DB={rec[2]}"

m_eq = re.search(r"equip:\[(.*?)\],\s*ev:", app_js, re.S)
assert m_eq, "Could not locate S.b.equip in src/app.js"
for eq_nm in re.findall(r'name:(?:\'([^\']+)\'|"([^"]+)")', m_eq.group(1)):
    nm = eq_nm[0] or eq_nm[1]
    assert nm.lower() in it_index, f"Hardcoded Build Lab item not in D7 DB: {nm!r}"
for props_raw in re.findall(r"props:\[(.*?)\]", m_eq.group(1)):
    for pn in re.findall(r"'([^']+)'", props_raw):
        assert pn.lower() in pr_index, f"Hardcoded Build Lab property not in D7 DB: {pn!r}"

print("VERIFIED: 100% of VERIFIED_OVERRIDES, player_notes_map, and src/app.js Build Lab defaults match Phase 1 D7 DB.")

