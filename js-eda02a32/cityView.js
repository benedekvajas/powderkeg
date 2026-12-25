// How the city looks: its walls, windows, neon, screens, towers, streets and the sea. The shapes come from city.js.
import * as THREE from 'three';
import { city } from './city.js';
import { posters } from './posters.js';
import { Batch, G, mat, col } from './shapes.js';
import { rng } from './util.js';

export const power = { value: new THREE.Vector4(0, 1, 0, 0) }; // x: how far down the hill the light has come back (metres), y: 1 where there was never a cut
const time = { value: 0 }, surf = { value: null }, screens = { value: null };
const LAYERS = 19, METRES = [3, 4, 2, 3, 2.4, 2, 2, 2, 2, 2.2, 2, 2.6, 2.5, 3, 3, 2.5, 4, 5, 2.4]; // how much wall one picture covers

const COMMON = `
float h1(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float bump(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
vec3 lin(vec3 c){return pow(max(c,vec3(.0001)),vec3(2.2));}
/** 0: no electricity, 1: on. */
float current(float down,float seed){float d=power.x-down-seed*35.;return max(power.y,d<0.?0.:d<18.?step(.45,h2(vec2(floor(time*22.),seed*977.)))*1.4:1.);}
`;
/** Glass with rooms behind it: the eye's ray goes on into each room, so they have depth without any shapes. */
const PANE = near => `
vec3 pane(vec2 uv,vec4 V,vec3 N,vec3 cam,float dist,float inst,float down,out float frost){
  vec2 cell=max(V.rg*8.,vec2(.3)),g=uv/cell,i=floor(g),w=fract(g);float shop=step(.9,V.a),block=V.b*917.+inst*531.;
  float seed=h2(i+block),r2=fract(seed*17.31),r3=fract(seed*91.7),r4=fract(seed*371.3);
  float office=step(.45,h1(inst*7.7+.31))*(1.-shop),busy=h2(vec2(i.y,floor(inst*97.)+3.7)),group=h2(vec2(floor((i.x+floor(busy*9.))/(2.+floor(fract(busy*13.7)*6.))),i.y)+block);
  float on=max(shop,step(mix(seed,group,office),V.a*mix(.75,1.9*busy*busy,office)));frost=0.;
  vec3 light=r3<.52?vec3(1.,.70,.40):r3<.78?vec3(1.,.88,.70):r3<.93?vec3(.66,.84,1.):r4<.5?vec3(1.,.25,.75):vec3(.15,.95,.85);
  float tone=h1(inst*3.1+floor(busy*1.4)*.17);light=mix(light,tone<.4?vec3(.78,.90,1.):tone<.8?vec3(1.,.86,.66):vec3(1.,.74,.46),office);
  float dim=mix(.14+1.1*r2*r2,.45+.35*busy,office);
  vec3 seen=light*.44*mix(.35,1.25,smoothstep(.1,.95,w.y))*step(.16,w.y)*step(abs(w.x-.5),.46);
  ${near ? `float close=clamp((cell.x*960./max(dist,.1)-3.)/12.,0.,1.);
  if(close>0.&&on>0.){
    vec3 right=normalize(cross(vec3(0.,1.,0.),N)+vec3(.0001,0.,0.));
    vec3 d=vec3(dot(-cam,right),-cam.y,max(dot(cam,N),.03)),o=vec3(w*cell,0.),hi=vec3(cell,mix(3.2,5.5,r2));
    float tx=((d.x>0.?hi.x:0.)-o.x)/(abs(d.x)<.001?.001:d.x),ty=((d.y>0.?hi.y:0.)-o.y)/(abs(d.y)<.001?.001:d.y),tz=hi.z/d.z,t=min(tz,min(tx,ty));
    vec3 h=o+d*t,wall=mix(vec3(1.,.92,.82),vec3(.55,.66,.78),step(.6,r4));float mood=h1(block*.37+5.1);vec3 own=.5+.5*cos(6.2832*(mood+vec3(0.,.33,.67)));
    wall=mix(wall,.10+.75*own,shop*.75);
    if(t<ty||t>=tz){
      vec2 q=vec2((t>=tz?h.x:h.z+3.)/mix(.62,.34,shop),h.y/mix(.85,.5,shop)),a=floor(q)+(t>=tz?0.:40.),f=fract(q);
      float r=h2(a+seed*91.),in1=step(.12,f.x)*step(f.x,.88)*step(.06,f.y)*step(f.y,.25+.65*fract(r*7.3));
      wall=mix(wall,.2+.85*vec3(fract(r*13.1),fract(r*29.7),fract(r*53.3)),in1*step(mix(.66,.12,shop),r));wall*=1.-.6*shop*step(f.y,.06);
      wall=mix(wall,own*5.+1.,shop*step(.4,fract(mood*7.7))*step(abs(h.y-cell.y+.42),.05));
    }else if(t>=ty)wall=d.y>0.?wall*1.1+step(abs(h.x-cell.x*.5),.12)*step(.3,fract(h.z*.8))*6.:wall*vec3(.42,.30,.22);
    float zp=hi.z*mix(.3,.6,r4);vec2 b=o.xy+d.xy*(zp/d.z);
    if(zp<t*d.z){float x=b.x-cell.x*mix(.25,.75,r3)-.12*sin(time*.7+seed*40.),man=step(abs(x),.23-.07*step(1.38,b.y)-.05*step(b.y,.8))*step(b.y,1.72+.1*r2);
      float couch=step(abs(b.x-cell.x*.5),cell.x*.32)*step(b.y,.72-.3*step(abs(b.x-cell.x*.5),cell.x*.26));wall*=1.-.88*max(man*step(.45,r2+.4*shop),couch*step(.4,r4)*(1.-shop));}
    vec3 lamp=vec3(cell.x*.5,cell.y-.35,hi.z*.5),lit=wall*light*(.13+1.35/(1.+1.1*dot(h-lamp,h-lamp)));
    float open=mix(.24,.52,r4),side=abs(w.x-.5),cloth=(1.-shop)*smoothstep(open-.012,open+.012,side)*step(r2,.62),blind=(1.-shop)*step(.8,r2)*step(1.-r3*.8,w.y)*step(.35,fract(w.y*cell.y*14.));
    lit=mix(lit,light*vec3(.62,.45,.40)*(.42+.22*sin(w.x*cell.x*48.)),cloth);lit=mix(lit,light*.42,blind);seen=mix(seen,lit,close);
  }
  vec2 e=min(w,1.-w)*cell;frost=close*smoothstep(.16,0.,min(e.x,e.y)-bump(uv*9.)*.12)*.55*(1.-shop*.6);` : ''}
  float always=step(fract(seed*53.9),.16)*.5;return seen*on*mix(1.25*dim,1.5,shop)*max(always,current(down,seed))*(1.-frost*.35);
}`;
const SCREEN = `
vec3 screen(vec2 uv,vec4 V,float dist,float inst,float down){
  float tall=max(V.g*64.,.5),aspect=max(V.a*8.,.05),seed=fract(V.b+inst*7.3),show=time/6.5+seed*13.,slot=floor(show),f=fract(show),ch=floor(V.r*16.);vec2 s=vec2(uv.x,1.-uv.y);
  float row=floor(s.y*40.),slip=step(.985,h2(vec2(floor(time*9.),seed*77.)))*step(.6,h2(vec2(row,floor(time*9.))));s.x=fract(s.x+slip*.07);
  float t=clamp((f-.90)*10.,0.,1.),swap=step(h2(floor(s*vec2(aspect,1.)*14.)+slot),t),which=mod(ch*3.+(slot+swap)*5.,16.);
  vec2 q=s-.5;q*=aspect>1.?vec2(1.,1./aspect):vec2(aspect,1.);q=q*(.95+.04*sin(show*3.))+.5;
  vec2 a=(vec2(mod(which,4.),floor(which/4.))+clamp(q,.006,.994))*.25;a.y=1.-a.y;
  vec3 c=textureLod(posters,a,clamp(log2(max(dist/(tall*max(aspect,1.))*float(textureSize(posters,0).x)*.00031,1.)),0.,5.)).rgb;c*=.86+.22*smoothstep(0.,.1,abs(fract(s.y*.7-time*.23)-.5));
  vec2 g=vec2(uv.x*aspect,uv.y)*tall/.07,l=fract(g)-.5;c*=mix(1.,2.1*smoothstep(.55,.3,length(l)),clamp(1.2-dist/9.,0.,1.));
  float d=power.x-down-seed*25.,on=max(power.y,step(0.,d));c=mix(c,h2(floor(vec2(s.x*aspect,s.y)*90.)+floor(time*30.)*3.7)*vec3(.8,.95,1.2),step(d,26.)*(1.-power.y));return c*1.05*on;
}`;

/** One material for everything built: what a corner is made of travels with it, so a stretch of the city is one draw call. */
function built(lite, detail) {
  const near = !lite && detail > .5, m = lite ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ roughness: .8 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { time, power, surf, posters: screens });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 nk;attribute vec4 tint;attribute vec2 tuv;attribute vec3 lit;flat varying float vK;flat varying float vI;varying vec2 vT;varying vec4 vC;varying vec3 vL,vW,vO,vNw;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vK=floor(nk.w*127.+.5);vT=tuv;vC=tint;vL=lit*lit*1.15;vO=position;vec4 at=vec4(position,1.);vec3 nw=normal;vI=0.;
      #ifdef USE_INSTANCING
        at=instanceMatrix*at;nw=mat3(instanceMatrix)*nw;vI=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9898,78.233)))*4375.85);
      #endif
      vW=(modelMatrix*at).xyz;vNw=mat3(modelMatrix)*nw;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;flat varying float vK;flat varying float vI;varying vec2 vT;varying vec4 vC;varying vec3 vL,vW,vO,vNw;uniform float time;uniform vec4 power;uniform sampler2DArray surf;uniform sampler2D posters;
      const float METRES[${LAYERS}]=float[${LAYERS}](${METRES.map(x => x.toFixed(2)).join()});${COMMON}${PANE(near)}${SCREEN}
      vec3 shine=vec3(0.);float gloss=.8,height=0.,rise=0.;`)
      .replace('#include <color_fragment>', `
      int k=int(vK+.5);float dist=length(vViewPosition);vec3 Nw=normalize(vNw),cam=normalize(cameraPosition-vW),c=vec3(.5);vec2 tdx=dFdx(vT),tdy=dFdy(vT);float down=-vW.z;
      if(k>=14&&k<=32){float M=METRES[k-14];vec4 t=textureGrad(surf,vec3(vT/M,float(k-14)),tdx/M,tdy/M);c=t.rgb*lin(vC.rgb)*vC.a;height=t.a;rise=k==20||k==21||k==22||k==16?.02:k==25||k==23?.05:.008;gloss=k==27||k==28||k==18||k==19?.35:.82;
        if(Nw.y>.6)c=mix(c,vec3(.80,.86,.95),smoothstep(.35,.6,bump(vW.xz*.6)*.6+bump(vW.xz*3.)*.25+.2));}
      else if(k==33){float ice;shine=pane(vT,vC,Nw,cam,dist,vI,down,ice)*1.25;c=mix(vec3(.012,.016,.022),vec3(.55,.62,.70),ice);gloss=.12;}
      else if(k==34){vec3 q=lin(vC.rgb);float seed=h1(floor(vW.x/2.6)*7.+floor(vW.z/2.6)*3.1+vI),on=current(down,seed*.7);if(seed>.975)on*=.35+.65*step(.3,h2(vec2(floor(time*13.),seed*91.)));
        on*=.95+.45*pow(clamp(sin(down*.21-time*4.),0.,1.),18.);float core=pow(clamp(dot(Nw,cam),0.,1.),2.),top=max(q.r,max(q.g,q.b));shine=mix(q,q*.6+top*.42,core*.6)*(.75+vC.a*2.4)*on;c=vec3(.06);}
      else if(k==11){float on=current(down,h1(floor(vW.x/3.)+floor(vW.z/3.)*7.));shine=lin(vC.rgb)*(.5+vC.a*2.6)*on;c=vec3(.03);}
      else if(k==35){shine=screen(vT,vC,dist,vI,down);c=vec3(.02);gloss=.25;}
      else if(k==10){c=lin(vC.rgb)*vC.a*(.9+.15*bump(vT*3.));gloss=.55;}
      else{float b=bump(vO.xz*3.+vO.y*2.);c=k==0?vec3(.90,.93,.97):k==2?vec3(.34,.38,.44):k==3?vec3(.24,.13,.065)*(.8+.4*b):k==8?mix(vec3(.05,.25,.42),vec3(.35,.62,.78),b):k==9?vec3(.5,.18,.12):k==7?vec3(.2,.2,.22):vec3(.4);
        c*=mix(.35,1.,vC.r);if(k!=0&&k!=9)c=mix(c,vec3(.9,.93,.97),smoothstep(.42,.62,vC.g+(b-.5)*.35));gloss=k==2||k==8?.35:.8;}
      diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gloss;')
      .replace('#include <normal_fragment_maps>', near ? `
      if(rise>0.&&dist<40.){vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),r1=cross(py,normal),r2=cross(normal,px);float det=dot(px,r1);vec2 dh=vec2(dFdx(height),dFdy(height))*rise*(1.-smoothstep(15.,40.,dist));
        vec3 g=sign(det)*(dh.x*r1+dh.y*r2),nn=abs(det)*normal-g;if(dot(nn,nn)>1e-16)normal=normalize(nn);}` : '')
      .replace('#include <emissivemap_fragment>', `
      vec3 street=vec3(.55,.32,.62)*.10*max(power.y,step(down,power.x));
      totalEmissiveRadiance=shine+c*(vL+street*(1.-.5*Nw.y));
      if(k==33||gloss<.4){float fr=pow(1.-clamp(dot(Nw,cam),0.,1.),4.);totalEmissiveRadiance+=mix(vec3(.10,.08,.20),vec3(.03,.04,.09),clamp(reflect(-cam,Nw).y*2.,0.,1.))*(.25+fr*1.6);}`);
  };
  m.customProgramCacheKey = () => 'city' + near + lite; return m;
}
/** Lamps too small for a shape of their own: one point of light each. */
function dots() {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { px: { value: 800 }, time, power, fogd: { value: 0 } },
    vertexShader: `attribute vec4 tint;attribute float size;uniform float px,time,fogd;uniform vec4 power;varying vec4 vC;${COMMON.replace('time*22.', 'time*22.')}
      void main(){vec4 w=modelMatrix*vec4(position,1.),p=viewMatrix*w;float d=-p.z,r=size*2.*px/max(d,.5),want=max(r*3.2,2.);gl_PointSize=min(want,90.);float s=h2(floor(w.xz*1.3)+floor(w.y));
        float fade=clamp(r*3.2/2.,0.06,1.);float on=current(-w.z,s)*(.85+.15*sin(time*2.+s*40.));vC=vec4(lin(tint.rgb)*(1.+tint.a*2.6)*on*fade*exp(-fogd*fogd*d*d),1.);gl_Position=projectionMatrix*p;}`,
    fragmentShader: 'varying vec4 vC;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;float a=smoothstep(.36,.26,r)+.22*(1.-r)*(1.-r);gl_FragColor=vec4(vC.rgb*a+vec3(max(vC.r,max(vC.g,vC.b)))*.35*smoothstep(.3,.0,r),1.);}' });
  return m;
}
const GROUND = `
vec3 ground(vec2 uv,vec2 p,out vec3 shine){
  vec2 m=(fract(uv+.5)-.5)*66.,n=floor(uv+.5),way=1.-smoothstep(5.,6.2,abs(m));float road=max(way.x,way.y),big=bump(p/9.),mid=bump(p/1.3);
  vec2 lane=1.-smoothstep(.4,1.1,abs(abs(abs(m)-2.6)-.8));float slush=clamp(.45+.6*mid-.75*max(lane.x*way.x,lane.y*way.y),0.,1.);
  vec3 c=mix(vec3(.62,.68,.78)*(.8+.3*big),mix(vec3(.022,.024,.028),vec3(.30,.33,.38),slush),road);shine=vec3(0.);
  for(int k=0;k<2;k++){float across=k==1?m.y:m.x,down=(k==1?uv.x:uv.y)*66.,no=k==1?n.y+511.:n.x,on=k==1?way.y*(1.-way.x):way.x;
    for(int s=-1;s<=1;s+=2){float j=float(s),go=down*j-time*mix(9.,15.,h2(vec2(no,j+3.))),id=floor(go/26.),r=h2(vec2(id,no*7.+j));vec2 q=vec2(across-j*2.6,fract(go/26.)*26.-4.-15.*r);
      float here=step(r,.55)*on,body=step(abs(q.x),.95)*step(abs(q.y),2.2);c=mix(c,vec3(.03),body*here);float e=abs(q.x)-.65;
      shine+=here*(vec3(3.4,3.1,2.6)*exp(-(e*e+(q.y-2.1)*(q.y-2.1))*3.)*2.+vec3(4.,.2,.08)*exp(-(e*e+(q.y+2.1)*(q.y+2.1))*3.)*1.3);shine+=here*vec3(1.,.92,.78)*.4*exp(-e*e*.5-(q.y-7.)*(q.y-7.)*.06);}
    float post=down/22.,id2=floor(post),side=mod(abs(id2),2.)*2.-1.,lit=current(-p.y,h2(vec2(id2,no)));vec2 z=vec2(across-side*6.6,(fract(post)-.5)*22.);
    vec3 warm=mix(vec3(1.,.55,.22),vec3(.75,.88,1.),step(.7,h2(vec2(no,5.))));shine+=warm*lit*(.42*exp(-dot(z,z)*.03)+5.*exp(-dot(z,z)*1.6))*mix(.35,1.,step(abs(across),9.));}
  return c;
}`;
/** The city's ground: blocks under snow, streets on a grid, cars that keep driving when the lights are out, lamps that do not. */
function street() {
  const m = new THREE.MeshLambertMaterial(); m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { time, power });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 tuv;varying vec2 vT;varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT=tuv;vW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vT;varying vec3 vW;uniform float time;uniform vec4 power;vec3 shine;${COMMON}${GROUND}`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb=ground(vT,vW.xz,shine);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=shine+diffuseColor.rgb*vec3(.55,.35,.6)*.10;');
  }; return m;
}
/** The bay at night: two sets of ripples across each other, thin ice drifting between. */
function water() {
  const m = new THREE.MeshBasicMaterial(); m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { time, power });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;uniform float time;uniform vec4 power;${COMMON}
      float sea(vec2 q){return bump(q*.21+vec2(time*.34,time*.11))*1.3+bump(q*.63+vec2(-time*.42,time*.51))*.5+bump(q*.047+time*.05)*3.2;}`)
      .replace('#include <color_fragment>', `vec2 p=vW.xz;float d=length(cameraPosition-vW),far=clamp(d/600.,0.,1.),h=sea(p),hx=sea(p+vec2(.35,0.)),hy=sea(p+vec2(0.,.35));vec3 cam=normalize(cameraPosition-vW);
      vec3 N=normalize(vec3(vec2(h-hx,h-hy)/.35*mix(.16,.05,far),1.)).xzy,r=reflect(-cam,N);float fr=.03+.97*pow(1.-clamp(dot(N,cam),0.,1.),5.),floe=smoothstep(.62,.68,bump(p/16.+time*.01)*.7+bump(p/3.3)*.3)*(1.-smoothstep(60.,420.,d)*.75);
      vec3 sky=mix(vec3(.16,.30,.42),vec3(.02,.04,.11),smoothstep(0.,.5,max(r.y,0.)));float glint=pow(max(dot(r,normalize(vec3(.35,.62,-.7))),0.),220.);
      vec3 pier=vec3(1.,.35,.7)*.5*pow(bump(vec2(p.x*.05,3.)),3.)*smoothstep(500.,40.,d);
      diffuseColor.rgb=mix(vec3(.004,.012,.02)+sky*fr*1.3+vec3(.8,.9,1.)*glint*2.+pier*fr*3.,vec3(.42,.5,.6)*.7,floe);`);
  }; return m;
}

// ---- Things that are not in the builder: small models, all of them merged into the stretch -------------------------------
const NAMES = ['aircon', 'aircon', 'block', 'block', 'car', 'young', 'young', 'young', 'fir0', 'fir1', 'fir2', 'hydrant', 'floods', 'pole', 'pole', 'pole', 'wall', 'lamp', 'box1', 'box2'], TALL = { young: 2.6, fir0: 18.9, fir1: 14, fir2: 14.4 };
const sn = col('#e8f1fc'), dark = col('#1b222e'), grey = col('#8c96a3');
const MODELS = {
  aircon(b, m) { const a = (x, y, z, X, Y, Z, c) => b.add(G.box, m.clone().multiply(mat(x, y, z, 0, X, Y, Z)), c); a(0, .32, .2, .92, .62, .34, col('#b9bfc6')); a(-.12, .32, .375, .5, .5, .02, dark); a(0, .66, .2, .96, .07, .4, sn); a(0, -.04, .16, .7, .05, .3, dark); },
  block(b, m) { for (const [y, h, d] of [[.1, .22, .6], [.42, .5, .34], [.72, .2, .22]]) b.add(G.box, m.clone().multiply(mat(0, y, 0, 0, 1.55, h, d)), grey); b.add(G.box, m.clone().multiply(mat(0, .85, 0, 0, 1.5, .1, .26)), sn); b.add(G.box, m.clone().multiply(mat(0, .5, .176, 0, 1.2, .12, .01)), col('#ff8a2a')); },
  hydrant(b, m) { const r = col('#c8342a'); b.add(G.cyl, m.clone().multiply(mat(0, .35, 0, 0, .13, .7, .13)), r); b.add(G.orb, m.clone().multiply(mat(0, .72, 0, 0, .15)), r); b.add(G.cyl, m.clone().multiply(mat(0, .48, 0, 0, .07, .46, .07, 0, Math.PI / 2)), r); b.add(G.box, m.clone().multiply(mat(0, .87, 0, 0, .22, .06, .22)), sn); },
  floods(b, m) { for (const x of [-.4, .4]) b.add(G.cyl6, m.clone().multiply(mat(x * .5, .8, 0, 0, .04, 1.7, .04, 0, x * .3)), dark); for (const x of [-.42, 0, .42]) b.add(G.box, m.clone().multiply(mat(x, 1.75, 0, 0, .36, .3, .16)), dark); },
  pole(b, m) { b.add(G.cyl, m.clone().multiply(mat(0, 4, 0, 0, .13, 8.4, .13)), col('#4b3a2e')); for (const y of [7.2, 7.8]) b.add(G.box, m.clone().multiply(mat(0, y, 0, 0, 1.9, .12, .12)), col('#3f3128')); for (const x of [-.8, -.3, .3, .8]) b.add(G.cyl6, m.clone().multiply(mat(x, 7.98, 0, 0, .05, .2, .05)), grey); b.add(G.cyl, m.clone().multiply(mat(.3, 6.2, .1, 0, .22, .8, .22)), grey); },
  wall(b, m) { b.add(G.box, m.clone().multiply(mat(0, 0, .12, 0, .24, .16, .22)), dark); },
  lamp(b, m) { b.add(G.cyl, m.clone().multiply(mat(0, 1.7, 0, 0, .05, 3.5, .05)), dark); b.add(G.cyl, m.clone().multiply(mat(0, .25, 0, 0, .11, .5, .11)), dark); b.add(G.box, m.clone().multiply(mat(0, 3.42, 0, 0, .62, .05, .05)), dark); for (const x of [-.25, .25]) b.add(G.cone, m.clone().multiply(mat(x, 3.6, 0, 0, .15, .12, .15)), dark); },
  box1(b, m) { b.add(G.box, m.clone().multiply(mat(0, .6, 0, 0, .9, 1.2, .45)), col('#5d6b62')); b.add(G.box, m.clone().multiply(mat(0, 1.24, 0, 0, .96, .1, .5)), sn); },
  box2(b, m) { b.add(G.box, m.clone().multiply(mat(0, .5, 0, 0, 1.2, 1, .5)), col('#6d7480')); b.add(G.box, m.clone().multiply(mat(0, .5, .26, 0, .02, .9, .01)), dark); b.add(G.box, m.clone().multiply(mat(0, 1.04, 0, 0, 1.26, .1, .56)), sn); },
};

/** A mesh of the builder's as the graphics card wants it. */
function sheet(d) {
  const g = new THREE.BufferGeometry(), n = new THREE.BufferAttribute(d.nk, 4, true); g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setAttribute('normal', n); g.setAttribute('nk', n);
  g.setAttribute('tint', new THREE.BufferAttribute(d.col, 4, true)); g.setAttribute('tuv', new THREE.BufferAttribute(d.uv, 2)); g.setAttribute('lit', new THREE.BufferAttribute(d.lit, 4, true)); g.setIndex(new THREE.BufferAttribute(d.idx, 1)); return g;
}
function points(d, m) {
  const n = d.length / 8; if (!n) return null; const p = new Float32Array(n * 3), s = new Float32Array(n), c = new Float32Array(n * 4); for (let i = 0; i < n; i++) { p.set(d.subarray(i * 8, i * 8 + 3), i * 3); s[i] = d[i * 8 + 3]; c.set(d.subarray(i * 8 + 4, i * 8 + 8), i * 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('size', new THREE.BufferAttribute(s, 1)); g.setAttribute('tint', new THREE.BufferAttribute(c, 4)); return new THREE.Points(g, m);
}
const COATS = ['#ff5a1f', '#ffd23d', '#19b8c8', '#e8f0f7', '#4a78b8', '#d72c4f', '#7bd33a', '#8a4fd0'].map(col), q4 = new THREE.Quaternion(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), m4 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);

/** Everything that is drawn for the city, on top of the snow, ramps and rails that every course has. */
export class CityView {
  constructor(scene, mats, detail, lite, phone) {
    Object.assign(this, { scene, mats, detail, lite, phone }); this.built = built(lite, detail); this.dots = dots(); this.group = new THREE.Group(); scene.add(this.group); this.sets = []; this.at = new THREE.Vector3(1e9, 0, 0); this.pictures();
  }
  /** The pictures on walls and screens. The walls start in plain colours until theirs are there. */
  pictures() {
    if (!screens.value) { const t = screens.value = new THREE.CanvasTexture(posters(this.lite ? 128 : this.detail > 1 ? 512 : 256)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; }
    if (surf.value) return; const n = 512, data = new Uint8Array(n * n * 4 * LAYERS).fill(150), t = surf.value = new THREE.DataArrayTexture(data, n, n, LAYERS);
    t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; let have = 0;
    const put = d => { data.set(d.data, d.texture * n * n * 4); d.data = null; if (++have === LAYERS) { t.needsUpdate = true; city.textures.length = 0; } }; t.needsUpdate = true; city.onTexture = put; city.textures.forEach(d => d.data && put(d));
  }
  /** The ground below and the towers around, once their shapes are there. */
  around() {
    if (this.done || !city.ready || city.failed) return; this.done = true; const st = street(), wt = water();
    for (const d of city.streets) { const m = new THREE.Mesh(sheet(d), d.street < 0 ? wt : st); m.position.set(...d.org); if (d.street < 0) m.renderOrder = -1; this.group.add(m); }
    const T = city.towers, n = T.length / 6, by = Array.from({ length: 20 }, () => []); for (let i = 0; i < n; i++) by[T[i * 6]].push(i);
    this.towers = Array.from({ length: n }, (_, i) => ({ v: T[i * 6], x: T[i * 6 + 1], y: T[i * 6 + 2], z: T[i * 6 + 3], m: new THREE.Matrix4().compose(p3.set(T[i * 6 + 1], T[i * 6 + 2], T[i * 6 + 3]), q4.setFromAxisAngle(UP, T[i * 6 + 4]), s3.setScalar(T[i * 6 + 5])) }));
    for (const lod of [0, 1]) for (let v = 0; v < 20; v++) { const d = city.lods[lod][v], m = new THREE.InstancedMesh(sheet(d), this.built, by[v].length); m.count = 0; m.frustumCulled = false; m.userData.v = v; this.group.add(m); (this.sets[lod] ||= [])[v] = m; }
    this.group.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false; });
  }
  /** Which towers are drawn, and how finely. Looked at again after every few metres. */
  show(cam, view) {
    time.value = this.mats.time?.value ?? time.value; this.around(); if (!this.towers) return; this.group.visible = true; const P = cam.position, e = cam.matrixWorld.elements, l0 = Math.hypot(e[8], e[10]) || 1, fx = -e[8] / l0, fz = -e[10] / l0;
    if (P.distanceToSquared(this.at) < 144 && fx * this.fx + fz * this.fz > .995) return; this.at.copy(P); this.fx = fx; this.fz = fz;
    const wide = Math.cos(Math.min(1.5, Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect) + .22)); // half the view, and a little for what turns into it before the next look
    const near = (this.lite ? 0 : this.detail > 1 ? 330 : this.detail > .8 ? 220 : 110) ** 2, far = Math.max(700, view * (this.phone ? .85 : 1.25)) ** 2, count = [new Array(20).fill(0), new Array(20).fill(0)];
    for (const t of this.towers) { const d = (t.x - P.x) ** 2 + (t.z - P.z) ** 2; if (d > far) continue; if (d > 14400 && (t.x - P.x) * fx + (t.z - P.z) * fz + 30 < wide * Math.sqrt(d)) continue; const l = d < near ? 0 : 1; this.sets[l][t.v].setMatrixAt(count[l][t.v]++, t.m); }
    for (const l of [0, 1]) for (const m of this.sets[l]) { m.count = count[l][m.userData.v]; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; }
  }
  /** Add one stretch to its group. */
  attach(g, i, geo) {
    const d = city.parts[i]; if (!d) return; const m = new THREE.Mesh(sheet(d), this.built); m.position.set(...d.org); m.updateMatrix(); m.castShadow = !this.lite; m.receiveShadow = !this.lite; g.add(m);
    const pt = points(d.dots, this.dots); if (pt) { pt.position.set(...d.org); pt.updateMatrix(); g.add(pt); }
    const b = new Batch(), trees = [], cars = [], T = d.things, r = rng(90 + i);
    for (let k = 0; k < T.length; k += 9) { const n = NAMES[T[k]]; m4.compose(p3.set(T[k + 1], T[k + 2], T[k + 3]), q4.set(T[k + 4], T[k + 5], T[k + 6], T[k + 7]), s3.setScalar(T[k + 8])); if (TALL[n]) trees.push(m4.clone().scale(s3.setScalar(TALL[n] / 7))); else if (n === 'car') cars.push(m4.clone()); else MODELS[n]?.(b, m4); }
    const x = b.mesh(this.mats.solid); if (x) { x.receiveShadow = true; x.castShadow = this.detail > 1; g.add(x); }
    const put = (list, ge, ma, shadow) => { if (!list.length) return null; const o = new THREE.InstancedMesh(ge, ma, list.length); list.forEach((k, j) => o.setMatrixAt(j, k)); o.castShadow = shadow; o.computeBoundingSphere(); g.add(o); return o; };
    put(trees, geo.pineN, this.mats.tree, true); put(cars, geo.car, this.mats.solid, true);
    const Q = d.people, folk = [], every = this.lite ? 4 : this.detail < .8 ? 2 : 1; for (let k = 0; k < Q.length; k += 6 * every) folk.push(new THREE.Matrix4().compose(p3.set(Q[k], Q[k + 1], Q[k + 2]), q4.setFromAxisAngle(UP, Q[k + 3]), s3.setScalar(Q[k + 4])));
    const c = put(folk, geo.person, this.mats.crowd, false); if (c) folk.forEach((_, j) => c.setColorAt(j, COATS[r() * 8 | 0]));
  }
  tick(t, px, fog) { time.value = t; this.dots.uniforms.px.value = px; this.dots.uniforms.fogd.value = fog; }
  hide() { this.group.visible = false; }
  dispose() { this.group.removeFromParent(); this.group.traverse(o => { if (o.isMesh) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); this.built.dispose(); this.dots.dispose(); }
}
/** The lamps along a stretch and its neighbours, for the light on the snow. */
export const lampsNear = i => { const L = []; for (const k of [i - 1, i, i + 1]) { const a = city.parts[k]?.lamps; if (a) for (let j = 0; j < a.length; j += 8) L.push({ x: a[j], y: a[j + 1], z: a[j + 2], c: new THREE.Color(a[j + 3], a[j + 4], a[j + 5]).multiplyScalar(a[j + 7]), r: a[j + 6] }); } return L; };
