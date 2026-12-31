#!/usr/bin/env python3
"""Writes src/shared/mitigation/attack-names.json: what the attacks of the bosses are called on the Traditional Chinese server.

Run it again when that server has got a new patch. The names come from the files of its game client. A few of the newest
fights are left blank in those files, and for these the names of cactbot are used, which come from the same game.
"""
import collections, csv, io, json, re, sys, urllib.request
from pathlib import Path

RAW = 'https://raw.githubusercontent.com'
ENGLISH = f'{RAW}/xivapi/ffxiv-datamining/master/csv/en/Action.csv'
CHINESE = f'{RAW}/thewakingsands/ffxiv-datamining-tc/master/Action.csv'
CACTBOT = [f'{RAW}/OverlayPlugin/cactbot/main/ui/raidboss/data/07-dt/{f}.ts' for f in ('raid/r5s', 'raid/r6s', 'raid/r7s', 'raid/r8s', 'ultimate/futures_rewritten')]
OUT = Path(__file__).resolve().parent.parent / 'src/shared/mitigation/attack-names.json'

csv.field_size_limit(sys.maxsize)
get = lambda url: urllib.request.urlopen(url, timeout=60).read().decode('utf-8-sig')
rows = lambda text: [r for r in csv.reader(io.StringIO(text)) if r and r[0].isdigit() and r[1]]

english_text = get(ENGLISH)
level = next(csv.reader(io.StringIO(english_text))).index('ClassJobLevel')
chinese = {r[0]: r[1] for r in rows(get(CHINESE))}
seen = collections.defaultdict(collections.Counter)
blank = set()
for r in rows(english_text):
    there = chinese.get(r[0], '')
    # players learn their skills at a level, enemies do not
    if r[level] != '0' or not there:
        continue
    if there.startswith('_rsv_'):
        blank.add(r[1])
    elif re.search('[\u4e00-\u9fff]', there) and not re.search('[\u3040-\u30ff]', there.replace('・', '')):
        seen[r[1]][there] += 1
names = {en: c.most_common(1)[0][0] for en, c in seen.items()}

known = {}
for url in CACTBOT:
    part = re.search(r"'locale': 'tc',.*?'replaceText': \{(.*?)\n      \}", get(url), re.S).group(1)
    known |= {a.replace("\\'", "'"): b.replace("\\'", "'") for a, b in re.findall(r"^\s+'((?:[^'\\]|\\.)*)': '((?:[^'\\]|\\.)*)',$", part, re.M)}
filled = {en: known[en] for en in blank - names.keys() if en in known}
names |= filled

OUT.write_text(json.dumps({en.lower(): zh for en, zh in sorted(names.items()) if en != zh}, ensure_ascii=False, indent=0) + '\n', encoding='utf-8')
print(f'{len(names)} names, {len(filled)} of them from cactbot. Still English: {sorted(blank - names.keys())}')
