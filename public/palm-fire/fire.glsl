#version 300 es
precision highp float;
precision highp sampler2DArray;
in vec2 v;
out vec4 color;
uniform sampler2D cam;
uniform sampler2DArray tex;
struct Uniforms { vec4 view,flame,wind,palm,time; };
uniform Uniforms u;
float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float turb(vec2 p){
 vec2 k=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(k),hash(k+vec2(1,0)),f.x),mix(hash(k+vec2(0,1)),hash(k+1.),f.x),f.y);
}

vec4 sheet(vec2 uv,float phase){
 if(any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1))))return vec4(0);
 int a=int(floor(phase))%37;
 vec4 c=mix(texture(tex,vec3(uv,float(a))),texture(tex,vec3(uv,float((a+1)%37))),fract(phase));
 return c*c*vec4(20,7,1,.5);
}
void main(){
 vec2 uv=(v-.5)*u.view.zw+.5;
 vec2 pix=uv*u.view.xy;
 vec2 dp=pix-u.flame.xy;
 float t=u.time.x,age=u.time.y,dead=u.time.z;
 float power=u.flame.w;
 float radius=max(6.,u.flame.z*(.37+.63*power));
 if(power<.002 && dead>.67){color=texture(cam,uv);return;}
 vec2 q=dp/radius;
 float lift=smoothstep(-.18,2.55,-q.y);
 float drift=clamp(u.wind.x/radius,-9.,9.);
 q.x+=clamp(drift*.17,-1.25,1.25)*lift+.15*sin(4.1*t+q.y*1.7)*lift;
 q.y+=clamp(u.wind.y/radius,-6.,6.)*.12*lift;
 float heat=exp(-q.x*q.x*.7)*smoothstep(.0,.9,-q.y)*(1.-smoothstep(2.,4.,-q.y))*power;
 vec2 flow=q*3.3+vec2(.5*t,5.4*t);
 vec2 shift=(vec2(turb(flow),turb(flow+12.3))-.5)*.058*heat;
 if(age<.54){
  float field= q.y+age*5.9-.4*sin(2.1*q.x+age*5.)+.3*turb(flow*.6);
  shift.y+=.13*exp(-field*field*4.-q.x*q.x*.35)*sin(5.*field)*(1.-smoothstep(.1,.54,age));
 }
 vec3 plate=texture(cam,uv+shift*radius/u.view.xy).rgb;
 vec3 base=pow(max(plate,vec3(.001)),vec3(2.2));
 vec2 p=(pix-u.palm.xy)/max(u.palm.z,1.);
 float skin=smoothstep(-.045,.13,plate.r-plate.b)*smoothstep(-.04,.052,plate.r-plate.g);
 float dose=power*(1.-.69*u.palm.w);
 float phase=t*24.+1.6*sin(t*2.6);
 float flick=.8+.39*turb(vec2(t*10.,5.))+ .12*sin(phase*.63);
 vec2 light=(dp/radius)+vec2(.27*sin(phase*.4),.31);
 float bounce=dose*flick*exp(-dot(p,p)*.72)*(.09+.91*skin)/(1.+dot(light,light)*.26);
 float crease=plate.g-texture(cam,uv+vec2(0,.005)).g;
 base*=1.-.15*dose;
 base+=vec3(.58,.184,.026)*bounce*clamp(1.+3.*crease,.67,1.42);
 vec2 st=q*vec2(.244,.183)+vec2(.5,.82);
 vec4 plume=sheet(st,phase);
 vec2 b=q; b.x=-b.x+.12*sin(5.*t+q.y); b.y-=.06;
 vec4 extra=sheet(b*vec2(.305,.212)+vec2(.5,.82),t*19.2+17.);
 vec3 fire=(plume.rgb*.81+extra.rgb*.29)*power;
 float bloom=power*exp(-dot(q+vec2(0,.43),q+vec2(0,.43))*.55);
 base*=1.-.87*(1.-exp(-fire.r*.63));
 base+=fire*vec3(.81,.375,1.16)+vec3(.31,.068,.005)*bloom;
 if(power>.25 && abs(q.x)<2.3 && q.y<.1 && q.y> -4.){
  for(int j=0;j<12;j++){
   float seed=hash(vec2(float(j),1.3));
   float f=fract(t*(.7+seed)+seed*21.);
   vec2 at=vec2((seed-.5)*(1.1+f*2.)+.17*sin(seed*45.+f*5.)-drift*.08*f,-f*(2.+seed*2.));
   vec2 z=(q-at)*vec2(1,.52);
   base+=vec3(1.,.41,.085)*exp(-dot(z,z)*4200.)*power*(1.-f)*smoothstep(.08,.24,f);
  }
 }
 if(dead<.65 && age>dead){
  vec2 s=dp/max(35.,u.wind.w); s.y+=dead*2.8;
  s.x+=.24*sin(s.y*3.+dead*5.)+.19*turb(s*4.+t);
  base+=vec3(.11,.1,.09)*exp(-16.*s.x*s.x-s.y*s.y*2.)*turb(s*3.+12.)*(1.-smoothstep(.1,.65,dead));
 }
 vec3 hi=max(base-.73,0.);
 color=vec4(pow(min(base,.73)+.27*(1.-exp(-hi/.27)),vec3(1./2.2)),1.);
}
