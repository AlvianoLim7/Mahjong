import re,difflib;from tts import *;from cast import *;from names import W,K
t=st();A=asr();z=ko()
num=dict(zip('123456789',num_en:=['one','two','three','four','five','six','seven','eight','nine']))
def norm(s):
    s=re.sub(r'\d',lambda m:num.get(m[0],m[0])+' ',s.lower());return re.sub(r'[^a-z]','',s)
for k in ['4p','5p','8p','9p','6p','7p']:
    w=W['en'][K.index(k)].replace('!','.');best=None
    for i in range(5):
        x,sr=gen(t,w,3,'en',.98,12);_,_,v=f0(x,sr)
        if len(v)<8:continue
        y=finish(shape(x,sr,1.2,1,1,[(0,0),(.4,2),(1,-1)],1),sr);h=A(y,sr,'en');q=difflib.SequenceMatcher(None,norm(w),norm(h)).ratio()
        if best is None or q>best[0]:best=(q,h,y)
        if q==1:break
    sf.write(f'out/en-{k}.wav',best[2],44100);print(k,round(best[0],2),best[1],round(len(best[2])/44100,2),flush=True)
import itertools
for sid in (3,20,45):
    xs=[]
    for w in ['一万','五筒','红中','发财','碰','胡了']:
        x,sr=gen(z,w,sid,None,1.0);xs+=[finish(x,sr),np.zeros(int(sr*.4))]
    c=np.concatenate(xs);_,_,v=f0(c,sr);print('zh voice',sid,round(len(c)/sr,1),int(np.median(v)),A(c,sr,'zh'),flush=True)
