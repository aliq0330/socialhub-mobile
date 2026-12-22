from lib import *
def light(): return t['mode']=='a'
def brand(): return f'<div style="font-size:18px;font-weight:800;letter-spacing:-.6px">socialhub</div>'
# ---------- GIRIS
@screen('giris','karsilama','Karşılama')
def _():
    sc=t['scrim']
    return f'''<img src="{I['f_concert']}" alt="Konser arenası" style="position:absolute;left:0;top:0;width:390px;height:560px;object-fit:cover">
<div style="position:absolute;left:0;right:0;top:300px;height:262px;background:linear-gradient(rgba({sc},0),{t['bg']})"></div>
<div style="position:absolute;left:16px;top:48px;padding:10px 14px;border-radius:999px;background:{t['glass']};font-size:14px;font-weight:800">socialhub</div>
<button style="position:absolute;right:16px;top:48px;height:44px;padding:0 14px;border:0;border-radius:22px;background:{t['glass']};color:{t['text']};font-size:13px;font-weight:700">Türkçe</button>
<div style="position:absolute;left:20px;right:20px;bottom:28px;display:flex;flex-direction:column;gap:10px">
<h1 style="margin:0 0 4px;font-size:40px;line-height:44px;letter-spacing:-2px;font-weight:800">Arkadaşlarınla aynı yerde ol.</h1>
<div style="font-size:14px;line-height:21px;color:{t['sub']};margin-bottom:8px">Avatarını seç, bir mekâna gir, sohbet et ve oyna.</div>
{btn('Hesap oluştur','p','kayit')}{btn('Giriş yap','s','giris')}{btn('Hesapsız gez','g','ana',None,44)}</div>'''
def authhead(back,title,desc):
    return f'<div style="margin-bottom:8px">{rbtn("back","Geri",back)}<h1 style="margin:20px 0 8px;font-size:34px;line-height:38px;letter-spacing:-1.6px;font-weight:800">{title}</h1><div style="font-size:14px;line-height:21px;color:{t["sub"]}">{desc}</div></div>'
@screen('giris','giris','Giriş')
def _(): return scr([authhead('karsilama','Tekrar hoş geldin','Kaldığın yerden devam et.'),field('E-posta','deniz@ornek.com','mail'),field('Şifre','••••••••••','lock','<span style="font-size:12px;font-weight:700">Göster</span>'),f'<div style="display:flex;justify-content:flex-end">{btn("Şifremi unuttum","g","sifre",None,44)}</div>',btn('Giriş yap','p','ana'),f'<div style="text-align:center;font-size:12px;color:{t["sub"]}">ya da</div>',btn('Hesapsız gez','o','ana'),btn('Hesabın yok mu? Kayıt ol','g','kayit',None,44)],gap=14,pad='4px 20px')
@screen('giris','kayit','Kayıt')
def _(): return scr([authhead('karsilama','Hesap oluştur','Bir dakikadan kısa sürer.'),field('Ad','Deniz','user'),field('Kullanıcı adı','@deniz','users',f'<span style="color:{t["ok"]}">{ic("check",18)}</span>'),field('E-posta','deniz@ornek.com','mail'),field('Şifre','••••••••••','lock'),bar(75,'Şifre gücü'),f'<div style="display:flex;gap:10px;align-items:center;font-size:12px;color:{t["sub"]}">{toggle(True,"Koşulları kabul ediyorum")}<span>Kullanım koşullarını ve gizlilik metnini kabul ediyorum.</span></div>',btn('Kayıt ol','p','dogrula')],gap=12,pad='4px 20px')
@screen('giris','sifre','Şifremi unuttum')
def _(): return scr([authhead('giris','Şifreni sıfırla','E-postana bir sıfırlama bağlantısı gönderelim.'),field('E-posta','deniz@ornek.com','mail'),btn('Bağlantı gönder','p','yeni-sifre')],gap=14,pad='4px 20px')
@screen('giris','yeni-sifre','Yeni şifre')
def _(): return scr([authhead('giris','Yeni şifre belirle','En az 8 karakter olsun.'),field('Yeni şifre','••••••••••','lock'),field('Yeni şifre (tekrar)','••••••••••','lock',f'<span style="color:{t["ok"]}">{ic("check",18)}</span>'),btn('Şifreyi kaydet','p','giris')],gap=14,pad='4px 20px')
@screen('giris','dogrula','E-posta doğrulama')
def _(): return scr([f'<div style="padding-top:60px">{empty("mail","E-postanı kontrol et","deniz@ornek.com adresine bir doğrulama bağlantısı gönderdik. Açtığında buraya dönersin.")}</div>',btn('Doğruladım, devam et','p','ana'),btn('Tekrar gönder','s'),btn('Farklı e-posta kullan','g','kayit',None,44)],head=top('', 'kayit'),pad='0 20px')
@screen('giris','yukleniyor','Açılış ve bulunamadı')
def _(): return scr([f'<div style="padding-top:110px">{empty("compass","Sayfa bulunamadı","Bu bağlantı SocialHub içinde hiçbir yere çıkmıyor.","Ana sayfaya dön","ana")}</div>',card(f'<div style="display:flex;align-items:center;gap:12px"><span style="width:28px;height:28px;border-radius:50%;border:3px solid {t["surf2"]};border-top-color:{t["acc"]}"></span><span style="font-size:13px;color:{t["sub"]}">Oturum açılıyor…</span></div>')],head=top(brand()))
# ---------- ANA & KESFET
@screen('ana','ana','Ana sayfa')
def _():
    sc=t['scrim']; order=[('f_beach','Plaj',6,'Elif şemsiyenin altında'),('f_park','Park',9,'Mert çeşmenin yanında'),('f_club','Gece Kulübü',23,'Elif ve Mert dans pistinde'),('f_concert','Konser Arenası',41,'Sahne 20:30’da açılıyor')]
    if not light(): order=order[2:]+order[:2]
    logic='state = { i: 0 };\n  renderVals() {\n    const all = ['+','.join(f"{{ img:'{I[k]}', name:'{n}', count:{c}, who:'{w}' }}" for k,n,c,w in order)+'];\n    const i = this.state.i;\n    return { ...all[i], next: () => this.setState({ i: (this.state.i + 1) % all.length }),\n      bars: all.map((p, k) => ({ name: p.name, bg: k <= i ? '+f"'{t['text']}' : '{t['surf2']}'"+', pick: () => this.setState({ i: k }) })) };\n  }'
    bell=rbtn('bell','Bildirimler','bildirim',t['glass']); plus=rbtn('plus','Oluştur','olustur',t['glass'])
    return f'''<img src="{{{{img}}}}" alt="{{{{name}}}}" style="position:absolute;inset:0;width:390px;height:844px;object-fit:cover">
<div style="position:absolute;left:0;right:0;top:0;height:170px;background:linear-gradient(rgba({sc},.9),rgba({sc},0))"></div>
<div style="position:absolute;left:0;right:0;bottom:0;height:480px;background:linear-gradient(rgba({sc},0),rgba({sc},.9) 45%,{t['bg']})"></div>
<button aria-label="Sonraki mekân" onClick="{{{{next}}}}" style="position:absolute;left:0;right:0;top:130px;height:380px;border:0;background:transparent"></button>
<div style="position:absolute;left:16px;right:16px;top:40px;display:flex;gap:6px"><sc-for list="{{{{bars}}}}" as="b" hint-placeholder-count="4"><button aria-label="{{{{b.name}}}}" onClick="{{{{b.pick}}}}" style="flex:1;height:20px;padding:8px 0;border:0;background:transparent"><span style="display:block;height:4px;border-radius:2px;background:{{{{b.bg}}}}"></span></button></sc-for></div>
<div style="position:absolute;left:20px;right:16px;top:72px;display:flex;align-items:center;gap:8px"><div style="flex:1;font-size:18px;font-weight:800;letter-spacing:-.6px">socialhub</div>{plus}{bell}</div>
<div style="position:absolute;left:20px;right:20px;bottom:108px;display:flex;flex-direction:column;gap:14px">
<div style="align-self:flex-start;display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:999px;background:{t['glass']};font-size:12px;font-weight:700"><span style="width:8px;height:8px;border-radius:50%;background:{t['ok']}"></span>{{{{count}}}} kişi içeride</div>
<h1 style="margin:0;font-size:46px;line-height:48px;font-weight:800;letter-spacing:-2.4px">{{{{name}}}}</h1>
<div style="display:flex;align-items:center;gap:10px">{stack(2,40)}<div style="flex:1;font-size:14px;line-height:20px">{{{{who}}}}</div></div>
{row_([btn('İçeri gir','p','oda-3d','arrow',60,True),rbtn('users','Arkadaş çağır','kisiler',t['surf2'],None,60)])}
</div>{tabbar(0)}''', logic
@screen('ana','ana-alt','Ana sayfa (aşağı kaydırınca)')
def _():
    fr=''.join(f'<div style="flex:none;width:62px;display:flex;flex-direction:column;align-items:center;gap:6px">{face("fm"[i%2],56,i,True)}<span style="font-size:11px;font-weight:600">{n}</span></div>' for i,n in enumerate(['Elif','Mert','Zeynep','Can','Ada']))
    return scr([sec('Çevrimiçi arkadaşlar','Tümü','arkadaslar'),f'<div class="sc" style="display:flex;gap:10px;overflow-x:auto;padding:3px">{fr}</div>',
     sec('Sesli odalar','Tümü','sesli'),card(row(ib('mic','#5B3FD6'),'Gece sohbeti','5 kişi konuşuyor',mini('Katıl','p','sesli')),8),
     sec('Yaklaşan etkinlikler','Takvim','etkinlikler'),img('f_concert',150,'Sahilde canlı konser','Cumartesi 20:30 · 12 katılıyor','etkinlik'),
     sec('Birlikte oyna','Tümü','oyunlar'),row_([img('arcade',130,'Okey','3 bekliyor','okey',20),img('mall',130,'Bil Bakalım','Oda kur','oyun',20)]),
     sec('Gönderiler','Yeni yaz','yaz'),card(row(face('f',40,0),'Elif','12 dk · Plaj')+f'<div style="font-size:14px;line-height:21px;margin:4px 0 10px">Gün batımını kaçırmayın! <b style="color:{t["ink"]}">#plaj</b></div>'+img('beach',190,href='gonderi',r=18)+f'<div style="display:flex;gap:8px;margin-top:10px">{btn("14","s",None,"heart",44)}{btn("3 yorum","s","gonderi","chat",44)}</div>',14)],head=top(brand(),None,[rbtn('bell','Bildirimler','bildirim')]),tab=0)
@screen('ana','olustur','Oluştur')
def _():
    def tile(icon,c,ti,de,href): return f'<a href="{L(href)}" style="text-decoration:none;box-sizing:border-box;height:120px;padding:14px;border-radius:24px;background:{t["surf"]};color:{t["text"]};display:flex;flex-direction:column;justify-content:space-between">{ib(icon,c)}<div><div style="font-size:14px;font-weight:700">{ti}</div><div style="font-size:11px;color:{t["sub"]}">{de}</div></div></a>'
    grid='<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">'+tile('edit','#5B3FD6','Gönderi','Yazı ya da fotoğraf','yaz')+tile('cube','#0E6E8C','3D oda','Mekân seç, oda kur','oda-kur')+tile('calendar','#8A2F6B','Etkinlik','Tarih belirle','etkinlik-yeni')+tile('play','#2F6B4A','Oyun odası','Arkadaş çağır','oyun-kur')+tile('users','#6B4A0E','Grup sohbeti','Kişileri seç','grup-yeni')+tile('globe','#8C3A2A','Topluluk','Kendi topluluğun','topluluk-yeni')+'</div>'
    head=f'<div style="display:flex;align-items:center;justify-content:space-between"><h1 style="margin:0;font-size:24px;letter-spacing:-1px;font-weight:800">Oluştur</h1>{rbtn("close","Kapat","ana")}</div>'
    return sheet('f_club',head,grid,520)
@screen('ana','yaz','Gönderi yaz')
def _(): return scr([row(face('f',44,0),'Deniz','Herkese açık',chev()),field('Ne düşünüyorsun?','Akşam parkta yürüyüşe kim gelir? #park @elif',h=150),f'<div style="display:flex;gap:10px">{img("park",110,r=18,w="110px")}<button aria-label="Fotoğraf ekle" style="width:110px;height:110px;border-radius:18px;border:1.5px dashed {t["line"]};background:transparent;color:{t["sub"]}">{ic("plus",26)}</button></div>',group([row(ib('globe'),'Kimler görsün','Herkese açık',chev()),row(ib('users'),'Toplulukta paylaş','Seçilmedi',chev()),row(ib('pin'),'Mekân ekle','Park',chev())])],head=top('Yeni gönderi','ana',[mini('Paylaş','p','gonderi')]))
def comment(k,c,n,tx,time): return f'<div style="display:flex;gap:10px">{face(k,36,c)}<div style="flex:1;padding:10px 14px;border-radius:18px;background:{t["surf"]}"><div style="font-size:12px;font-weight:700">{n} <span style="font-weight:400;color:{t["sub"]}">· {time}</span></div><div style="font-size:13px;line-height:19px;margin-top:2px">{tx}</div></div></div>'
def composer(ph,lead='image'): return f'<div style="display:flex;align-items:center;gap:8px">{rbtn(lead,"Ek ekle")}<div style="flex:1;height:44px;border-radius:22px;background:{t["surf"]};box-shadow:inset 0 0 0 1px {t["line"]};display:flex;align-items:center;padding:0 16px;font-size:13px;color:{t["sub"]}">{ph}</div>{rbtn("send","Gönder",None,t["acc"],t["onAcc"])}</div>'
@screen('ana','gonderi','Gönderi ayrıntısı')
def _(): return scr([row(face('f',44,0),'Elif','12 dk önce · Plaj',rbtn('more','Seçenekler')),f'<div style="font-size:15px;line-height:22px">Gün batımını kaçırmayın, herkes buraya! <b style="color:{t["ink"]}">#plaj</b></div>',img('beach',230,href='medya'),row_([btn('14 beğeni','s',None,'heart',44),btn('Paylaş','s','sohbet','send',44)]),sec('3 yorum'),comment('m',1,'Mert','Geliyorum, yer tutun.','8 dk'),comment('f',2,'Zeynep','Manzara harika görünüyor.','5 dk'),comment('m',3,'Can','Gitar getiriyorum.','1 dk')],head=top('Gönderi','ana'),foot=composer('Yorum yaz'))
@screen('ana','medya','Fotoğraf görüntüleyici')
def _(): return f'<div style="position:absolute;inset:0;background:#000000"></div><img src="{I["beach"]}" alt="Plaj fotoğrafı" style="position:absolute;left:0;top:270px;width:390px"><div style="position:absolute;left:16px;right:16px;top:48px;display:flex;justify-content:space-between;align-items:center;color:#FFFFFF">{rbtn("close","Kapat","gonderi","rgba(255,255,255,.14)","#FFFFFF")}<span style="font-size:13px;font-weight:700">1 / 2</span>{rbtn("more","Seçenekler",None,"rgba(255,255,255,.14)","#FFFFFF")}</div><div style="position:absolute;left:20px;right:20px;bottom:36px;color:#FFFFFF;font-size:13px">Elif · Gün batımını kaçırmayın!</div>'
@screen('ana','etiket','Etiket sayfası')
def _(): return scr([stats([('128','gönderi'),('34','kişi'),('9','bugün')]),img('beach',180,'Gün batımı','Elif · 14 beğeni','gonderi'),row_([img('f_beach',160,'Sahil','Mert','gonderi',20),img('festival',160,'Festival','Zeynep','gonderi',20)]),card(row(face('m',40,1),'Can','1 saat · #plaj')+'<div style="font-size:14px">Akşam ateş yakıyoruz.</div>')],head=top('#plaj','kesfet',[mini('Takip et','p')]))
@screen('ana','bildirim','Bildirimler')
def _():
    n=lambda icon,c,ti,sub,new,href: row(ib(icon,c),ti,sub,f'<span style="width:10px;height:10px;border-radius:5px;background:{t["acc"]}"></span>' if new else '',href)
    return scr([group([n('mail','#5B3FD6','Elif seni odasına çağırdı','Plaj · 2 dk',True,'oda-3d'),n('users','#0E6E8C','Mert arkadaşlık isteği gönderdi','10 dk',True,'arkadaslar'),n('play','#2F6B4A','Okey masasında sıra sende','22 dk',True,'okey')],'Yeni'),group([n('heart','#8A2F6B','Zeynep gönderini beğendi','Dün',False,'gonderi'),n('calendar','#6B4A0E','Konser yarın başlıyor','Dün',False,'etkinlik'),n('trophy','#8C3A2A','7. seviyeye ulaştın','Pazar',False,'oduller'),n('shield','#3A3A52','Şikayetin incelendi','Cuma',False,'sikayetlerim')],'Daha önce')],head=top('Bildirimler','ana',[mini('Okundu','s')]))
@screen('ana','kesfet','Keşfet')
def _(): return scr([search('Mekân, etkinlik, kişi'),chips(['Tümü','Canlı','Müzik','Oyun','Topluluk']),f'<div style="display:flex;gap:10px"><div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:10px">{img("concert",210,"Konser Arenası","41 kişi","mekan")}{img("park",140,"Park","9 kişi","mekan")}{img("cinema",150,"Sinema","Film 21:00","mekan")}{img("wedding",170,"Nikâh Salonu","Cumartesi","mekan")}</div><div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:10px">{img("arcade",150,"Oyun Salonu","14 kişi","mekan")}{img("f_club",220,"Gece Kulübü","23 kişi","mekan",pos="center 60%")}{img("festival",130,"Festival","Cumartesi","mekan")}{img("stadium",170,"Stadyum","Maç akşamı","mekan")}</div></div>'],head=big('Keşfet',[rbtn('users','Arkadaş bul','arkadas-bul')]),tab=1)
@screen('ana','arama','Keşfet: arama')
def _(): return scr([field('Arama','plaj','search',rbtn('close','Temizle','kesfet',size=44),h=56),seg(['Hepsi','Mekân','Kişi','Etkinlik']),group([row(f'<img src="{I["beach"]}" alt="" style="width:52px;height:52px;border-radius:16px;object-fit:cover">','Plaj','Mekân · 6 kişi',chev(),'mekan'),row(f'<img src="{I["f_beach"]}" alt="" style="width:52px;height:52px;border-radius:16px;object-fit:cover">','Sahilde canlı konser','Etkinlik · Cumartesi',chev(),'etkinlik'),row(face('f',52,0),'Plajsever Ada','@ada · 3 ortak arkadaş',mini('Ekle','p'),'kisi'),row(ib('users','#0E6E8C',52),'Plaj Voleybolu','Topluluk · 86 üye',chev(),'topluluk')])],head=top('Ara','kesfet'))
@screen('ana','sesli','Sesli odalar')
def _():
    def v(n,d,c): return card(f'<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div style="font-size:15px;font-weight:700">{n}</div>{pill("Canlı","ok")}</div><div style="margin:4px 0 12px;font-size:12px;color:{t["sub"]}">{d}</div><div style="display:flex;justify-content:space-between;align-items:center">{stack(c,36)}{mini("Dinle","p")}</div>')
    return scr([note('mic','Sesli sohbet henüz çalışmıyor: bu ekran arayüz önizlemesidir.','w'),v('Gece sohbeti','Günün nasıl geçti?',4),v('Müzik önerileri','Herkes bir şarkı söylüyor',3),v('Oyun arkadaşı arıyoruz','Okey ve Bil Bakalım',2)],head=top('Sesli odalar','ana'))
