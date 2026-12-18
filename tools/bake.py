"""Sky and reflected light for the fixed hall. No camera and no image plates."""
from pathlib import Path
import sys, math, json, hashlib
import bpy
import numpy as np
from mathutils import Vector

path = Path(__file__).resolve().parents[1] / '.scratch'
params = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
raw_hall = path.joinpath('hall.json').read_bytes()
digest = hashlib.sha256(raw_hall).hexdigest()
content = json.loads(raw_hall)
size = content['atlasSize']
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=int(params[0]) if params else 768
scene.cycles.use_adaptive_sampling=False
scene.cycles.max_bounces=5
scene.cycles.diffuse_bounces=4
scene.cycles.glossy_bounces=0
scene.cycles.sample_clamp_indirect=6.0
# Prefer a supported GPU. Background baking also works in CPU-only Blender.
prefs=bpy.context.preferences.addons['cycles'].preferences
for backend in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
    try:
        prefs.compute_device_type=backend
    except TypeError:
        continue
    prefs.refresh_devices()
    if not any(dev.type==backend for dev in prefs.devices):
        continue
    for dev in prefs.devices:
        dev.use=dev.type==backend
    scene.cycles.device='GPU'
    print('Cycles backend',backend,flush=True)
    break

tex=bpy.data.images.new('Diffuse irradiance',width=size,height=size,alpha=False,float_buffer=True)
tex.colorspace_settings.name='Non-Color'

albedo=[(.66,.66,.627),(.77,.76,.722),(.375,.39,.377),(.104,.063,.043),(.037,.04,.042),
        (.32,.21,.092),(.194,.116,.065),(.556,.34,.134),(.91,.92,.93),(.85,.64,.32),
        (.412,.42,.409),(.25,.256,.24),(.248,.17,.1),(.042,.04,.036)]
mats=[]
for i,color in enumerate(albedo):
    m=bpy.data.materials.new('Surface '+str(i))
    m.use_nodes=True
    tree=m.node_tree
    tree.nodes.clear()
    out=tree.nodes.new('ShaderNodeOutputMaterial')
    bsdf=tree.nodes.new('ShaderNodeBsdfDiffuse')
    bsdf.inputs[0].default_value=(*color,1)
    tree.links.new(bsdf.outputs[0],out.inputs[0])
    img=tree.nodes.new('ShaderNodeTexImage')
    img.image=tex
    tree.nodes.active=img
    mats.append(m)

def mesh(name,active):
    v=[]
    f=[]
    mat=[]
    uv=[]
    for target,i,pos,st in content['data']:
        if target!=active: continue
        f.append(list(range(len(v),len(v)+4)))
        v.extend([pos[j:j+3] for j in range(0,12,3)])
        uv.extend(st)
        mat.append(i)
    geo=bpy.data.meshes.new(name)
    geo.from_pydata(v,[],f)
    for m in mats:geo.materials.append(m)
    geo.polygons.foreach_set('material_index',np.array(mat,dtype=np.int32))
    if active:
        l=geo.uv_layers.new(name='Light')
        l.uv.foreach_set('vector',np.asarray(uv,dtype=np.float32))
    geo.update()
    obj=bpy.data.objects.new(name,geo)
    scene.collection.objects.link(obj)
    return obj

obj=mesh('Baked quarter, roof and pavement',True)
mesh('Other three quarters',False)

def lamp(p,q,energy,w,h,color,disk=False):
    data=bpy.data.lights.new('Area','AREA')
    data.energy=energy
    data.color=color
    data.shape='DISK' if disk else 'RECTANGLE'
    data.size=w
    if not disk:data.size_y=h
    o=bpy.data.objects.new(data.name,data)
    o.location=p
    o.rotation_euler=(Vector(q)-Vector(p)).to_track_quat('-Z','Y').to_euler()
    scene.collection.objects.link(o)
    return o

lamp((0,0,49.5),(0,0,0),20700,31,31,(1.,.978,.944),True)
for i in range(8):
    angle=(i+.245)*math.pi/4
    def loc(r,y):return (r*math.sin(angle),r*math.cos(angle),y)
    lamp(loc(35.89,4.93),loc(16,2),168,2.21,5.72,(.92,.971,1.))
    for y in (10.0,21.6,32.6):
        lamp(loc(30.74,y+6.72),loc(33.18,y+3.24),88,17,.42,(1.,.703,.34))
    lamp(loc(16.94,42.87),loc(20.568,35.28),243,11,2.23,(1.,.961,.872))
    lamp(loc(18.52,39.16),loc(20.792,35.17),173,13,.433,(1.,.835,.558))

bpy.context.view_layer.objects.active=obj
obj.select_set(True)
bpy.context.view_layer.update()
print('Start',scene.cycles.samples,flush=True)
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=3,margin_type='EXTEND',use_clear=True)
print('Done',flush=True)
raw=np.empty(size*size*4,dtype=np.float32)
tex.pixels.foreach_get(raw)
pixels=raw.reshape(size,size,4)[::-1,:,:3]
np.savez(path/'light.npz',rgb=pixels,mesh=digest,samples=scene.cycles.samples)
print('Linear irradiance',np.percentile(pixels[:,:,1],[0,10,30,50,70,90,95,99,100]),flush=True)
