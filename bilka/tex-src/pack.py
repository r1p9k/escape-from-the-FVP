# Рендери → текстури гри: python pack.py forest 4 (far4.png, mid4.png, near4.png → forest-*.webp)
import sys,os
from PIL import Image
import numpy as np
S='./'; O='../tex/'; name=sys.argv[1]; suf=sys.argv[2] if len(sys.argv)>2 else '4'
for k,w in(('far',2048),('mid',3072),('near',4096)):
    im=Image.open(f'{S}{k}{suf}.png').convert('RGBA'); w=min(w,im.width); h=round(w*im.height/im.width); p=im.resize((w,h),Image.BOX) # Pillow сам враховує прозорість
    b=np.asarray(p).astype(np.float32); c,A=b[...,:3].copy(),b[...,3]; done=A>60
    for s in(4,16,64,256): # колір під прозорим = колір сусідів, щоб не було облямівок
        q=np.asarray(p.resize((max(1,w//s),max(1,h//s)),Image.BOX).resize((w,h),Image.BILINEAR)).astype(np.float32); z=~done&(q[...,3]>20); c[z]=q[z][:,:3]; done|=z
    Image.fromarray(np.dstack([c,A]).clip(0,255).astype('uint8')).save(f'{O}{name}-{k}.webp',quality=80,alpha_quality=85,method=6,exact=True); print(k,w,h,os.path.getsize(f'{O}{name}-{k}.webp')//1024,'КБ')
