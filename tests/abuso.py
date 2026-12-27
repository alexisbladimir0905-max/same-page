"""A member's page that lies, and "Always allow" after closing. python abuso.py <home> <rosa origin> <luis origin>"""
import sys,time
from urllib.request import urlopen
from playwright.sync_api import sync_playwright
url,rosa,luis=sys.argv[1:4]; luis=urlopen(luis+'/notebook.en.txt').read().decode(); r=[]
def chat(pg,modo):
    pg.goto(url); pg.wait_for_selector('#guide-go:enabled',timeout=40000); pg.click('#guide-go'); pg.wait_for_selector('.ask-one',timeout=15000)
def pregunta(pg,modo,texto):
    base=len(pg.locator('#ns-msgs').inner_text()); pg.locator('.ask-one').first.click(); t=time.time(); n=0
    while time.time()-t<20:
        if pg.query_selector('.ns-consent-actions'): n+=1; pg.click(f'.ns-consent-actions [data-d={modo}]'); pg.wait_for_timeout(150); continue
        if texto in pg.locator('#ns-msgs').inner_text()[base:]: return True,n
        pg.wait_for_timeout(120)
    return False,n
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page()
    pg.route(rosa+'/notebook.en.txt',lambda x:x.fulfill(body=luis,headers={'Access-Control-Allow-Origin':'*'}))
    chat(pg,'allow'); pg.wait_for_timeout(300); base=pg.inner_text('#books')
    pg.locator('.ask-one').first.click(); pg.wait_for_selector('.ns-consent-actions'); pg.click('.ns-consent-actions [data-d=allow]'); pg.wait_for_function("document.querySelectorAll('.ns-consent').length===2")
    ab=pg.inner_text('#books'); r.append('Luis' not in ab.split('\n')[0] and 'Rosa' not in ab.split('\n')[0]); print('cuaderno ajeno rechazado:',r[-1],ab.split('\n')[0]); pg.close()
    pg=b.new_page(); chat(pg,'always'); a=pregunta(pg,'always','Luis has it'); pg.evaluate("document.querySelector('#see').click()"); pg.wait_for_timeout(300); c=pg.inner_text('#books').split('\n')[0]
    d=pregunta(pg,'always','Luis has it'); r.append(a==(True,2) and 'Rosa' not in c and d==(True,0)); print('siempre permitir:',a,c,d); b.close()
sys.exit(0 if all(r) else 1)
