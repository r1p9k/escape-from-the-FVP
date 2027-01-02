import sys,os
from PIL import Image
import numpy as np
S='./'; O='../tex/'; name=sys.argv[1]; suf=sys.argv[2] if len(sys.argv)>2 else '4'
for k,w in(('far',2048),('mid',3072),('near',4096)):
    im=Image.open(f'{S}{k}{suf}.png').convert('RGBA'); w=min(w,im.width); h=round(w*im.height/im.width)
    a=np.asarray(im).astype(np.float32)/255; al=a[...,3:]; p=Image.fromarray((np.concatenate([a[...,:3]*al,al],-1)*255+.5).astype('uint8')).resize((w,h),Image.LANCZOS)
    b=np.asarray(p).astype(np.float32)/255; A=b[...,3:]; c=np.where(A>.004,b[...,:3]/np.maximum(A,.004),0).clip(0,1); c8=(c*255+.5).astype('uint8')
    # колір під прозорим = колір сусідів, щоб не було темних облямівок
    m=Image.fromarray((np.concatenate([b[...,:3],A],-1)*255).astype('uint8')); fill=np.zeros_like(c); wsum=np.zeros_like(A)
    for s in(4,16,64,256):
        q=np.asarray(m.resize((max(1,w//s),max(1,h//s)),Image.BOX).resize((w,h),Image.BILINEAR)).astype(np.float32)/255; z=(wsum<.02)&(q[...,3:]>.02); fill=np.where(z,q[...,:3]/np.maximum(q[...,3:],.02),fill); wsum=np.where(z,1,wsum)
    c=np.where(A>.02,c,fill).clip(0,1); Image.fromarray((np.concatenate([c,A],-1)*255+.5).astype('uint8')).save(f'{O}{name}-{k}.webp',quality=80,alpha_quality=80,method=6,exact=True); print(k,w,h,os.path.getsize(f'{O}{name}-{k}.webp')//1024,'КБ')
