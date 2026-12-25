import json,math
D=json.load(open('dur.json'));g=json.load(open('game.json'));P={p['id']:p for p in g['people']}
S=[];t=0
def sh(id,dur,**k):
    global t;S.append(dict(id=id,t=round(t,3),d=dur,**k));t+=dur
sh('open',8,caps=[[.6,'One living room.','c0'],[2.5,'17 people.','c1'],[4.3,'Two teams.','c2'],[5.7,'Zero chill.','c3']])
sh('drive',4);sh('arena',3)
def fighter(i,team,flip):
    n=.55;ln=n+D['n_'+i]+.12;has=('l_'+i) in D;sk={'sophie':'s_sophie2'}.get(i,'s_'+i);sa=(ln+D['l_'+i]+.1) if has else ln
    pre={'nick':.5,'chad':1.2,'dad':.35,'hudson':.0}.get(i,0);sa+=pre
    end=sa+D[sk]+{'nick':.55,'dad':1.0,'grant':.45,'chad':.7,'brummel':.55,'kuiper':.6,'sophie':.6,'greta':.6,'kenzie':2.55,'case':.6,'cass':.7,'lindsay':2.25+D['lb'],'taylor':2.05+D['ta']+D['oo']}.get(i,.4)
    sh(i,math.ceil(end*3-.15)/3,kind='fight',team=team,flip=flip,name=P[i]['name'],line=P[i]['line'],tad=D['ta'],say='Um... can I... ask AI?' if i=='taylor' else "Psst... don't tell anyone." if i=='lindsay' else P[i].get('gag',{}).get('say'),n=n,ln=round(ln,3),sa=round(sa,3),sk=sk,has=has,sd=D[sk])
B=['grant','hudson','nick','case','dad'];G=['kenzie','addy','sophie','lindsay','bryn','taylor','greta','cass','mom','brummel','kuiper']
sh('boys',4,kind='card')
for j,i in enumerate(B):fighter(i,0,j%2)
sh('girls',4,kind='card')
for j,i in enumerate(G):fighter(i,1,(j+1)%2)
sh('host',3,kind='card');fighter('chad',2,0)
sh('vs',4);sh('end',8)
json.dump(dict(total=round(t,3),shots=S,people=g['people']),open('timeline.json','w'))
if __name__=='__main__':
    print(round(t,2));print([(s['id'],round(s['t'],2),round(s['d'],2)) for s in S])
