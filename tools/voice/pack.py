import glob,os,json,subprocess,time,numpy as np,soundfile as sf
from cast import L; from names import K
O='/home/claude/next/play/voice/';C={'made':format(int(time.time()),'x')}
for p,keys,pre in [('fun',list(L),''),('id',K,'id-'),('en',K,'en-'),('zh',K,'zh-')]:
    C[p]={};parts=[np.zeros(int(.15*44100))];n=len(parts[0])
    for k in keys:
        f=f'out/{pre}{k}.wav'
        if not os.path.exists(f):print('missing',f);continue
        x,sr=sf.read(f)
        if sr!=44100:
            import scipy.signal as g;x=g.resample_poly(x,44100,sr);x=x*min(1,.9/np.abs(x).max())
        C[p][k]=[round(n/44100-.012,3),round(len(x)/44100+.05,3)];parts+=[x,np.zeros(int(.12*44100))];n+=len(x)+int(.12*44100)
    sf.write('/tmp/p.wav',np.concatenate(parts),44100);subprocess.run(['ffmpeg','-y','-loglevel','error','-i','/tmp/p.wav','-ac','1','-b:a','64k',O+p+'.mp3'],check=True);print(p,len(C[p]),'clips',round(n/44100),'s',os.path.getsize(O+p+'.mp3')//1024,'KB')
open(O+'clips.js','w').write('// Where each clip sits in its file: [start, length] in seconds. Made by the packing script.\nexport const CLIPS = '+json.dumps(C)+';\n')
