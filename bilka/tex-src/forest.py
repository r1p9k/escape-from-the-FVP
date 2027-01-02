import bpy, math, random, sys, time
from mathutils import Vector, Matrix, noise
P='ph'; a=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
LAYER,RX,SPP,OUT=a[0],int(a[1]),int(a[2]),a[3]
WIN=len(a)>4 and a[4]=='winter'
L={'near':dict(W=80,H=25,z0=-12.5,d0=0,d1=9,fog=(.00,.20)),'mid':dict(W=110,H=40,z0=-17,d0=12,d1=34,fog=(.22,.62)),'far':dict(W=150,H=60,z0=-24,d0=40,d1=90,fog=(.55,1.0))}[LAYER]
W,H=L['W'],L['H']; bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; R=random.Random({'near':4,'mid':9,'far':13}[LAYER]); t0=time.time()
FOG={'near':(.050,.145,.150),'mid':(.055,.165,.165),'far':(.085,.25,.235)}[LAYER]
if WIN: FOG={'near':(.16,.25,.38),'mid':(.20,.30,.45),'far':(.34,.46,.64)}[LAYER]
tilt=math.radians(7)
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam; cam.data.type='ORTHO'; cam.data.ortho_scale=W; cam.data.clip_end=600; cam.rotation_euler=(math.pi/2-tilt,0,0); zc=L['z0']+H/2; cam.location=(0,-60*math.cos(tilt),zc+60*math.sin(tilt))
def nodes(m):
    m.use_nodes=True; n=m.node_tree; n.nodes.clear(); return n,n.nodes.new,n.links.new
def img(path,data=False):
    i=bpy.data.images.load(path,check_existing=True); i.colorspace_settings.name='Non-Color' if data else 'sRGB'; return i
def finish(n,N,K,sh,alpha=None): # туман за глибиною лише для променів камери
    o=N('ShaderNodeOutputMaterial'); cd=N('ShaderNodeCameraData'); mr=N('ShaderNodeMapRange'); mr.inputs['From Min'].default_value=60+L['d0']; mr.inputs['From Max'].default_value=60+L['d1']; mr.inputs['To Min'].default_value=L['fog'][0]; mr.inputs['To Max'].default_value=L['fog'][1]; K(cd.outputs['View Z Depth'],mr.inputs['Value'])
    lp=N('ShaderNodeLightPath'); mu=N('ShaderNodeMath'); mu.operation='MULTIPLY'; K(mr.outputs['Result'],mu.inputs[0]); K(lp.outputs['Is Camera Ray'],mu.inputs[1]); e=N('ShaderNodeEmission'); e.inputs['Color'].default_value=(*FOG,1); mx=N('ShaderNodeMixShader'); K(mu.outputs[0],mx.inputs[0]); K(sh,mx.inputs[1]); K(e.outputs[0],mx.inputs[2]); out=mx.outputs[0]
    if alpha: tr=N('ShaderNodeBsdfTransparent'); m2=N('ShaderNodeMixShader'); K(alpha,m2.inputs[0]); K(tr.outputs[0],m2.inputs[1]); K(out,m2.inputs[2]); out=m2.outputs[0]
    K(out,o.inputs['Surface'])
def pbr(name,diff,nor=None,al=None,leaf=0,tint=(1,1,1),sat=1,val=1,moss=0,scale=None,rough=.85,vary=.0):
    m=bpy.data.materials.new(name); n,N,K=nodes(m); tc=N('ShaderNodeTexCoord'); mp=N('ShaderNodeMapping'); K(tc.outputs['UV'],mp.inputs[0]); 
    if scale: mp.inputs['Scale'].default_value=scale
    t=N('ShaderNodeTexImage'); t.image=img(diff); K(mp.outputs[0],t.inputs[0]); hs=N('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value=sat; hs.inputs['Value'].default_value=val; K(t.outputs[0],hs.inputs['Color']); mc=N('ShaderNodeMix'); mc.data_type='RGBA'; mc.blend_type='MULTIPLY'; mc.inputs[0].default_value=1; K(hs.outputs[0],mc.inputs[6]); mc.inputs[7].default_value=(*tint,1); col=mc.outputs[2]
    if vary: oi=N('ShaderNodeObjectInfo'); h=N('ShaderNodeMapRange'); h.inputs['To Min'].default_value=.5-vary; h.inputs['To Max'].default_value=.5+vary*.25; K(oi.outputs['Random'],h.inputs[0]); K(h.outputs[0],hs.inputs['Hue'])
    b=N('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value=rough
    if nor: ni=N('ShaderNodeTexImage'); ni.image=img(nor,True); K(mp.outputs[0],ni.inputs[0]); nm=N('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value=1.3; K(ni.outputs[0],nm.inputs['Color']); K(nm.outputs[0],b.inputs['Normal'])
    if moss:
        g=N('ShaderNodeNewGeometry'); sx=N('ShaderNodeSeparateXYZ'); K(g.outputs['Normal'],sx.inputs[0]); nz=N('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=.9; nz.inputs['Detail'].default_value=8; K(g.outputs['Position'],nz.inputs['Vector']); px=N('ShaderNodeSeparateXYZ'); K(g.outputs['Position'],px.inputs[0])
        ad=N('ShaderNodeMath'); ad.operation='MULTIPLY_ADD'; K(sx.outputs[2],ad.inputs[0]); ad.inputs[1].default_value=.55; K(nz.outputs[0],ad.inputs[2]); hh=N('ShaderNodeMapRange'); hh.inputs['From Min'].default_value=-9; hh.inputs['From Max'].default_value=4; hh.inputs['To Min'].default_value=.22*moss; hh.inputs['To Max'].default_value=-.08; K(px.outputs[2],hh.inputs[0]); a2=N('ShaderNodeMath'); K(ad.outputs[0],a2.inputs[0]); K(hh.outputs[0],a2.inputs[1]); r=N('ShaderNodeMapRange'); r.inputs['From Min'].default_value=.56; r.inputs['From Max'].default_value=.72; K(a2.outputs[0],r.inputs[0])
        n2=N('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value=22; K(g.outputs['Position'],n2.inputs['Vector']); cr=N('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color=(.55,.64,.80,1) if WIN else (.010,.032,.005,1); cr.color_ramp.elements[1].color=(.80,.86,.95,1) if WIN else ((.035,.085,.008,1) if name=='ground' else (.13,.24,.025,1)); cr.color_ramp.elements[0].position=.3; cr.color_ramp.elements[1].position=.75; K(n2.outputs[0],cr.inputs[0]); mm=N('ShaderNodeMix'); mm.data_type='RGBA'; K(r.outputs[0],mm.inputs[0]); K(col,mm.inputs[6]); K(cr.outputs[0],mm.inputs[7]); col=mm.outputs[2]
    if leaf and WIN:
        g=N('ShaderNodeNewGeometry'); nz=N('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=.8; nz.inputs['Detail'].default_value=6; K(g.outputs['Position'],nz.inputs['Vector']); r_=N('ShaderNodeMapRange'); r_.inputs['From Min'].default_value=.36; r_.inputs['From Max'].default_value=.55; r_.inputs['To Min'].default_value=.45; r_.inputs['To Max'].default_value=.96; K(nz.outputs[0],r_.inputs[0]); mm=N('ShaderNodeMix'); mm.data_type='RGBA'; K(r_.outputs[0],mm.inputs[0]); K(col,mm.inputs[6]); mm.inputs[7].default_value=(.66,.76,.90,1); col=mm.outputs[2]
    K(col,b.inputs['Base Color']); sh=b.outputs[0]
    if leaf: tl=N('ShaderNodeBsdfTranslucent'); K(col,tl.inputs[0]); mx=N('ShaderNodeMixShader'); mx.inputs[0].default_value=leaf; K(sh,mx.inputs[1]); K(tl.outputs[0],mx.inputs[2]); sh=mx.outputs[0]
    al_s=None
    if al: ai=N('ShaderNodeTexImage'); ai.image=img(al,True); K(mp.outputs[0],ai.inputs[0]); al_s=ai.outputs[0]
    finish(n,N,K,sh,al_s); return m
def flat(name,col,emit=0,sss=0,rough=.5):
    m=bpy.data.materials.new(name); n,N,K=nodes(m); b=N('ShaderNodeBsdfPrincipled'); b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; b.inputs['Emission Color'].default_value=(*col,1); b.inputs['Emission Strength'].default_value=emit; b.inputs['Subsurface Weight'].default_value=sss; finish(n,N,K,b.outputs[0]); return m
cache={}
def asset(name,parts=None,**leafkw): # імпорт один раз, далі копії спільної сітки
    if name in cache: return cache[name]
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{P}/gl/{name}/{name}.gltf'); new=[o for o in bpy.data.objects if o not in before]; out=[]
    import os
    for o in new:
        if o.type!='MESH': continue
        for i,s in enumerate(o.material_slots):
            m=s.material
            if not m or m.get('ok'): continue
            d=f'{P}/gl/{name}/textures/'; im=[x.image for x in m.node_tree.nodes if x.type=='TEX_IMAGE' and x.image]; df=next((x for x in im if 'diff' in x.filepath),None); nr=next((x for x in im if 'nor' in x.filepath),None)
            if not df: continue
            isleaf=('leaves' in m.name) or ('twig' in m.name) or os.path.exists(f'{P}/gl/{name}/Alpha.png'); al=next((f'{P}/gl/{name}/{f}.png' for f in(['Alpha'] if os.path.exists(f'{P}/gl/{name}/Alpha.png') else ['leaves_alpha','twig_alpha']) if os.path.exists(f'{P}/gl/{name}/{f}.png')),None) if isleaf else None
            q=pbr(m.name+'_r',bpy.path.abspath(df.filepath),bpy.path.abspath(nr.filepath) if nr else None,al,.5 if isleaf else 0,**(leafkw if isleaf else dict(val=.8))); q['ok']=1; s.material=q
        M=o.matrix_world.copy(); o.data.transform(M); c=sum((Vector(v) for v in o.bound_box),Vector())/8
        nv=len(o.data.vertices); xs=[o.data.vertices[i].co.x for i in range(0,nv,97)] or [0]; ys=[o.data.vertices[i].co.y for i in range(0,nv,97)] or [0]
        if len(new)>2: o.data.transform(Matrix.Translation((-(min(xs)+max(xs))/2,-(min(ys)+max(ys))/2,0)))
        out.append((o.name,o.data)); 
    for o in new: bpy.data.objects.remove(o)
    cache[name]=[d for n,d in out if not parts or any(p in n for p in parts)]; return cache[name]
def put(me,x,d,z,s=1,rz=None,rx=0,ry=0):
    rz=R.uniform(0,6.28) if rz is None else rz; s=s if hasattr(s,'__len__') else (s,s,s)
    for k in(-1,0,1):
        X=x+k*W
        if abs(X)>W*.5+16: continue
        o=bpy.data.objects.new('i',me); o.location=(X,d,z); o.rotation_euler=(rx,ry,rz); o.scale=s; sc.collection.objects.link(o)
def per(x,d,f): # періодичний шум
    u=x/W*2*math.pi; r=W/(2*math.pi)*f; return noise.noise(Vector((math.cos(u)*r,math.sin(u)*r,d*f+7)))
base={'near':-7.2,'mid':-7.5,'far':-9}[LAYER]
def gz(x,d): q=d-L['d0']; return base+.12*q-.9*max(0,-3-q)**1.25+1.3*per(x,d,.09)+.35*per(x,d,.35)+(.05*per(x,d,1.2))
def grid():
    nx,nd=(520,90); d0=L['d0']-13; d1=L['d1']+4; v=[];f=[];uv=[]
    for j in range(nd+1):
        for i in range(nx+1): x=-W*.5-8+(W+16)*i/nx; d=d0+(d1-d0)*j/nd; v.append((x,d,gz(x,d))); uv.append((x/W*round(W/3.2),d/3.2))
    for j in range(nd):
        for i in range(nx): o=j*(nx+1)+i; f.append((o,o+1,o+nx+2,o+nx+1))
    me=bpy.data.meshes.new('g'); me.from_pydata(v,[],f); ul=me.uv_layers.new(); 
    for l in me.loops: ul.data[l.index].uv=uv[l.vertex_index]
    for p in me.polygons: p.use_smooth=True
    me.materials.append(pbr('ground',f'{P}/tex/leaves_forest_ground_diff.jpg',f'{P}/tex/leaves_forest_ground_nor_gl.jpg',moss=3.2,val=.7)); sc.collection.objects.link(bpy.data.objects.new('g',me))
barkm=[pbr('bk%d'%i,f'{P}/tex/{t}_diff.jpg',f'{P}/tex/{t}_nor_gl.jpg',moss=1.15,val=.8) for i,t in enumerate(['bark_brown_02','jolcham_oak_bark_01'])]
TIPS={}
def trunk(r,h,seed,mat): # могутній стовбур із корінням-контрфорсами й гілками
    Q=random.Random(seed); v=[];f=[];uv=[];tips=[]; seg=56; n=90; k=Q.choice([5,6,7]); ph=[Q.uniform(0,6.28) for _ in range(6)]; bx,by=Q.uniform(-.13,.13),Q.uniform(-.03,.03); reps=max(1,round(2*math.pi*r/2.0))
    for j in range(n+1):
        t=(j/n)**1.7; z=-1.6+t*(h+1.6); fl=math.exp(-max(0,z+.6)*.75/max(r,.5)**.6); tp=1-.42*max(0,z)/h
        for i in range(seg+1):
            an=i/seg*2*math.pi; rt=max(0,math.cos(an*k/1+ph[0]+.5*math.sin(an*2+ph[1])))**1.6; rr=r*tp*(1+fl*(.45+2.7*rt)+.07*math.sin(an*3+z*.25+ph[2])+.07*math.sin(an*7-z*.4+ph[3])+.10*noise.noise(Vector((math.cos(an)*1.3,math.sin(an)*1.3,z*.35+seed)))); v.append((math.cos(an)*rr+bx*z+.9*r*math.sin(z*.16+ph[4]),math.sin(an)*rr+by*z,z)); uv.append((i/seg*reps,z/2.0))
    for j in range(n):
        for i in range(seg): o=j*(seg+1)+i; f.append((o,o+1,o+seg+2,o+seg+1))
    for b in range(Q.randint(5,8)): # гілки
        z=Q.uniform(h*.28,h*.95); an=Q.choice([0,math.pi])+Q.uniform(-.7,.7); p=Vector((bx*z+.9*r*math.sin(z*.16+ph[4]),by*z,z)); d=Vector((math.cos(an),math.sin(an)*.6,Q.uniform(.1,.6))).normalized(); rr=r*Q.uniform(.2,.42); LL=Q.uniform(4,8)*max(.8,r); m=16; o0=len(v); s2=14
        for j in range(m+1):
            t=j/m; A=d.cross(Vector((0,0,1))).normalized(); B=d.cross(A).normalized(); q=rr*(1-t)**.8*(1+.9*math.exp(-t*9))+.015
            for i in range(s2+1): an2=i/s2*2*math.pi; w=p+A*math.cos(an2)*q+B*math.sin(an2)*q; v.append(w); uv.append((i/s2,t*LL/2))
            
            if j in(8,12,16): tips.append(tuple(p))
            d=(d+Vector((Q.uniform(-.16,.16),Q.uniform(-.14,.14),Q.uniform(-.10,.14)))).normalized(); p=p+d*LL/m
        for j in range(m):
            for i in range(s2): o=o0+j*(s2+1)+i; f.append((o,o+1,o+s2+2,o+s2+1))
    me=bpy.data.meshes.new('t'); me.from_pydata(v,[],f); ul=me.uv_layers.new()
    for l in me.loops: ul.data[l.index].uv=uv[l.vertex_index]
    for p in me.polygons: p.use_smooth=True
    me.materials.append(mat); TIPS[me.name]=tips; return me
def shroom(cap,emit):
    v=[];f=[];mi=[]; pr=[(.0,0),(.05,0),(.042,.16),(.045,.30),(.30,.27),(.33,.31),(.29,.42),(.17,.51),(0,.55)]; seg=24
    for (r,z) in pr:
        for i in range(seg): an=i/seg*2*math.pi; v.append((r*math.cos(an),r*math.sin(an),z))
    for j in range(len(pr)-1):
        for i in range(seg): f.append((j*seg+i,j*seg+(i+1)%seg,(j+1)*seg+(i+1)%seg,(j+1)*seg+i)); mi.append(0 if j<4 else 1)
    me=bpy.data.meshes.new('m'); me.from_pydata(v,[],f); me.materials.append(flat('leg',(.35,.75,.62) if emit else (.75,.62,.45),emit*.35)); me.materials.append(flat('cap',cap,emit))
    for p,k in zip(me.polygons,mi): p.material_index=k; p.use_smooth=True
    return me
grid()
lk=dict(sat=1.1,val=1.7,vary=.05,tint=(.72,1.0,.42))
TR=asset('island_tree_01',**lk); TJ=asset('jacaranda_tree',**dict(lk,val=1.5)) if LAYER!='near' else None
FE=asset('fern_02',sat=1.05,val=1.9,tint=(.75,1,.5)); GR=asset('grass_medium_01',parts=['large','mid'],val=1.2,tint=(.8,1,.5)); RK=asset('rock_moss_set_02')
glow=[shroom((.02,.62,.60),1.5),shroom((.10,.70,.25),1.2),shroom((.85,.24,.03),1.0)]; FR=asset('fir_tree_01',sat=.9,val=1.3) if WIN else None
red=shroom((.62,.03,.015),0)
T=[trunk(R.uniform(*{'near':(1.3,2.3),'mid':(1.1,2.5),'far':(1.3,3.2)}[LAYER]),{'near':30,'mid':44,'far':66}[LAYER],i+1,barkm[i%2]) for i in range(6)]
SP=[]
nt={'near':6,'mid':15,'far':26}[LAYER]
for i in range(nt):
    x=(i+R.uniform(.15,.85))/nt*W-W/2; d=R.uniform(L['d0']+1,L['d1']); rz=R.uniform(0,6.28); put(T[i%6],x,d,gz(x,d),rz=rz); SP.append((T[i%6].name,x,d,gz(x,d),rz))
    for _ in range(3): X=x+R.uniform(-2.5,2.5); D=d-R.uniform(1,3); k=R.choice(glow); s=R.uniform(.7,1.7); [put(k,X+R.uniform(-.7,.7),D+R.uniform(-.3,.3),gz(X,D)-.03,s*R.uniform(.5,1)) for _ in range(4)]
def leafonly(me):
    import bmesh
    m=me.copy(); keep=[i for i,x in enumerate(m.materials) if x and ('leaves' in x.name or 'twig' in x.name)]; b=bmesh.new(); b.from_mesh(m); bmesh.ops.delete(b,geom=[f for f in b.faces if f.material_index not in keep],context='FACES'); b.to_mesh(m); b.free(); return m
CR=[leafonly(m) for m in TR]; print('crown polys',[len(m.polygons) for m in CR],flush=True)
if WIN: # гриби ховаються під сніг, натомість ялини
    me0=bpy.data.meshes.new('none'); glow=[me0]; red=me0
def crown(n,zr,sr,pool):
    for i in range(n):
        x=(i+R.random())/n*W-W/2; d=R.uniform(L['d0'],L['d1']); s=R.uniform(*sr)
        for me in pool: put(me,x,d,R.uniform(*zr),s,rz=R.uniform(0,6.28))
if LAYER=='near': crown(20,(5.5,9.5),(1.5,2.5),CR)
if LAYER=='mid': crown(34,(7,17),(2.2,3.6),CR)
if LAYER=='far': crown(44,(10,30),(3.4,5.6),CR)
for n,x,d,z,rz in SP: # листя на кінцях гілок
    for q in TIPS[n]:
        if z+q[2]>L['z0']+H+4: continue
        X=x+q[0]*math.cos(rz)-q[1]*math.sin(rz); Y=d+q[0]*math.sin(rz)+q[1]*math.cos(rz); s=R.uniform(.45,.8)*(1 if LAYER=='near' else 1.3 if LAYER=='mid' else 1.8); put(CR[0],X,Y,z+q[2]-2.3*s,s)
if WIN:
    for i in range({'near':9,'mid':22,'far':34}[LAYER]): x=(i+R.random())/{'near':9,'mid':22,'far':34}[LAYER]*W-W/2; d=R.uniform(L['d0']+2,L['d1']); put(R.choice(FR),x,d,gz(x,d)-.3,R.uniform(.5,1.0)*{'near':.8,'mid':1.3,'far':1.9}[LAYER])
nb={'near':15,'mid':22,'far':0}[LAYER]
for i in range(nb): # підлісок: молоді дерева-кущі
    x=(i+R.random())/nb*W-W/2; d=R.uniform(L['d0'],L['d1']); s=R.uniform(.45,.95)*(1 if LAYER=='near' else 1.4)
    for me in TR: put(me,x,d,gz(x,d)-1.15*s,s)
if LAYER!='far':
    for i in range(260 if WIN else 950 if LAYER=='near' else 900): x=R.uniform(-W/2,W/2); d=R.uniform(L['d0']-9,L['d1']-(0 if LAYER=='near' else 8)); put(R.choice(FE),x,d,gz(x,d)-.05,R.uniform(1.8,4.2),rx=R.uniform(-.15,.15))
    for i in range(300 if WIN else 2200): x=R.uniform(-W/2,W/2); d=R.uniform(L['d0']-10,L['d0']+7); put(R.choice(GR),x,d,gz(x,d)-.02,R.uniform(2.6,5.5))
    for i in range(16): x=R.uniform(-W/2,W/2); d=R.uniform(L['d0']-3,L['d0']+6); put(R.choice(RK),x,d,gz(x,d)-.2,R.uniform(.5,1.4))
    for i in range(26): x=R.uniform(-W/2,W/2); d=R.uniform(L['d0']-4,L['d0']+4); [put(red if i%3 else R.choice(glow),x+R.uniform(-.8,.8),d+R.uniform(-.4,.4),gz(x,d)-.03,R.uniform(.7,1.6)) for _ in range(3)]
# світло: тепле сонце ззаду, холодне небо, м'який спереду
def sun(rot,col,e,ang):
    l=bpy.data.lights.new('s','SUN'); l.color=col; l.energy=e; l.angle=ang; o=bpy.data.objects.new('s',l); o.rotation_euler=rot; sc.collection.objects.link(o)
def aim(v): return Vector(v).to_track_quat('-Z','Y').to_euler()
sun(aim((-.55,-.75,-.62)),(1,.76,.52) if WIN else (1,.72,.36),9 if WIN else 15,.03); sun(aim((.55,.9,-.55)),(.50,.85,1),1.3,.5)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.22,.34,.55,1) if WIN else (.10,.26,.30,1); w.node_tree.nodes['Background'].inputs[1].default_value=.9
r=sc.render; r.engine='CYCLES'; c=sc.cycles; c.device='CPU'; c.samples=SPP; c.use_denoising=True; c.max_bounces=5; c.transparent_max_bounces=24; c.transmission_bounces=4; c.sample_clamp_indirect=4; c.use_adaptive_sampling=True; c.adaptive_threshold=.03
r.film_transparent=True; r.resolution_x=RX; r.resolution_y=round(RX*H/W); r.resolution_percentage=100; r.image_settings.file_format='PNG'; r.image_settings.color_mode='RGBA'; r.image_settings.color_depth='16'; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; r.filepath=OUT; r.threads_mode='AUTO'
print('built',round(time.time()-t0),'s objs',len(sc.objects),flush=True); bpy.ops.render.render(write_still=True); print('done',round(time.time()-t0),'s',flush=True)
