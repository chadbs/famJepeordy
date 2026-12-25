import sys,time
from playwright.sync_api import sync_playwright
ts=[float(x) for x in sys.argv[2:]]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=b.new_page(viewport={'width':1920,'height':1080});g.on('pageerror',lambda e:print('ERR',str(e)[:300]));g.on('console',lambda m:m.type=='error' and print('CON',m.text[:200]))
    g.goto('http://localhost:8124/film.html');g.evaluate('ready');import base64
    for i,t in enumerate(ts):
        a=time.time()
        try:d=g.evaluate("t=>{frame(t);return document.getElementById('c').toDataURL('image/jpeg',.85)}",t);open(f'{sys.argv[1]}{i:02d}.jpg','wb').write(base64.b64decode(d.split(',')[1]))
        except Exception as e:print(t,str(e)[:400])
        print(t,round(time.time()-a,2),end=' | ')
    b.close()
