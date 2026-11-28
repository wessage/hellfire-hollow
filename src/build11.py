import re,sys
html=open('base-v9.html',encoding='utf-8').read()
marker='/* ---------- main loop ---------- */'
assert html.count(marker)==1
parts=[]
for f in ['rig.js','rig2.js','rig3.js','rig4.js','combat.js','v11.js','tut.js','boss3d.js','v13.js','menu.js','save.js','emblem.js','intro.js','title2.js','companion.js','brothers.js','solai.js','v20.js','v21.js','v22.js','safe.js']:
    try: parts.append(open(f,encoding='utf-8').read())
    except FileNotFoundError: pass
layer='\n'.join(parts)+'\n'
out=html.replace(marker,layer+marker)
# patch in the real source edits (exact string replacements, each must match once)
import json,os
if os.path.exists('patches.json'):
    for pt in json.load(open('patches.json')):
        a,b=pt[0],pt[1];n=pt[2] if len(pt)>2 else 1
        assert out.count(a)==n,('patch count',a[:60],out.count(a),'expected',n)
        out=out.replace(a,b)
out=out.replace('<script>','<script>'+open('pre.js').read()+'</script>\n<script>',1)
open('hellfire-v11.html','w',encoding='utf-8').write(out)
# also write the script alone for node tests
s=out.rindex('<script>')+8;e=out.rindex('</script>')
open('check11.js','w',encoding='utf-8').write(out[s:e])
print('built',len(out))
