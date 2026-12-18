// Metres in the building coordinate system. The crossed timbers and the
// shadow cast on moving surfaces use the same spans, angle and spacing.
export const grid={
  rows:4, pitch:1.47, level:41.81, drop:.324, width:.329, height:.368,
  span:13.42, trim:1.71, yaw:.26
};
export const sunSlope=[-.286,1,-.147];
export const probeLevels=[12.4,24.2];
const c=Math.cos(grid.yaw).toFixed(7),s=Math.sin(grid.yaw).toFixed(7);

// Project the incident ray towards each of the two ranks. Soften the
// shadow according to the distance from the frame to the receiver.
export const skylight=/*glsl*/`
const vec3 sunSlope=vec3(${sunSlope.join(',')});
float transmission(vec3 p){
  const mat2 basis=mat2(${c},${s},${s},-${c});
  const float top=${grid.level},pitch=${grid.pitch},halfWidth=${grid.width/2};
  const vec2 limit=vec2(${grid.rows}.);
  vec2 uv=basis*(p.xz+(top-p.y)*sunSlope.xz);
  uv.x-=(basis*sunSlope.xz).x*${grid.drop};
  vec2 member=clamp(floor(uv/pitch+.5),-limit,limit);
  vec2 offset=abs(uv-member*pitch);
  vec2 reach=vec2(${grid.span/2})-${grid.trim/2}*max(vec2(0.),abs(member)-1.);
  float penumbra=clamp(.052+(top-p.y)*.015,.067,.774);
  vec2 soft=vec2(penumbra);
  vec2 mask=1.-smoothstep(halfWidth-soft,halfWidth+soft,offset);
  mask*=1.-smoothstep(reach-soft,reach+soft,abs(uv.yx));
  mask*=.16/max(.16,penumbra*.74);
  return mix((1.-mask.x)*(1.-mask.y),1.,smoothstep(top-.43,top+.16,p.y));
}`;
