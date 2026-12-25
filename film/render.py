import sys,subprocess,base64,time
from playwright.sync_api import sync_playwright
a,b,out=float(sys.argv[1]),float(sys.argv[2]),sys.argv[3];F0,F1=round(a*30),round(b*30)
ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-','-c:v','libx264','-preset','veryfast','-crf','12','-pix_fmt','yuv420p',out],stdin=subprocess.PIPE)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=br.new_page(viewport={'width':1920,'height':1080});g.goto('http://localhost:8124/film.html');g.evaluate('ready');t=time.time()
    for i in range(F0,F1):
        d=g.evaluate("t=>{frame(t);return document.getElementById('c').toDataURL('image/jpeg',.94)}",i/30);ff.stdin.write(base64.b64decode(d.split(',')[1]))
        if i%100==0:print(i,round(time.time()-t),flush=True)
    br.close()
ff.stdin.close();ff.wait();print('done',flush=True)
