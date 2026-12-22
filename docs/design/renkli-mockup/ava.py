import sys,os
from lib import *
AV='assets/avatars/'
import json,struct,numpy as np
from mathutils import Quaternion
def rd(p):
    b=open(R+AV+p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; return json.loads(b[20:20+n]),b[28+n:]
CJ,CB=rd('clips.glb')
def acc(i):
    a=CJ['accessors'][i]; v=CJ['bufferViews'][a['bufferView']]; T={5126:np.float32,5122:np.int16,5120:np.int8}[a['componentType']]; k={'SCALAR':1,'VEC3':3,'VEC4':4}[a['type']]
    x=np.frombuffer(CB,T,a['count']*k,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,k).astype(float)
    return x/{5126:1,5122:32767,5120:127}[a['componentType']] if a.get('normalized') else x
def sample(clip,t):
    an=[a for a in CJ['animations'] if a['name']==clip][0]; o={}
    for c in an['channels']:
        if c['target']['path']!='rotation': continue
        s=an['samplers'][c['sampler']]; ti=acc(s['input'])[:,0]; q=acc(s['output']); i=int(np.clip(np.searchsorted(ti,t),1,len(ti)-1)); u=float(np.clip((t-ti[i-1])/max(ti[i]-ti[i-1],1e-6),0,1))
        A_,B_=[Quaternion((x[3],x[0],x[1],x[2])) for x in(q[i-1],q[i])]; o[CJ['nodes'][c['target']['node']]['name']]=A_.slerp(B_,u)
    return o
RESTS={}
for sx in('male','female'):
    J,_=rd(sx+'.glb'); RESTS[sx]={n['name']:Quaternion((lambda r:(r[3],r[0],r[1],r[2]))(n.get('rotation',[0,0,0,1]))) for n in J['nodes']}
def tex(base,normal=None,rough=.6,two=True):
    m=bpy.data.materials.new(base); m.use_nodes=True; n=m.node_tree.nodes; L=m.node_tree.links; b=n['Principled BSDF']
    t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(R+AV+base); L.new(t.outputs[0],b.inputs['Base Color']); b.inputs['Roughness'].default_value=rough; b.inputs['Coat Weight'].default_value=.12
    if t.image.channels==4 and base.endswith('png'): L.new(t.outputs[1],b.inputs['Alpha'])
    if normal and os.path.exists(R+AV+normal):
        u=n.new('ShaderNodeTexImage'); u.image=bpy.data.images.load(R+AV+normal); u.image.colorspace_settings.name='Non-Color'; q=n.new('ShaderNodeNormalMap'); L.new(u.outputs[0],q.inputs['Color']); L.new(q.outputs[0],b.inputs['Normal'])
    return m
def person(sex,wear,clip,sec,loc=(0,0,0),yaw=0):
    objs=[]
    def imp(p):
        b0=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=R+p,bone_heuristic='BLENDER'); o=[x for x in bpy.data.objects if x not in b0]; [x.animation_data_clear() for x in o]; o=[x for x in o if x.name!='Icosphere' or 1]; objs.extend(o); return [x for x in o if x.type=='MESH'],[x for x in o if x.type=='ARMATURE']
    ms,ar=imp(AV+sex+'.glb'); arms=list(ar); body=ms
    for x in ms: x.data.materials.clear(); x.data.materials.append(tex(f'{sex}_base.jpg',f'{sex}_normal.jpg',.5)); x.data.shade_smooth()
    cl=[]
    for w in wear:
        m2,a2=imp(AV+f'clothes/{w}.glb'); arms+=a2; cl+=m2
        f=[f'clothes/{w}_base.{e}' for e in('jpg','png','webp') if os.path.exists(R+AV+f'clothes/{w}_base.{e}')][0]
        for x in m2: x.data.materials.clear(); x.data.materials.append(tex(f,f'clothes/{w}_normal.jpg',.6)); x.data.shade_smooth()
    pose=clip if isinstance(clip,dict) else sample(clip,sec)
    for a in arms:
        rest=RESTS[sex]
        for b in a.pose.bones:
            n=b.name
            if n in pose and n in rest and not any(k in n for k in('Leg','Foot','Toe','Hips')):
                d=rest[n].inverted()@pose[n]; b.rotation_mode='QUATERNION'; b.rotation_quaternion=Quaternion((d.w,d.x,-d.z,d.y))
    bpy.context.view_layer.update()
    # kıyafetin altındaki ten içeri alınır
    dg=bpy.context.evaluated_depsgraph_get()
    if cl:
        from mathutils.bvhtree import BVHTree
        trees=[]
        for x in cl:
            e=x.evaluated_get(dg); me=e.to_mesh(); W=x.matrix_world; trees.append(BVHTree.FromPolygons([W@v.co for v in me.vertices],[tuple(p.vertices) for p in me.polygons])); e.to_mesh_clear()
        for x in body:
            e=x.evaluated_get(dg); me=e.to_mesh(); W=x.matrix_world; N=W.to_3x3(); hide=set()
            for v in me.vertices:
                p=W@v.co; n=(N@v.normal).normalized()
                for t in trees:
                    h=t.ray_cast(p-n*.012,n,.10)
                    if h[0] is not None: hide.add(v.index); break
            e.to_mesh_clear(); bm=bmesh.new(); bm.from_mesh(x.data); bm.verts.ensure_lookup_table()
            bmesh.ops.delete(bm,geom=[f for f in bm.faces if all(v.index in hide for v in f.verts)],context='FACES'); bm.to_mesh(x.data); bm.free()
    tops=[o for o in objs if o.name in bpy.data.objects and o.parent is None]; [setattr(o,'hide_render',True) for o in bpy.data.objects if o.name.startswith('Icosphere')]; return grp(tops,loc,(0,0,yaw))
A={}
C=dict(king=('male',['male_top_king','male_shoes_brown_boots','male_hair_king_crown']),queen=('female',['female_top_queen','female_shoes_red_bow_flats','female_hair_queen_crown']),
 wizard=('male',['male_top_wizard','male_shoes_brown_boots','male_hair_wizard_hat']),witch=('female',['female_top_witch','female_shoes_brown_boots','female_hair_witch_hat']),
 viking=('male',['male_top_viking_tunic','male_bottom_viking_trousers','male_shoes_viking_boots','male_hair_viking_helmet']),elf=('female',['female_top_elf','female_shoes_brown_boots','female_hair_elf_hair']),
 girl=('female',['female_top_lilac_hoodie','female_bottom_denim_shorts','female_shoes_white_sneakers','female_hair_lilac_bangs']),boy=('male',['male_top_green_cable_knit','male_bottom_belted_jeans','male_shoes_high_tops','male_hair_layered']),
 ninja=('male',['male_top_ninja']),goddess=('female',['female_top_goddess','female_shoes_gold_sandals','female_hair_goddess_bun']))
def P(name,*a,**kw): A[name]=((lambda:person(*a)),kw)
