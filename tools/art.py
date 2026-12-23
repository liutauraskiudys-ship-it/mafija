# Piešinių (art/*.svg) kūrimas: tas pats miestas vakare, naktį ir ryte. Paleidimas: python3 tools/art.py
import pathlib
ART = str(pathlib.Path(__file__).parent.parent / 'art') + '/'
def gable(x,w,h,r,base=300): return f'M{x},{base}V{base-h}L{x+w/2},{base-h-r}L{x+w},{base-h}V{base}Z'
def spire(x,w,h,r,base=300):
    m=x+w/2; return f'M{x},{base}V{base-h}L{m-2},{base-h-r}V{base-h-r-16}H{m+2}V{base-h-r}L{x+w},{base-h}V{base}Z M{m-7},{base-h-r-11}h14v3h-14Z'
def dome(x,w,h,base=300):
    m=x+w/2; t=base-h; return f'M{x},{base}V{t}C{x-4},{t-w*.5} {m-8},{t-w*.55} {m-5},{t-w*.8}V{t-w*.98}H{m+5}V{t-w*.8}C{m+8},{t-w*.55} {x+w+4},{t-w*.5} {x+w},{t}V{base}Z M{m-1.5},{t-w*1.3}h3v{w*.35}h-3Z'
def flat(x,w,h,base=300): return f'M{x},{base}V{base-h}H{x+w}V{base}Z'
FAR=[gable(-10,70,96,24),spire(52,30,150,62),gable(80,64,110,26),dome(150,46,140),gable(196,58,104,22),flat(250,34,150),gable(248,38,150,18),gable(288,66,100,28),spire(350,26,140,54),spire(384,26,140,54),gable(376,34,120,20),gable(410,80,108,26)]
MID=[gable(-20,84,64,34),gable(60,56,82,30),flat(74,8,122),gable(116,78,58,34),gable(190,52,88,26),spire(238,28,104,44),gable(264,76,62,32),flat(318,8,102),gable(336,60,84,30),gable(394,96,60,36)]
NEAR=[gable(-30,96,30,36),gable(62,70,46,28),flat(108,9,82),gable(130,92,26,36),gable(220,64,44,28),gable(282,88,28,36),flat(340,9,70),gable(368,66,46,28),gable(432,80,30,34)]
WIN=[(8,22),(28,22),(86,34),(104,34),(160,18),(184,18),(240,32),(258,32),(312,18),(336,18),(390,34),(408,34),(452,20)]
def city(far,mid,near,win,lit,on,sky=''):
    w=''.join(f'<path d="M{x},{300-y+10}v-9a4,4 0 0 1 8,0v9Z" fill="{lit if i in on else win}"/>' for i,(x,y) in enumerate(WIN))
    w+=''.join(f'<path d="M{x},{300-y}v-8a3,3 0 0 1 6,0v8Z" fill="{lit if i+20 in on else win}" opacity=".8"/>' for i,(x,y) in enumerate([(14,70),(80,86),(96,86),(150,66),(210,92),(300,68),(358,88),(376,88),(436,66)]))
    return f'{sky}<path d="{"".join(FAR)}" fill="{far}"/><path d="{"".join(MID)}" fill="{mid}"/><path d="{"".join(NEAR)}" fill="{near}"/>{w}'
def svg(body,vb='0 0 480 300',extra='preserveAspectRatio="xMidYMax slice"'): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" {extra}>{body}</svg>'
def man(x,y,k,dark,edge,band,glint):
    return f'''<g transform="translate({x},{y}) scale({k})"><path d="M-112,170C-108,104 -74,80 -36,66L0,92L36,66C74,80 108,104 112,170Z" fill="{dark}"/><path d="M-27,0L-25,28C-20,46 -8,54 0,54C8,54 20,46 25,28L27,0Z" fill="{dark}"/><path d="M-27,0L-25,28C-20,46 -8,54 0,54C-10,44 -15,30 -16,0Z" fill="{edge}"/><path d="M-31,30L-52,74L-4,112L0,70Z M31,30L52,74L4,112L0,70Z" fill="{dark}"/><path d="M-31,30L-52,74L-46,79L-24,40Z" fill="{edge}"/><path d="M-52,74C-84,86 -106,108 -112,170H-103C-98,118 -78,96 -46,79Z" fill="{edge}"/><path d="M-37,-4C-37,-40 -30,-56 -15,-54C-6,-53 -4,-47 0,-47C4,-47 6,-53 15,-54C30,-56 37,-40 37,-4Z" fill="{dark}"/><path d="M-37,-4C-37,-40 -30,-56 -15,-54C-24,-50 -29,-34 -29,-4Z" fill="{edge}"/><path d="M-37,-18C-20,-13 20,-13 37,-18V-4H-37Z" fill="{band}"/><path d="M-68,-7C-42,-17 42,-17 68,-7C54,9 -54,9 -68,-7Z" fill="{dark}"/><path d="M-68,-7C-54,-13 -38,-15 -22,-15C-40,-12 -50,-6 -52,1C-60,-1 -65,-4 -68,-7Z" fill="{edge}"/><path d="M-15,17l10,3M15,17l-10,3" stroke="{glint}" stroke-width="2.6" stroke-linecap="round"/></g>'''
def W(n,s): open(ART + n, 'w').write(s)
sun='<circle cx="150" cy="150" r="86" fill="#ff8a55"/>'
W('dusk.svg',svg(city('#c33323','#8f1713','#4a0a0a','#6d1210','#ffb27a',{1,2,6,9,21,24,27},sun)+man(352,150,1.0,'#260404','#d9412c','#b9241c','#ff9a6b')))
W('dusk-plain.svg',svg(city('#a51d17','#7d1310','#4a0a0a','#5f0f0d','#a83324',{1,6,9,21,24})))
stars=''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#8d97bd"/>' for x,y,r in [(40,20,1.4),(96,54,1),(170,16,1.2),(224,60,1),(300,24,1.4),(356,70,1),(452,40,1.2)])
W('night.svg',svg(city('#1a2142','#12172f','#0a0d1c','#141a33','#a8452f',{2,9,24},'<circle cx="392" cy="52" r="26" fill="#7f89b0"/><circle cx="381" cy="45" r="23" fill="#0f1430"/>'+stars)))
W('day.svg',svg(city('#fbbd95','#f3a27a','#e2835f','#c9654a','#fff0d9',{0,3,5,7,10,12,20,22,25,28},'<circle cx="330" cy="120" r="70" fill="#fff3d6"/>')))
W('man.svg',svg(man(150,86,1.25,'#1c0303','#e8543a','#b9241c','#ff9a6b'),'0 0 300 290','preserveAspectRatio="xMidYMax meet"'))
W('hat.svg',svg('<path d="M23,46C23,22 28,10 38,11C44,12 46,16 50,16C54,16 56,12 62,11C72,10 77,22 77,46Z" fill="#fff"/><path d="M23,36C36,40 64,40 77,36V46H23Z" fill="#b9241c"/><path d="M3,45C22,38 78,38 97,45C84,58 16,58 3,45Z" fill="#fff"/>','0 0 100 66',''))
W('eye.svg',svg('<g fill="none" stroke="#5d6a86" stroke-width="5" stroke-linecap="round"><path d="M10,20C40,52 80,52 110,20M22,36l-9,12M44,46l-4,14M76,46l4,14M98,36l9,12"/></g>','0 0 120 70',''))
W('paper.svg',svg('<rect width="320" height="150" fill="#f2b18b"/>'+f'<g transform="translate(-60,-150)">{city("#e99a75","#d97f5e","#8d3a2b","#6d2a20","#ffe2bd",{1,4,7,10,22,26},"<circle cx=&quot;220&quot; cy=&quot;150&quot; r=&quot;52&quot; fill=&quot;#fff0d2&quot;/>".replace("&quot;",chr(34)))}</g>','0 0 320 150','preserveAspectRatio="xMidYMax slice"'))
