import random
def P(pts,dx=0,dy=0,s=1.0):return 'M'+' L'.join(f'{x*s+dx:.1f} {y*s+dy:.1f}' for x,y in pts)+' Z'
H=[[(-14,-26),(36,8),(62,30),(62,262),(30,318),(0,262),(0,40)],
   [(138,30),(164,8),(214,-26),(200,40),(200,262),(170,318),(138,262)],
   [(56,122),(144,108),(144,164),(56,178)]]
F=[[(-14,-30),(40,10),(62,22),(62,250),(24,340),(0,256),(0,40)],
   [(56,22),(220,-24),(188,40),(56,66)],
   [(56,128),(168,110),(146,162),(56,172)]]
def letter(shapes,dx,dy,s,fillid,rim,uid):
    d=' '.join(P(p,dx,dy,s) for p in shapes)
    o=f'<clipPath id="c{uid}"><path d="{d}"/></clipPath>'
    o+=f'<path d="{d}" fill="#000" opacity=".8" transform="translate(10 14)" filter="url(#soft)"/>'
    o+=f'<path d="{d}" fill="none" stroke="#06070c" stroke-width="26" stroke-linejoin="miter" stroke-miterlimit="6"/>'
    o+=f'<path d="{d}" fill="none" stroke="{rim}" stroke-width="10" stroke-linejoin="miter" stroke-miterlimit="6"/>'
    o+=f'<path d="{d}" fill="url(#{fillid})"/>'
    o+=f'<g clip-path="url(#c{uid})"><rect x="{dx-80}" y="{dy-60}" width="{260*s+160}" height="{380*s+120}" fill="url(#shine)"/>'
    o+=f'<path d="{d}" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width="5" transform="translate(-3 -3)"/></g>'
    return o
def wing(side,col1,col2,seed):
    r=random.Random(seed);o=''
    cx,cy=512,520
    for i in range(70):
        a=r.uniform(-1.05,.35);L=r.uniform(200,440)*(1-.3*abs(a+.35));w=r.uniform(8,26)
        ang=(3.14159 if side<0 else 0)+(-a if side<0 else a)
        import math
        ux,uy=math.cos(ang),math.sin(ang)*.9-.35;n=math.hypot(ux,uy);ux/=n;uy/=n
        sx=cx+side*r.uniform(60,140);sy=cy+r.uniform(-40,60)
        ex,ey=sx+ux*L,sy+uy*L;px,py=-uy*w,ux*w
        mx,my=sx+ux*L*.45+r.uniform(-14,14),sy+uy*L*.45+r.uniform(-14,14)
        op=r.uniform(.55,1)
        o+=f'<path d="M{sx+px:.0f} {sy+py:.0f} Q{mx+px*.9:.0f} {my+py*.9:.0f} {ex:.0f} {ey:.0f} Q{mx-px*.6:.0f} {my-py*.6:.0f} {sx-px:.0f} {sy-py:.0f} Z" fill="url(#{col1 if i%3 else col2})" opacity="{op:.2f}"/>'
    for i in range(30):
        x=cx+side*r.uniform(120,420);y=cy+r.uniform(-260,200);rr=r.uniform(2,7)
        o+=f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rr:.1f}" fill="url(#{col1})" opacity="{r.uniform(.4,.9):.2f}"/>'
    return o
def svg(bg=True,scale=1.0):
    s='''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><defs>
<radialGradient id="bg" cx="78%" cy="88%" r="85%"><stop offset="0" stop-color="#c2240f"/><stop offset=".28" stop-color="#5a0a0a"/><stop offset=".62" stop-color="#120406"/><stop offset="1" stop-color="#040306"/></radialGradient>
<linearGradient id="chrome" x1="0" y1="0" x2="0.25" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".22" stop-color="#d8dde6"/><stop offset=".42" stop-color="#7a8292"/><stop offset=".5" stop-color="#f6f8fc"/><stop offset=".66" stop-color="#a6adbb"/><stop offset=".86" stop-color="#4a505c"/><stop offset="1" stop-color="#cfd5df"/></linearGradient>
<linearGradient id="redm" x1="0" y1="0" x2="0.2" y2="1"><stop offset="0" stop-color="#ff9a86"/><stop offset=".25" stop-color="#ff2a2a"/><stop offset=".55" stop-color="#b80a14"/><stop offset=".7" stop-color="#ff3b30"/><stop offset="1" stop-color="#5a0008"/></linearGradient>
<linearGradient id="blade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8e97a8"/><stop offset=".5" stop-color="#f4f7fc"/><stop offset="1" stop-color="#6a7282"/></linearGradient><linearGradient id="shine" x1="0" y1="0" x2="1" y2="1"><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".42" stop-color="#fff" stop-opacity=".55"/><stop offset=".48" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="teal" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9ff6ff"/><stop offset="1" stop-color="#1ab8d8"/></linearGradient>
<linearGradient id="teal2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3a7cff"/><stop offset="1" stop-color="#0f6fa8"/></linearGradient>
<linearGradient id="ember" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff3020"/><stop offset="1" stop-color="#ffb04a"/></linearGradient>
<linearGradient id="ember2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a0610"/><stop offset="1" stop-color="#ff4a2a"/></linearGradient>
<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="8"/></filter>
<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="30"/></filter>
</defs>'''
    if bg:s+='<rect width="1024" height="1024" fill="url(#bg)"/>'
    s+=f'<g transform="translate(512 512) scale({scale}) translate(-512 -512)">'
    s+='<ellipse cx="512" cy="520" rx="300" ry="230" fill="#1a8cff" opacity=".22" filter="url(#glow)"/>'
    s+=wing(-1,'teal','teal2',3)+wing(1,'ember','ember2',9)
    s+='<path d="M512 905 L486 820 L488 300 L536 300 L538 820 Z" fill="url(#blade)" stroke="#06070c" stroke-width="10" stroke-linejoin="round"/>'
    s+='<path d="M512 880 L512 300" stroke="#ffffff" stroke-opacity=".7" stroke-width="5"/>'
    s+='<path d="M412 286 L612 286 L636 262 L612 306 L412 306 L388 262 Z" fill="url(#redm)" stroke="#06070c" stroke-width="9" stroke-linejoin="round"/>'
    s+='<rect x="499" y="180" width="26" height="100" rx="6" fill="#3a1a12" stroke="#06070c" stroke-width="8"/>'
    s+='<path d="M499 200 L525 214 M499 228 L525 242 M499 256 L525 270" stroke="#c9a24a" stroke-width="6"/>'
    s+='<circle cx="512" cy="166" r="22" fill="url(#chrome)" stroke="#06070c" stroke-width="8"/><circle cx="512" cy="166" r="8" fill="#ff3020"/>'
    import random as _r
    rr=_r.Random(5)
    for i in range(9):
        x=512+rr.uniform(-90,110);y=520+rr.uniform(-90,140);R=rr.uniform(14,46)
        s+=f'<path d="M{x-R:.0f} {y:.0f} Q{x-R*.6:.0f} {y-R*1.1:.0f} {x:.0f} {y-R*.7:.0f} Q{x+R*1.2:.0f} {y-R:.0f} {x+R:.0f} {y+R*.1:.0f} Q{x+R*.5:.0f} {y+R*1.2:.0f} {x-R*.2:.0f} {y+R*.8:.0f} Z" fill="#9a0a14" opacity="{rr.uniform(.55,.85):.2f}"/>'
    s+=letter(H,150,380,1.08,'chrome','#9aa3b2','a')
    s+=letter(H,652,380,1.08,'chrome','#9aa3b2','c')
    s+=letter(F,410,330,1.2,'redm','#ffcf7a','b')
    s+='</g></svg>'
    return s
open('v2_full.svg','w').write(svg(True,.92))
open('v2_transparent.svg','w').write(svg(False,.96))
open('v2_fg.svg','w').write(svg(False,.58))
