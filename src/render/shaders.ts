import { L } from '../data/layers';
export const MAX_LIGHTS = 12;
export const MAX_BONES = 20;

const COMMON = /* glsl */ `
precision highp float; precision highp int;
uniform vec3 uPlayer;     // feet
uniform float uCut;       // 1 = walls of this building are cut away
uniform float uRoof;      // 1 = roof solid
uniform float uTime;
`;

const VARY = (io: string) => /* glsl */ `
${io} vec3 vW; ${io} vec3 vN; ${io} vec2 vUV; ${io} vec4 vC; flat ${io} ivec3 vM; ${io} float vGlow;
`;

export const WORLD_VS = /* glsl */ `#version 300 es
${COMMON}
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec2 aUV; layout(location=3) in vec4 aC; layout(location=4) in uvec4 aM;
uniform mat4 uVP; uniform float uWind;
${VARY('out')}
void main(){
  vec3 p=aP;
  if(aN.w>0.0){
    float g=sin(uTime*1.3+p.x*.35+p.z*.22)+.5*sin(uTime*3.1+p.x*1.7+p.z*1.3);
    p.xz+=vec2(.055,.03)*g*aN.w*(.35+uWind);
    p.y+=.012*sin(uTime*2.3+p.x*2.+p.z)*aN.w*(.3+uWind);
  }
  vW=p; vN=aN.xyz; vUV=aUV; vC=aC; vM=ivec3(aM.xyz); vGlow=float(aM.z)/255.;
  vM.z=int(aM.y)&24;
  gl_Position=uVP*vec4(p,1.);
}`;

export const SKIN_VS = /* glsl */ `#version 300 es
${COMMON}
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec2 aUV; layout(location=3) in vec4 aC; layout(location=4) in uvec4 aM;
uniform mat4 uVP; uniform mat4 uB[${MAX_BONES}]; uniform float uInside;
${VARY('out')}
void main(){
  float w=float(aM.z)/255.;
  mat4 m=uB[aM.x]*(1.-w)+uB[aM.y]*w;
  vec4 p=m*vec4(aP,1.);
  vW=p.xyz; vN=normalize(mat3(m)*aN.xyz); vUV=aUV; vC=aC; vGlow=0.;
  vM=ivec3(int(aM.w),1,uInside>.5?8:0);
  gl_Position=uVP*vec4(p.xyz,1.);
}`;

const CUTTING = /* glsl */ `
float bayer(vec2 p){ ivec2 q=ivec2(p)&3; int i=q.x+q.y*4;
  const float b[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (b[i]+.5)/16.; }
`;

export const DEPTH_FS = /* glsl */ `#version 300 es
${COMMON}
precision mediump sampler2DArray;
uniform sampler2DArray uTex;
${VARY('in')}
void main(){
  int cat=vM.y&7;
  if(cat>=5 || cat==0 || cat==1){ if(texture(uTex,vec3(vUV,float(vM.x)),-1.).a<.5) discard; }
}`;

export const WORLD_FS = /* glsl */ `#version 300 es
${COMMON}
precision mediump sampler2DArray; precision highp sampler2DShadow;
uniform sampler2DArray uTex; uniform sampler2DShadow uShadow; uniform highp sampler2D uVis;
uniform mat4 uSunVP; uniform vec3 uSunDir,uSunCol,uSky,uBounce,uAmbIn; uniform float uShadowPx;
uniform vec3 uToCam,uCamR,uCamU;
uniform vec4 uLP[${MAX_LIGHTS}]; uniform vec4 uLC[${MAX_LIGHTS}]; uniform vec4 uLB[${MAX_LIGHTS}]; uniform int uLN;
uniform vec4 uFlash;  // dir.xz, intensity, -
uniform float uWet,uRain,uSight,uInsideP; uniform vec3 uSeason; /* green leaves, bare branches, snow */ uniform vec2 uSkin; // alpha, hit flash
${VARY('in')}
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
${CUTTING}
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float visible(vec3 p){
  vec2 d=p.xz-uPlayer.xz; float l=length(d); float a=atan(d.y,d.x)/6.2831853+.5;
  float n=float(textureSize(uVis,0).x);
  float r0=texelFetch(uVis,ivec2(int(a*n)%int(n),0),0).r, r1=texelFetch(uVis,ivec2(int(a*n+1.)%int(n),0),0).r;
  return 1.-.5*(smoothstep(r0,r0+.4,l)+smoothstep(r1,r1+.4,l));
}
float shadow(vec3 p,vec3 n,float ndl){
  vec4 s=uSunVP*vec4(p+n*.05,1.); vec3 q=s.xyz*.5+.5;
  if(q.x<.002||q.y<.002||q.x>.998||q.y>.998||q.z>1.) return 1.;
  q.z-=.0009+.0012*(1.-ndl);
  float r=0.; for(int i=0;i<4;i++) r+=texture(uShadow,vec3(q.xy+vec2(float(i&1)-.5,float(i>>1)-.5)*uShadowPx,q.z));
  return r*.25;
}
void main(){
  int cat=vM.y&7; bool inside=(vM.z&8)!=0, occl=(vM.z&16)!=0;
  float by=bayer(gl_FragCoord.xy);
  vec3 rel=vW-uPlayer;
  bool wall=(cat==2||cat==3);
  bool cap=false;
  if(uCut>0.){
    if(wall||cat==7||inside&&occl&&false){
      float d=cat==3||(cat==7&&abs(vN.x)>.5)?rel.x:rel.z;
      float keep=mix(9.,.62,smoothstep(.08,.5,d)*uCut);
      if(vW.y>keep) discard;
    }
  }
  if(cat==4 && uRoof<by) discard;
  if(uSkin.x<by) discard;
  // keep the survivor readable behind houses and trees: dithered window through occluders
  if(occl||cat==4||wall||cat==7){
    vec3 c=rel-vec3(0.,.95,0.); float dv=dot(c,uToCam);
    if(dv>.75 && uCut<.5){
      vec2 s=vec2(dot(c,uCamR),dot(c,uCamU))/vec2(1.35,1.6);
      if(1.-smoothstep(.55,1.,length(s))>by*.92) discard;
    } else if(dv>.75 && occl && !wall && cat!=7){
      vec2 s=vec2(dot(c,uCamR),dot(c,uCamU))/vec2(.8,1.15);
      if(1.-smoothstep(.55,1.,length(s))>by*.92) discard;
    }
  }
  vec4 t=texture(uTex,vec3(vUV,float(vM.x)),-1.);
  if(cat!=7 && t.a<.5) discard;
  if(!inside&&vM.x==${L.decalA}&&vUV.y<.5&&uSeason.x>.5) discard; // last year's leaves are gone
  bool leaf=cat==5&&vM.x==${L.leaf};
  if(leaf&&uSeason.y>0.&&vW.y>1.1&&h21(floor(vUV*128.)*.37+floor(vW.xz*1.7))<uSeason.y*.93) discard;
  vec3 n=normalize(vN);
  if(wall && !gl_FrontFacing){ o0=vec4(.075,.068,.062,1.); o1=vec4(.5,1.,.5,2./3.); return; }
  vec3 alb=t.rgb*vC.rgb; alb*=alb; // cheap sRGB->linear
  if(leaf&&uSeason.x>0.){ float l=dot(alb,vec3(.35,.5,.15)); alb=mix(alb,l*vec3(.62,1.22,.36),uSeason.x*.82); }
  if(uSeason.x>0.&&!inside&&(vM.x==${L.grass}||vM.x==${L.tufts})){ float l=dot(alb,vec3(.35,.5,.15)); alb=mix(alb,l*vec3(.7,1.25,.42),uSeason.x*(1.-uSeason.y)*.5); }
  float up=max(n.y,0.), snowy=0.;
  if(uSeason.z>0.&&!inside&&cat!=7){
    float m=vn(vW.xz*.9)*.55+vn(vW.xz*3.7)*.3+by*.15, face=cat==5?.55+.45*smoothstep(.2,.8,n.y):smoothstep(.35,.8,n.y);
    bool road=cat==0&&vM.x>=4&&vM.x<=6; float amt=uSeason.z*(road?1.05:1.35);
    if(road) amt-=.28*smoothstep(.62,.95,abs(sin((vW.z-37.5)*1.55))*.5+.5*vn(vW.xz*vec2(.15,1.1)));
    snowy=smoothstep(1.-amt,1.12-amt,m)*face; if(cat==5&&vM.x==${L.tufts}) snowy*=.75; if(cat==6) snowy=min(1.,snowy*1.15);
    alb=mix(alb,vec3(.64,.69,.78)*(.9+.12*vn(vW.xz*7.)),snowy*.94);
  }
  // puddles and wet sheen
  float wet=0.,pud=0.;
  if(!inside && uWet>0. && cat!=5){
    wet=uWet*(cat==0||cat==6?1.:.55);
    if(cat==0&&vM.x>=4&&vM.x<=6&&up>.9){ float m=vn(vW.xz*vec2(.5,.85))+.3*vn(vW.xz*2.3); pud=smoothstep(1.02-.17*uWet,1.05-.17*uWet,m)*smoothstep(.2,.5,uWet); }
    alb*=1.-.42*wet*(1.-snowy); pud*=1.-snowy;
  }
  float ndl=dot(n,uSunDir);
  float wrap=cat==5?clamp(ndl*.6+.4,0.,1.):max(ndl,0.);
  // banded light: three clean steps with a dithered seam, like hand-shaded sprites
  float bands=cat==5?4.:6.; float lv=wrap*bands; wrap=(floor(lv)+step(by*.8+.1,fract(lv)))/bands;
  float sh=wrap>0.&&dot(uSunCol,vec3(1))>.004?shadow(vW,n,max(ndl,0.)):0.;
  if(cat==5) sh=mix(.35,1.,sh)*step(.001,wrap);
  vec3 sun=uSunCol*wrap*sh;
  vec3 amb=inside?uAmbIn*(.72+.28*up+.12*n.z):mix(uBounce,uSky,n.y*.5+.5);
  vec3 lit=amb*(.35+.65*vC.a)+sun;
  vec3 vp=vW+vec3(n.x,0.,n.z)*.32;
  float vis=visible(vp);
  // lamps
  for(int i=0;i<uLN;i++){
    vec3 d=uLP[i].xyz-vW; float l=length(d), R=uLP[i].w; if(l>R) continue;
    bool room=uLC[i].w>.5;
    if(room!=inside) continue;
    if(room){ vec4 b=uLB[i]; vec2 q=vW.xz+n.xz*.03; if(q.x<b.x||q.y<b.y||q.x>b.z||q.y>b.w) continue; }
    float at=1.-l/R; at*=at; float nl=dot(n,d/l)*.6+.4; if(cat==5) nl=.7;
    float k=at*max(nl,0.)*3.; k=(floor(k*7.)+step(by,fract(k*7.)))/7.;
    lit+=uLC[i].rgb*k; if(!room) lit+=uLC[i].rgb*3.*smoothstep(.75,.3,l);
  }
  // flashlight, blocked by walls through the sight map
  if(uFlash.z>0.){
    vec2 d=vW.xz-uPlayer.xz; float l=length(d); float c=dot(d/max(l,.01),uFlash.xy);
    float cone=smoothstep(.84,.95,c+ .25*smoothstep(1.2,.2,l)); float at=max(0.,1.-l/15.); at*=at;
    vec3 fl=normalize(vec3(-uFlash.x,.35,-uFlash.y)); float nl=max(dot(n,fl)*.75+.25,0.);
    float hgt=smoothstep(3.6,1.4,vW.y-uPlayer.y);
    float k=cone*at*nl*hgt*vis*uFlash.z; k=(floor(k*7.)+step(by,fract(k*7.)))/7.;
    lit+=vec3(1.,.92,.72)*k*4.6;
    lit+=vec3(.5,.46,.38)*uFlash.z*.4*smoothstep(1.8,0.,l)*vis;
  }
  // out of sight: remembered, not seen
  float hidden=(1.-vis)*smoothstep(3.4,2.6,vW.y)*uSight; if(cat==4) hidden=0.;
  if(inside) lit*=1.-.62*hidden*uInsideP; else lit*=1.-.38*hidden*mix(.55,1.,uInsideP);
  vec3 col=alb*lit;
  if(pud>0.){ float w2=vn(vW.xz*vec2(3.,5.)+uTime*.4); vec3 rf=uSky*(.2+.13*w2)+uSunCol*.03; float rp=step(.975,h21(floor(vW.xz*14.)+floor(uTime*9.)))*uRain; col=mix(col,rf*(1.+1.3*rp),pud*.72); }
  if(uRain>.05&&!inside&&up>.85&&cat!=5){ float s=h21(floor(vW.xz*11.)+floor(uTime*11.)*1.7); col+=step(1.-.006*uRain,s)*uSky*.28; }
  col+=alb*vGlow*vGlow*6.; col=mix(col,vec3(.62,.2,.14)*(lit*.5+.2),uSkin.y*.42);
  if(cat==7){
    // glass
    float st=step(.55,fract((vW.y*1.1+(vW.x-vW.z)*.9)*1.15))*step(fract((vW.y*1.1+(vW.x-vW.z)*.9)*1.15),.72);
    vec3 g=(uSky*.55+uSunCol*sh*.12)*(.35+.65*st)+vC.rgb*vGlow*1.1;
    g=g/(1.+g*.6); o0=vec4(sqrt(g),clamp(.34+.2*st+vGlow*.35,0.,.85)); o1=vec4(0); return;
  }
  col=col/(1.+col*.42)*1.18; // soft shoulder
  o0=vec4(sqrt(max(col,0.)),1.);
  float cls=(cat==5||cat==6?1.:0.)+(inside?2.:0.);
  o1=vec4(n*.5+.5,cls/3.);
}`;

export const QUAD_VS = /* glsl */ `#version 300 es
out vec2 vQ; void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); vQ=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;

export const POST_FS = /* glsl */ `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uCol,uNrm; uniform highp sampler2D uDep;
uniform vec2 uRes; uniform float uPPM,uFar,uTime,uFog,uRain,uFlakes,uFlashL,uNight,uInsideP,uFade,uAO,uHurt; uniform vec3 uR,uU,uFw,uEye,uFogCol,uPlayer; uniform vec3 uHP[8]; uniform vec3 uHC[8]; uniform int uHN;
in vec2 vQ; out vec4 o;
float D(ivec2 p){ return texelFetch(uDep,clamp(p,ivec2(0),ivec2(uRes)-1),0).r*uFar; }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec3 c=texelFetch(uCol,p,0).rgb; vec4 g=texelFetch(uNrm,p,0); vec3 n=normalize(g.xyz*2.-1.+1e-4);
  int cls=int(g.w*3.+.5); bool soft=(cls&1)==1, inside=(cls&2)==2;
  float d=D(p);
  float px=1./uPPM;
  float nf=min(dot(n,uFw),-.12); vec2 slope=vec2(dot(n,uR),dot(n,uU))/-nf*px; // depth change per pixel on this surface
  if(uAO>0.){
    float occ=0.; const vec2 k[8]=vec2[8](vec2(1,0),vec2(-1,0),vec2(0,1),vec2(0,-1),vec2(.7,.7),vec2(-.7,.7),vec2(.7,-.7),vec2(-.7,-.7));
    for(int i=0;i<8;i++) for(int j=0;j<2;j++){
      vec2 s=floor(k[i]*uPPM*(j==0?.09:.24)+.5); float e=d+dot(slope,s); float x=e-D(p+ivec2(s)); occ+=smoothstep(.03,.12,x)*smoothstep(1.1,.35,x);
    }
    float a=occ/16.; a=floor(a*7.+.5)/7.; c*=1.-a*(soft?.35:.62)*uAO;
  }
  // one-pixel silhouettes and lit edges
  float edge=0.,rim=0.;
  for(int i=0;i<4;i++){
    ivec2 s=ivec2(i==0?1:i==1?-1:0,i==2?1:i==3?-1:0); float dn=D(p+s), e=d+dot(slope,vec2(s));
    edge=max(edge,smoothstep(.22,.4,dn-e)*step(.2,dn-d));
    if(!soft&&abs(dn-e)<.12){ vec4 m=texelFetch(uNrm,clamp(p+s,ivec2(0),ivec2(uRes)-1),0); if((int(m.w*3.+.5)&1)==0){ vec3 nn=m.xyz*2.-1.; float df=dot(n-nn,vec3(.45,1.,.75)); if(dot(n,nn)<.75&&df>.1&&dn>=d-.02) rim=1.; } }
  }
  c*=1.-edge*(soft?.22:.42); c*=1.+rim*.16*(1.-edge);
  vec2 v=(gl_FragCoord.xy-uRes*.5)*px; vec3 w=uEye+uR*v.x+uU*v.y+uFw*d;
  float rd=length((w-uPlayer).xz);
  if(uFog>0.){
    float f=vn(w.xz*.12+vec2(uTime*.05,uTime*.02))*.6+vn(w.xz*.31-vec2(uTime*.07,0.))*.4;
    float a=uFog*(.18+.62*smoothstep(2.,15.,rd))*(.55+.9*f)*smoothstep(7.,0.,w.y); if(inside) a*=.12;
    a=clamp(a,0.,.93); a=floor(a*22.+h21(gl_FragCoord.xy))/22.; c=mix(c,uFogCol,a);
  }
  if(uRain>.02){
    float show=inside?0.:1.;
    for(int i=0;i<3;i++){
      float fi=float(i); vec2 q=gl_FragCoord.xy; q.x+=q.y*(.16+.03*fi); float col=floor(q.x/(1.+.0*fi)); float h=h21(vec2(col,fi*7.3));
      float sp=230.+90.*fi+h*80.; float y=fract((q.y+uTime*sp)/(150.+h*120.)+h*9.); float len=.045+.05*h;
      c+=show*step(h21(vec2(col*1.7,floor((q.y+uTime*sp)/(150.+h*120.)+h*9.)+fi)),.10*uRain)*step(y,len)*vec3(.17,.19,.21)*(1.-.45*uNight);
    }
  }
  if(uFlakes>.02&&!inside){
    for(int i=0;i<4;i++){
      float fi=float(i), z=26.+fi*13.; vec2 q=gl_FragCoord.xy; q.y+=uTime*(34.+fi*19.); q.x+=uTime*(7.+fi*5.)+sin(uTime*.9+fi*2.1+floor(q.y/z)*1.7)*4.;
      vec2 id=floor(q/z), f=fract(q/z)*z; vec2 at=vec2(h21(id+fi*3.1),h21(id.yx*1.3+fi*7.7))*(z-3.)+1.; float s=i>1?1.:0.;
      vec2 dd=floor(f)-floor(at); if(h21(id*2.3+fi)<uFlakes*1.05&&dd.x>=0.&&dd.y>=0.&&dd.x<=s&&dd.y<=s) c=mix(c,vec3(.86,.9,.97)*(1.-.5*uNight),.8);
    }
  }
  for(int i=0;i<uHN;i++){ float q=length(gl_FragCoord.xy-uHP[i].xy)/uHP[i].z; float a=max(0.,1.-q); a=a*a*(.3+.5*uFog+.25*uRain)+.35*smoothstep(.16,.05,q); c+=uHC[i]*floor(a*12.+h21(gl_FragCoord.xy)*.9)/12.; }
  float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,.9-.18*uNight);
  c=mix(c,c*c*(3.-2.*c),.32);
  c+=uFlashL*vec3(.2,.22,.27)*(inside?.35:1.);
  vec2 vg=(gl_FragCoord.xy/uRes-.5)*vec2(1.,.92); c*=1.-dot(vg,vg)*(.62+.5*uNight);
  { float hv=smoothstep(.12,.55,dot(vg,vg)*1.6)*uHurt; c=mix(c,vec3(.34,.03,.02),hv*(.6+.25*h21(floor(gl_FragCoord.xy/3.)))); c=mix(c,vec3(dot(c,vec3(.4,.5,.1))),uHurt*.35); }
  c*=uFade;
  // gentle palette quantisation
  c=floor(c*46.+.5)/46.;
  o=vec4(c,1.);
}`;

export const BLIT_FS = /* glsl */ `#version 300 es
precision highp float; uniform sampler2D uCol; uniform vec2 uOff,uScale; in vec2 vQ; out vec4 o;
void main(){ o=vec4(texelFetch(uCol,ivec2(floor(gl_FragCoord.xy/uScale.x+uOff)),0).rgb,1.); }`;
