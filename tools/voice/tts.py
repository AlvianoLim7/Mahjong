import sherpa_onnx as s, numpy as np, soundfile as sf, pyworld as pw, glob
D=glob.glob('/home/claude/voice/sherpa-onnx-supertonic-3*')[0]+'/'
K='/home/claude/voice/kokoro-int8-multi-lang-v1_1/'
def st():
    m=s.OfflineTtsSupertonicModelConfig(D+'duration_predictor.int8.onnx',D+'text_encoder.int8.onnx',D+'vector_estimator.int8.onnx',D+'vocoder.int8.onnx',D+'tts.json',D+'unicode_indexer.bin',D+'voice.bin')
    return s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(supertonic=m,num_threads=2)))
def ko():
    m=s.OfflineTtsKokoroModelConfig(model=K+'model.int8.onnx',voices=K+'voices.bin',tokens=K+'tokens.txt',data_dir=K+'espeak-ng-data',dict_dir=K+'dict',lexicon=K+'lexicon-us-en.txt,'+K+'lexicon-zh.txt')
    return s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(kokoro=m,num_threads=2)))
def gen(t,text,sid,lang=None,speed=1.0,steps=12):
    g=s.GenerationConfig();g.sid=sid;g.speed=speed;g.num_steps=steps
    if lang:g.extra={'lang':lang}
    a=t.generate(text,g);x=np.array(a.samples,dtype=np.float64);return x,a.sample_rate
def f0(x,sr):
    f,t=pw.harvest(x,sr,f0_floor=60,f0_ceil=700);v=f[f>0];return f,t,v
def asr():
    W='/home/claude/voice/sherpa-onnx-whisper-turbo/turbo-'
    import functools
    @functools.lru_cache(None)
    def r(l):return s.OfflineRecognizer.from_whisper(encoder=W+'encoder.int8.onnx',decoder=W+'decoder.int8.onnx',tokens=W+'tokens.txt',language=l,num_threads=2)
    def go(x,sr,l):
        z=r(l).create_stream();z.accept_waveform(sr,np.concatenate([np.zeros(sr//3),x,np.zeros(sr//2)]).astype(np.float32));r(l).decode_stream(z);return z.result.text.strip()
    return go
