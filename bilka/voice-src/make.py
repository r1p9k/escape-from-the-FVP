# Озвучка: piper, голос uk_UA-tetiana-high (Apache 2.0). python make.py модель.onnx тека-mp3 [частина/частин]. Чотири спроби, лишається та, яку розпізнавання чує найточніше
import sys,os,json,subprocess,unicodedata,wave,io,numpy as np
from piper import PiperVoice, SynthesisConfig
H=os.path.dirname(os.path.abspath(__file__)); model,out=sys.argv[1:3]; part,parts=map(int,(sys.argv[3] if len(sys.argv)>3 else '0/1').split('/'))
S='\u0301'; plain=lambda t: unicodedata.normalize('NFC',t.replace(S,'')).upper()
NAMES=dict(zip('абвгґдеєжзиіїйклмнопрстуфхцчшщьюя','а;бе;ве;ге;ґе;де;е;є;же;зе;и;і;ї;йот;ка;ел;ем;ен;о;пе;ер;ес;те;у;еф;ха;це;че;ша;ща;м\'яки́й знак;ю;я'.split(';')))
js=json.loads(subprocess.check_output(['node','--input-type=module','-e',f"const m=await import('{H}/../js/program.js');console.log(JSON.stringify([...new Set(m.LEVELS.filter(l=>l.kind==='syllables').flatMap(l=>l.pool))]))"],stderr=subprocess.DEVNULL))
STR={'МОЄ':'моє́','ТВОЄ':'твоє́','МАЄ':'ма́є','ДАЄ':'дає́','МОЇ':'мої́','ТВОЇ':'твої́'}
items={k.upper():('letter',v) for k,v in NAMES.items()}
for s in js: items[s]=('syl',STR.get(s,s.lower()))
for w in open(H+'/words.txt').read().split(): items[plain(w)]=('word',w)
for l in open(H+'/sentences.txt').read().splitlines():
    if l.strip(): items[plain(l)]=('sent',l)
name=lambda t:'-'.join(format(ord(c),'x') for c in t)
VOW='aeiouɪɛɔʊɑyɐəʌ'
def phon(V,say): # наголос беремо з нашого списку, а не зі словника синтезатора
    o=[]
    for w in say.split():
        ph=[p for p in V.phonemize(w.replace(S,''))[0]]; n=w.find(S); tot=[c for c in w.replace(S,'') if c in 'аеєиіїоуюя']
        idx=[i for i,p in enumerate(ph) if p in VOW and not (i+1<len(ph) and ph[i+1]=='\u032f')]
        if n>0 and len(idx)==len(tot):
            k=sum(c in 'аеєиіїоуюя' for c in w[:n])-1; ph=[(p if p not in 'ˈˌ' else '') for p in ph]; ph[idx[k]]='ˈ'+ph[idx[k]]; ph=list(''.join(ph))
        elif n>0: print('наголос не виставлено:',w,''.join(ph))
        o+=ph+[' ']
    return o[:-1]+['.']
if __name__=='__main__':
    import re,difflib; from faster_whisper import WhisperModel
    os.makedirs(out,exist_ok=True); V=PiperVoice.load(model); W=WhisperModel('small',device='cpu',compute_type='int8',cpu_threads=1); sr=V.config.sample_rate; again=len(sys.argv)>4; old={}
    if again: # другий прохід «… again»: лише непевні записи, більше спроб; замінюємо, коли вийшло краще
        import glob
        for f in glob.glob(f'{out}/log?.txt'):
            for l in open(f): q=l.rstrip('\n').split('|'); old[q[1]]=float(q[3])
    todo=[(t,v) for t,v in items.items() if not again or old.get(t,0)<.95]; log=open(f'{out}/{"again" if again else "log"}{part}.txt','w')
    for t,(k,say) in todo[part::parts]:
        ids=V.phonemes_to_ids(phon(V,say)); best=None; heard=NAMES.get(t.lower(),t).replace(S,'').upper() if k=='letter' else t
        for j in range(12 if again else 4):
            cfg=SynthesisConfig(length_scale={'letter':1.3,'syl':1.3,'word':1.15,'sent':1.12}[k]*(1+.05*(j%2)+.06*(j//4)),noise_scale=[.3,.45,.6,.5][j%4],noise_w_scale=[.3,.5,.6,.2][j%4])
            a=V.phoneme_ids_to_audio(ids,cfg); a=np.asarray(a[0] if isinstance(a,tuple) else a,dtype=np.float32).ravel(); a=a/max(1e-4,np.abs(a).max())
            e=np.convolve(np.abs(a),np.ones(220)/220,'same'); i=np.where(e>.015)[0]; a=a[max(0,i[0]-500):i[-1]+1600]
            rms=np.sqrt(np.mean(a[np.abs(a)>.03]**2)); a=np.clip(a*.16/rms,-.97,.97); f=np.linspace(0,1,500); a[-500:]*=f[::-1]; a[:100]*=f[:500:5]
            b=np.interp(np.arange(0,len(a),sr/16000),np.arange(len(a)),a).astype(np.float32); g,_=W.transcribe(np.pad(b,8000),language='uk',beam_size=2); g=list(g)
            h=re.sub(r'[^А-ЯҐЄІЇ]','',''.join(x.text for x in g).upper()).replace('ШЧ','Щ'); r=difflib.SequenceMatcher(None,h,heard.replace(' ','').replace("'",'')).ratio()+(.05*np.exp(np.mean([x.avg_logprob for x in g])) if g else 0)
            if best is None or r>best[0]: best=(r,a,h)
            if r>=1: break
        r,a,h=best
        if again and r<=old.get(t,0): print(k,t,h,old[t],'як було',sep='|',file=log,flush=True); continue
        print(k,t,h,round(r,2),sep='|',file=log,flush=True)
        subprocess.run(['ffmpeg','-y','-loglevel','error','-f','f32le','-ar',str(sr),'-ac','1','-i','-','-codec:a','libmp3lame','-b:a','40k',f'{out}/{name(t)}.mp3'],input=a.astype('<f4').tobytes(),check=True)
