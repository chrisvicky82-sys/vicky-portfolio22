export const RED = [0.6584, 0.00605, 0.01850]; // #D4121A in linear light

export const noise = /* glsl */`
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
`;

export const metalVert = /* glsl */`
varying vec3 vP; varying vec3 vN; varying vec3 vT; varying vec2 vL;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vL=position.xy+vec2(modelMatrix[3].x*.37,0.);
  mat3 m=mat3(modelMatrix); vN=normalize(m*normal); vT=normalize(m*vec3(1.,0.,0.)+1e-5);
  gl_Position=projectionMatrix*viewMatrix*w; }`;

export const metalFrag = /* glsl */`
uniform sampler2D uBrush; uniform vec3 uSweep; uniform float uSweepAmt; uniform vec3 uMouse; uniform float uMouseAmt; uniform float uLight; uniform float uShadowPass;
varying vec3 vP; varying vec3 vN; varying vec3 vT; varying vec2 vL;
${noise}
// long soft highlight across the brushing, like light on real brushed steel
float aniso(vec3 L, vec3 N, vec3 T, vec3 V, float ax, float ay){
  vec3 H=normalize(L+V); vec3 B=normalize(cross(N,T)); float nh=max(dot(N,H),1e-3);
  float a=dot(H,T)/ax, b=dot(H,B)/ay; return exp(-(a*a+b*b)/(nh*nh))*max(dot(N,L),0.); }
void main(){
  if(uShadowPass>.5){ gl_FragColor=vec4(1.,0.,0.,1.); return; }
  vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vP); if(dot(N,V)<0.) N=-N;
  vec3 T=normalize(vT-N*dot(N,vT)+1e-4);
  float br=texture2D(uBrush,vL*vec2(.012,.085)).r*.65+texture2D(uBrush,vL*vec2(.03,.31)+.37).r*.35;
  float s=(br-.5);
  vec3 Np=normalize(N+cross(N,T)*s*.22);
  vec3 R=reflect(-V,Np);
  float face=smoothstep(.2,.95,N.z);
  // studio: big soft box above, cooler floor
  float env=.35+.33*smoothstep(-.5,.75,R.y)+.16*smoothstep(-.7,.7,R.x*.7+R.z*.6);
  float side=.07+.27*smoothstep(-.3,1.,N.y)+.09*smoothstep(.2,-1.,N.x);
  vec3 tint=vec3(1.,.965,.92);
  vec3 c=tint*mix(side,env,face)*(1.+s*.42);
  vec3 K=normalize(vec3(-34.,46.,46.)-vP);
  c+=tint*aniso(K,Np,T,V,.42,.75)*.30;
  c+=vec3(1.,.95,.86)*aniso(normalize(uSweep-vP),Np,T,V,.13,.9)*uSweepAmt*(1.+s);
  c+=vec3(1.,.96,.90)*aniso(normalize(uMouse-vP),Np,T,V,.20,.42)*uMouseAmt*(1.+s);
  c*=mix(1.,1.-.24*uMouseAmt,face);
  gl_FragColor=vec4(c*uLight,1.);
}`;

// ---- picture walls -------------------------------------------------------
export const wallVert = /* glsl */`
attribute vec3 info; varying vec2 vUv; varying vec3 vP; varying vec3 vInfo; varying vec3 vW; uniform vec3 uPanel[PANELS]; varying vec3 vSwap;
void main(){ vUv=uv; vInfo=info; vP=position; vSwap=uPanel[int(info.x+.5)]; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;

export const wallFrag = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray uPics; uniform float uTime; uniform float uRise; uniform float uFar; uniform float uGold; uniform float uFarY; uniform float uRedden; uniform float uFlat; uniform float uCor;
varying vec2 vUv; varying vec3 vP; varying vec3 vInfo; varying vec3 vW; varying vec3 vSwap;
${noise}
vec2 fit(vec2 uv,float asp,float id){ // cover-fit a 5:4 picture, always drifting slowly
  float r=asp/1.25; vec2 s=r>1.?vec2(1.,1./r):vec2(r,1.);
  float a=id*2.4, z=1.16+.05*sin(uTime*.23+a);
  vec2 d=vec2(sin(uTime*.17+a),cos(uTime*.13+a*1.3))*.035;
  return .5+(uv-.5)*s/z+d*.9; }
vec3 pic(float layer,vec2 uv,float blur){
  vec3 sharp=texture(uPics,vec3(uv,layer)).rgb; if(blur<.02) return sharp;
  float lod=blur*6.2, r=.0016*exp2(lod); vec3 c=textureLod(uPics,vec3(uv,layer),lod).rgb*2.; 
  for(int i=0;i<8;i++){ float a=float(i)*.7854; c+=textureLod(uPics,vec3(uv+vec2(cos(a),sin(a)*1.25)*r,layer),lod).rgb; }
  return mix(sharp,c/10.,smoothstep(.02,.18,blur)); }
// old picture goes soft -> coloured light -> bright parts of the new one -> sharp
vec3 swap(vec3 oldC,vec3 light,float layer,vec2 uv,float p){
  vec3 o=mix(oldC,light,smoothstep(0.,.42,p));
  float soft=1.-smoothstep(.38,1.,p);
  vec3 n=pic(layer,uv,soft); float l=lum(pic(layer,uv,.42));
  float m=smoothstep(0.,.5,p*1.72-.28-(1.-clamp(l*1.6,0.,1.))*.75);
  return mix(o,n*(1.+soft*.7),m); }
void main(){
  vec2 uv=fit(vUv,vInfo.y,vInfo.x); vec3 c;
  float isFar=step(.5,vInfo.z), p=vSwap.z;
  if(isFar>.5){
    float st=.72+.28*sin(vUv.x*23.+sin(vUv.x*7.+uTime*.5)*1.4+uTime*.35); 
    vec3 gold=mix(vec3(1.,.50,.12),vec3(1.,.78,.40),smoothstep(.65,.05,abs(vUv.x-.5))*st)*mix(.95,1.75,st)*mix(.75,1.1,smoothstep(1.,.1,vUv.y));
    float q=1.-uGold; c=swap(gold,gold*mix(1.,.34,q),vSwap.x,uv,q); 
    c*=mix(1.,.92,q);
  } else {
    if(p<=0.) c=pic(vSwap.x,uv,0.);
    else { vec3 a=pic(vSwap.x,uv,smoothstep(0.,.45,p)); vec3 L=pic(vSwap.x,uv,1.); L=L*(1.25+.9*sin(p*3.1416))+vec3(.10,.055,.015)*sin(p*3.1416);
      c=swap(a,L,vSwap.y,uv,p); }
    // side walls: in shadow, brushed only by the golden light from the far wall
    float d=max(uFarY-vP.y,0.);
    float g=uFar*(.62/(1.+d*d*.42)+.035);
    vec3 sh=c*(vec3(.055)+vec3(1.,.70,.36)*g*2.1)+vec3(1.,.55,.18)*g*.045;
    float ao=mix(.42,1.,smoothstep(0.,.75,vUv.y));
    c=mix(sh*uCor,c*ao,uRise);
  }
  // when the title lands the pictures fade away completely and leave plain red letters with
  // shaded sides; the shading flattens out as the plate becomes the small logo
  vec3 N=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(N,cameraPosition-vW)<0.) N=-N;
  float lit=.5+.5*dot(N.xy,vec2(-.573,.819)), shade=mix(.26,.70,lit)*mix(1.,.80,smoothstep(.4,1.,vUv.y));
  gl_FragColor=vec4(mix(c,vec3(${RED.join(',')})*mix(shade,1.,uFlat),uRedden),1.);
}`;

// ---- black glossy floor that becomes the red wall --------------------------
export const floorVert = /* glsl */`
uniform mat4 textureMatrix; uniform mat4 uShadowVP; varying vec4 vR; varying vec3 vW; varying vec4 vS;
void main(){ vR=textureMatrix*vec4(position,1.); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vS=uShadowVP*w; gl_Position=projectionMatrix*viewMatrix*w; }`;
export const floorFrag = /* glsl */`
uniform sampler2D tDiffuse; uniform sampler2D uShadow; uniform float uGloss; uniform float uRed; uniform vec2 uRedAt; uniform float uShadowAmt; uniform vec3 uRedCol;
varying vec4 vR; varying vec3 vW; varying vec4 vS;
${noise}
void main(){
  vec3 c=vec3(0.);
  if(uGloss>0.&&vR.w>0.){ vec2 r=vR.xy/vR.w; vec3 a=vec3(0.); float j=hash(gl_FragCoord.xy)-.5;
    for(int i=0;i<10;i++){ float k=(float(i)+j)/9.-.5; a+=min(texture2D(tDiffuse,r+vec2(k*.006*sin(float(i)*2.4),k*.075)).rgb,vec3(3.)); }
    vec3 V=normalize(cameraPosition-vW); float f=.16+.84*pow(1.-clamp(V.z,0.,1.),3.);
    c+=a/10.*f*.62*uGloss+vec3(.004,.003,.003)*uGloss; }
  if(uRed>0.){
    float d=length((vW.xy-uRedAt)*vec2(1.,1.25)); float w=smoothstep(d-34.,d+6.,uRed*132.-6.);
    vec2 s=texture2D(uShadow,vS.xy/vS.w*.5+.5).rg*uShadowAmt; float sh=1.-(1.-s.r*.66)*(1.-s.g*.52);
    c=mix(c,uRedCol*(1.-sh),w); }
  gl_FragColor=vec4(c,1.);
}`;

// ---- monitor room ----------------------------------------------------------
export const roomVert = /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
export const roomFrag = /* glsl */`
uniform sampler2D uMap; uniform float uGlass; uniform float uTime; varying vec2 vUv;
void main(){ vec2 p=vec2(vUv.x,1.-vUv.y); vec4 t=texture2D(uMap,vUv); vec3 c=t.rgb;
  float top=-.1547027*p.x*p.x+.1541644*p.x+.1928074, bot=.1046017*p.x*p.x-.1040088*p.x+.7523618; float e=.0016;
  float in_=smoothstep(top-e,top+e,p.y)*smoothstep(bot+e,bot-e,p.y)*smoothstep(.1538-e,.1538+e,p.x)*smoothstep(.8462+e,.8462-e,p.x);
  float a=mix(1.,uGlass,in_); if(a<.004) discard;
  c=mix(c*(.93+.07*sin(uTime*2.1)),c*mix(vec3(.80,.42,.13),vec3(1.12),smoothstep(.2,.95,uGlass)),in_);
  gl_FragColor=vec4(c*a,a); }`;
export const meFrag = /* glsl */`
uniform sampler2D uMap; uniform float uSoft; varying vec2 vUv;
void main(){ vec4 t=vec4(0.); 
  if(uSoft<.02) t=texture2D(uMap,vUv); else { for(int i=0;i<12;i++){ float a=float(i)*2.4; float r=sqrt((float(i)+.5)/12.)*uSoft*.022; vec4 s=texture2D(uMap,vUv+vec2(cos(a),sin(a)*1.78)*r,uSoft*2.5); s.rgb*=s.a; t+=s; } t/=12.; t.rgb/=max(t.a,.001);} 
  if(t.a<.004) discard; gl_FragColor=vec4(t.rgb*t.a,t.a); }`;

// ---- me, walking: colour left, matte right ----------------------------------
export const walkFrag = /* glsl */`
uniform sampler2D uMap; uniform float uShadowPass; uniform float uOn; varying vec2 vUv;
vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
void main(){ vec2 u=vec2(clamp(vUv.x,.004,.996)*.5,vUv.y); float a=texture2D(uMap,u+vec2(.5,0.)).g; a=smoothstep(.04,.96,a)*uOn;
  a*=smoothstep(0.,.006,vUv.x)*smoothstep(1.,.994,vUv.x);
  if(a<.004) discard;
  if(uShadowPass>.5){ gl_FragColor=vec4(0.,a,0.,0.); return; }
  vec3 c=lin(texture2D(uMap,u).rgb); c=c*1.12+vec3(.0035,.0006,.0008); // a touch of red bounce
  gl_FragColor=vec4(c*a,a); }`;

// ---- comic page ---------------------------------------------------------------
export const panelFrag = /* glsl */`
uniform sampler2D uMap; uniform vec4 uCellA; uniform vec4 uCellB; uniform float uMixAB; varying vec2 vUv;
void main(){ vec3 a=texture2D(uMap,uCellA.xy+vUv*uCellA.zw).rgb; vec3 b=texture2D(uMap,uCellB.xy+vUv*uCellB.zw).rgb; gl_FragColor=vec4(mix(a,b,uMixAB),1.); }`;
export const wordFrag = /* glsl */`uniform sampler2D uMap; uniform float uA; varying vec2 vUv; void main(){ vec4 t=texture2D(uMap,vUv); t*=uA; if(t.a<.004) discard; gl_FragColor=t; }`;

// ---- full-screen passes ----------------------------------------------------------
export const fsVert = /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

export const motionFrag = /* glsl */`
uniform sampler2D uMap; uniform sampler2D uDepth; uniform mat4 uInv; uniform mat4 uPrev; uniform float uAmt; varying vec2 vUv;
${noise}
void main(){ float z=texture2D(uDepth,vUv).r; vec4 w=uInv*vec4(vUv*2.-1.,z*2.-1.,1.); w/=w.w; vec4 q=uPrev*w; vec2 v=vec2(0.);
  if(q.w>0.) v=(vUv-(q.xy/q.w*.5+.5))*uAmt; float l=length(v); v*=min(1.,.09/max(l,1e-5));
  vec3 c=vec3(0.); float j=hash(gl_FragCoord.xy); for(int i=0;i<14;i++) c+=texture2D(uMap,vUv+v*((float(i)+j)/14.-.5)).rgb;
  gl_FragColor=vec4(c/14.,1.); }`;

export const meltFrag = /* glsl */`
uniform sampler2D uA; uniform sampler2D uB; uniform float uP; uniform vec2 uZoom; uniform vec2 uAsp; uniform vec3 uGlow; uniform float uRedA; uniform float uRedB; uniform float uGoldA; uniform float uGoldB; uniform float uBcomic; uniform float uTime;
varying vec2 vUv;
${noise}
vec3 soft(sampler2D t,vec2 uv,float b,float zoom){
  float j=hash(gl_FragCoord.xy+b); vec3 c=vec3(0.); vec2 d=(uv-.5)*zoom;
  if(b<.01){ for(int i=0;i<12;i++) c+=texture2D(t,uv-d*((float(i)+j)/12.)).rgb; return c/12.; }
  float lod=b*6.5, r=.0011*exp2(lod); for(int i=0;i<12;i++){ float a=(float(i)+j)*2.4, k=sqrt((float(i)+.5)/12.); c+=textureLod(t,uv+vec2(cos(a),sin(a)*uAsp.x)*r*k-d*(float(i)/12.),lod).rgb; } return c/12.; }
vec3 grade(vec3 c,float red,float gold){ float l=lum(c); vec3 r=vec3(.62,.012,.018)*pow(l,.82)*1.55+vec3(.9,.10,.05)*l*l*.5; c=mix(c,r,red); return mix(c,c*vec3(1.10,1.0,.80)+vec3(.03,.016,.002),gold); }
void main(){
  float p=uP; vec3 c;
  if(p<=0.) c=grade(soft(uA,vUv,0.,uZoom.x),uRedA,uGoldA);
  else {
    float ba=smoothstep(0.,.7,p), bb=1.-smoothstep(.3,1.,p);
    vec3 a=grade(soft(uA,vUv,ba,uZoom.x),uRedA,uGoldA), b=soft(uB,vUv,bb,uZoom.y); if(uBcomic>.5) b=grade(b,uRedB,uGoldB);
    float lb=clamp(lum(textureLod(uB,vUv,4.5).rgb)*2.2,0.,1.), la=clamp(lum(textureLod(uA,vUv,5.).rgb)*2.,0.,1.);
    float m=smoothstep(0.,.55,p*1.75-.2-(1.-lb)*.55);
    float s=sin(p*3.14159); s*=s;
    c=mix(a*(1.+s*.5),b*(1.+s*.5),m);
    vec2 q=vUv-.5; float veil=.35+.65*mix(la,lb,p)+.25*exp(-dot(q,q)*5.);
    c=mix(c,c*uGlow*1.1,s*.55); c+=uGlow*s*veil*.62;
  }
  gl_FragColor=vec4(c,1.); }`;

export const brightFrag = /* glsl */`uniform sampler2D uMap; varying vec2 vUv; ${noise}
void main(){ vec3 c=min(texture2D(uMap,vUv).rgb,vec3(4.)); float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(.55,1.25,l),1.); }`;
export const raysFrag = /* glsl */`uniform sampler2D uMap; uniform vec2 uAt; varying vec2 vUv; ${noise}
void main(){ vec2 d=(vUv-uAt)*.72; float j=hash(gl_FragCoord.xy); vec3 c=vec3(0.); float w=0.; for(int i=0;i<30;i++){ float k=(float(i)+j)/30.; float f=1.-k; c+=textureLod(uMap,vUv-d*k,1.5).rgb*f; w+=f; } gl_FragColor=vec4(c/w,1.); }`;
export const blurFrag = /* glsl */`uniform sampler2D uMap; uniform vec2 uDir; varying vec2 vUv;
void main(){ vec2 r=vec2(0.); float w=0.; for(int i=-7;i<=7;i++){ float x=float(i)/3.2, g=exp(-x*x*.5); r.r+=texture2D(uMap,vUv+uDir*float(i)).r*g; r.g+=texture2D(uMap,vUv+uDir*float(i)*2.3).g*g; w+=g; } gl_FragColor=vec4(r/w,0.,1.); }`;

export const finalFrag = /* glsl */`
uniform sampler2D uMap; uniform sampler2D uRays; uniform sampler2D uBright; uniform float uRay; uniform float uBloom; uniform float uGrain; uniform float uSeed; uniform float uVig; uniform float uFade; uniform float uHi; varying vec2 vUv;
${noise}
vec3 enc(vec3 c){ return mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); }
void main(){ vec3 c=texture2D(uMap,vUv).rgb;
  if(uRay>0.) c+=texture2D(uRays,vUv).rgb*vec3(1.,.80,.52)*uRay;
  if(uBloom>0.) c+=(textureLod(uBright,vUv,2.).rgb+textureLod(uBright,vUv,3.5).rgb+textureLod(uBright,vUv,5.).rgb)*.33*uBloom;
  vec2 q=(vUv-.5)*vec2(1.25,1.); c*=1.-uVig*smoothstep(.25,.95,length(q)*1.2);
  // leave everything below the knee untouched so #D4121A stays #D4121A
  vec3 k=vec3(.80); c=mix(c,k+(1.-k)*(1.-exp(-(c-k)/(1.-k))),step(k,c));
  c=enc(c); float g=hash(gl_FragCoord.xy*.731+uSeed)+hash(gl_FragCoord.xy*.517+uSeed*1.7)-1.; c+=g*uGrain*(1.-.5*lum(c));
  gl_FragColor=vec4(c*uFade,1.); }`;
