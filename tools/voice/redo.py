import re,difflib,shutil;from tts import *;from cast import *;from names import W,K
t=st();A=asr();n=lambda s:re.sub(r'(.)\1+',r'\1',re.sub(r'<\w+>|[^a-z ]','',s.lower())).strip();rt=lambda a,b:difflib.SequenceMatcher(None,n(a).replace(' ',''),n(b).replace(' ','')).ratio()
V={'lama':[('Lama nih!',3,.75),('Lamaa nih!',3,.85)],'gg':[('Lanjut lagi! Lanjut!',9,1.05)],'laugh':[('Ha ha ha ha ha!',4,1.15),('Hahaha!',1,1.0),('Wahahaha!',6,1.0)],'mad':[('Ih, sebel banget!',2,1.0),('Kesel banget!',2,1.0)],'love':[('Aduh, sayang!',0,.95),('Sayang kamu!',0,.95)],'jijik':[('Ih, jijik banget!',3,1.0),('Idih! Jijik!',3,1.0)],'bau':[('Aduh, bau banget!',1,1.0),('Ih! Bau banget!',1,1.0)],'cie':[('Cie, cie, cie!',0,.95),('Ciee, romantis!',0,.95)],'shock':[('Hah? Apa?',1,1.0),('Hah? Serius?',1,1.0)],'woi':[('Woi! Woi!',8,1.0)],'intip':[('Eh! Jangan ngintip!',3,1.05)],'yah':[('Yah, kok gitu?',2,.8)]}
for k,vs in V.items():
    _,_,_,w,sh,th,mel,h=L[k];best=None
    for text,sid,sp in vs:
        for _ in range(3):
            x,sr=gen(t,text,sid,'id',sp,10);_,_,v=f0(x,sr)
            if len(v)<15:continue
            sd=np.std(12*np.log2(v/np.median(v)));y=finish(shape(x,sr,min(w,1.35),sh*.7,1+(th-1)*.6,mel,h+.3 if h>1 else 1),sr);heard=A(y,sr,'id');q=rt(text,heard)+min(sd,7)/25
            if best is None or q>best[0]:best=(q,text,heard,y,rt(text,heard))
    sf.write(f'out/{k}.wav',best[3],44100);print(f'{k:7} {best[4]:.2f} {len(best[3])/44100:.2f}s | {best[1]} | {best[2]}',flush=True)
for l in ['en','id','zh']:
    for g in range(0,38,7):
        ks=K[g:g+7];xs=[]
        for k in ks:
            x,sr=sf.read(f'out/{l}-{k}.wav');xs+=[x,np.zeros(int(sr*.45))]
        print(l,' '.join(W[l][g:g+7]),'\n   ->',A(np.concatenate(xs),sr,l),flush=True)
