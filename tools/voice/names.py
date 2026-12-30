import sys;from tts import *;from cast import shape,finish
T=[f'{n}{s}' for s in 'msp' for n in range(1,10)]+list('ESWNRGB')
num_id=['Satu','Dua','Tiga','Empat','Lima','Enam','Tujuh','Delapan','Sembilan'];num_en=['One','Two','Three','Four','Five','Six','Seven','Eight','Nine']
W={'id':[f'{num_id[int(t[0])-1]} {dict(m="wan",s="bambu",p="titik")[t[1]]}!' if t[1:] else dict(E='Angin timur!',S='Angin selatan!',W='Angin barat!',N='Angin utara!',R='Naga merah!',G='Naga hijau!',B='Naga putih!')[t] for t in T]+['Pong!','Chow!','Kong!','Mahjong! Menang!'],
'en':[f'{num_en[int(t[0])-1]} {dict(m="character",s="bamboo",p="dot" if t[0]=="1" else "dots")[t[1]]}!' if t[1:] else dict(E='East wind!',S='South wind!',W='West wind!',N='North wind!',R='Red dragon!',G='Green dragon!',B='White dragon!')[t] for t in T]+['Pong!','Chow!','Kong!','Mahjong!'],
'zh':['一二三四五六七八九'[int(t[0])-1]+dict(m='万',s='条',p='筒')[t[1]]+'！' if t[1:] else dict(E='东风！',S='南风！',W='西风！',N='北风！',R='红中！',G='发财！',B='白板！')[t] for t in T]+['碰！','吃！','杠！','胡了！']}
K=T+['pung','chow','kong','win']
if __name__=='__main__':
    a=st();z=ko()
    for l in sys.argv[1:] or W:
        for k,w in zip(K,W[l]):
            big=k in('pung','chow','kong','win');best=None
            for _ in range(2):
                x,sr=gen(z,w,int(ZH) if (ZH:=__import__('os').environ.get('ZH')) else 12,None,1.05) if l=='zh' else gen(a,w,4 if l=='id' else 3,l,1.0 if big else 1.12,10)
                _,_,v=f0(x,sr)
                if len(v)<8:continue
                sd=np.std(12*np.log2(v/np.median(v)))
                sc=-abs(sd-(4 if l!='zh' else 3))
                if best is None or sc>best[2]:best=(sd,x,sc)
            # Mandarin keeps its own melody, because the melody is part of the word
            y=shape(best[1],sr,1.12 if l=='zh' else 1.3,1.5 if big else 0 if l=='zh' else 1,1,[(0,0),(1,0)] if l=='zh' else [(0,0),(.4,2.5),(1,-1.5)] if not big else [(0,0),(.5,5),(1,-1)],1.3 if big else 1.0)
            y=finish(y,sr);sf.write(f'out/{l}-{k}.wav',y,sr);print(l,k,w,round(len(y)/sr,2),flush=True)
