# Conversa con el guía sin clave en un navegador real y comprueba cada respuesta.
import sys,time
from playwright.sync_api import sync_playwright
url=sys.argv[1]; fuera=[]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':1000}); err=[]
    pg.on('pageerror',lambda e:err.append(str(e)[:300])); pg.on('console',lambda m:err.append(m.text[:300]) if m.type in('error',) else None)
    pg.on('request',lambda r:fuera.append(r.url) if '127.0.0.1' not in r.url and not r.url.startswith(('data:','blob:')) else None)
    pg.goto(url); pg.wait_for_selector('#guide-go:enabled',timeout=40000); pg.click('#guide-go'); pg.wait_for_selector('.ask-one',timeout=15000)
    def pide(i,dialogos,espera):
        n=pg.locator('#ns-msgs .ns-msg.bot').count(); pg.locator('.ask-one').nth(i).click(); t=time.time(); vistos=[]
        while time.time()-t<40:
            d=pg.query_selector('dialog.assistant-review')
            if d: vistos.append(d.inner_text()[:70].replace('\n',' ')); pg.click('dialog.assistant-review button:not(.assistant-decline)' if dialogos else 'dialog.assistant-review .assistant-decline'); pg.wait_for_timeout(250); continue
            tx=pg.locator('#ns-msgs').inner_text()
            if espera in tx: break
            pg.wait_for_timeout(200)
        ok=espera in pg.locator('#ns-msgs').inner_text(); print('BIEN' if ok else 'MAL',i,vistos,round(time.time()-t,1),'s'); 
        if not ok: print(pg.locator('#ns-msgs').inner_text()[-900:])
        pg.wait_for_timeout(500); return ok
    r=[pide(1,True,'Luis and Iván would each get'),pide(2,True,'Turn 4 is Marta'),pide(3,True,'The page left 6 messages'),pide(0,False,'You left that notebook closed'),pide(0,True,'Luis has it')]
    todo=pg.locator('#agent-app').inner_text(); malo=[x for x in ('{"','real LLM','undefined','[object') if x in todo]; print('texto malo:',malo); r.append(not malo)
    print('mesa:',pg.inner_text('#verdict')[:60]); pg.locator('#assistant').screenshot(path=sys.argv[2])
    print('fuera de la página:',fuera,'errores:',err); b.close(); sys.exit(0 if all(r) and not err and not fuera else 1)
