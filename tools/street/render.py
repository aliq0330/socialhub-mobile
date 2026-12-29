"""The houses of the street, step 2: every model of dump.mjs as a picture at eye level, in the light of the evening or of the day (docs/HOME-STREET.md).
<python with bpy> tools/street/render.py <work folder> <size> <samples> <evening|day> <name> ...
Day pictures are called <name>_day; of the models <name>_in (somebody is at home: open door, open curtains) only <name>_in is made."""
import json
import math
import sys

import bpy,numpy as np
from mathutils import Vector
S = sys.argv[1] + '/'
W = H = int(sys.argv[2]); SP = int(sys.argv[3]); DAY = sys.argv[4] == 'day'; names = sys.argv[5:]
def lin(h):
    c=[int(h[i:i+2],16)/255 for i in(1,3,5)]; return [x/12.92 if x<=.04045 else((x+.055)/1.055)**2.4 for x in c]+[1]
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
sc.render.engine='CYCLES'; sc.cycles.samples=SP; sc.cycles.use_denoising=True; sc.render.threads_mode='FIXED'; sc.render.threads=1; sc.render.film_transparent=True
sc.cycles.max_bounces=5; sc.render.resolution_x=W; sc.render.resolution_y=H; sc.view_settings.view_transform='Standard'; sc.render.image_settings.color_mode='RGBA'
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; b=w.node_tree.nodes['Background']; b.inputs[0].default_value=lin('#A9D2FF' if DAY else '#7D62E8'); b.inputs[1].default_value=.62 if DAY else .55
def sun(rot,e,c,ang):
    l=bpy.data.lights.new('s','SUN'); l.energy=e; l.color=lin(c)[:3]; l.angle=ang; o=bpy.data.objects.new('s',l); sc.collection.objects.link(o); o.rotation_euler=[math.radians(a) for a in rot]
if DAY: sun((50,0,34),3.0,'#FFF0D2',.05); sun((66,0,-120),.5,'#CFE4FF',.4)
else: sun((52,0,-38),2.3,'#CFC4FF',.25); sun((66,0,120),1.6,'#FF8FC0',.4)
c=bpy.data.cameras.new('c'); cam=bpy.data.objects.new('c',c); sc.collection.objects.link(cam); sc.camera=cam
D=26; zc=2.35; cam.location=(0,-D,2.9); cam.rotation_euler=(math.radians(90),0,0); c.sensor_fit='HORIZONTAL'
from bpy_extras.object_utils import world_to_camera_view
def frame(nm):
    # metres across the picture, measured at the edge of the garden; a tall building stands further away
    view = max(8.7, 1.72 * int(nm[6]) + 3.9) if nm.startswith('flats') else 8.7
    c.lens = c.sensor_width * (D - 4) / view
    c.shift_y = .5 - (2.9 + .62) / view  # the lower edge lies 0.62 m under the ground, where the garden wall ends
STUFF=['plain','grass','tile','plaster','brick','wood','glass','asphalt','pool','paving','leaf','sand','rock','snow','fall','hedge','room']
def mat(s, folds=False):
    m=bpy.data.materials.new(STUFF[s]); m.use_nodes=True; t=m.node_tree; N=t.nodes; P=N['Principled BSDF']; L=t.links.new
    a=N.new('ShaderNodeVertexColor'); a.layer_name='C'; g=N.new('ShaderNodeVertexColor'); g.layer_name='G'
    P.inputs['Roughness'].default_value={6:.12,8:.05}.get(s,.75); col=a.outputs['Color']
    def bump(h,st,d):
        q=N.new('ShaderNodeBump'); q.inputs['Strength'].default_value=st; q.inputs['Distance'].default_value=d; L(h,q.inputs['Height']); L(q.outputs['Normal'],P.inputs['Normal'])
    def tone(f,lo,hi):
        r=N.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value=lo; r.inputs['To Max'].default_value=hi; L(f,r.inputs['Value'])
        x=N.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs['Factor'].default_value=1; L(col,x.inputs[6]); L(r.outputs['Result'],x.inputs[7]); return x.outputs[2]
    tc=N.new('ShaderNodeTexCoord').outputs['Object']
    if s in(1,10,15,3,12,11):
        n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value={1:14,10:7,15:16,3:22,12:3,11:12}[s]; n.inputs['Detail'].default_value=5; L(tc,n.inputs['Vector']); f=n.outputs['Fac']
        k={1:(.55,1.5),10:(.4,1.6),15:(.35,1.7),3:(.92,1.08),12:(.6,1.4),11:(.8,1.2)}[s]; col=tone(f,*k); bump(f,{3:.12}.get(s,.8),.05)
    if s in(2,5,4,9):
        v=N.new('ShaderNodeTexWave'); v.bands_direction={2:'Z',5:'X',4:'Z',9:'X'}[s]; v.inputs['Scale'].default_value={2:2.6,5:2.4,4:2.2,9:1.2}[s]; v.wave_profile='SAW' if s==2 else 'SIN'; v.inputs['Distortion'].default_value=.25; L(tc,v.inputs['Vector']); f=v.outputs['Fac']; col=tone(f,.72,1.12); bump(f,.45,.05)
    if folds:  # drawn curtains
        v=N.new('ShaderNodeTexWave'); v.bands_direction='X'; v.inputs['Scale'].default_value=2.7; v.inputs['Distortion'].default_value=.4; L(tc,v.inputs['Vector']); col=tone(v.outputs['Fac'],.74,1.04); P.inputs['Roughness'].default_value=.4
    L(col,P.inputs['Base Color'])
    e=N.new('ShaderNodeMix'); e.data_type='RGBA'; e.blend_type='MULTIPLY'; e.inputs['Factor'].default_value=1; L(a.outputs['Color'],e.inputs[6]); L(g.outputs['Color'],e.inputs[7]); L(e.outputs[2],P.inputs['Emission Color']); P.inputs['Emission Strength'].default_value=(.25 if DAY else 1.25) if s==6 else (.8 if DAY else 2.6)
    return m
MM=[mat(i) for i in range(17)]+([mat(6), mat(6, True)] if DAY else [])  # 17: a clear window, 18: one with its curtains drawn
ob=None
for nm in names:
    if ob: bpy.data.objects.remove(ob,do_unlink=True)
    J=json.load(open(S+nm+'.json')); p=np.array(J['p']).reshape(-1,3); n=np.array(J['n']).reshape(-1,4); C=np.array(J['c']).reshape(-1,4)/255; I=np.array(J['i']).reshape(-1,3)
    C[:,:3]=C[:,:3]**2; gl=(n[:,3]==6)
    if DAY:
        home=nm.endswith('_in'); w_=(gl|(n[:,3]==16))&(C[:,3]<.95)
        C[w_,:3]=lin('#6FA6CC' if home else '#D9CFE6')[:3]; C[w_,3]=0; n[w_,3]=17 if home else 18
    else: C[gl&(C[:,3]<.3),:3]=lin('#2B2F6E')[:3]; C[gl&(C[:,3]>=.3),:3]=lin('#FFB547')[:3]
    me=bpy.data.meshes.new(nm); me.from_pydata(np.c_[p[:,0],-p[:,2],p[:,1]].tolist(),[],I.tolist())
    for q in MM: me.materials.append(q)
    me.polygons.foreach_set('material_index',np.clip(n[I[:,0],3],0,18).astype(np.int32))
    A=me.color_attributes.new('C','FLOAT_COLOR','POINT'); A.data.foreach_set('color',np.c_[C[:,:3],np.ones(len(C))].astype(np.float32).ravel())
    g=np.where(C[:,3]<.3,0,C[:,3]); B=me.color_attributes.new('G','FLOAT_COLOR','POINT'); B.data.foreach_set('color',np.c_[g,g,g,np.ones(len(C))].astype(np.float32).ravel())
    nn=n[:,:3]/127.; me.normals_split_custom_set_from_vertices(np.c_[nn[:,0],-nn[:,2],nn[:,1]].tolist())
    ob=bpy.data.objects.new(nm,me); sc.collection.objects.link(ob)
    frame(nm); bpy.context.view_layer.update()
    if nm.startswith('flats') and not DAY: print('AT', nm, [round(1 - world_to_camera_view(sc, cam, Vector((0, -2.6, z))).y, 4) for z in (0, 1.72, 3.44)], flush=True)
    sc.render.filepath=S+f"o/{nm}{'_day' if DAY and not nm.endswith('_in') else ''}.png"; bpy.ops.render.render(write_still=True); print('OK',nm,flush=True)
