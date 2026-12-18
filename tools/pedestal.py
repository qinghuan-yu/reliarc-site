"""Read the axis-aligned B05 timber and metal solids without the camera or plates."""
from pathlib import Path
import json
import bpy

parts = []
beams = ['天筹', '铭文方盖', '侧翼', '横向栓锁', '侧向锁销', '迎光 · 台阶', '迎光 · 简面', '主承台', '井壁']
materials = {'铜锈': 3, '阴渠': 4, '黄铜': 5, '金简': 6, '铜简 · 阳': 7}
for o in bpy.context.scene.objects:
    if not o.name.startswith(tuple(beams)):
        continue
    assert len(o.data.vertices) == 8 and not o.parent and sum(abs(x) for x in o.rotation_euler) < .0001
    kind = materials[o.active_material.name.split('.')[0]]
    x, y, z = o.location
    w, h, d = o.dimensions
    parts.append([kind] + [round(i*1000) for i in [x, z, -y, w, d, h]])
assert len(parts) == 275, len(parts)
out = ['// B05 counting rods and plinth. Material, centre and dimensions in thousandths, Y up.',
       '// Source primitives are stored before bevels. Only the metal and stone solids are included.',
       'export const pedestal=[']
for i in range(0, len(parts), 3):
    out.append('  '+','.join(json.dumps(x,separators=(',',':')) for x in parts[i:i+3])+',')
out.append('];')
Path(__file__).resolve().parents[1].joinpath('site/pedestal.js').write_text('\n'.join(out)+'\n',encoding='utf-8',newline='\n')
print('Converted',len(parts),'B05 solids')
