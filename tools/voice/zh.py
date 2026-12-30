from tts import *;from cast import *;from names import W,K
z=ko();A=asr();xs=[]
for i,(k,w) in enumerate(zip(K,W['zh'])):
    x,sr=gen(z,w.strip('！'),45,None,1.12);big=i>33;y=finish(shape(x,sr,1.12,1,1,[(0,0),(1,0)],1.2 if big else 1),sr);sf.write(f'out/zh-{k}.wav',y,sr);xs+=[y,np.zeros(int(sr*.35))]
    if len(xs)==18 or i==37:print(w,round(sum(map(len,xs))/sr,1),A(np.concatenate(xs),sr,'zh'),flush=True);xs=[]
x,sr=sf.read('out/laugh.wav')
f,tt=pw.harvest(x,sr);sp=pw.cheaptrick(x,f,tt,sr);ap=pw.d4c(x,f,tt,sr);up=pw.synthesize(f*1.18,sp,ap,sr);dn=pw.synthesize(f*.94,sp,ap,sr);sf.write('out/laugh.wav',np.concatenate([x,up*.95,dn*.8]),sr)
