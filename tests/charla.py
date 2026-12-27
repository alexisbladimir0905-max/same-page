"""Talks to the no-key guide in a real browser and checks each answer and what leaves the page.
python charla.py <home url> <rosa origin> <luis origin> <shot.png> [es]"""
import sys,time
from playwright.sync_api import sync_playwright
url,rosa,luis,foto=sys.argv[1:5]; es=len(sys.argv)>5; pedidos=[]; r=[]
T=['Luis e Iván recibirían' if es else 'Luis and Iván would each get','El turno 4 es de Marta' if es else 'Turn 4 is Marta','La página dejó 6' if es else 'The page left 6 messages','Dejaste ese cuaderno' if es else 'You left that notebook closed','Lo tiene Luis' if es else 'Luis has it']
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':1100}); err=[]
    pg.on('pageerror',lambda e:err.append(str(e)[:300])); pg.on('console',lambda m:err.append(m.text[:300]) if m.type=='error' else None)
    pg.on('request',lambda q:pedidos.append(q.url) if not q.url.startswith(('data:','blob:')) else None)
    pg.goto(url+('?lang=es' if es else '')); pg.wait_for_selector('#guide-go:enabled',timeout=40000); pg.click('#guide-go'); pg.wait_for_selector('.ask-one',timeout=15000)
    a=lambda o:sum(u.startswith(o) for u in pedidos)
    def pide(i,decide,espera):
        base=len(pg.locator('#ns-msgs').inner_text()); pg.locator('.ask-one').nth(i).click(); t=time.time(); cartas=[]; ok=False
        while time.time()-t<40 and not ok:
            c=pg.query_selector('.ns-consent-actions')
            if c:
                h=pg.locator('.ns-consent-sub').last.inner_text().split(' ')[0]; o=rosa if h in rosa else luis
                cartas.append((h,pg.locator('.ns-consent-req').last.inner_text(),'antes:',a(o))); pg.click(f'.ns-consent-actions [data-d={decide}]'); pg.wait_for_timeout(200); continue
            ok=espera in pg.locator('#ns-msgs').inner_text()[base:]; pg.wait_for_timeout(150)
        print('BIEN' if ok else 'MAL',i,cartas,round(time.time()-t,1),'s'); r.append(ok)
        if not ok: print(pg.locator('#ns-msgs').inner_text()[-1200:])
        pg.wait_for_timeout(500); return cartas
    pide(1,'allow',T[0]); pide(2,'allow',T[1]); pide(3,'allow',T[2])
    c=pide(0,'decline',T[3]); r+= [len(c)==1, a(rosa)+a(luis)==0]; print('tras negar, pedidos a otros:',a(rosa)+a(luis))
    c=pide(0,'allow',T[4]); r+=[len(c)==2, all(x[3]==0 for x in c)]
    todo=pg.locator('#agent-app').inner_text(); malo=[x for x in ('{"','real LLM','undefined','[object') if x in todo]; r.append(not malo)
    fuera=[u for u in pedidos if not u.startswith((url,rosa,luis))]; r.append(not fuera)
    print('texto malo:',malo,'fuera:',fuera,'errores:',err); print('mesa:',pg.inner_text('#verdict')[:90].replace('\n',' ')); print('cuadernos:',pg.inner_text('#books')[:120].replace('\n',' '))
    pg.locator('#assistant').screenshot(path=foto); b.close()
sys.exit(0 if all(r) and not err else 1)
