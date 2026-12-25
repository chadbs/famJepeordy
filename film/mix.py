import json,numpy as np,soundfile as sf,subprocess
from scipy.signal import butter,sosfilt,fftconvolve,resample_poly
SR=44100;T=json.load(open('timeline.json'));TOT=T['total'];N=int((TOT+3)*SR);S={s['id']:s for s in T['shots']}
rng=np.random.default_rng(7)
bus={k:np.zeros((N,2),np.float32) for k in('mus','fx','vo','char')};rev={k:np.zeros((N,2),np.float32) for k in('hall','plate')}
def add(b,x,t,g=1,pan=0,r=0,rb='hall'):
    i=int(t*SR)
    if i<0 or i>=N:return
    x=np.asarray(x,np.float32);n=min(len(x),N-i)
    if x.ndim==1:x=np.stack([x*np.cos((pan+1)*np.pi/4)*1.414,x*np.sin((pan+1)*np.pi/4)*1.414],1)
    bus[b][i:i+n]+=x[:n]*g
    if r:rev[rb][i:i+n]+=x[:n]*g*r
tt=lambda d:np.arange(int(d*SR))/SR
def flt(x,f,k='low',o=2):return sosfilt(butter(o,np.array(f)/(SR/2),k,output='sos'),x,axis=0).astype(np.float32)
noise=lambda d:rng.standard_normal(int(d*SR)).astype(np.float32)
env=lambda t,a,d:np.minimum(1,t/a)*np.exp(-t/d)
def saw(f,t,ph=0):x=(f*t+ph)%1;return 2*x-1
hz=lambda m:440*2**((m-69)/12)
C={}
def memo(fn):
    def w(*a):
        k=(fn.__name__,)+a
        if k not in C:C[k]=fn(*a)
        return C[k]
    return w
@memo
def bell(m,d=1.6):t=tt(d);f=hz(m);return sum(a*np.sin(2*np.pi*f*r*t)*np.exp(-t/q) for r,a,q in[(1,.5,.5),(2.0,.28,.3),(3.01,.16,.2),(5.4,.1,.1),(8.9,.05,.05)])
@memo
def celesta(m):t=tt(1.5);f=hz(m);return (np.sin(2*np.pi*f*t)*.6*np.exp(-t/.6)+np.sin(2*np.pi*f*4*t)*.15*np.exp(-t/.12))*np.minimum(1,t/.002)
@memo
def stab(m,d=.26):
    t=tt(d+.12);f=hz(m);x=sum(saw(f*(1+c),t,p) for c,p in[(-.006,.1),(0,.4),(.007,.8),(.002,.6)])/4
    return flt(x*np.minimum(1,t/.006)*np.exp(-t/(d*.6)),4200)
@memo
def brass(m,d):
    t=tt(d+.25);f=hz(m)*(1+.004*np.sin(2*np.pi*5.2*t)*np.minimum(1,t/.4));ph=np.cumsum(f)/SR;x=sum(2*((ph*(1+c)+p)%1)-1 for c,p in[(-.004,0),(.004,.3),(0,.7)])/3
    e=np.minimum(1,t/.03)*np.where(t<d,1-.25*t/d,.75*np.exp(-(t-d)/.08));y=flt(x*e,2600);return np.tanh(y*2.2)*.6
@memo
def braam(m):
    t=tt(2.2);x=sum(saw(hz(m)*r*(1+c),t,p) for r in(1,2,3) for c,p in[(-.005,0),(.006,.5)])/6;e=np.minimum(1,t/.02)*np.exp(-t/.8);return np.tanh(flt(x*e,900)*5)*.55
@memo
def bass(m,d):t=tt(d+.05);x=np.tanh(1.8*(np.sin(2*np.pi*hz(m)*t)+.5*saw(hz(m),t)));return flt(x*np.minimum(1,t/.004)*np.exp(-t/(d*1.1)),700)
@memo
def choir(m,d):
    t=tt(d+.5);f=hz(m)*(1+.006*np.sin(2*np.pi*5.5*t+m));ph=np.cumsum(f)/SR;x=sum(2*((ph*(1+c)+p)%1)-1 for c,p in[(-.007,.2),(.008,.5),(.001,.9)])
    y=flt(x,[600,900],'band')*1.2+flt(x,[1000,1300],'band')*.9+flt(x,[2600,3100],'band')*.4;return y*np.minimum(1,t/.18)*np.where(t<d,1,np.exp(-(t-d)/.15))*.4
@memo
def kick():t=tt(.42);return np.tanh(2.4*np.sin(2*np.pi*(46*t+30*(1-np.exp(-t/.03))*.09*10))*np.exp(-t/.13))+.25*flt(noise(.42),3000,'high')*np.exp(-t/.004)
@memo
def taiko(f=62):t=tt(1.0);return np.tanh(2*np.sin(2*np.pi*(f*t+f*.05*(1-np.exp(-t/.04))))*np.exp(-t/.24))+.4*flt(noise(1.0),[200,900],'band')*np.exp(-t/.05)
@memo
def snare():t=tt(.4);return flt(noise(.4),[900,9000],'band')*np.exp(-t/.09)*.9+np.sin(2*np.pi*190*t)*np.exp(-t/.05)*.6
@memo
def hat(o=0):t=tt(.25);return flt(noise(.25),7500,'high')*np.exp(-t/(.1 if o else .022))*.5
@memo
def crash():t=tt(2.6);return flt(noise(2.6),[3200,14000],'band')*np.exp(-t/.75)*.7
def sleigh(v):t=tt(.16);return flt(noise(.16),[5200,11500],'band')*env(t,.012,.035)*v
def riser(d):
    t=tt(d);x=noise(d);out=np.zeros_like(x);n=24;L=len(x)//n
    for i in range(n):out[i*L:(i+1)*L]=flt(x,[300+i*180,900+i*380],'band')[i*L:(i+1)*L]
    return out*(t/d)**2*1.4+.35*np.sin(2*np.pi*np.cumsum(180*2**(2*t/d))/SR)*(t/d)**2.4
# ---------- crowd made from real recorded voices ----------
cr=np.load('crowd.npy',allow_pickle=True).item();cr={k:[flt(resample_poly(x,147,80),[250,5200],'band') for x in v] for k,v in cr.items()}
def shout(w,t,n,spread=.35,g=.12,r=.5):
    for i in range(n):
        x=cr[w][rng.integers(len(cr[w]))];q=rng.uniform(.86,1.2);x=np.interp(np.arange(0,len(x)-1,q),np.arange(len(x)),x);add('fx',x,t+abs(rng.normal(0,spread)),g*rng.uniform(.5,1.1),rng.uniform(-.9,.9),r)
def bed(t0,t1,g):
    d=t1-t0;x=np.stack([flt(noise(d),[350,1500],'band')+.5*flt(noise(d),[1500,3600],'band') for _ in(0,1)],1);t=tt(d)[:len(x)];m=1+.25*np.sin(2*np.pi*.37*t)+.2*np.sin(2*np.pi*.83*t+1);e=np.minimum(1,np.minimum(t/.5,(d-t)/.5));add('fx',x*(m*e)[:,None],t0,g)
def roar(t,g=1,n=16):
    x=np.stack([flt(noise(2.6),[400,2600],'band') for _ in(0,1)],1);q=tt(2.6);add('fx',x*(np.minimum(1,q/.12)*np.exp(-q/.8))[:,None],t,.3*g);shout('woo',t+.05,n//2,.3,.13*g);shout('yeah',t+.05,n//2,.3,.13*g)
# ---------- effects ----------
def whoosh(t,g=.6,d=.5,p0=-.7,p1=.7):
    q=tt(d);x=flt(noise(d),[300,2600],'band')*np.sin(np.pi*q/d)**2*2;p=np.linspace(p0,p1,len(x));add('fx',np.stack([x*np.cos((p+1)*np.pi/4),x*np.sin((p+1)*np.pi/4)],1)*1.4,t,g,0,.2)
def fall(t,d=.45,g=.16):q=tt(d);add('fx',np.sin(2*np.pi*np.cumsum(1500*np.exp(-q/d*1.6))/SR)*np.minimum(1,q/.05),t,g,0,.3)
def slam(t,g=1):
    q=tt(1.6);x=np.tanh(3*np.sin(2*np.pi*np.cumsum(30+95*np.exp(-q/.055))/SR)*np.exp(-q/.38));add('fx',x,t,.62*g,0,.12);add('fx',flt(noise(.5),1300)*np.exp(-tt(.5)/.07)*1.8,t,.6*g,0,.35);add('fx',flt(noise(1.2),[2500,9000],'band')*np.exp(-tt(1.2)/.22),t,.16*g,0,.4)
def ding(t,n=1):
    for k in range(n):
        q=tt(2.6);x=sum(a*np.sin(2*np.pi*f*q)*np.exp(-q/d) for f,a,d in[(1046,.4,1.1),(1571,.3,.8),(2093,.25,.7),(2793,.2,.4),(4180,.12,.2)]);add('fx',x+flt(noise(2.6),4000,'high')*np.exp(-q/.004)*.6,t+k*.26,.3,0,.5)
def pyro(t,g=.5):
    q=tt(1.8);
    for p in(-.8,.8):add('fx',flt(noise(1.8),[700,7000],'band')*env(q,.01,.35),t,.32*g,p,.4)
    add('fx',flt(noise(.6),260)*np.exp(-tt(.6)/.12)*4,t,.5*g,0,.2)
def boing(t,p=1,g=.35):q=tt(.55);f=150*p*(1+.9*np.exp(-q/.05))*(1+.22*np.sin(2*np.pi*17*q)*np.exp(-q/.2));add('fx',np.tanh(1.6*np.sin(2*np.pi*np.cumsum(f)/SR))*np.exp(-q/.2),t,g,0,.25)
def pop(t,f=520,g=.22,pan=0):q=tt(.12);add('fx',np.sin(2*np.pi*np.cumsum(f*(1+1.2*q/.12))/SR)*env(q,.003,.035),t,g,pan,.2)
def thud(t,g=.4,pan=0,f=95):q=tt(.3);add('fx',np.sin(2*np.pi*np.cumsum(f*(.6+.6*np.exp(-q/.03)))/SR)*np.exp(-q/.07)+.3*flt(noise(.3),900)*np.exp(-q/.02),t,g,pan,.15)
def click(t,g=.4,f=2300):q=tt(.08);add('fx',(np.sin(2*np.pi*f*q)+.5*flt(noise(.08),3000,'high'))*np.exp(-q/.008),t,g,0,.25)
def splash(t,g=.6):q=tt(1.5);add('fx',np.stack([flt(noise(1.5),[500,6500],'band')*env(q,.05,.38) for _ in(0,1)],1),t,g*.55,0,.3);[pop(t+.25+rng.uniform(0,.9),rng.uniform(500,1300),.07,rng.uniform(-.8,.8)) for _ in range(16)]
def snore(t,g=.5):
    q=tt(1.0);x=flt(np.sign(np.sin(2*np.pi*(62+8*np.sin(2*np.pi*.5*q))*q))*(.6+.4*np.sin(2*np.pi*27*q)),[90,900],'band');add('fx',x*np.sin(np.pi*q/1.0)**1.5,t,g*.7,.1,.1);q=tt(.8);add('fx',(flt(noise(.8),[700,2200],'band')*.8+.25*np.sin(2*np.pi*np.cumsum(620-240*q/.8)/SR))*np.sin(np.pi*q/.8)**2,t+1.05,g*.35,.1,.1)
def zap(t,g=.5):q=tt(.5);add('fx',np.sign(np.sin(2*np.pi*np.cumsum(90+60*rng.standard_normal(len(q)))/SR))*np.repeat(rng.random(51),441)[:len(q)]*np.exp(-q/.18)*.5+flt(noise(.5),4000,'high')*np.exp(-q/.06),t,g*.5,0,.35)
def thunder(t,g=.7):q=tt(2.4);add('fx',flt(noise(2.4),170)*np.exp(-q/.7)*(1+.6*np.sin(2*np.pi*6*q))*4,t,g,0,.3)
def spark(t,g=.12,n=9,base=84):[add('fx',bell(base+[0,4,7,12,16,19][i%6],.7),t+i*.055,g,rng.uniform(-.7,.7),.6) for i in range(n)]
def honk(t,g=.2,p=0):q=tt(.42);x=sum(np.sign(np.sin(2*np.pi*f*q))for f in(349,440))*np.minimum(1,q/.01)*np.where(q<.36,1,np.exp(-(q-.36)/.02));add('fx',flt(x,2400),t,g*.5,p,.3)
def engine(t,d,g=.2):q=tt(d);x=flt(saw(46,q)+.7*saw(69.5,q),420)*np.sin(np.pi*q/d);p=np.linspace(.9,-.9,len(x));add('fx',np.stack([x*np.cos((p+1)*np.pi/4),x*np.sin((p+1)*np.pi/4)],1),t,g)
def scr(t,d):add('fx',flt(noise(d),[250,900],'band')*(1+.4*np.sin(2*np.pi*.6*tt(d)))*np.minimum(1,np.minimum(tt(d)/1,(d-tt(d))/1.2)),t,.09)
def rec(n):x,sr=sf.read(f'vo/{n}.wav');return resample_poly(x,147,80).astype(np.float32)
def announcer(n,t,g=1,big=0):
    x=rec(n);x=flt(x,70,'high');lo=flt(x,220);x=x+lo*.7;x=np.tanh(x/np.abs(x).max()*2.2)*.75
    add('vo',x,t,g,0,.32 if big else .16)
    if big:
        for k,(dt,a) in enumerate([(.17,.22),(.34,.11)]):add('vo',flt(x,2400),t+dt,g*a,(-.6,.6)[k%2])
def char(n,t,g=.9,pan=0,r=.1):x=rec(n);add('char',x/np.abs(x).max()*.8,t,g,pan,r)
# ---------- score: Carol of the Bells as fight music, 3/4 at 180 ----------
b=1/3;G4=67
OST=[[70,69,70,67]]*4
A2=[[74,72,74,70]]*4
BASS=[43,41,39,38];TH=[[74,74,74,72,70],[69,69,69,70,69,67],[69,69,69,70,69,67],[62,64,66,67,69,70]]
RUN=[62,64,66,67,69,70,72,70,69,70,69,67]
def ost(t,q,ins,g,oc=0,r=.2,pan=0):
    for m,o in zip(q,(0,1,1.5,2)):add('mus',ins(m+oc),t+o*b,g,pan,r)
def bar(t,i,lv,key=0,soft=0):
    k=i%16;q=(OST if k<4 or 8<=k<12 else A2)[k%4];rt=BASS[k%4]+key;q=[m+key for m in q]
    if soft:ost(t,q,celesta,.2,12,.6);return
    ost(t,q,stab,.17,0,.15,-.25);ost(t,q,stab,.11,12,.15,.3);ost(t,q,bell,.075,12,.4)
    for j in range(6):add('mus',sleigh(1 if j%2==0 else .55),t+j*b/2,.16,.35,.15)
    if lv>=1:
        add('mus',kick(),t,.62);add('mus',taiko(),t,.35,0,.25);add('mus',snare(),t+2*b,.32,0,.25)
        if k%2:add('mus',kick(),t+1.5*b,.5)
        add('mus',snare(),t+b,.13,0,.2)
        for j in range(6):add('mus',hat(j==5),t+j*b/2,.17,-.3)
        for j in range(3):add('mus',bass(rt-12,b*.9),t+j*b,.3 if j else .4)
    if lv>=2:
        add('mus',brass(rt+12,.8),t,.13,-.35,.3);add('mus',brass(rt+19,.8),t,.1,.35,.3)
        if k>=8:
            mel=TH[k%4];st=[0,.5,1,1.5,2,2.5][:len(mel)] if len(mel)>5 else [0,1,1.5,2,2.5];[add('mus',brass(m+key,.22 if j<len(mel)-1 else .4),t+o*b,.17,.05,.35) for j,(m,o) in enumerate(zip(mel,st))]
        add('mus',choir(rt+24,.95),t,.11,-.5,.5);add('mus',choir(rt+31,.95),t,.1,.5,.5)
def braamhit(t,key=0,g=.4):add('mus',braam(31+key),t,g,0,.3);add('mus',crash(),t,.3,.2,.3)
bi=0
for s in T['shots']:
    i,t,d=s['id'],s['t'],s['d'];key=0 if t<44 else 3 if t<102 else 5
    if i=='open':
        scr(0,9)
        for k in range(7):bar(t+1+k,k,0,0,1)
        for j,(o,_,v) in enumerate(s['caps']):announcer(v,t+o,.8,1);slam(t+o-.02,.4+.1*j);add('mus',taiko(48),t+o,.35,0,.5);click(t+o+.3,.12,900)
        add('mus',riser(2.4),t+5.6,.3,0,.3);continue
    if i=='drive':
        slam(t,.5)
        for k in range(4):bar(t+k,k,1)
        engine(t,4.2,.3);honk(t+.75,.2,.5);honk(t+1.2,.2,.3);honk(t+2.5,.17,-.3);whoosh(t+1.2,.4,.9,.9,-.9);whoosh(t+2.1,.4,.9,.9,-.9);add('mus',riser(1.4),t+2.6,.3,0,.3);continue
    if i=='arena':
        for k in range(4):thud(t+.1+k*.42,.7,(-.7,.7,-.4,.4)[k],70);add('fx',flt(noise(.4),[1800,5200],'band')*np.exp(-tt(.4)/.05),t+.1+k*.42,.35,0,.5)
        bed(t,TOT-1.5,.05);roar(t+1.75,1.2,26);braamhit(t+1.75);bar(t+1.75,0,0);[add('mus',taiko(70),t+2.25+j*.12,.2+.05*j,0,.3) for j in range(6)];continue
    if i in('boys','girls','host','vs'):
        ding(t+.05,3 if i!='host' else 1);braamhit(t,key)
        if i=='host':
            for j in range(36):add('mus',snare(),t+.15+j*.055,.05+.006*j,0,.2)
            announcer('host',t+.5,1.05,1)
        else:
            for k in range(int(d)):bar(t+k,8+k,2,key)
            announcer(i,t+(.45 if i!='vs' else .95),1.05,1)
            if i=='vs':slam(t+.33,1);thunder(t+.33);zap(t+.33,.8);shout('go',t+2.4,14,.4,.14);roar(t+2.4,1)
            else:slam(t+1.75,1.1);roar(t+2.0,1.1,22);whoosh(t+1.35,.6)
        continue
    if i=='end':
        slam(t+.02,.9)
        for k in range(6):bar(t+k,8+k,2,key)
        whoosh(t+.6,.7,.6);slam(t+1.33,1.3);pyro(t+1.33,1);braamhit(t+1.33,key,.5);roar(t+1.4,1.5,30);announcer('end',t+2.1,1.1,1)
        for j in range(9):
            q=t+2.4+j*.5+rng.uniform(-.1,.1);add('fx',flt(noise(1.2),[200,1500],'band')*np.exp(-tt(1.2)/.12)*1.6,q,.22,rng.uniform(-.8,.8),.6);add('fx',flt(noise(1.4),[4000,12000],'band')*(rng.random(int(1.4*SR))>.985)*np.exp(-tt(1.4)/.5)*4,q+.15,.12,rng.uniform(-.8,.8),.3)
        f=t+6;braamhit(f,key,.5);slam(f,1);[add('mus',brass(m+key,1.4),f,.2,p,.5) for m,p in[(55,-.4),(62,0),(67,.4),(71,-.2),(74,.2)]];[add('mus',choir(m+key,1.4),f,.18,p,.6) for m,p in[(67,-.5),(74,.5),(79,0)]];spark(f,.13,12,86);shout('yeah',f+.2,16,.3,.13);continue
    # ---- fighters ----
    n0,ln,sa=t+s['n'],t+s['ln'],t+s['sa'];pan=(-.25,.25)[s['flip']]
    soft=i in('greta',)
    if soft:
        for k in range(int(np.ceil(d))):
            if t+k+1<=t+d+.4:[add('mus',celesta(m+key+12),t+k+j*b,.17,(-.3,.3,0)[j],.7) for j,m in enumerate([(60,64,67),(62,65,69),(60,64,67),(59,62,67)][k%4])]
        add('fx',flt(noise(1.4),[300,900],'band')*np.sin(np.pi*tt(1.4)/1.4),t,.15);shout('aww',t+1.25,22,.25,.15);spark(t+1.0,.07,8)
    else:
        fall(t+.02,.42);slam(t+.45,1.05);pyro(t+.45,.8);roar(t+.5,.75,10);add('mus',crash(),t+.45,.22,0,.3)
        cut=ln-.1 if i=='dad' else sa-.12 if i in('nick','mom','lindsay','taylor') else 1e9;x=t;k=0
        while x<t+d-.05:
            if x<cut-.2:bar(x,k+(bi*4)%16,2 if k%4!=3 else 1,key)
            x+=1;k+=1
        bi+=1
    announcer('n_'+i,n0,1.05,1)
    if s['has']:announcer('l_'+i,ln,.95)
    whoosh(ln-.18,.35,.35,.8,-.2)
    if i!='sophie':char(s['sk'],sa,1.0 if i!='hudson' else 1.05,pan)
    if i=='grant':[thud(sa+s['sd']*.72+j*.11,.4,pan,130) for j in range(4)];boing(ln+.1,.8,.22);boing(sa+.1,.7,.2)
    if i=='hudson':
        for j in range(12):add('fx',bell(91,.3),sa-.05+j*.075,.16,.5,.2)
        q=tt(1.1);add('fx',flt(noise(1.1),[900,4500],'band')*env(q,.05,.5),sa,.25,0,.4);shout('ohh',sa+.35,6,.2,.08);slam(sa,.5)
    if i=='nick':click(ln+.35,.5);q=tt(1.1);add('fx',flt(noise(1.1),[200,700],'band')*.6,ln+.4,.13);click(ln+1.5,.3,1500);shout('ohh',ln+1.6,24,.12,.17,.6)
    if i=='case':spark(ln,.12,12);shout('aww',ln+.5,20,.25,.16);boing(sa-.15,1.5,.25);shout('laugh',sa+s['sd']-.1,9,.2,.1)
    if i=='dad':
        [add('mus',celesta(m+12),ln+.05+j*.36,.2,0,.7) for j,m in enumerate([64,67,67,64,67,67,64,67,72,71,69,69,67])];snore(ln+.5,.55);snore(sa+s['sd']+.02,.6)
    if i=='kenzie':
        whoosh(ln-.05,.4);shout('laugh',sa+s['sd']-.1,5,.15,.07);f0=sa+s['sd']+.3
        for j in range(5):thud(f0+j*.3,.7,.3-j*.15,120-j*8);boing(f0+j*.3,1.5-j*.14,.2)
        for j in range(4):char('k%d'%(j+1),f0+.02+j*.3,.95,.3-j*.15)
        slam(f0+1.2,.6);shout('ohh',f0+1.25,18,.12,.15);spark(f0+1.35,.09,8);shout('laugh',f0+1.6,10,.2,.09)
    if 0:q=tt(.6);add('fx',np.sin(2*np.pi*120*q)*(rng.random(len(q))>.4)*.4*np.exp(-q/.3),sa-.05,.22);click(sa+s['sd']+.05,.4,3000);shout('laugh',sa+s['sd'],7,.2,.08)
    if i=='addy':[pop(sa+.25+j*.16,480+j*110,.25,(-.5,0,.5)[j]) for j in range(3)];shout('laugh',sa+.5,6,.2,.07)
    if i=='sophie':
        for j in range(16):tq=ln+j*.115;x=rec('s_sophie');q=1/rng.uniform(.92,1.12);x=np.interp(np.arange(0,len(x)-1,1/q),np.arange(len(x)),x);add('char',x/np.abs(x).max()*.8,tq,.75 if j<3 else .5,rng.uniform(-.8,.8),.2);pop(tq,400+j*45,.16,rng.uniform(-.7,.7))
    if i=='lindsay':
        h0=sa+s['sd']+.1;bm=h0+1.55;whoosh(sa-.1,.3);q=tt(1.55);add('fx',np.tanh(2*np.sin(2*np.pi*np.cumsum(260*2**(2.2*q/1.55)*(1+.05*np.sin(2*np.pi*15*q)))/SR))*(q/1.55)**1.3,h0,.2,-.2,.15);add('fx',flt(noise(1.55),[3000,9000],'band')*(q/1.55)**2,h0,.3,0,.1);[add('mus',taiko(80+j*4),h0+j*.13,.12+.03*j,0,.2) for j in range(12)];char('lh',h0+.15,.8,-.2)
        slam(bm,1.3);pyro(bm,1);splash(bm,.25);char('lb',bm+.08,1.05,-.1);shout('ohh',bm+.3,24,.2,.15);[pop(bm+.1+j*.3,420+j*70,.22,rng.uniform(-.7,.7)) for j in range(9)];shout('laugh',bm+1.5,14,.4,.1)
    if i=='bryn':splash(ln+.25,.8);splash(sa+.35,1);whoosh(sa,.5,.7)
    if i=='taylor':
        spark(ln+1.6,.09,12,82);[pop(ln+1.5+j*.12,600+30*j,.13,rng.uniform(-.7,.7)) for j in range(9)];shout('aww',ln+2.0,10,.2,.07);h0=sa+s['sd']+.15;bm=h0+s['tad']+.3;[pop(h0-.35+j*.09,900+(j%2)*400,.2,.3) for j in range(4)]
        char('ta',h0+.05,1.1,-.2);thud(h0+.02,.4,-.2,200);whoosh(bm-.22,.9,.3,-.6,.5);slam(bm,1.2);q=tt(1.1);add('fx',sum(np.sin(2*np.pi*f*q)*np.exp(-q/d) for f,d in[(311,.3),(523,.22),(877,.16),(1390,.1),(2210,.06)])*.5,bm,.6,.15,.35);boing(bm+.12,1.3,.3);shout('ohh',bm+.08,26,.1,.17);char('oo',bm+.95,1.05,-.2);shout('laugh',bm+1.9,14,.3,.09);roar(bm+.35,.6,10);spark(bm+.3,.09,8);ding(bm+.4,2)
    if i=='cass':[spark(ln+.1+j*.3,.09,7,84+j*2) for j in range(3)];ding(ln+.5,1);spark(sa,.15,12,88);roar(sa+.2,.7,10)
    if i=='mom':[thud(ln+.5+j*.2,.4,(-.6,.6,0,-.3,.4,.1,.7,-.7)[j%8],85+8*(j%4)) for j in range(11)];shout('laugh',sa+s['sd']-.1,9,.2,.1)
    if i=='brummel':[boing(sa+.12+j*.42,(1,1.12,1.26,1.42,1.6)[j],.36) for j in range(5)];q=tt(1.2);add('fx',flt(noise(1.2),[2500,7000],'band')*np.sin(np.pi*q/1.2)*.5,ln,.1);shout('laugh',sa+1.7,9,.2,.1)
    if i=='kuiper':[thud(ln+.3+j*.085+rng.uniform(0,.04),.17,rng.uniform(-.8,.8),rng.uniform(150,320)) for j in range(26)];spark(ln+.2,.08,10);roar(sa+.3,.8,14)
    if i=='chad':click(ln+.9,.55);q=tt(1.2);add('fx',flt(noise(1.2),[200,700],'band')*.6,ln+.95,.13);[click(ln+2.2+j*.05,.4-.08*j,700) for j in range(4)];pop(ln+2.25,300,.4);roar(ln+2.3,1.3,26);spark(ln+2.3,.13,12,86);pyro(ln+2.35,.8)
# ---------- mixdown ----------
def ir(d,lo,hi,pre):
    n=int(d*SR);q=np.arange(n)/SR;x=np.stack([flt(rng.standard_normal(n),[lo,hi],'band')*np.exp(-q/(d/5)) for _ in(0,1)],1);x[:int(pre*SR)]=0;return x/np.sqrt((x**2).sum(0))
H=ir(3.2,180,5200,.022);wet=np.stack([fftconvolve(rev['hall'][:,c],H[:,c])[:N] for c in(0,1)],1)*.55
def follow(x,a=.012,r=.22):
    e=np.abs(x).max(1);step=64;e=e[:len(e)//step*step].reshape(-1,step).max(1);o=np.zeros_like(e);v=0;ca=np.exp(-step/SR/a);cr_=np.exp(-step/SR/r)
    for j,z in enumerate(e):c=ca if z>v else cr_;v=c*v+(1-c)*z;o[j]=v
    return np.interp(np.arange(len(x)),np.arange(len(o))*step,o)
ev=np.clip(follow(bus['vo']+bus['char'])*2.6,0,1)[:,None]
M=bus['mus']*(1-.62*ev)*.95+bus['fx']*(1-.42*ev)*.9+wet*(1-.3*ev)+bus['vo']*1.0+bus['char']*.95
M=np.tanh(M*.95)[:int(TOT*SR)];f=int(.6*SR);M[-f:]*=np.linspace(1,0,f)[:,None]
sf.write('mix_raw.wav',M,SR);sf.write('vo_only.wav',(bus['vo']+bus['char'])[:len(M)],SR)
import re,os
def lufs(f):return float(re.findall(r'I:\s+(-?[\d.]+) LUFS',os.popen(f'ffmpeg -hide_banner -nostats -i {f} -af ebur128 -f null - 2>&1').read())[-1])
G=-14.3-lufs('mix_raw.wav')
subprocess.run(f'ffmpeg -y -loglevel error -i mix_raw.wav -af "volume={G}dB,alimiter=limit=0.86:attack=3:release=60:level=0,aresample=44100" mix.wav',shell=True,check=True)
import os;print(os.popen("ffmpeg -hide_banner -nostats -i mix.wav -af ebur128=peak=true -f null - 2>&1 | tail -14 | grep -E 'I:|LRA:|Peak:'").read())
x=sf.read('mix.wav')[0];print('per shot dB',[(s['id'],round(20*np.log10(np.sqrt((x[int(s['t']*SR):int((s['t']+s['d'])*SR)]**2).mean())+1e-9),1)) for s in T['shots']])
