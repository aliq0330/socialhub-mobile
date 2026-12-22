import json,os,re
ROOT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../.expo/renkli-mockup'))+'/'; os.makedirs(ROOT+'project',exist_ok=True)
U=json.load(open(ROOT+'urls.json')) if os.path.exists(ROOT+'urls.json') else {}
GL=dict(re.findall(r"^\s+'?([\w-]+)'?: '([^']+)',?$",open(os.path.dirname(os.path.abspath(__file__))+'/../../../src/shared/components/glyphs.ts').read(),re.M))
GAMES={ # ad, yazı tipi, boyut, üst, alt, kenar, kişi
'okey':('Okey',"'Yeseva One'",22,'#22B573','#0B6B43','#064A2D','Klasik ve 101'),
'trivia':('Bil Bakalım',"'Righteous'",20,'#A855FF','#6420CC','#43108F','2–12 kişi'),
'word_chain':('Kelime Zinciri',"'Patrick Hand'",22,'#FF6FB5','#B8246F','#82124B','2–8 kişi'),
'memory':('Hafıza',"'Reem Kufi'",22,'#2BB8DE','#0A6A88','#06485D','1–4 kişi'),
'battleship':('Amiral Battı',"'Russo One'",18,'#4AA2FF','#1557B0','#0D3A78','2 kişi'),
'ludo':('Kızma Birader',"'Baloo 2'",20,'#FF7F4F','#C23512','#8A2208','2–4 kişi'),
'categories':('İsim Şehir',"'Kalam'",20,'#FFB31F','#9A5700','#6B3C00','2–8 kişi'),
'chess':('Satranç',"'Playfair Display'",21,'#8F7DFF','#4733BD','#2F2085','2 kişi'),
'backgammon':('Tavla',"'El Messiri'",24,'#FF5C6A','#AD1D33','#7A1021','2 kişi'),
'pisti':('Pişti',"'Bangers'",26,'#FF62AC','#B71C6D','#820F4A','2–4 kişi'),
'batak':('Batak',"'Limelight'",22,'#2CCDB8','#08706A','#044D48','2–4 kişi'),
'vampire':('Vampir Köylü',"'Grenze Gotisch'",24,'#8A5BFF','#3F1D96','#2A1068','3–12 kişi'),
'sketch':('Çiz ve Tahmin Et',"'Caveat Brush'",21,'#FF9B42','#B24E00','#7E3600','3–8 kişi'),
'pool':('Bilardo',"'Carter One'",21,'#24BD8A','#0A664A','#054632','2 kişi'),
'golf':('Mini Golf',"'Paytone One'",19,'#6CCB49','#2A7318','#1A5010','1–4 kişi'),
'hoops':('Basket Atışı',"'Bebas Neue'",24,'#FF8E42','#B5450A','#802E04','1–4 kişi'),
'hockey':('Hava Hokeyi',"'Audiowide'",16,'#35BFFA','#0B64A2','#064372','2 kişi'),
'headball':('Kafa Topu',"'Lalezar'",24,'#FF5A5A','#AB172A','#780B1A','2 kişi'),
'racing':('Racing',"'Barlow Condensed'",25,'#FF5564','#9D1129','#6D0819','8 sürücü'),
'subway':('Subway Yarışı',"'Overpass'",17,'#FFBE2E','#9C5F00','#6E4200','1–7 kişi'),
'nightfall':('NIGHTFALL',"'Saira Stencil One'",18,'#4C6AA6','#16233F','#0B1428','Takım maçı')}
FONTS='Sora:wght@400;600;700;800&family=Yeseva+One&family=Righteous&family=Patrick+Hand&family=Reem+Kufi:wght@700&family=Russo+One&family=Baloo+2:wght@800&family=Kalam:wght@700&family=Playfair+Display:wght@800&family=El+Messiri:wght@700&family=Bangers&family=Limelight&family=Grenze+Gotisch:wght@700&family=Caveat+Brush&family=Carter+One&family=Paytone+One&family=Bebas+Neue&family=Audiowide&family=Lalezar&family=Barlow+Condensed:ital,wght@1,800&family=Overpass:wght@800&family=Saira+Stencil+One'
def url(n): return U.get(n,'/_blob/MISSING-'+n)
def img(n,s,alt=''): return f'<img src="{url(n)}" alt="{alt}" style="{s}">'
def ic(n,size=22,color='#FFFFFF',w=1.9,fill='none'): return f'<svg aria-hidden="true" width="{size}" height="{size}" viewBox="0 0 24 24" fill="{fill}" stroke="{color}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" style="flex:none;display:block"><path d="{GL[n]}"></path></svg>'
class T: pass
D=T(); D.bg='radial-gradient(130% 46% at 50% 0%, #5A2BD0 0%, #2E1670 52%, #190C42 100%)'; D.ink='#FFFFFF'; D.sub='#CBBEF5'; D.card='#33197C'; D.lip='#1F0D54'; D.line='rgba(255,255,255,.12)'; D.pill='#22105A'; D.bar='#2A1468'
L=T(); L.bg='radial-gradient(130% 40% at 50% 0%, #D9C8FF 0%, #EFE8FF 55%, #F6F2FF 100%)'; L.ink='#1D0F47'; L.sub='#5C4C8F'; L.card='#FFFFFF'; L.lip='#D3C4F7'; L.line='rgba(60,20,150,.10)'; L.pill='#FFFFFF'; L.bar='#FFFFFF'
LIME='#D7FF3E'; LLIP='#8DB312'; LINK='#1A2400'
def page(name,title,body,w=390,h=844,script='',css='',props='{}'):
    p=json.loads(props); p['$preview']={'width':w,'height':h}
    open(ROOT+'project/'+name+'.dc.html','w').write(f'''<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family={FONTS}&display=swap">
<style>
body{{margin:0}}
a{{color:inherit;text-decoration:none}}a:hover{{color:inherit}}
@keyframes yuz{{0%,100%{{transform:translateY(0)}}50%{{transform:translateY(-7px)}}}}
@keyframes don{{to{{transform:rotate(360deg)}}}}
@keyframes nab{{0%,100%{{box-shadow:0 0 0 0 rgba(215,255,62,.75)}}60%{{box-shadow:0 0 0 12px rgba(215,255,62,0)}}}}
@keyframes popA{{from{{transform:scale(.2) rotate(-18deg)}}60%{{transform:scale(1.15) rotate(5deg)}}to{{transform:scale(1)}}}}
@keyframes popB{{from{{transform:scale(.2) rotate(18deg)}}60%{{transform:scale(1.15) rotate(-5deg)}}to{{transform:scale(1)}}}}
{css}
@media (prefers-reduced-motion: reduce){{*{{animation:none !important}}}}
</style>
</helmet>
{body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{json.dumps(p)}'>
class Component extends DCLogic {{
{script or 'renderVals() { return {}; }'}
}}
</script>
</body>
</html>
''')
S="font-family:'Sora',system-ui,sans-serif"
def root(inner,t=D,w=390,h=844,extra=''): return f'<div style="{S};width:{w}px;height:{h}px;box-sizing:border-box;position:relative;overflow:hidden;background:{t.bg};color:{t.ink};{extra}">{inner}</div>'
def coin(n,t=D,add=True):
    plus=f'<span style="width:24px;height:24px;border-radius:12px;background:{LIME};display:flex;align-items:center;justify-content:center">{ic("plus",14,LINK,3)}</span>' if add else ''
    return f'<button aria-label="Coin: {n}" style="{S};height:44px;border:0;border-radius:22px;padding:0 {8 if add else 14}px 0 6px;display:flex;align-items:center;gap:6px;background:{t.pill};color:{t.ink};font-size:15px;font-weight:800;box-shadow:inset 0 0 0 1.5px {t.line}">{img("coin","width:32px;height:32px")}<span>{n}</span>{plus}</button>'
def btn(label,href=None,bg=LIME,lip=LLIP,ink=LINK,h=54,size=17,style='',icon='',attrs=''):
    tag=('a',f'href="{href}"') if href else ('button','')
    return f'<{tag[0]} {tag[1]} {attrs} style="{S};box-sizing:border-box;height:{h}px;border:0;border-radius:{h//2}px;padding:0 22px;display:flex;align-items:center;justify-content:center;gap:8px;background:linear-gradient(180deg,rgba(255,255,255,.42) 0%,rgba(255,255,255,0) 46%),{bg};color:{ink};font-size:{size}px;font-weight:800;box-shadow:0 5px 0 {lip},0 12px 20px rgba(10,0,50,.28);white-space:nowrap;{style}">{icon}{label}</{tag[0]}>'
def rays(c='rgba(255,255,255,.14)',size=900,style='',step=12,anim=True): return f'<div aria-hidden="true" style="position:absolute;width:{size}px;height:{size}px;border-radius:50%;background:repeating-conic-gradient({c} 0deg {step}deg,transparent {step}deg {step*2}deg);-webkit-mask-image:radial-gradient(circle,#000 0%,transparent 68%);mask-image:radial-gradient(circle,#000 0%,transparent 68%);{"animation:don 60s linear infinite;" if anim else ""}{style}"></div>'
def port(n,size,bg='#7A4DFF',style='',pop=True):
    z=1.18; w=size*z; clip=f'clip-path:inset(-{int(size*.5)}px 0px 0px 0px round 0px 0px {size/2:.0f}px {size/2:.0f}px);' if pop else f'border-radius:50%;overflow:hidden;'
    return f'<div style="position:relative;width:{size}px;height:{size}px;flex:none;{style}"><div style="position:absolute;inset:0;border-radius:50%;background:linear-gradient(180deg,rgba(255,255,255,.35),rgba(255,255,255,0)),{bg}"></div><div style="position:absolute;inset:0;{clip}">{img("h_"+n,f"position:absolute;width:{w:.0f}px;height:{w:.0f}px;left:{(size-w)/2:.0f}px;top:{size-w+size*.06:.0f}px")}</div></div>'
def framed(n,fr,size,bg='#7A4DFF',style=''):
    p=size*.645; return f'<div style="position:relative;width:{size}px;height:{size}px;flex:none;{style}">{port(n,round(p),bg,f"position:absolute;left:{(size-p)/2:.0f}px;top:{(size-p)/2:.0f}px",False)}{img("fr_"+fr,"position:absolute;inset:0;width:100%;height:100%")}</div>'
def tile(g,h=140,art=112,href=None,pop=22,scale=1,tag=''):
    n,f,s,a,b,lip,p=GAMES[g]; el=('a',f'href="{href}"') if href else ('button','')
    t=f'<span style="position:absolute;left:9px;top:9px;height:22px;padding:0 9px;border-radius:11px;background:{LIME};color:{LINK};font-size:11px;font-weight:800;display:flex;align-items:center;z-index:2">{tag}</span>' if tag else ''
    it='font-style:italic;' if g=='racing' else ''
    return f'<{el[0]} {el[1]} style="{S};position:relative;display:block;width:100%;height:{h}px;border:0;padding:0;border-radius:26px;text-align:left;background:linear-gradient(180deg,rgba(255,255,255,.34) 0%,rgba(255,255,255,0) 26%),radial-gradient(90% 70% at 62% 30%,rgba(255,255,255,.26),rgba(255,255,255,0) 70%),linear-gradient(170deg,{a} 12%,{b} 74%);box-shadow:0 7px 0 {lip},0 16px 22px rgba(12,0,60,.30);color:#FFFFFF">{t}{img(g,f"position:absolute;width:{art}px;height:{art}px;right:{int(6*scale)}px;top:-{pop}px;filter:drop-shadow(0 8px 8px rgba(20,0,60,.32))")}<span style="position:absolute;left:{int(14*scale)}px;right:8px;bottom:{int(12*scale)}px;display:flex;flex-direction:column;gap:1px"><span style="font-family:{f},\'Sora\',sans-serif;{it}font-size:{s*scale:.0f}px;line-height:1.12;text-shadow:0 2px 0 {lip}">{n}</span><span style="font-size:12px;font-weight:600">{p}</span></span></{el[0]}>'
def tabs(active,t=D):
    items=[('home','Ana sayfa','AnaSayfa.dc.html'),('world','Dünya',None),('gamepad','Oyunlar','Main.dc.html'),('messages','Mesajlar',None),('profile','Profil','Magaza.dc.html')]; o=''
    for g,l,h in items:
        on=l==active; el=('a',f'href="{h}"') if h else ('button','')
        if l=='Oyunlar':
            o+=f'<{el[0]} {el[1]} style="{S};width:72px;display:flex;flex-direction:column;align-items:center;gap:5px;margin-top:-30px;font-size:11px;font-weight:800;color:{t.ink}"><span style="width:62px;height:62px;border-radius:31px;display:flex;align-items:center;justify-content:center;background:linear-gradient(180deg,rgba(255,255,255,.5),rgba(255,255,255,0) 50%),{LIME};box-shadow:0 5px 0 {LLIP},0 0 0 5px {t.bar}">{ic("gamepad",32,LINK,2)}</span>{l}</{el[0]}>'
        else:
            c=t.ink if on else t.sub
            o+=f'<{el[0]} {el[1]} style="{S};width:66px;height:52px;border:0;padding:0;background:transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:11px;font-weight:{800 if on else 600};color:{c}">{ic(g,24,c,2.4 if on else 1.9)}{l}</{el[0]}>'
    return f'<div style="position:absolute;left:12px;right:12px;bottom:14px;height:70px;border-radius:35px;background:{t.bar};box-shadow:0 12px 30px rgba(10,0,50,.45),inset 0 0 0 1.5px {t.line};display:flex;align-items:center;justify-content:space-around;padding:0 6px;box-sizing:border-box;z-index:20">{o}</div>'
def head(t,link='',a=''): return f'<div style="display:flex;align-items:baseline;justify-content:space-between"><h2 style="margin:0;font-size:19px;font-weight:800">{t}</h2><span style="font-size:13px;font-weight:700;{a}">{link}</span></div>'
