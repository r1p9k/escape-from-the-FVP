# Білка: форма з м'яких об'ємів (SDF), затінення з Blender, напрям шерсті, ваги кісток → squirrel.bin
import bpy, numpy as np, json, sys, math
from skimage.measure import marching_cubes
OUT=sys.argv[1] # python squirrel.py ../tex/squirrel.bin (потрібні bpy і scikit-image)
A=lambda *p: np.array(p,float)
PEL,SPI,CHE,HEAD,EAR,FORE,HIND,TAIL,NT,SEG=0,1,2,3,4,6,12,18,9,.125
ear=lambda s:[A(.375,.665,s*.092),A(.345,.815,s*.135)]
fore=lambda s:[A(.15,.27,s*.095),A(.075,.138,s*.138),A(.17,.045,s*.11),A(.24,.024,s*.11)]
hind=lambda s:[A(-.27,.27,s*.11),A(-.13,.175,s*.16),A(-.33,.075,s*.15),A(-.13,.026,s*.15)]
def rot(z=0,x=0,y=0):
    cz,sz,cx,sx,cy,sy=math.cos(z),math.sin(z),math.cos(x),math.sin(x),math.cos(y),math.sin(y)
    return np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])@np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])@np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
class P:
    def __init__(s,b,k,kind,a,r,R=None): s.b,s.k,s.kind,s.a,s.r,s.R=b,k,kind,a,r,R
    def d(s,X):
        if s.kind=='ell':
            q=X-s.a; q=q@s.R if s.R is not None else q; r=s.r; k0=np.sqrt(((q/r)**2).sum(-1)); k1=np.sqrt(((q/(r*r))**2).sum(-1)); return np.where(k1<1e-6,-min(r),k0*(k0-1)/np.maximum(k1,1e-6))
        a,b=s.a; d=b-a; t=np.clip(((X-a)@d)/(d@d),0,1); return np.linalg.norm(X-a-t[...,None]*d,axis=-1)-(s.r[0]+(s.r[1]-s.r[0])*t)
ell=lambda b,c,r,k=.045,R=None:P(b,k,'ell',A(*c),A(*r),R); cap=lambda b,a,c,ra,rb,k=.04:P(b,k,'cap',(a,c),(ra,rb))
body=[ell(PEL,(-.27,.29,0),(.215,.19,.165)),ell(PEL,(-.20,.215,0),(.17,.11,.13)),ell(SPI,(-.08,.32,0),(.2,.155,.138)),ell(SPI,(-.06,.235,0),(.18,.10,.115)),ell(CHE,(.12,.315,0),(.165,.15,.128)),ell(CHE,(.19,.285,0),(.10,.12,.10)),
 cap(CHE,A(.16,.37,0),A(.25,.45,0),.118,.115),cap(HEAD,A(.29,.46,0),A(.37,.53,0),.112,.125),
 ell(HEAD,(.425,.600,0),(.196,.178,.186)),ell(HEAD,(.395,.665,0),(.13,.10,.125)),cap(HEAD,A(.50,.545,0),A(.632,.512,0),.098,.050,.06),ell(HEAD,(.585,.560,0),(.085,.035,.034),.05),ell(HEAD,(.575,.470,0),(.07,.032,.042),.03)]
cut=[]
for i,s in enumerate((-1,1)):
    body+=[ell(HEAD,(.468,.520,s*.108),(.104,.090,.084),.05),ell(HEAD,(.634,.494,s*.026),(.040,.033,.034),.02),ell(HEAD,(.505,.675,s*.088),(.065,.03,.05),.04)]
    cut.append(ell(HEAD,(.580,.604,s*.174),(.062,.060,.056),.035))
    c=A(.352,.785,s*.138); R=rot(z=.16)@np.eye(3); R=rot(x=s*.30,z=.12); body.append(ell(EAR+i,c,(.026,.100,.056),.03,R)); cut.append(ell(EAR+i,c+A(.030,.012,0),(.022,.074,.036),.012,R))
    f,h=fore(s),hind(s); a,b=FORE+i*3,HIND+i*3
    body+=[ell(CHE,(.135,.285,s*.085),(.085,.10,.058),.05),cap(a,f[0],f[1],.060,.040),cap(a+1,f[1],f[2],.037,.024,.025),cap(a+2,f[2],f[3],.026,.022,.02)]
    body+=[ell(b,(-.215,.215,s*.135),(.135,.125,.070),.05,rot(z=-.55)),cap(b,h[0],h[1],.115,.070),cap(b+1,h[1],h[2],.056,.030,.03),cap(b+2,h[2],h[3],.031,.026,.02)]
tr=[.05,.066,.085,.098,.105,.106,.100,.086,.06,.022]; tail=[cap(TAIL+i,A(-.42-SEG*i,.33,0),A(-.42-SEG*(i+1),.33,0),tr[i],tr[i+1]) for i in range(NT)]
def field(ps,cs,X):
    d=np.full(X.shape[:-1],9.)
    for q in ps: e=q.d(X); k=np.maximum(q.k-np.abs(d-e),0)/q.k; d=np.minimum(d,e)-k*k*q.k*.25
    for q in cs: e=-q.d(X); k=np.maximum(q.k-np.abs(d-e),0)/q.k; d=np.maximum(d,e)+k*k*q.k*.25
    return d
def mesh(ps,cs,lo,hi,h):
    ax=[np.arange(l,u+h,h) for l,u in zip(lo,hi)]; G=np.stack(np.meshgrid(*ax,indexing='ij'),-1); F=np.concatenate([field(ps,cs,G[i:i+16]) for i in range(0,len(G),16)]); v,f,_,_=marching_cubes(F,0,spacing=(h,)*3); v=v+np.array(lo); return v,f
def grad(ps,cs,v,e=.004): g=np.stack([field(ps,cs,v+np.eye(3)[i]*e)-field(ps,cs,v-np.eye(3)[i]*e) for i in range(3)],-1); return g/np.maximum(np.linalg.norm(g,axis=-1,keepdims=True),1e-9)
def relax(ps,cs,v,f,n=6): # рівніші трикутники, форма та сама
    E=np.unique(np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),1),axis=0)
    for _ in range(n):
        s=np.zeros_like(v); c=np.zeros(len(v)); np.add.at(s,E[:,0],v[E[:,1]]); np.add.at(s,E[:,1],v[E[:,0]]); np.add.at(c,E[:,0],1); np.add.at(c,E[:,1],1); m=s/c[:,None]; g=grad(ps,cs,v); dv=(m-v)*.6; v=v+dv-(dv*g).sum(-1,keepdims=True)*g; v=v-field(ps,cs,v)[:,None]*grad(ps,cs,v)
    return v
def weld(v,f,h): # зливаємо крихітні трикутники, що лишає marching cubes
    me=bpy.data.meshes.new('w'); me.from_pydata(v.tolist(),[],f.tolist()); import bmesh; b=bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b,verts=b.verts,dist=h*.42); bmesh.ops.triangulate(b,faces=b.faces); b.verts.index_update(); V=np.array([x.co[:] for x in b.verts]); F=np.array([[q.index for q in x.verts] for x in b.faces]); b.free(); return V,F
parts=[]
def part(ps,cs,lo,hi,h,kind): v,f=mesh(ps,cs,lo,hi,h); v,f=weld(v,f,h); v=relax(ps,cs,v,f); parts.append((v,f,grad(ps,cs,v),ps,kind)); print(kind,len(v),len(f),flush=True)
part(body,cut,(-.54,-.02,-.30),(.72,.95,.30),.0115,'body'); part(tail,[],(-1.62,.15,-.18),(-.34,.51,.18),.021,'tail')
# лапки з пальчиками, окремо й дрібніше
for i,s in enumerate((-1,1)):
    for bone,pts,n,sp,r,L,w in((FORE+i*3+2,fore(s),4,.0155,.0088,.036,.021),(HIND+i*3+2,hind(s),5,.0165,.0105,.046,.027)):
        a,b=pts[2],pts[3]; z0=b[2]; c=b+A(-.008,-.002,0); ps=[cap(bone,a+(b-a)*.45,b,w*1.0,w*.95,.01),ell(bone,c,(w*1.35,w*.72,w*1.35),.012)]
        for j in range(n):
            o=j-(n-1)/2; A0=c+A(.012-abs(o)*.004,-.004,o*sp); m=A0+A(L*.55,.010,o*sp*.35); e=A0+A(L-abs(o)*.004,-.008,o*sp*.55); ps+=[cap(bone,A0,m,r,r*.95,.006),cap(bone,m,e,r*.95,r*.80,.004)]
        lo=np.minimum(a,b)-.06; hi=np.maximum(a,b)+.085; part(ps,[],lo,hi,.0052,'paw')
V=np.concatenate([p[0] for p in parts]); N=np.concatenate([p[2] for p in parts]); off=np.cumsum([0]+[len(p[0]) for p in parts]); F=np.concatenate([p[1]+o for p,o in zip(parts,off)]); kind=np.concatenate([[{'body':0,'tail':1,'paw':2}[p[4]]]*len(p[0]) for p in parts])
a,b,c=V[F[:,0]],V[F[:,1]],V[F[:,2]]; fl=(np.cross(b-a,c-a)*(N[F].mean(1))).sum(-1)<0; F[fl]=F[fl][:,::-1]; deg=F[:,0]==F[:,1]; F=F[~deg]
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# ваги
bones=sorted({q.b for q in body+tail}); D=np.full((len(V),27),9.)
for q in body+tail: D[:,q.b]=np.minimum(D[:,q.b],np.maximum(q.d(V),0))
key=(D+.02)**-3.2; key[D>8]=0; tw=(D[:,:3]+.06)**-2.6; td=D[:,:3].min(1); W=np.zeros_like(D); W[:,3:]=key[:,3:]; W[:,:3]=tw/tw.sum(1,keepdims=True)*((td+.02)**-3.2*1.6)[:,None]
for b in range(FORE,TAIL):
    if b%3: W[:,b]*=sm(.008,.035,td)+1e-4
W[kind==1,:TAIL]=0; W[kind==1,PEL]=(key[:,PEL]*.5)[kind==1]; o=0
for p in parts:
    n=len(p[0])
    if p[4]=='paw': W[o:o+n]=0; W[o:o+n,p[3][0].b]=1
    o+=n
ix=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,ix,1); w/=w.sum(1,keepdims=True); B=ix[:,0]
# довжина шерсті, колір, напрям
LEN=np.zeros(27); LEN[:6]=[.056,.050,.056,.030,.022,.022]
for b in(FORE,HIND):
    for k in(0,3): LEN[b+k]=.046 if b==HIND else .030; LEN[b+k+1]=.011; LEN[b+k+2]=.003
LEN[TAIL:]=[.08,.13,.17,.195,.205,.205,.20,.19,.17]
L=(LEN[ix]*w).sum(1); x,y,z=V.T; az=abs(z); nx,ny,nz=N.T
hexc=lambda h:np.array([int(h[i:i+2],16)/255 for i in(1,3,5)])**2.2
rust,dark,cream,glow,paw,blush,inner,gold=[hexc(h) for h in('#d9581a','#8a2f0e','#fff3df','#f58a2c','#5c2310','#f79a72','#eaa58a','#ffb45c')]
C=np.tile(rust,(len(V),1)); mix=lambda C,c,t:C+(c-C)*np.clip(t,0,1)[:,None]
C=mix(C,dark,sm(.25,.95,ny)*.50); side=sm(.35,.95,abs(nz)); torso=(B<=CHE)|np.isin(B,[FORE,FORE+3,HIND,HIND+3]); C=mix(C,glow,side*.30*torso)
ins=np.where((B>=FORE)&(B<TAIL),sm(.1,.6,-nz*np.sign(z)),1); C=np.where(torso[:,None],mix(C,cream,np.maximum(sm(-.28,-.55,ny)*ins,np.where(B==CHE,sm(.30,.58,nx)*sm(.48,.42,y),0))),C); L=np.where((B==CHE)&(nx>.2),L*(1+.22*sm(.2,.7,nx)),L)
hd=B==HEAD; EYE=A(.533,.606,.119); ed=np.sqrt((x-EYE[0])**2+(y-EYE[1])**2+(az-EYE[2])**2)
H=C.copy(); H=mix(H,cream,np.maximum(sm(.540,.500,y+az*.10)*sm(.36,.44,x),sm(-.2,-.55,ny))); H=mix(H,dark,.45*sm(.055,.0,az)*sm(.60,.70,y)); H=mix(H,glow,.45*sm(.10,.04,np.sqrt((x-.50)**2+(y-.555)**2+(az-.17)**2))); H=mix(H,blush,.40*sm(.07,.02,np.sqrt((x-.505)**2+(y-.510)**2+(az-.178)**2))); H=mix(H,cream,sm(.094,.078,ed)*.92); C=np.where(hd[:,None],H,C)
Lh=np.maximum(.0065,L*(sm(.68,.50,x)*.82+.18)); Lh=np.minimum(Lh,.005+(.036-.005)*sm(.066,.125,ed)); Lh=Lh*(1+.55*sm(.13,.19,az)*sm(.60,.50,y)*sm(.58,.46,x)); L=np.where(hd,Lh,L)
er=(B==4)|(B==5); t=sm(.78,.885,y); fr=sm(.1,.6,nx); L=np.where(er,(.014+.115*t*t)*(1-fr*.6*(1-t)),L); E_=mix(mix(C,dark,.2+t*.65),inner,fr*(1-t)*.9); C=np.where(er[:,None],E_,C)
tl=kind==1; u=(B-TAIL)/NT; T_=mix(mix(np.tile(dark,(len(V),1)),rust*1.05,.30+.60*np.clip(u*1.8,0,1)),glow,.15+.35*u+.22*abs(nz)); T_=mix(T_,gold,sm(.72,1,u)*.45); C=np.where(tl[:,None],T_,C)
lb=(B>=FORE)&(B<TAIL); C=np.where((lb&(B%3==1))[:,None],mix(C,paw,.5*sm(.16,.05,y)),C); C=np.where((lb&(B%3==2))[:,None],mix(C,paw,np.full(len(V),.85)),C); pk=kind==2; C[pk]=paw*1.15; L[pk]=.0016
G=np.tile(A(-1,-.22,0),(len(V),1)); G[torso]+=np.stack([0*x,-.5*sm(.3,-.6,ny)-.25*side,0*x],-1)[torso]; ch=(B==CHE)&(nx>.2); G[ch]=A(-.15,-1,0)
hv=V-A(.70,.52,0); hv/=np.linalg.norm(hv,axis=-1,keepdims=True); G[hd]=(hv+np.stack([0*x-.3,-.5*sm(.56,.48,y),np.sign(z)*.25],-1))[hd]; G[er]=A(-.25,1,0); G[tl]=A(-1,0,0)
for i,s in enumerate((-1,1)):
    for j,b0 in((fore(s),FORE+i*3),(hind(s),HIND+i*3)):
        for q in(0,1): m=(B==b0+q)&(kind==0); d=j[q+1]-j[q]; G[m]=d/np.linalg.norm(d)+A(-.35,-.15,0)
E=np.unique(np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1),axis=0)
def blur(Q,n):
    for _ in range(n): s=Q.copy(); c=np.ones(len(Q)); np.add.at(s,E[:,0],Q[E[:,1]]); np.add.at(s,E[:,1],Q[E[:,0]]); np.add.at(c,E[:,0],1); np.add.at(c,E[:,1],1); Q=s/(c[:,None] if Q.ndim>1 else c)
    return Q
G=blur(G,8); G-=(G*N).sum(-1,keepdims=True)*N*.9; G/=np.maximum(np.linalg.norm(G,axis=-1,keepdims=True),1e-6); C=blur(C,1); L=blur(L,1)
# затінення складок рахує Blender: промені з кожної точки
from mathutils.bvhtree import BVHTree; from mathutils import Vector
bv=BVHTree.FromPolygons([tuple(p) for p in V],[tuple(int(q) for q in f) for f in F]); R=np.random.default_rng(3); ds=R.normal(size=(72,3)); ds/=np.linalg.norm(ds,axis=1,keepdims=True); AO=np.zeros(len(V))
for i in range(len(V)):
    p=V[i]+N[i]*.006; d=ds*np.sign(ds@N[i])[:,None]; cs_=d@N[i]; hit=np.array([bv.ray_cast(Vector(p),Vector(q),.30)[3] or 9 for q in d]); AO[i]=(cs_*np.clip(hit/.30,0,1)).sum()/cs_.sum()
AO=blur(AO,2); print('ao',AO.min(),AO.mean()); 
q16=lambda a,s:np.round(a*s).clip(-32767,32767).astype('<i2'); q8=lambda a:np.round(a*127).clip(-127,127).astype('i1'); wq=np.floor(w*255).astype(int); wq[:,0]+=255-wq.sum(1); pad=lambda a,v=0:np.concatenate([a,np.full((len(a),1),v,a.dtype)],1)
Cs=np.clip(C,0,1)**(1/2.2)
buf=[pad(q16(V,16000)),pad(q8(N)),pad(q8(G)),np.concatenate([np.round(Cs*255),np.round(AO*255).clip(0,255)[:,None]],1).astype('u1'),ix.astype('u1'),wq.astype('u1'),np.round(L*200000).clip(0,65535).astype('<u2')]
if len(V)%2: buf[-1]=np.append(buf[-1],np.array([0],'<u2'))
with open(OUT,'wb') as fo: fo.write(np.array([len(V),len(F)*3],'<u4').tobytes()); [fo.write(b.tobytes()) for b in buf]; fo.write(F.astype('<u2').tobytes())
import os; print('verts',len(V),'tris',len(F),os.path.getsize(OUT)//1024,'KB')
