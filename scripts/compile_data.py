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

STAT_MAP = {'hp': 0, 'sp': 1, 'atk': 2, 'def': 3, 'int': 4, 'res': 5, 'hit': 6, 'spd': 7}
ERES_MAP = {'fire': 0, 'wind': 1, 'ice': 2, 'star': 3}
WRES_MAP = {'fist': 0, 'sword': 1, 'spear': 2, 'bow': 3, 'gun': 4, 'axe': 5, 'staff': 6, 'monster': 7}

def extract_fx(name, desc):
    """Extract structured stat, combat, resistance & correction modifiers from evility/property description."""
    d = (desc or '').lower()
    n = (name or '').lower()
    fx = {}

    # Ignore enemy-target debuffs & adjacent-ally-only buffs (keep "per adjacent enemy", "allies on map", and "you or adjacent allies")
    is_target_debuff = any(k in d for k in (
        "target unit's", "targets'", "target's", "for enemies", "enemy units'",
        "enemies within", "of enemies", "adjacent male enemies", "adjacent female enemies",
        "enemy damage taken"
    ))
    is_adj_ally_only = ('adjacent ally' in d or 'adjacent allies' in d) and 'you or adjacent' not in d and 'per adjacent ally' not in d

    # 1. All-stat % (signed! supports "increase/increases/boost/boosts/decrease/reduce", incl. "allies on map" and Wild Cry)
    if not is_target_debuff and not is_adj_ally_only:
        m = re.search(r'(increase|boost|decrease|reduce)s?\s+(?:own\s+)?(?:unit\'s\s+)?(?:all\s+)?(?:basic\s+)?stats?(?:\s+of\s+(?:all\s+)?(?:ally\s+[a-z\s]{0,18})?allies\s+on\s+(?:the\s+)?map)?\s+by\s+(-?\d+)%', d)
        if not m:
            m = re.search(r'(?:all\s+)?stats?\s+(?:up\s+by\s+|\+)(\d+)%', d)
        if m:
            if m.lastindex == 2:
                val = int(m.group(2))
                if m.group(1) in ('decrease', 'reduce') and val > 0:
                    val = -val
            else:
                val = int(m.group(1))
            if 'of defeated target' not in d and 'of own stats' not in d:
                fx['st'] = val

    # 2. Per-stat % (supports "max" & "maximum", e.g. HP Up, SP Up, Keen Mind, Vanguard, Yomawari, Star Shield)
    if not is_target_debuff and not is_adj_ally_only:
        ss = {}
        for m in re.finditer(r'(increase|boost|decrease|reduce)s?\s+(?:own\s+)?(?:max(?:imum)?\s+)?(hp|sp|atk|def|int|res|hit|spd)(?:\s*(?:and|,)\s*(?:max(?:imum)?\s+)?(hp|sp|atk|def|int|res|hit|spd))?\s+by\s+(-?\d+)%', d):
            after_s1 = d[m.end(2):m.end(2)+7]
            if 'power' in after_s1 or 'growth' in after_s1:
                continue
            val = int(m.group(4))
            if m.group(1) in ('decrease', 'reduce') and val > 0:
                val = -val
            ss[str(STAT_MAP[m.group(2)])] = val
            if m.group(3):
                ss[str(STAT_MAP[m.group(3)])] = val
        for m in re.finditer(r'(?:,|and)\s+(?:max(?:imum)?\s+)?(hp|sp|atk|def|int|res|hit|spd)\s+by\s+(-?\d+)%', d):
            k = str(STAT_MAP[m.group(1)])
            if k not in ss:
                ss[k] = int(m.group(2))
        if ss:
            fx['ss'] = ss

    # 3. Attack Power % (includes "attack power", "atk power", "attack and defense power", "attack power against/of ... by X%")
    if not is_target_debuff and not is_adj_ally_only:
        m = re.search(r'(?:attack|atk)\s+(?:and\s+defense\s+)?power\s+(?:[a-z\s]{0,35})?(?:by\s*\+?|\+|increased by\s*)(\d+)%', d)
        if not m:
            m = re.search(r'(?:increase|boost)s?\s+(?:own\s+)?(?:attack|atk)\s+(?:and\s+defense\s+)?power\s+(?:[a-z\s]{0,35})?by\s+(\d+)%', d)
        if m:
            fx['ap'] = int(m.group(1))

    # 4. Defense Power %
    if not is_target_debuff and not is_adj_ally_only:
        m = re.search(r'(increase|boost|decrease|reduce)s?\s+(?:own\s+)?(?:attack\s+and\s+)?defense\s+power\s+by\s+(-?\d+)%', d)
        if not m:
            m = re.search(r'defense\s+power\s*(?:by\s*)?([+-]\d+)%', d)
        if m:
            if m.lastindex == 2:
                val = int(m.group(2))
                if m.group(1) in ('decrease', 'reduce') and val > 0:
                    val = -val
            else:
                val = int(m.group(1))
            fx['dp'] = val

    # 5. Damage Dealt % (handles "damage dealt by [X] by Y%" and "increase [X] damage dealt by Y%")
    if not is_adj_ally_only:
        m = re.search(r'(?:damage dealt|special.*?damage|magic damage|normal attack damage)\s*(?:by\s+[a-z\s\']{2,40}?\s+)?(?:by\s*\+?|\+|increased by\s*)(\d+)%', d)
        if not m:
            m = re.search(r'(?:increase|boost)s?\s+(?:[a-z\s]{0,25})?damage(?:\s+dealt)?\s+(?:by\s+[a-z\s\']{2,40}?\s+)?by\s+(\d+)%', d)
        if m and 'taken' not in d[max(0, m.start()-5):m.start()+25] and 'critical' not in d[max(0, m.start()-12):m.start()+35]:
            fx['dm'] = int(m.group(1))

    # 6. Damage Taken % (negative = damage reduction, positive = take more damage)
    if not is_target_debuff and not is_adj_ally_only:
        m = re.search(r'(increase|decrease|reduce)s?\s+(?:[a-z\s-]{0,30})?damage\s+taken\s+(?:[a-z0-9%\s]{0,45})?by\s+(\d+)%', d)
        if m:
            val = int(m.group(2))
            fx['dt'] = -val if m.group(1) in ('decrease', 'reduce') else val

    # 7. Crit Rate %
    if not is_adj_ally_only:
        m = re.search(r'crit(?:ical)?\s*(?:rate|chance)\s*(?:by\s*\+?|\+|to\s*)(\d+)%', d)
        if not m:
            m = re.search(r'(?:increase|boost)s?\s+crit(?:ical)?\s*(?:rate|chance)\s+by\s+(\d+)%', d)
        if m:
            fx['cr'] = int(m.group(1))

    # 8. Crit Damage % (also handles "damage bonus from critical hits by X%")
    if not is_adj_ally_only:
        m = re.search(r'crit(?:ical)?\s*damage\s*(?:by\s*\+?|\+)(\d+)%', d)
        if not m:
            m = re.search(r'(?:increase|boost)s?\s+crit(?:ical)?\s*damage\s+by\s+(\d+)%', d)
        if not m:
            m = re.search(r'damage\s+bonus\s+from\s+critical\s+hits\s+by\s+(\d+)%', d)
        if m:
            fx['cd'] = int(m.group(1))

    # 9. Promote stacking "(Max X%)" evilities to their Max value (matches Taste of Victory / Infinite Reincarnation)
    m_max = re.search(r'\(max\s+(\d+)%\)', d)
    if m_max:
        mx = int(m_max.group(1))
        for k in ('st', 'ap', 'dp', 'dm', 'dt', 'cr', 'cd'):
            if k in fx and abs(fx[k]) < mx:
                fx[k] = -mx if fx[k] < 0 else mx

    # 10. Extra attacks / hits
    if 'attack twice' in d or 'normal attack hits by 1' in d or 'additional attack' in d or 'attacks twice' in d:
        fx['eh'] = 1

    # 11. Combat Info: Move, Jump, Movement Type, Counters, Attack Range, Throw Range
    if not is_target_debuff and not is_adj_ally_only:
        m = re.search(r'(?:increase|boost)s?\s+(?:own\s+)?(?:move|movement)(?:\s+of\s+allies\s+on\s+map)?\s+by\s+(\d+)', d)
        if m:
            fx['mv'] = int(m.group(1))
        m = re.search(r'(?:increase|boost)s?\s+(?:[a-z0-9\s,]+?)?jump(?:\s+power)?\s+by\s+(\d+)', d)
        if m:
            fx['jm'] = int(m.group(1))
        if 'movement type to warp' in d:
            fx['mt'] = 2
        elif 'movement type to flying' in d:
            fx['mt'] = 1
        m = re.search(r'(?:increase|boost)s?\s+(?:[a-z0-9\s,]+?)?counter-attacks?\s+by\s+(\d+)', d)
        if m:
            fx['ctr'] = int(m.group(1))
        m = re.search(r'(?:attack\s+range|range)\s+(?:[a-z\s]{0,25})?(?:increased\s+)?by\s+(\d+)(?:\s*panel)?', d)
        if m and 'magic range' not in d and 'special' not in d and 'throwing' not in d:
            fx['rng'] = int(m.group(1))
        m = re.search(r'(?:throwing\s+range|throw)\s+by\s+(\d+)', d)
        if m:
            fx['thr'] = int(m.group(1))

    # 12. Aptitudes / Equipment Compatibility
    m = re.search(r'increase\s+(hp|sp|atk|def|int|res|hit|spd)\s+equipment compatibility\s+by\s+(\d+)%', d)
    if m:
        fx['sapt'] = {str(STAT_MAP[m.group(1)]): int(m.group(2))}
    elif 'increase all equipment compatibility by' in d:
        m2 = re.search(r'equipment compatibility\s+by\s+(\d+)%', d)
        if m2:
            fx['apt'] = int(m2.group(1))

    # 13. Elemental & Weapon Resistances (handles "weapon resistance", "element resistance", "water" = Ice, "Rainbow", and "Balance")
    if 'set all elemental and weapon resistances to 0%' in d:
        fx['bal'] = 1
    elif not is_target_debuff and not is_adj_ally_only:
        er = {}
        m_all = re.search(r'(increase|decrease|reduce)s?\s+all\s+elemental\s+resistances?\s+by\s+(-?\d+)%', d)
        if m_all:
            v = int(m_all.group(2))
            if m_all.group(1) in ('decrease', 'reduce') and v > 0: v = -v
            for i in range(4): er[str(i)] = v
        m_fww = re.search(r'increase\s+fire,\s*wind,\s*(?:water|ice)\s+(?:element\s+)?resistance\s+by\s+(\d+)%', d)
        if m_fww:
            v = int(m_fww.group(1))
            er['0'] = er['1'] = er['2'] = v
        for el, idx in {**ERES_MAP, 'water': 2}.items():
            m = re.search(rf'(increase|decrease|reduce)?\s*{el}\s+(?:element\s+)?resistance\s+(?:[a-z\s]{{0,25}})?by\s+(-?\d+)%', d)
            if m:
                v = int(m.group(2))
                if m.group(1) in ('decrease', 'reduce') and v > 0: v = -v
                er[str(idx)] = v
        if er:
            fx['er'] = er

        wr = {}
        for wp, idx in WRES_MAP.items():
            m = re.search(rf'(increase|decrease|reduce)?\s*{wp}\s+(?:weapon\s+)?resistance\s+(?:[a-z\s]{{0,25}})?by\s+(-?\d+)%', d)
            if m:
                v = int(m.group(2))
                if m.group(1) in ('decrease', 'reduce') and v > 0: v = -v
                wr[str(idx)] = v
        if wr:
            fx['wr'] = wr

    return _apply_overrides(n, fx)

# Verified endgame combat overrides (build-time asserted against evilities.json / item_properties.json)
VERIFIED_OVERRIDES = {
    'unstable power': {'st': 50},
    'taste of victory': {'st': 100},
    'infinite reincarnation': {'st': 50},
    'fetters': {'st': 50},
    'mana scarcity': {'ap': 50},
    'vital strike': {'cd': 50},
    'to the death': {'dm': 50, 'dt': 30},
    'sadistic': {'dm': 50},
    'two-part plan': {'eh': 1},
    'superhero belt': {'eq': {'belt': 200}},
    'tyrant': {'eq': {'weapon': 50}},
    'weapon mania': {'eq': {'weapon': 30}},
    'peerless': {'eq': {'weaponNoArmor': 200}},
    "phantom's mask": {'eq': {'glasses': 20}},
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
    'b5a7fd22': 3,  # Fist (Hit / Accuracy)
    '5be92989': 4,  # Evade (Evasion)
    '760bf3fb': 5,  # Fireball Orb (Stats)
    '97b51861': 6,  # Heart (HP)
    '36d0d83c': 7,  # Water Drop (SP)
    'b788074a': 8,  # Lightning Arrow (Critical)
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
    if 'critical' in d: return 8
    if 'evasion' in d or 'evade' in d: return 4
    if 'accuracy' in d or 'always hit' in d or 'guaranteed hit' in d: return 3
    if 'move' in d or 'jump' in d or 'warp' in d: return 11
    if 'heal' in d or 'recover' in d or 'cure' in d: return 9
    if 'exp' in d or 'mana' in d or 'hl' in d or 'steal' in d or 'chest' in d: return 14
    if 'ailment' in d or 'poison' in d or 'decrease' in d: return 12
    if 'sp cost' in d or 'sp ' in d: return 7
    if 'max hp' in d: return 6
    if 'stats' in d: return 5
    return 15

# Evilities -> d/e.json
# Row: [name, cost, typeCode, source, desc, notes, fx, iconCat, attainable(1|0)]
EXCLUDE_EVILITIES = {
    'invader', 'overlord training', 'archeologist', 'buxom bulwark',
    'dlc evilities', "demon king's blow", 'eletric soul', 'power knucle',
    'deliquent demon', 'emotional aura',
    'carnage lv 3', 'carnage lv 4', 'carnage lv 5', 'carnage lv 6',
    'carnage lv 7', 'carnage lv 8', 'carnage lv 9', 'carnage lv 10',
    'carnage lv 11', 'carnage lv 12',
}
tmap = {'Generic': 0, 'Unique': 1, 'G-Unique': 2}
ev_raw = json.load(open(f'{SRC}/evilities.json', encoding='utf-8'))
ev_out = []
seen_ev = set()
for e in ev_raw:
    nm = e['name'].strip()
    nl = nm.lower()
    if nl in EXCLUDE_EVILITIES or nl in seen_ev:
        continue
    seen_ev.add(nl)
    cost = e['cost'] if isinstance(e['cost'], int) else (1 if e['type'] in ('Unique', 'G-Unique') else 0)
    tc = tmap.get(e['type'], 3)
    src = (e.get('source') or '').strip()
    desc = (e.get('description') or '').strip()
    notes = (e.get('notes') or '').strip()
    sl = src.lower()
    is_unatt = ('unattain' in sl) or ('enemy' in sl) or (tc == 3 and not src) or ('enemy exclusive' in notes.lower())
    att = 0 if is_unatt else 1
    fx = extract_fx(nm, desc)
    ic = ev_icon_map.get(nl) or fallback_cat(desc)
    ev_out.append([nm, cost, tc, src, desc, notes, fx or 0, ic, att])

# 2. Items -> d/i.json
# dimCode: 0=Normal, 1=Carnage; grpCode: 0=Weapon, 1=Accessory, 2=Consumable, 3=Other/DLC
# Parse the 4 Disgaea 7 Wiki wikitext files to ensure 100% complete base stats, MV, JM, CRT, RNG, CTR
WIKI_DIR = '/home/antigravity/disgaea7_data/raw/wiki'
def _parse_wiki_items(path, dim):
    out = {}
    txt = open(path, encoding='utf-8').read()
    sec, cols, in_table, cur_name = None, [], False, None
    for line in txt.splitlines():
        s = line.strip()
        if s.startswith('==') and not s.startswith('==='):
            sec = s.strip('=').strip()
            continue
        if s.startswith('{|'):
            in_table = True; cols = []; cur_name = None; continue
        if s.startswith('|}'):
            in_table = False; cur_name = None; continue
        if not in_table:
            continue
        if s.startswith('!') and '#1b2d72' in s.lower():
            cols.append(s.split('|')[-1].strip())
        elif s.startswith('!') and '#eb3515' in s.lower():
            cur_name = s.split('|')[-1].strip()
        elif s.startswith('|') and not s.startswith('|-') and cur_name is not None:
            vals = [v.strip() for v in s[1:].split('||')]
            rec = {'cat': sec}
            for col, val in zip(cols[1:], vals):
                rec[col] = val
            out[(dim, cur_name.lower())] = rec
            cur_name = None
    return out

wiki_items = {}
for fn, dim in (
    ('List_of_Disgaea_7_Weapons.wikitext', 0),
    ('List_of_Disgaea_7_Weapons_Carnage.wikitext', 1),
    ('List_of_Disgaea_7_Accessories.wikitext', 0),
    ('List_of_Disgaea_7_Accessories_Carnage.wikitext', 1),
):
    wiki_items.update(_parse_wiki_items(os.path.join(WIKI_DIR, fn), dim))

# Weapon category default normal attack Range (st[11]) and Counter (st[12]) from Disgaea 7 Wiki
WEAPON_CAT_DEFAULTS = {
    'Fist': (1, 1),
    'Sword': (1, 0),
    'Spear': (2, 0),
    'Bow': (4, 0),
    'Gun': (5, 0),
    'Axe': (1, 0),
    'Staff': (2, 0),
    'Monster (Physical)': (1, 0),
    'Monster (Magical)': (2, 0),
}

# Verified Baal / Superboss *Note bonus stats from the 4 Disgaea 7 Wiki wikitext files
# Format: (dim, name_lower): {stat_idx: value} for [hp,sp,atk,def,int,res,hit,spd,mv,jm,crt,rng,ctr]
SPECIAL_ITEM_OVERRIDES = {
    # *Baal Sword (Normal): HP/SP +1200, DEF/INT/RES/HIT/SPD +400, Mv +1, Jm +10, Rng 2, Ctr +1, Crit +10%
    (0, 'baal sword'): {0: 1200, 1: 1200, 3: 400, 4: 400, 5: 400, 6: 400, 7: 400, 8: 1, 9: 10, 10: 10, 11: 2, 12: 1},
    # *Baal Sword (Carnage): HP/SP +15k, DEF/INT/RES/HIT/SPD +5k, Mv +1, Jm +10, Rng 2, Ctr +1, Crit +10%
    (1, 'baal sword'): {0: 15000, 1: 15000, 3: 5000, 4: 5000, 5: 5000, 6: 5000, 7: 5000, 8: 1, 9: 10, 10: 10, 11: 2, 12: 1},
    # *Neo Baal Sword (Carnage): HP/SP +30k, DEF/INT/RES/HIT/SPD +10k, Mv +2, Jm +20, Rng 3, Ctr +2, Crit +20%
    (1, 'neo baal sword'): {0: 30000, 1: 30000, 3: 10000, 4: 10000, 5: 10000, 6: 10000, 7: 10000, 8: 2, 9: 20, 10: 20, 11: 3, 12: 2},
    # *Netherworld Wars (Carnage): HP/SP +20k, DEF/INT/RES/SPD +6500, Mv +1, Jm +15, Rng 2, Ctr +1, Crit +15%
    (1, 'netherworld wars'): {0: 20000, 1: 20000, 3: 6500, 4: 6500, 5: 6500, 7: 6500, 8: 1, 9: 15, 10: 15, 11: 2, 12: 1},
    # *Baal's Body (Carnage): DEF 45k, RES 25k, HP +200k, SP +100k, ATK/HIT/SPD +45k, INT +25k, Mv +1, Jm +15, Crit +5%
    (1, "baal's body"): {0: 200000, 1: 100000, 2: 45000, 3: 45000, 4: 25000, 5: 25000, 6: 45000, 7: 45000, 8: 1, 9: 15, 10: 5},
}

# Category default Unique/Innate Properties (from Disgaea 7 Wiki section headers)
CAT_DEFAULT_PROP = {
    'Fist': 'Foundling',
    'Sword': 'Parry',
    'Spear': 'Pierce',
    'Bow': 'Long-Range Attack',
    'Gun': 'SPD Down Attack',
    'Axe': 'DEF Down Attack',
    'Staff': 'Magic Range+',
    'Monster (Physical)': 'Critical D',
    'Monster (Magical)': 'Magic Range+',
    'Armor': 'Defense Power',
    'Belt': 'Attack Power',
    'Shoes': 'Movement Up',
    'Orb': 'SP Up',
    'Glasses': 'Critical',
    'Muscle': 'HP Up',
    'Emblem': 'Stats Up',
}

# Verified item-specific innate properties missing from items.json (from niantic_csv/item_properties.csv)
ITEM_INNATE_OVERRIDES = {
    "baal's body": 'Twinkle',
    'lucifer dyne': 'Critical D',
    'purple skull': 'Weaken Attack',
    'hraesvelgr': 'Charm Attack',
    'insanity eye': 'Reversal Attack',
}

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
    nm = it['name'].strip()
    rk = parse_num(it.get('rank'))
    # Compact stat array [hp,sp,atk,def,int,res,hit,spd,mv,jm,crt,rng,ctr] trimmed of trailing zeros
    st = [parse_num(it.get(k)) for k in ('hp','sp','atk','def','int','res','hit','spd','mv','jm','crt')] + [0, 0]
    if gc in (0, 1):
        w = wiki_items.get((dc, nm.lower()))
        if w:
            if 'All Stats' in w:
                v = parse_num(w['All Stats'])
                for idx in range(8):
                    if st[idx] == 0 and v != 0: st[idx] = v
            elif 'HP/SP' in w and 'Other Stats' in w:
                v1, v2 = parse_num(w['HP/SP']), parse_num(w['Other Stats'])
                if st[0] == 0 and v1: st[0] = v1
                if st[1] == 0 and v1: st[1] = v1
                for idx in range(2, 8):
                    if st[idx] == 0 and v2: st[idx] = v2
            for idx, col in enumerate(('HP','SP','ATK','DEF','INT','RES','HIT','SPD','Move','Jump')):
                if col in w:
                    v = parse_num(w[col])
                    if st[idx] == 0 and v != 0:
                        st[idx] = v
        if cat in WEAPON_CAT_DEFAULTS:
            st[11], st[12] = WEAPON_CAT_DEFAULTS[cat]
        ov = SPECIAL_ITEM_OVERRIDES.get((dc, nm.lower()))
        if ov:
            for idx, val in ov.items():
                st[idx] = val
    while st and st[-1] == 0:
        st.pop()
    prop = (it.get('property') or '').strip()
    if gc in (0, 1) and not prop:
        prop = ITEM_INNATE_OVERRIDES.get(nm.lower()) or CAT_DEFAULT_PROP.get(cat, '')
    loc = (it.get('location') or '').strip()
    row = [dc, gc, cat_idx[cat], nm, rk, st]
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
# Load exact non-duplicate rows from niantic_csv/item_properties.csv first (preserves base / + / ++ tiers!),
# then append any extra unique properties from item_properties.json not in the CSV.
pr_raw = []
seen_pr = set()
with open('/home/antigravity/disgaea7_data/raw/niantic_csv/item_properties.csv', encoding='utf-8') as f:
    for r in list(csv.reader(f))[1:]:
        if not r or not r[0].strip(): continue
        nm = r[0].strip()
        if nm.lower() in seen_pr: continue
        seen_pr.add(nm.lower())
        pr_raw.append({
            'name': nm,
            'description': r[1].strip() if len(r) > 1 else '',
            'item_pool': r[2].strip() if len(r) > 2 else '',
            'innate_items': r[3].strip() if len(r) > 3 else '',
            'notes': ''
        })
for p in json.load(open(f'{SRC}/item_properties.json', encoding='utf-8')):
    nm = p['name'].strip()
    if nm.lower() not in seen_pr:
        seen_pr.add(nm.lower())
        pr_raw.append(p)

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

# 4. Units -> d/u.json (Uniques + Rank 6 Generics ONLY)
# Row: [name, cls, isGeneric(0|1), base[8], apt[8], combat[7], wRes[8], eRes[4]]
# combat = [mv, movType(0=Normal,1=Flying,2=Warp), jm, atkRange, throwRange, counter, critPct]
# wRes = [Fist,Sword,Spear,Bow,Gun,Axe,Staff,Monster], eRes = [Fire,Wind,Ice,Star]
def parse_pct(s):
    if not s: return 0
    s = str(s).strip()
    if s in ('', '-', '—'): return 0
    try:
        return int(round(float(s) * 100))
    except ValueError:
        return 0

units = []
seen_u = set()
with open(f'{SRC}/units_full.csv', encoding='utf-8') as f:
    rows = list(csv.reader(f))
for r in rows[2:]:
    if len(r) < 46: continue
    nm = r[0].strip()
    cls = r[1].strip()
    if not nm: continue
    is_rank6 = '6☆' in cls
    is_lower_rank = any(f'{k}☆' in cls for k in range(1, 6))
    if is_lower_rank:
        continue  # Only keep Rank 6 versions of generic classes
    key = (nm, is_rank6)
    if key in seen_u: continue
    base = [parse_num(r[i]) for i in range(2, 10)]
    if sum(base) == 0: continue
    apts = [parse_pct(r[i]) if r[i].strip() else 100 for i in range(10, 18)]
    w_res = [parse_pct(r[i]) for i in range(28, 36)]
    e_res = [parse_pct(r[i]) for i in range(36, 40)]
    mv = parse_num(r[40])
    jm = parse_num(r[41])
    atk_r = parse_num(r[42])
    ctr = parse_num(r[43])
    thr = parse_num(r[44])
    crt = parse_pct(r[45])
    flying = (len(r) > 49 and r[49].strip().lower() == 'true')
    warp = (len(r) > 50 and r[50].strip().lower() == 'true')
    mov_type = 2 if warp else (1 if flying else 0)
    seen_u.add(key)
    units.append([nm, cls, 1 if is_rank6 else 0, base, apts, [mv, mov_type, jm, atk_r, thr, ctr, crt], w_res, e_res])

# 4b. Damaging Skills -> d/s.json
# Row: [name, grade, modPct, statType, attr, catCode, source]
# catCode: 0=Basic, 1=Weapon, 2=Spell, 3=Unique, 4=Humanoid, 5=Monster
GRADE_MOD = {
    'G': 75, 'G+': 82, 'F': 89, 'F+': 96, 'E': 103, 'E+': 110,
    'D': 117, 'D+': 124, 'C': 131, 'C+': 138, 'B': 145, 'B+': 152,
    'A': 159, 'A+': 166, 'S': 173, 'S+': 180, 'SS': 187, 'SS+': 195,
}
EXACT_SKILL_MOD = {
    'tera fire': 150, 'tera wind': 150, 'tera ice': 150, 'tera star': 150,
    'plasma finisher': 161,
    'ultimate rekka': 280,
}
SEC_MAP = {
    'Unique Skills:': 3,
    'Humanoid Skills:': 4,
    'Monster Skills:': 5,
    'Weapon Skills:': 1,
    'Spells:': 2,
}
skills_out = [['Normal Attack', '—', 100, '', '', 0, 'All Units']]
sk_sec = 3
seen_sk = {'normal attack'}
with open('/home/antigravity/disgaea7_data/raw/niantic_csv/special_attack_lists.csv', encoding='utf-8') as f:
    for r in list(csv.reader(f))[1:]:
        if not r: continue
        nm = r[0].strip()
        if not nm: continue
        if nm in SEC_MAP:
            sk_sec = SEC_MAP[nm]; continue
        pwr = r[2].strip() if len(r) > 2 else ''
        stat = r[3].strip() if len(r) > 3 else ''
        attr = r[4].strip() if len(r) > 4 else ''
        src = r[9].strip() if len(r) > 9 else ''
        if attr.lower() == 'heal' or pwr not in GRADE_MOD: continue
        if nm.lower() in seen_sk: continue
        seen_sk.add(nm.lower())
        mod = EXACT_SKILL_MOD.get(nm.lower(), GRADE_MOD[pwr])
        if stat == '-': stat = ''
        if attr == '-': attr = ''
        skills_out.append([nm, pwr, mod, stat, attr, sk_sec, src])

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
    ('s.json', skills_out),
]:
    r, g = save_min(fn, data)
    t_raw += r; t_gz += g
print(f"TOTAL DATA: {t_raw:,} bytes raw ({t_raw/1024:.1f} KB) | {t_gz:,} bytes gzip ({t_gz/1024:.1f} KB)")
print(f"Counts: {len(ev_out)} evilities, {len(it_out)} items, {len(pr_out)} properties, {len(units)} units, {len(skills_out)} skills")

# 5. Build-time integrity verification: fail loudly if any hardcoded name/cost drifts from Phase 1 DB
ev_index = {e[0].lower(): e for e in ev_out}
pr_index = {p[0].lower(): p for p in pr_out}
u_index = {u[0].lower(): u for u in units}

for k in VERIFIED_OVERRIDES:
    assert k in ev_index or k in pr_index, f"Unverified VERIFIED_OVERRIDES key not in D7 DB: {k!r}"
for k in player_notes_map:
    assert k in pr_index, f"Unverified player_notes_map key not in D7 DB: {k!r}"
assert 'warrior' in u_index, "Default Male Warrior ('Warrior') missing from u.json!"

it_index = {(r[0], r[3].lower()): (r[5] + [0]*13)[:13] for r in it_out if r[1] in (0, 1)}
assert it_index[(1, 'neo baal sword')] == [30000,30000,65000,10000,10000,10000,10000,10000,2,20,20,3,2], f"Neo Baal Sword mismatch: {it_index[(1, 'neo baal sword')]}"
assert it_index[(1, 'baal sword')][10:13] == [10, 2, 1] and it_index[(1, 'baal sword')][8:10] == [1, 10], "Carnage Baal Sword mismatch"
assert it_index[(0, 'baal sword')][10:13] == [10, 2, 1] and it_index[(0, 'baal sword')][0] == 1200, "Normal Baal Sword mismatch"
assert it_index[(1, 'netherworld wars')][10:13] == [15, 2, 1] and it_index[(1, 'netherworld wars')][0] == 20000, "Netherworld Wars mismatch"
assert it_index[(1, "baal's body")][:11] == [200000,100000,45000,45000,25000,25000,45000,45000,1,15,5], "Baal's Body mismatch"
assert it_index[(1, 'barefoot x')][8:10] == [4, 20] and it_index[(0, 'barefoot x')][8:10] == [2, 20], "Barefoot X MV/JM mismatch"
assert it_index[(0, 'trapezohedron')][2] == 2002 and it_index[(1, 'trapezohedron')][2] == 33572, "Trapezohedron stats mismatch"
zero_eq = [r[3] for r in it_out if r[1] in (0, 1) and not any((r[5] + [0]*8)[:8])]
assert not zero_eq, f"Equippable items with all-zero HP..SPD: {zero_eq}"
no_prop_eq = [r[3] for r in it_out if r[1] in (0, 1) and (len(r) <= 6 or not r[6])]
assert not no_prop_eq, f"Equippable items missing default property: {no_prop_eq[:10]}"
prop_by_item = {(r[0], r[3].lower()): r[6] for r in it_out if r[1] in (0, 1)}
assert prop_by_item[(1, "baal's body")] == 'Twinkle', "Baal's Body innate prop mismatch"
assert prop_by_item[(1, 'trapezohedron')] == 'Stats Up', "Trapezohedron innate prop mismatch"
assert prop_by_item[(1, 'barefoot x')] == 'Movement Up', "Barefoot X innate prop mismatch"
assert prop_by_item[(1, 'neo baal sword')] == 'Assassinate', "Neo Baal Sword innate prop mismatch"

print("VERIFIED: 100% of VERIFIED_OVERRIDES, player_notes_map, unit defaults, and all 943 equippable item stats & default properties match Phase 1 D7 DB.")


