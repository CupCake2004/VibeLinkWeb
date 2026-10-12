from pathlib import Path
from collections import Counter
from html import unescape
import re, json, hashlib, sys

sys.stdout.reconfigure(encoding='utf-8')
ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent
SKIP = {'node_modules', '.git', 'dist', 'build', 'coverage', '__pycache__'}
CODE = {'.js', '.mjs', '.cjs', '.html', '.css', '.json'}

def unique(items):
    return list(dict.fromkeys(items))

def strip_tags(value):
    value = re.sub(r'<script\b.*?</script>|<style\b.*?</style>', '', value, flags=re.S|re.I)
    return re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', ' ', value))).strip()

def symbols(source):
    values = re.findall(r'\b(?:async\s+)?function\s+([\w$]+)\s*\(', source)
    values += re.findall(r'\b(?:const|let|var)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:\([^;{}]*?\)|[\w$]+)\s*=>', source)
    values += re.findall(r'^\s*(?:async\s+)?([\w$]+)\s*\([^;\n]*\)\s*\{', source, re.M)
    values += re.findall(r'\b([\w$]+)\s*:\s*(?:async\s+)?function\s*\(', source)
    values += re.findall(r'\b(?:window|globalThis)\.([\w$]+)\s*=\s*(?:async\s+)?function\s*\(', source)
    values += re.findall(r'^\s*(?:async\s+)?([\w$]+)\s*\([\w\s,={}\[\].?]*\)\s*\{', source, re.M)
    return unique(x for x in values if x not in {'if','for','while','switch','catch','with','function','constructor'})

records=[]
assets=[]
for directory in ['frontend', 'functions', 'backend', 'tools', 'future_features']:
    for path in sorted((ROOT/directory).rglob('*')):
        if not path.is_file() or any(x in SKIP for x in path.parts) or path.name.startswith('.'):
            continue
        rel=path.relative_to(ROOT).as_posix()
        if path.suffix not in CODE or path.name in {'package-lock.json'}:
            if directory=='frontend' or directory=='future_features':
                assets.append({'path':rel,'bytes':path.stat().st_size})
            continue
        if path.suffix=='.json' and path.name!='package.json':
            continue
        external='vendor' in path.parts
        source=path.read_text(encoding='utf-8-sig',errors='replace') if not external else ''
        record={
            'path':rel,'bytes':path.stat().st_size,
            'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),
            'kind':'dependency' if external else path.suffix.lstrip('.'),
            'symbols':symbols(source) if path.suffix in {'.js','.mjs','.cjs'} else [],
            'exports':unique(re.findall(r'\bexport\s+(?:(?:async\s+)?function|const|let|class)\s+([\w$]+)',source)),
            'imports':unique(re.findall(r'(?:from\s*|require\s*\(\s*)[\'"]([^\'"]+)[\'"]',source)),
            'callables':unique(re.findall(r'httpsCallable\s*\(\s*(?:[\w$.]+|getFunctions\s*\((?:[^()]|\([^()]*\))*\))\s*,\s*[\'"]([^\'"\n]+)[\'"]',source)),
            'collections':unique(re.findall(r'(?:\.collection\s*\(\s*|(?<!\.)\bcollection\s*\(\s*[\w$.]+\s*,\s*)[\'"]([^\'"\n]+)[\'"]',source)),
            'events':unique(re.findall(r'addEventListener\s*\(\s*[\'"]([^\'"]+)[\'"]',source)),
            'storage_keys':unique(re.findall(r'(?:localStorage|sessionStorage)\.(?:getItem|setItem|removeItem)\s*\(\s*[\'"]([^\'"]+)[\'"]',source)),
            'headings':[], 'controls':[], 'navigation':[],
        }
        if path.suffix=='.html':
            record['headings']=unique(strip_tags(x) for x in re.findall(r'<h[1-6]\b[^>]*>(.*?)</h[1-6]>',source,re.S|re.I))
            for tag,attrs,body in re.findall(r'<(button|label|select|option)\b([^>]*)>(.*?)</\1>',source,re.S|re.I):
                label=strip_tags(body)
                identifier=re.search(r'\bid\s*=\s*[\'"]([^\'"]+)',attrs)
                if label or identifier:
                    record['controls'].append({'tag':tag,'id':identifier[1] if identifier else '', 'label':label[:170]})
            for attrs in re.findall(r'<input\b([^>]*)>',source,re.S|re.I):
                fields=dict(re.findall(r'\b(id|type|name|placeholder|data-i18n)\s*=\s*[\'"]([^\'"]*)',attrs))
                record['controls'].append({'tag':'input',**fields})
            record['navigation']=unique(re.findall(r'(?:loadContent|loadOverlay|navigateTo)\s*\([^)]*?[\'"]([a-z][a-z0-9_]+)[\'"]',source))
        records.append(record)

for name in ['firebase.json','firestore.rules','firestore.indexes.json','.firebaserc','AGENTS.md','package.json']:
    p=ROOT/name
    if p.exists():
        s=p.read_text(encoding='utf-8-sig')
        records.append({'path':name,'kind':p.suffix.lstrip('.') or 'config','bytes':p.stat().st_size,
            'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'symbols':re.findall(r'function\s+(\w+)\(',s) if p.suffix=='.rules' else [], 'collections':unique(re.findall(r'match\s+(/.+?)\s*\{\s*(?:\n|allow)',s)) if p.suffix=='.rules' else []})

index=(ROOT/'functions/index.js').read_text(encoding='utf-8-sig')
endpoints=[]
import_sources={}
for names,module in re.findall(r'const\s*\{([^}]+)\}\s*=\s*require\s*\([\'"](\./[^\'"]+)',index,re.S):
    for item in names.split(','):
        item=item.strip()
        if re.fullmatch(r'[\w$]+',item): import_sources[item]='functions/'+module[2:]+'.js'
direct=re.findall(r'exports\.([\w$]+)\s*=\s*([\w$]+)',index)
js={r['path']:r for r in records if r['path'].startswith('functions/') and '/' not in r['path'][10:] and r['kind']=='js'}
for name,assigned in direct:
    candidates=[path for path,r in js.items() if assigned in r['symbols'] and path!='functions/index.js']
    source=import_sources.get(assigned,candidates[0] if len(candidates)==1 else 'functions/index.js')
    text=(ROOT/source).read_text(encoding='utf-8-sig')
    pattern=re.search(r'(?:const\s+'+re.escape(assigned)+r'\s*=|exports\.'+re.escape(name)+r'\s*=)\s*(onCall|onRequest|onSchedule|onDocument\w+|beforeUserSignedIn)',text)
    kind=pattern[1] if pattern else ('onDocumentWritten' if name.startswith('updateTrendingOn') else 'export')
    endpoints.append({'name':name,'source':source,'type':kind})

conversation=(ROOT/'functions/conversation.functions.js').read_text(encoding='utf-8-sig')
for name,action in re.findall(r'^\s*([\w$]+):\s*callable\([\'"]([^\'"]+)',conversation,re.M):
    endpoints.append({'name':name,'source':'functions/conversation.functions.js','type':'onCall','action':action})

# Billing handlers are merged into the registry with Object.assign.
for file in ['billing.functions.js','billing.webhook.js']:
    source=(ROOT/'functions'/file).read_text(encoding='utf-8-sig')
    for name,kind in re.findall(r'const\s+([\w$]+)\s*=\s*(onCall|onRequest|onDocumentCreated)\s*\(',source):
        if re.search(r'\b'+re.escape(name)+r'\b',index):
            endpoints.append({'name':name,'source':'functions/'+file,'type':kind})

endpoints=list({item['name']:item for item in endpoints}.values())
inventory={'records':records,'assets':assets,'endpoints':endpoints,
           'counts':dict(Counter(r['kind'] for r in records)),
           'asset_counts':dict(Counter(Path(r['path']).suffix for r in assets))}
(OUT/'inventory.json').write_text(json.dumps(inventory,ensure_ascii=False,indent=2),encoding='utf-8')

print('FILES',len(records),'COUNTS',inventory['counts'],'ASSETS',len(assets),inventory['asset_counts'])
print('ENDPOINTS',len(endpoints))
for r in records:
    if r['kind']=='html' and r['path'].startswith('frontend/'):
        print(r['path'],'|', '; '.join(r['headings'][:4]),'|', '; '.join(c.get('label') or c.get('id') or c.get('placeholder','') for c in r['controls'])[:300])
