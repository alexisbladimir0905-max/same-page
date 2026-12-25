# Un celular en español: pega su chat, abre el cuaderno de otra persona por enlace y recarga.
import sys
from playwright.sync_api import sync_playwright
url=sys.argv[1]; err=[]
CHAT="""1/2/27, 9:00 a. m. - Los mensajes están cifrados de extremo a extremo.
1/2/27, 9:01 a. m. - Beto: ya pagué
1/2/27, 10:00 a. m. - Caro: Ya te mandé Ana
1/2/27, 11:00 a. m. - Ana: Recibí lo de Beto y Caro, gracias
8/2/27, 9:00 a. m. - Ana: Pagué lo mío a Beto
8/2/27, 9:30 a. m. - <img src=x onerror=alert(1)>: hola
"""
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':390,'height':844},permissions=['clipboard-read','clipboard-write']); pg=c.new_page()
    pg.on('pageerror',lambda e:err.append(str(e)[:200])); pg.on('dialog',lambda d:(err.append('ALERTA '+d.message),d.dismiss()))
    pg.goto(url+'?lang=es'); f='#start '
    for n,v in(('name','Junta del trabajo'),('amount','50'),('currency','pen'),('members','Ana\nBeto\nCaro'),('start','2027-02-01'),('owner','ana'),('chat',CHAT)): pg.fill(f'{f}[name={n}]',v)
    pg.click(f+'.btn.main'); m=pg.inner_text('#start-msg'); print(m); ok='5 mensajes leídos, 5 líneas' in m
    pg.click('#copy'); pg.wait_for_timeout(300); link=pg.evaluate('navigator.clipboard.readText()'); ok&='#book=' in link
    pg.reload(); pg.wait_for_timeout(500); ok&='Ana' in pg.inner_text('#book-h'); print(pg.inner_text('#book-h'),pg.inner_text('#turn-now'))
    c2=b.new_context(viewport={'width':390,'height':844}); q=c2.new_page(); q.on('pageerror',lambda e:err.append(str(e)[:200])); q.goto(link.replace('#','?lang=es#')); q.wait_for_timeout(600)
    print(q.inner_text('#share-msg'),'|',q.inner_text('#books')); ok&='Ana' in q.inner_text('#books'); ok&='book=' not in q.url
    d=q.evaluate('document.documentElement.scrollWidth-innerWidth'); print('desborde',d,'errores',err); b.close(); sys.exit(0 if ok and not err and d<=0 else 1)
