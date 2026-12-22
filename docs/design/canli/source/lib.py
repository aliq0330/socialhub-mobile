IDS=dict(f_club='e3d54996c5c0f529bda90a33aad5b292',f_concert='e7de286a8d28195ebe3a6bc21348b32b',f_park='f0ffddfdf45bddd71ee6fc3062d06e3c',f_beach='9866cc4115c3e4414f0ab91450cd378f',concert='f2534d4b34b5780329238fab563a4a5d',cinema='051ae328f15be0d19cc919f8678ad4fc',park='c2c23d93a812fa6ef86457426ed5da31',arcade='5a675aece738728eaec2fb75132d0164',festival='71a4bf36e3d02a2dca8b6b83e9228693',cafe_d='0a7f3fb35db70ac277d9c31fd6a6d321',home_d='6e8e3c5ddd9320533b143ce73276a693',arcade_d='389b1bbdb16542088ce4647185b334c5',u_female='d0780a2f07199163bf1dcbc5a86a5146',u_male='db7b0cab515009e3076678b814561a22',full_f='70486c8afb95307e5999dfa05344d6dc',hud_cafe='60bf53afd0ad61981058955c9ec3f515',hud_park='b4ba83e85340a9a44b949622f9d6c53b',cafe='d04b934a4c8f312b79b42d02315ec2dc',restaurant='92ecb620bd867ab232be5dc3ec10ab48',beach='a2cf09745bf0d82c26abd456a9c64d47',wedding='0a37fd2458c0de0715c7ea8c65752a8c',stadium='3e8b0fd1833b0e70d988c3101e82408c',mall='edc5b2fc67b62f2c49ed6ca18935d3b6')
I={k:'/_blob/'+v for k,v in IDS.items()}
THEMES={'k':dict(mode='k',bg='#05050A',surf='#14141A',surf2='#202029',line='#2A2A35',text='#FFFFFF',sub='#A6A6B3',acc='#D7FF3E',onAcc='#0B0D05',ink='#D7FF3E',danger='#FF8A94',ok='#6EE7A0',warn='#FFC857',glass='rgba(20,20,26,.86)',gline='rgba(255,255,255,.12)',inv='#FFFFFF',onInv='#05050A',scrim='5,5,10'),
 'a':dict(mode='a',bg='#F5F5F0',surf='#FFFFFF',surf2='#EAEAE3',line='#DEDED5',text='#0B0D05',sub='#565861',acc='#C8F526',onAcc='#0B0D05',ink='#456000',danger='#B71F38',ok='#14683A',warn='#855800',glass='rgba(255,255,255,.9)',gline='rgba(11,13,5,.10)',inv='#0B0D05',onInv='#FFFFFF',scrim='245,245,240')}
t=dict(THEMES['k'])
def use(m): t.clear(); t.update(THEMES[m])
def L(i): return f"{t['mode']}-{i}.dc.html"
P={'home':'<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>','compass':'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>','cube':'<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>','chat':'<path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3 21l1.9-5.6A8.5 8.5 0 1 1 21 11.5z"/>','user':'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>','users':'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.4 6.5-5.4s5.7 1.8 6.5 5.4M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .8 3.1 2.5 3.5 5.2"/>','bell':'<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0"/>','plus':'<path d="M12 5v14M5 12h14"/>','minus':'<path d="M5 12h14"/>','back':'<path d="m15 5-7 7 7 7"/>','next':'<path d="m9 5 7 7-7 7"/>','close':'<path d="M6 6l12 12M18 6 6 18"/>','search':'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>','gear':'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>','arrow':'<path d="M5 12h14m-6-6 6 6-6 6"/>','edit':'<path d="M4 20h4L19 9l-4-4L4 16z"/>','send':'<path d="M4 12 20 4l-6 16-3-6z"/>','image':'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m5 18 5-5 4 4 2-2 3 3"/>','mic':'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>','heart':'<path d="M12 20S3.5 15 3.5 8.8A4.6 4.6 0 0 1 12 6a4.6 4.6 0 0 1 8.5 2.8C20.500 15 12 20 12 20z"/>','more':'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>','calendar':'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>','pin':'<path d="M12 21s7-6 7-11.500A7 7 0 0 0 5 9.500C5 15 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>','trophy':'<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1.500 4 3.500 4M17 6h3c0 3-1.500 4-3.500 4M12 14v4M8 21h8"/>','gift':'<rect x="3" y="9" width="18" height="12" rx="2"/><path d="M3 13h18M12 9v12M12 9S8 9 7.500 6.500 10 3 12 9c2-6 5-5 4.500-2.500S12 9 12 9z"/>','coin':'<circle cx="12" cy="12" r="9"/><path d="M14.500 9.500c-.5-1-1.500-1.500-2.500-1.500-1.400 0-2.500.8-2.500 2s1 1.700 2.500 2 2.500.8 2.500 2-1.100 2-2.500 2c-1 0-2-.5-2.500-1.500M12 6.500V8m0 8v1.500"/>','lock':'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>','mail':'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>','shield':'<path d="M12 3 4 6v5c0 5 3.500 8.500 8 10 4.500-1.500 8-5 8-10V6z"/>','flag':'<path d="M5 21V4h11l-2 4 2 4H5"/>','globe':'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18-3-3-3-15 0-18z"/>','smile':'<circle cx="12" cy="12" r="9"/><path d="M8.500 14.500c1 1.200 2.200 1.800 3.500 1.800s2.500-.6 3.500-1.800M9 9.500h.01M15 9.500h.01"/>','play':'<path d="M8 5v14l11-7z"/>','copy':'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3"/>','check':'<path d="m5 12.500 4.500 4.500L19 7.500"/>','target':'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>','chart':'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'}
def ic(n,s=22,w=1.9): return f'<svg width="{s}" height="{s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{P[n]}</svg>'
COL=['#5B3FD6','#0E6E8C','#8A2F6B','#6B4A0E','#2F6B4A','#8C3A2A']
def face(k='f',size=48,c=0,ring=False):
    key='u_female' if k=='f' else 'u_male'; x=0.76 if k=='f' else 0.64
    r=f'box-shadow:0 0 0 2px {t["acc"]};' if ring else ''
    return f'<span style="display:block;flex:none;width:{size}px;height:{size}px;border-radius:50%;overflow:hidden;background:{COL[c%6]};position:relative;{r}"><img src="{I[key]}" alt="" style="position:absolute;width:{int(size*2.3)}px;left:{-int(size*x)}px;top:{-int(size*0.3)}px"></span>'
def stack(n=3,size=32):
    return '<span style="display:flex">'+''.join(f'<span style="display:block;margin-left:{0 if i==0 else -8}px;border-radius:50%;border:2px solid {t["bg"]}">{face("fm"[i%2],size,i)}</span>' for i in range(n))+'</span>'
def A(href,inner,style,label=None):
    al=f' aria-label="{label}"' if label else ''
    if href: return f'<a href="{L(href)}"{al} style="text-decoration:none;{style}">{inner}</a>'
    return f'<button{al} style="border:0;text-align:left;{style}">{inner}</button>'
def rbtn(icon,label,href=None,bg=None,fg=None,size=44):
    return A(href,ic(icon,20),f'flex:none;display:flex;align-items:center;justify-content:center;width:{size}px;height:{size}px;padding:0;border-radius:{size//2}px;background:{bg or t["surf2"]};color:{fg or t["text"]}',label)
def top(title,back=None,actions=(),sub=None):
    b=rbtn('back','Geri',back) if back else ''
    s=f'<div style="font-size:11px;color:{t["sub"]}">{sub}</div>' if sub else ''
    return f'<div style="flex:none;display:flex;align-items:center;gap:10px;padding:0 16px 10px">{b}<div style="flex:1;min-width:0"><h1 style="margin:0;font-size:19px;letter-spacing:-.6px;font-weight:700">{title}</h1>{s}</div>{"".join(actions)}</div>'
def big(title,actions=(),sub=None):
    s=f'<div style="margin-top:2px;font-size:13px;color:{t["sub"]}">{sub}</div>' if sub else ''
    return f'<div style="flex:none;display:flex;align-items:center;gap:8px;padding:4px 16px 12px"><div style="flex:1;min-width:0"><h1 style="margin:0;font-size:34px;letter-spacing:-1.6px;font-weight:800">{title}</h1>{s}</div>{"".join(actions)}</div>'
def btn(label,kind='p',href=None,icon=None,h=56,flex=False):
    st={'p':f'background:{t["acc"]};color:{t["onAcc"]}','s':f'background:{t["surf2"]};color:{t["text"]}','i':f'background:{t["inv"]};color:{t["onInv"]}','g':f'background:transparent;color:{t["ink"]}','d':f'background:{t["surf"]};color:{t["danger"]}','o':f'background:transparent;color:{t["text"]};box-shadow:inset 0 0 0 1px {t["line"]}'}[kind]
    inner=(ic(icon,20) if icon else '')+f'<span>{label}</span>'
    return A(href,inner,f'box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:8px;height:{h}px;padding:0 20px;border-radius:{h//2}px;font-size:15px;font-weight:700;{"flex:1;" if flex else ""}{st}')
def mini(label,kind='s',href=None): return btn(label,kind,href,None,44)
def row_(items,gap=10): return f'<div style="display:flex;gap:{gap}px">{"".join(i.replace("flex:none;width:100%;","flex:1 1 0;min-width:0;") for i in items)}</div>'
def col(items,gap=10,pad='0'): return f'<div style="display:flex;flex-direction:column;gap:{gap}px;padding:{pad}">{"".join(items)}</div>'
def chips(labels,on=0):
    out=''
    for i,l in enumerate(labels):
        st=f'background:{t["inv"]};color:{t["onInv"]}' if i==on else f'background:{t["surf2"]};color:{t["text"]}'
        out+=f'<button style="flex:none;height:44px;padding:0 16px;border:0;border-radius:22px;font-size:13px;font-weight:600;{st}">{l}</button>'
    return f'<div style="flex:none;display:flex;gap:8px;overflow-x:auto">{out}</div>'
def seg(labels,on=0):
    out=''.join(f'<button style="flex:1;height:44px;border:0;border-radius:18px;font-size:13px;font-weight:700;background:{t["acc"] if i==on else "transparent"};color:{t["onAcc"] if i==on else t["sub"]}">{l}</button>' for i,l in enumerate(labels))
    return f'<div style="display:flex;gap:4px;padding:4px;border-radius:22px;background:{t["surf"]}">{out}</div>'
def search(ph): return f'<div style="height:48px;flex:none;border-radius:24px;background:{t["surf"]};display:flex;align-items:center;gap:10px;padding:0 16px;color:{t["sub"]};font-size:14px">{ic("search",18)}<span>{ph}</span></div>'
def field(label,value,icon=None,trail='',dim=False,h=54):
    i=f'<span style="color:{t["sub"]}">{ic(icon,18)}</span>' if icon else ''
    return f'<div><div style="margin:0 0 6px 4px;font-size:12px;font-weight:600;color:{t["sub"]}">{label}</div><div style="box-sizing:border-box;min-height:{h}px;padding:14px 16px;border-radius:{min(h//2,22)}px;background:{t["surf"]};box-shadow:inset 0 0 0 1px {t["line"]};display:flex;align-items:{"center" if h<70 else "flex-start"};gap:10px;font-size:14px;line-height:20px;color:{t["sub"] if dim else t["text"]}">{i}<span style="flex:1;min-width:0">{value}</span>{trail}</div></div>'
def toggle(on=True,label='Aç veya kapat'):
    return f'<button role="switch" aria-checked="{"true" if on else "false"}" aria-label="{label}" style="flex:none;width:52px;height:32px;padding:3px;border:0;border-radius:16px;background:{t["acc"] if on else t["surf2"]};display:flex;justify-content:{"flex-end" if on else "flex-start"}"><span style="width:26px;height:26px;border-radius:13px;background:{t["onAcc"] if on else t["sub"]}"></span></button>'
def ib(icon,c=None,size=44):
    return f'<span style="flex:none;display:flex;align-items:center;justify-content:center;width:{size}px;height:{size}px;border-radius:{size//3}px;background:{c or t["surf2"]};color:{"#FFFFFF" if c else t["text"]}">{ic(icon,20)}</span>'
def chev(): return f'<span style="color:{t["sub"]}">{ic("next",18)}</span>'
def row(lead,title,sub='',trail='',href=None,danger=False):
    s=f'<div style="margin-top:2px;font-size:12px;line-height:17px;color:{t["sub"]};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{sub}</div>' if sub else ''
    inner=f'{lead}<div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:600;color:{t["danger"] if danger else t["text"]}">{title}</div>{s}</div>{trail}'
    st=f'display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 0;color:{t["text"]}'
    if href: return f'<a href="{L(href)}" style="text-decoration:none;{st}">{inner}</a>'
    return f'<div style="{st}">{inner}</div>'
def group(rows,title=None):
    inner=f'<div style="height:1px;background:{t["line"]}"></div>'.join(rows)
    head=f'<div style="margin:0 0 8px 4px;font-size:12px;font-weight:700;color:{t["sub"]}">{title}</div>' if title else ''
    return f'<div>{head}<div style="padding:2px 14px;border-radius:24px;background:{t["surf"]}">{inner}</div></div>'
def sec(title,link=None,href=None):
    l=A(href,link,f'display:flex;align-items:center;min-height:28px;padding:0;background:transparent;font-size:13px;font-weight:700;color:{t["ink"]}') if link else ''
    return f'<div style="display:flex;align-items:center;justify-content:space-between;margin-top:6px"><h2 style="margin:0;font-size:16px;font-weight:700;letter-spacing:-.4px">{title}</h2>{l}</div>'
def stats(items):
    return row_([f'<div style="flex:1;min-width:0;padding:12px;border-radius:20px;background:{t["surf"]}"><div style="font-size:21px;font-weight:800;letter-spacing:-1px">{v}</div><div style="font-size:11px;color:{t["sub"]}">{l}</div></div>' for v,l in items],8)
def img(key,h,title=None,sub=None,href=None,r=24,pos='center',w='100%',badge=None):
    inner=f'<img src="{I[key]}" alt="{title or ""}" style="display:block;width:100%;height:100%;object-fit:cover;object-position:{pos}">'
    if title: inner+=f'<div style="position:absolute;left:0;right:0;bottom:0;padding:40px 14px 12px;background:linear-gradient(rgba(5,5,10,0),rgba(5,5,10,.9));color:#FFFFFF"><div style="font-size:15px;font-weight:700">{title}</div>'+(f'<div style="margin-top:2px;font-size:12px;font-weight:600;color:#D7FF3E">{sub}</div>' if sub else '')+'</div>'
    if badge: inner+=f'<span style="position:absolute;left:10px;top:10px;padding:6px 10px;border-radius:999px;background:rgba(5,5,10,.72);color:#FFFFFF;font-size:11px;font-weight:700">{badge}</span>'
    st=f'position:relative;display:block;flex:none;width:{w};height:{h}px;padding:0;border-radius:{r}px;overflow:hidden;background:{t["surf"]}'
    return f'<a href="{L(href)}" style="{st}">{inner}</a>' if href else f'<div style="{st}">{inner}</div>'
def pill(txt,kind='s'):
    st={'s':f'background:{t["surf2"]};color:{t["text"]}','p':f'background:{t["acc"]};color:{t["onAcc"]}','ok':f'background:{t["surf2"]};color:{t["ok"]}','d':f'background:{t["surf2"]};color:{t["danger"]}','w':f'background:{t["surf2"]};color:{t["warn"]}'}[kind]
    return f'<span style="flex:none;padding:6px 10px;border-radius:999px;font-size:11px;font-weight:700;{st}">{txt}</span>'
def badge(n): return f'<span style="min-width:22px;height:22px;border-radius:11px;background:{t["acc"]};color:{t["onAcc"]};font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center">{n}</span>'
def bar(p,label='İlerleme'): return f'<div role="img" aria-label="{label} yüzde {p}" style="height:8px;border-radius:4px;background:{t["surf2"]};overflow:hidden"><div style="width:{p}%;height:100%;background:{t["acc"]}"></div></div>'
def card(inner,pad=16,extra=''): return f'<div style="padding:{pad}px;border-radius:24px;background:{t["surf"]};{extra}">{inner}</div>'
def empty(icon,title,desc,action=None,href=None):
    a=btn(action,'p',href,None,48) if action else ''
    return f'<div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px;padding:40px 24px">{ib(icon,None,72)}<div style="font-size:18px;font-weight:700">{title}</div><div style="font-size:13px;line-height:20px;color:{t["sub"]}">{desc}</div>{a}</div>'
def note(icon,text,kind='s'):
    c={'s':t['text'],'d':t['danger'],'ok':t['ok'],'w':t['warn']}[kind]
    return f'<div style="display:flex;gap:10px;padding:14px;border-radius:20px;background:{t["surf"]};font-size:13px;line-height:19px"><span style="flex:none;color:{c}">{ic(icon,20)}</span><span>{text}</span></div>'
TABS=[('home','Ana sayfa','ana'),('compass','Keşfet','kesfet'),('cube','Dünya','dunya'),('chat','Mesajlar','mesajlar'),('user','Profil','profil')]
def tabbar(on):
    out=f'<nav style="position:absolute;left:16px;right:16px;bottom:22px;height:64px;box-sizing:border-box;padding:0 8px;border-radius:32px;background:{t["glass"]};backdrop-filter:blur(22px);-webkit-backdrop-filter:blur(22px);border:1px solid {t["gline"]};display:flex;align-items:center;justify-content:space-between">'
    for i,(n,l,h) in enumerate(TABS):
        st='display:flex;align-items:center;justify-content:center;gap:8px;height:48px;border-radius:24px;'
        st+=f'padding:0 16px;background:{t["acc"]};color:{t["onAcc"]};font-size:12px;font-weight:700' if i==on else f'width:48px;color:{t["sub"]}'
        out+=A(h,ic(n)+(f'<span>{l}</span>' if i==on else ''),st,l)
    return out+'</nav>'
def scr(main,head='',tab=None,foot='',gap=12,pad='0 16px'):
    pb=100 if tab is not None else 20
    f=f'<div style="flex:none;padding:10px 16px 28px;background:{t["bg"]};border-top:1px solid {t["line"]}">{foot}</div>' if foot else ''
    return f'<div style="position:absolute;inset:0;display:flex;flex-direction:column;padding-top:44px">{head}<div class="sc" style="flex:1;min-height:0;overflow-y:auto"><div style="display:flex;flex-direction:column;gap:{gap}px;padding:{pad};padding-bottom:{pb}px">{"".join(main) if isinstance(main,list) else main}</div></div>{f}</div>'+(tabbar(tab) if tab is not None else '')
def sheet(bg,title,content,h=480):
    return f'<img src="{I[bg]}" alt="" style="position:absolute;inset:0;width:390px;height:844px;object-fit:cover"><div style="position:absolute;inset:0;background:rgba(5,5,10,.45)"></div><div style="position:absolute;left:0;right:0;bottom:0;height:{h}px;box-sizing:border-box;padding:10px 16px 24px;border-radius:32px 32px 0 0;background:{t["bg"]};display:flex;flex-direction:column;gap:12px"><div style="align-self:center;width:40px;height:5px;border-radius:3px;background:{t["line"]}"></div>{title}<div class="sc" style="flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:10px">{content}</div></div>'
def doc(title,body,logic='renderVals() { return {}; }'):
    return f'''<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&display=swap">
<style>body{{margin:0}}a{{color:inherit}}a:hover{{color:inherit}}button{{font-family:inherit;cursor:pointer}}.sc{{scrollbar-width:none}}</style>
</helmet>
<div style="width:390px;height:844px;position:relative;overflow:hidden;background:{t["bg"]};color:{t["text"]};font-family:Sora,system-ui,sans-serif">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":390,"height":844}}}}'>
class Component extends DCLogic {{
{logic}
}}
</script>
</body>
</html>
'''
SCREENS=[]
def screen(page,key,title):
    def d(fn): SCREENS.append((page,key,title,fn)); return fn
    return d
