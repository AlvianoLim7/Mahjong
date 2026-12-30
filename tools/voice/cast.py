import sys,json,os; from tts import *; import scipy.signal as sg
os.makedirs('out',exist_ok=True)
# key: text, voice, speed, widen, shift (st), throat (formant), melody [(place, st)...], hold (stretch of the last part), wanted words
def F(x):return x
L={
'lama':('Lama nih!',3,.72,1.35,2,1.06,[(0,0),(.35,3),(.6,-1),(.85,4),(1,-3)],1.35),
'mikir':('Mikirin tail, apa mantan? <laugh>',1,1.08,1.4,1,1.0,[(0,-1),(.3,1),(.5,-1),(.75,4),(1,0)],1.0),
'ubanan':('Aduh, nungguin kamu sampe ubanan!',6,.86,1.5,1,.88,[(0,4),(.2,-2),(.6,1),(1,-3)],1.25),
'skripsi':('Woi! Ini mahjong, bukan skripsi!',8,1.12,1.45,3,1.0,[(0,5),(.18,1),(.5,0),(.8,4),(1,-2)],1.1),
'sinyal':('Haloo? Haloo? Sinyalnya di gunung, ya?',2,1.05,1.4,2,1.05,[(0,0),(.15,5),(.3,5),(.6,0),(.9,2),(1,5)],1.1),
'bangun':('Hoam... bangunin aku, kalo udah jalan.',7,.88,1.4,0,.94,[(0,3),(.25,-3),(.7,0),(1,-4)],1.2),
'makasih':('Makasih tail-nya! Baik banget! <laugh>',3,1.05,1.35,2,1.05,[(0,0),(.4,2),(.75,3),(.9,5),(1,0)],1.35),
'tampung':('Buang terus, aku tampung!',4,1.05,1.45,2,1.02,[(0,0),(.35,5),(.55,0),(.8,3),(1,-2)],1.1),
'panas':('Santai... ini baru pemanasan!',5,.95,1.4,0,.9,[(0,2),(.3,-2),(.6,0),(.85,3),(1,-2)],1.1),
'senyum':('Eh, jangan senyum! Ketahuan!',1,1.08,1.45,2,1.04,[(0,0),(.2,5),(.5,0),(.8,4),(1,0)],1.15),
'intip':('Eh! Eh! Jangan ngintip!',3,1.15,1.4,3,1.1,[(0,3),(.2,4),(.5,0),(.85,5),(1,1)],1.3),
'les':('Mau les mahjong, sama aku?',5,1.0,1.45,1,.95,[(0,0),(.4,1),(.7,-1),(1,6)],1.25),
'yah':('Yah, kok gitu?',2,.78,1.45,2,1.06,[(0,5),(.35,-3),(.6,0),(.85,4),(1,-1)],1.35),
'ujian':('Ini tail, apa ujian hidup?',9,.98,1.5,1,.98,[(0,0),(.3,2),(.6,0),(.85,5),(1,-1)],1.25),
'apes':('Haduh, apes banget! Salah makan apa ya?',4,1.05,1.4,1,1.0,[(0,4),(.2,-2),(.5,2),(.8,0),(1,4)],1.1),
'dikit':('Dikit lagi! Sumpah!',0,1.12,1.45,3,1.08,[(0,0),(.35,5),(.55,1),(.85,6),(1,2)],1.25),
'pencet':('Eh, salah pencet! Serius!',1,1.18,1.45,3,1.08,[(0,4),(.4,1),(.8,6),(1,2)],1.3),
'pulang':('Aku mau pulang aja...',3,.88,1.3,0,1.04,[(0,1),(.4,1),(.75,3),(1,-5)],1.4),
'hoki':('Hoki banget! <laugh>',0,1.1,1.45,3,1.05,[(0,0),(.4,5),(.6,2),(1,2)],1.0),
'skill':('Bukan hoki! Ini skill!',8,1.08,1.45,2,.95,[(0,0),(.35,3),(.55,0),(.85,5),(1,-1)],1.35),
'suhu':('Ehem. Panggil aku... suhu.',6,.86,1.4,-2,.86,[(0,2),(.3,0),(.7,1),(1,-5)],1.4),
'bakso':('Yang kalah, traktir bakso!',7,1.12,1.5,3,1.0,[(0,0),(.35,3),(.55,0),(.85,6),(1,2)],1.3),
'mantap':('Mantap!',5,1.0,1.4,2,.92,[(0,-1),(.5,5),(1,-2)],1.35),
'gg':('Ji-ji! Lanjut!',9,1.1,1.4,3,1.02,[(0,0),(.3,2),(.7,6),(1,2)],1.3),
# faces and people who get hit
'laugh':('Hahaha! Hahahaha! <laugh>',4,1.1,1.3,2,1.05,[(0,0),(1,0)],1.0),
'cry':('Huhuhu... huaa!',3,.95,1.4,3,1.12,[(0,0),(.5,2),(.7,5),(1,-3)],1.2),
'yawn':('Hoaam, ngantuk.',6,.85,1.3,0,.93,[(0,-2),(.4,5),(1,-5)],1.2),
'shock':('Hah?! Apa?!',1,1.1,1.5,4,1.08,[(0,0),(.4,6),(.6,0),(1,7)],1.1),
'mad':('Ih! Sebel!',2,1.1,1.45,2,1.06,[(0,5),(.45,2),(.8,5),(1,-1)],1.2),
'think':('Hmm, gimana ya?',5,.85,1.5,0,.92,[(0,0),(.5,-2),(1,4)],1.2),
'cool':('Tenang.',8,.9,1.4,-1,.88,[(0,3),(1,-4)],1.3),
'love':('Aw! Sayang!',0,1.0,1.45,3,1.1,[(0,0),(.4,5),(.6,1),(.85,5),(1,0)],1.25),
'aduh':('Aduh!',7,1.1,1.5,3,1.0,[(0,2),(.5,6),(1,-4)],1.2),
'benjol':('Aduh, benjol nih!',9,1.12,1.5,2,1.0,[(0,6),(.4,0),(.8,4),(1,-2)],1.1),
'woi':('Woi!',8,1.05,1.5,2,.95,[(0,0),(.5,6),(1,-2)],1.2),
'jijik':('Ih, jijik!',3,1.12,1.45,3,1.1,[(0,6),(.4,3),(.75,6),(1,0)],1.2),
'bau':('Huek! Bau!',1,1.05,1.5,2,1.04,[(0,3),(.4,-3),(.7,5),(1,-2)],1.2),
'basah':('Yah, basah!',2,1.05,1.45,3,1.08,[(0,4),(.4,-1),(.75,5),(1,-1)],1.25),
'cie':('Cie cie!',0,1.0,1.4,4,1.1,[(0,-1),(.5,6),(1,3)],1.35),
'apasih':('Apa sih?',4,1.05,1.45,3,1.06,[(0,0),(.6,2),(1,7)],1.25),
'ampun':('Ampun! Ampun!',9,1.15,1.5,4,1.05,[(0,3),(.4,0),(.75,6),(1,-1)],1.2),
}
def shape(x,sr,widen,shift,throat,mel,hold):
    x=x/np.abs(x).max()*.9
    f,t=pw.harvest(x,sr,f0_floor=65,f0_ceil=650);f=pw.stonemask(x,f,t,sr);sp=pw.cheaptrick(x,f,t,sr);ap=pw.d4c(x,f,t,sr)
    v=f>0
    if v.sum()<5:return x
    e=np.where(np.sqrt(np.convolve(x**2,np.ones(int(sr*.02))/int(sr*.02),'same'))>.03)[0];a,b=e[0]/sr,e[-1]/sr
    pos=np.clip((t-a)/max(b-a,.05),0,1);m=np.median(f[v]);st=12*np.log2(np.maximum(f,1)/m)
    n=np.clip(st*widen,-15,17)+shift+np.interp(pos,*zip(*mel));g=np.where(v,m*2**(n/12),0);g=np.where(v,np.clip(g,65,720),0)
    if throat!=1:
        k=np.arange(sp.shape[1]);sp=np.array([np.interp(k/throat,k,r) for r in sp]).copy(order='C')
    if hold>1: # lengthen the last vowel: the loudest voiced stretch in the last 45 %
        en=sp.sum(1)**.5;z=np.where(v&(pos>.55),en,0)
        if z.max()>0:
            c=int((z*(1+np.clip((pos-.55)/.45,0,1))).argmax());lo=hi=c
            while lo>1 and v[lo-1] and z[lo-1]>z[c]*.5:lo-=1
            while hi<len(v)-1 and v[hi+1] and z[hi+1]>z[c]*.35:hi+=1
            seg=np.linspace(lo,hi,int((hi-lo+1)*(1+(hold-1)*2)));ix=np.r_[np.arange(lo),seg,np.arange(hi+1,len(v))]
            i0=np.round(ix).astype(int);wob=np.zeros(len(ix));wob[lo:lo+len(seg)]=np.sin(np.arange(len(seg))*.005*2*np.pi*5.5)*np.linspace(0,.55,len(seg))
            g=np.where(g[i0]>0,g[i0]*2**(wob/12),0);sp=sp[i0].copy(order='C');ap=ap[i0].copy(order='C')
    return pw.synthesize(g,sp,ap,sr,5.0)
def finish(x,sr,peak=.89,maxlen=None):
    b=sg.butter(2,90,'hp',fs=sr,output='sos');x=sg.sosfilt(b,x);x=x/np.abs(x).max()
    e=np.where(np.abs(x)>.025)[0];x=x[max(0,e[0]-int(.012*sr)):e[-1]+int(.05*sr)]
    r=np.sqrt(np.convolve(x**2,np.ones(int(sr*.05))/int(sr*.05),'same'));loud=np.sqrt((x[r>.05]**2).mean());x=np.tanh(x/loud*.24*1.25)/1.1
    k=int(.03*sr);x[-k:]*=np.linspace(1,0,k);return x*min(1,peak/np.abs(x).max())
if __name__=='__main__':
    t=st();only=sys.argv[1:]
    for k,(text,sid,speed,widen,shift,throat,mel,hold) in L.items():
        hold=hold+.3 if hold>1 else hold
        if only and k not in only:continue
        best=None
        for _ in range(5):
            x,sr=gen(t,text,sid,'id',speed,10);_,_,v=f0(x,sr)
            if len(v)<20:continue
            sd=np.std(12*np.log2(v/np.median(v)));
            score=sd if sd<=7.5 else 7.5-(sd-7.5)*2 # livelier is better, but wild jumps are glitches
            if best is None or score>best[2]:best=(sd,x,score)
        y=finish(shape(best[1],sr,widen,shift,throat,mel,hold),sr);sf.write(f'out/{k}.wav',y,sr);_,_,v=f0(y,sr);s_=12*np.log2(v/np.median(v))
        print(f'{k:8} {len(y)/sr:.2f}s  median {np.median(v):.0f}Hz  pitch travel before {best[0]:.1f} after {np.std(s_):.1f}',flush=True)
