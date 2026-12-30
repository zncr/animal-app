// The shader programs for the cut-open ground. BAKE paints one repeating stone picture for each rock, once, at the start.
// FACE draws the whole face of the cut from them, dot by dot. HOLE draws the drilled holes and the steel inside them.
export const KINDS = ['soil', 'clay', 'sand', 'shale', 'lime', 'salt', 'dolo', 'granite'];
export const QUAD = 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const NOISE = `
float hs(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 hs2(vec2 p){ float n=hs(p); return vec2(n,hs(p+n+7.7)); }
float vn(vec2 p,vec2 per){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); vec2 a=mod(i,per), b=mod(i+1.,per); return mix(mix(hs(a),hs(vec2(b.x,a.y)),f.x),mix(hs(vec2(a.x,b.y)),hs(b),f.x),f.y); }
float fb(vec2 p,vec2 per){ float v=0., a=.5; for(int k=0;k<5;k++){ v+=a*vn(p,per); p*=2.; per*=2.; a*=.5; } return v; }
// x: how near the edge between two cells, y: how near the middle of one, z: a number of its own
vec3 cell(vec2 p,vec2 per){ vec2 i=floor(p), f=fract(p); float a=9., b=9., id=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), w=mod(i+g,per), o=g+.15+.7*hs2(w)-f; float d=dot(o,o); if(d<a){ b=a; a=d; id=hs(w+3.1); } else if(d<b) b=d; } return vec3(sqrt(b)-sqrt(a),sqrt(a),id); }`;
export const BAKE = `precision highp float; in vec2 vUv; out vec4 o; uniform float uKind,uPart; ${NOISE}
// How far the stone stands out, 0 to 1
float high(vec2 u){ int k=int(uKind+.5); float w=fb(u*4.,vec2(4.)), g=fb(u*48.,vec2(48.));
  if(k==0){ vec3 c=cell(u*14.+w*.6,vec2(14.)); return .34*w+.2*g+.42*step(.62,c.z)*smoothstep(.42,.1,c.y); }
  if(k==1){ vec3 c=cell(u*vec2(5.,7.)+w*.5,vec2(5.,7.)); return .5+.22*fb(u*vec2(3.,18.),vec2(3.,18.))+.1*g-.42*smoothstep(.07,.0,c.x)*step(.35,vn(u*4.+9.,vec2(4.))); }
  if(k==2){ float set=floor(u.y*4.+.35*w), s=mix(-1.,1.,step(.5,fract(set*.5))); float l=sin((u.y*26.+s*u.x*5.+w*2.2)*6.2832); return .46+.17*l*(.5+w)+.3*g+.12*vn(u*160.,vec2(160.)); }
  if(k==3){ float y=u.y*30.+w*2.4, r=floor(y), f=fract(y); float n=vn(vec2(u.x*7.,mod(r,30.)),vec2(7.,30.)); float j=smoothstep(.0,.16,f)*smoothstep(1.,.72,f); return .16+.52*n*j+.16*g+.14*j; }
  if(k==4){ float y=u.y*7.+w*1.1, r=mod(floor(y),7.), f=fract(y); vec3 q=cell(vec2(u.x*5.,u.y*6.)+w*1.3,vec2(5.,6.)), c=cell(u*30.,vec2(30.)); float bed=smoothstep(.0,.10,min(f,1.-f)+.05*g), crack=smoothstep(.0,.05,q.x+.05*(1.-step(.45,q.z))); return bed*mix(.62,1.,crack)*(.42+.34*w+.1*hs(vec2(r,2.)))+.24*g-.16*step(.88,c.z)*smoothstep(.36,.1,c.y); }
  if(k==5){ vec3 c=cell(u*11.+w*.3,vec2(11.)), d=cell(u*23.+4.,vec2(23.)); return .36+.13*c.z+.03*smoothstep(.0,.2,c.x)+.12*d.z+.30*w+.10*fb(u*vec2(3.,12.),vec2(3.,12.))+.07*g; }
  if(k==6){ vec3 c=cell(vec2(u.x*4.+u.y*2.,u.y*5.)+w*.7,vec2(4.,5.)); float v=abs(fb(u*5.+3.,vec2(5.))-.5); return .3+.42*w+.24*g+.12*c.z-.5*smoothstep(.05,.0,c.x)-.16*smoothstep(.03,.0,v); }
  vec3 c=cell(u*20.,vec2(20.)), d=cell(u*46.+1.,vec2(46.)); float v=abs(fb(u*3.+5.,vec2(3.))-.5); return .32+.2*c.z+.16*d.z+.24*w-.42*smoothstep(.022,.0,v);
}
vec3 colour(vec2 u,float h){ int k=int(uKind+.5); float w=fb(u*3.+2.,vec2(3.)), g=vn(u*150.,vec2(150.)), t=vn(u*vec2(2.,9.),vec2(2.,9.)); vec3 c;
  if(k==0){ vec3 q=cell(u*14.+fb(u*4.,vec2(4.))*.6,vec2(14.)); c=mix(vec3(.085,.052,.03),vec3(.17,.112,.066),w); c=mix(c,mix(vec3(.085,.074,.06),vec3(.15,.12,.085),q.z),step(.62,q.z)*smoothstep(.4,.2,q.y)); }
  else if(k==1) c=mix(vec3(.15,.072,.04),vec3(.27,.145,.08),t)*(.85+.3*w);
  else if(k==2) c=mix(vec3(.21,.115,.05),vec3(.42,.265,.125),clamp(h*1.1,0.,1.))*(.84+.3*w)*(.9+.2*g);
  else if(k==3) c=mix(vec3(.045,.053,.062),vec3(.135,.148,.16),h)*(.8+.45*t);
  else if(k==4) c=mix(vec3(.12,.105,.08),vec3(.34,.315,.255),h)*(.75+.5*w);
  else if(k==5) c=mix(vec3(.27,.17,.15),vec3(.55,.45,.41),h)*(.7+.5*w);
  else if(k==6) c=mix(vec3(.12,.095,.068),vec3(.29,.245,.185),h)*(.82+.36*t);
  else { vec3 q=cell(u*20.,vec2(20.)), d=cell(u*46.+1.,vec2(46.)); c=q.z<.42?vec3(.36,.15,.12):q.z<.72?vec3(.33,.29,.27):vec3(.2,.095,.085); c=mix(c,vec3(.025),step(.8,d.z)*smoothstep(.45,.25,d.y)); c=mix(c,vec3(.55,.5,.46),step(d.z,.1)*smoothstep(.4,.2,d.y))*(.7+.5*w); }
  return c; }
void main(){ float h=high(vUv); if(uPart<.5){ o=vec4(sqrt(colour(vUv,h)),clamp(h,0.,1.)); return; } float e=1./512., a=high(vUv+vec2(e,0.))-high(vUv-vec2(e,0.)), b=high(vUv+vec2(0.,e))-high(vUv-vec2(0.,e)); vec2 n=vec2(-a,b)*7.; o=vec4(clamp(n*.5/(1.+length(n)*.35)+.5,0.,1.),g0(h),1.); }`.replace('void main(){ float h=high', 'float g0(float h){ return smoothstep(.0,.5,h); }\nvoid main(){ float h=high');

export const FACE = `precision highp float; precision highp int; precision highp sampler2DArray; in vec2 vUv; out vec4 o;
uniform vec2 uRes; uniform vec3 uView; uniform float uT,uDeep,uWide,uSdfH,uPx,uLand; uniform float uBase[16],uStep[16]; uniform int uKind[16],uN;
uniform sampler2D uTops,uSdf,uSeen,uCells,uFuzz; uniform sampler2DArray uAlb,uNor;
uniform vec4 uMain,uBand,uFault,uBit,uScan,uScan2,uBox;
float top[17]; int at; float dTop,dLow;
void layers(vec2 p){ float u=(p.x+1200.)/4000.; for(int r=0;r<4;r++){ vec4 v=texture(uTops,vec2(u,(float(r)+.5)/4.)); for(int c=0;c<4;c++) top[r*4+c]=uBase[r*4+c]+v[c]; } top[0]=0.; top[16]=1e6; at=0; for(int k=1;k<uN;k++) if(p.y>=top[k]) at=k; dTop=p.y-top[at]; dLow=(at+1<uN?top[at+1]:1e6)-p.y; }
// Metres outside a pocket, below 0 inside it
float arch(vec2 p,vec4 m,float sag){ vec2 q=vec2((p.x-m.x)/m.z,0.); q.y=(p.y-m.y-sag*q.x*q.x)/m.w; float e=length(q); return e*(e-1.)/max(1e-4,length(vec2(q.x/m.z,q.y/m.w))); }
vec3 stone(int k,vec2 q,vec2 dx,vec2 dy,out vec3 n,out float h){ float K=float(k); vec4 a=textureGrad(uAlb,vec3(q/230.,K),dx/230.,dy/230.); vec2 r=mat2(.8,.6,-.6,.8)*q/610.; vec4 b=textureGrad(uAlb,vec3(r,K),mat2(.8,.6,-.6,.8)*dx/610.,mat2(.8,.6,-.6,.8)*dy/610.); vec3 m=textureGrad(uNor,vec3(q/230.,K),dx/230.,dy/230.).xyz; n=vec3((m.xy-.5)*2.6,1.); h=a.a; vec3 c=a.rgb*a.rgb; return c*mix(1.,dot(b.rgb*b.rgb,vec3(.333))/max(.02,dot(c,vec3(.333))),.3)*(.45+.55*m.z)*1.25; }
float fz(vec2 p){ return texture(uFuzz,p).r; }
vec3 unknown(vec2 p,vec2 w){ // what the scans show, and the dark where they show nothing
  float lev=uScan.x, haze=fz(p/900.)*.6+fz(p/260.)*.4; vec3 c=mix(vec3(.010,.013,.016),vec3(.022,.028,.033),haze); float amp=0.;
  if(lev>1.5){ float fine=step(2.5,lev), L=mix(25.,12.,fine), wob=(fz(vec2(p.x/420.,p.y/160.))-.5)*mix(46.,9.,fine); for(int k=1;k<uN;k++){ float z=(p.y+wob-top[k])/L; if(abs(z)<3.4) amp+=uStep[k]*(1.-2.*z*z)*exp(-z*z); }
    float s=fz(vec2(p.x/310.,p.y/34.)+.37)+fz(vec2(p.x/120.,p.y/17.))*.6-.8; amp+=s*mix(.75,.4,fine); amp*=.93+.07*sin(p.x*6.2832/mix(17.,9.,fine)); amp*=.78+.44*fz(vec2(p.x/90.,p.y/400.)); amp*=mix(.62,1.,fine);
    c=mix(vec3(.013,.019,.024),amp>0.?vec3(.21,.225,.215):vec3(.006,.045,.062),clamp(abs(amp)*.8,0.,1.)); }
  if(lev>.5){ vec2 q=(w-uScan.yz)/vec2(uScan.w+uScan2.x,uScan2.z); float r=length(q)+(haze-.5)*mix(.75,.12,clamp((lev-1.)*.5,0.,1.)), g=exp(-r*r*mix(2.2,1.5,step(2.5,lev))); vec3 hot=mix(vec3(.10,.19,.24),vec3(1.,.40,.055),uScan2.y); c+=hot*g*(lev<1.5?.34:.30+.85*max(0.,amp)); }
  if(lev>2.5&&uScan2.w<.5&&p.x>0.&&p.x<uWide){ vec4 s=texture(uSdf,vec2(p.x/uWide,p.y/uSdfH)); if(s.a>.5){ float px=uPx/uView.z; float a=(.5-s.r)*80., b=(.5-s.g)*80., h=.5+.5*sin((p.x+p.y)*uView.z/uPx*.8); vec3 t=s.b<.5?vec3(1.,.72,.16):vec3(.16,.62,.85); c+=t*(smoothstep(1.6*px,.4*px,abs(a))*.75+step(a,0.)*(.07+.07*h)); c+=vec3(.95,.22,.13)*(smoothstep(1.6*px,.4*px,abs(b))*.7+step(b,0.)*(.07+.08*h)); } }
  return c; }
float pine(float x,float s){ float i=floor(x/s), a=fract(sin(i*91.7)*437.5), f=abs(fract(x/s)-.5)*2.; return (1.-f)*s*(1.2+1.9*a)*(1.-.35*step(.5,fract((1.-f)*4.))); }
vec3 heaven(vec2 w,vec2 s){ // the sky and far hills, in dots of the screen
  float y=-w.y*uView.z/uPx, x=(w.x-uView.x)*uView.z/uPx, W=uRes.x/uPx, f=clamp(y/max(260.,uRes.y/uPx*.8),0.,1.); vec3 c=mix(vec3(.52,.20,.06),vec3(.11,.135,.16),smoothstep(0.,.34,f)); c=mix(c,vec3(.010,.024,.042),smoothstep(.16,1.,f)); vec2 sun=vec2(-W*.24,34.); float d=length(vec2(x,y)-sun); c+=vec3(1.,.50,.16)*(exp(-d/50.)*.9+exp(-d/230.)*.28)+vec3(1.,.86,.62)*smoothstep(17.,14.,d)*2.2;
  vec2 q=vec2(x*.0011+uT*.0011+uView.x*.0001,y*.0052); float k=fz(q)*.55+fz(q*2.7+.3)*.3+fz(q*6.1)*.15; k=smoothstep(.47,.74,k)*smoothstep(8.,80.,y); c=mix(c,mix(vec3(.030,.034,.045),vec3(.85,.30,.10),smoothstep(420.,20.,d)*.8+.06),k*.75);
  for(int n=0;n<3;n++){ float N=float(n), X=x+uView.x*uView.z/uPx*(.05+.12*N)+N*431.; float r=mix(74.,17.,N*.5)*(.35+1.1*fz(vec2(X*mix(.0007,.0016,N*.5),.13+N*.31)))+(n==2?pine(X,9.)*.8+pine(X+4.,14.)*.55:n==1?pine(X,5.)*.6:0.); vec3 h=mix(vec3(.15,.085,.065),vec3(.004,.007,.006),N*.5); h+=vec3(.35,.12,.03)*exp(-length(vec2(x-sun.x,y-10.))/190.)*(1.-N*.42); c=mix(c,h,smoothstep(-.8,.8,r-y)); }
  float g=11.+3.*fz(vec2(w.x*.02,.2))+3.5*fract(sin(floor(w.x*uView.z/uPx*.8)*12.98)*43758.5); vec3 gr=mix(vec3(.010,.013,.004),vec3(.075,.060,.016),fz(vec2(w.x*.011,y*.02))*clamp(y/12.,0.,1.)); c=mix(c,gr,smoothstep(0.,1.5,g-y)); return c; }
vec3 film(vec3 c){ c*=1.12; return pow(clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.),vec3(1./2.2)); }
void main(){
  vec2 s=vec2(vUv.x-.5,.5-vUv.y)*uRes, w=uView.xy+s/uView.z; vec3 c;
  if(w.y<0.){ c=heaven(w,s); }
  else {
    vec2 p=w; float crack=1e3; if(uFault.w!=0.){ float f=w.x-uFault.x-(w.y-uFault.y)*uFault.z; f+=(fz(vec2(w.y/140.,.5))-.5)*9.; if(f>0.) p.y-=uFault.w; crack=abs(f); }
    p.y=max(p.y,0.); vec2 dx=vec2(1./uView.z,0.), dy=vec2(0.,1./uView.z); layers(p); bool land=w.x>0.&&w.x<uWide&&w.y<uDeep;
    float m=land?texture(uSeen,w/vec2(uWide,uDeep)).r:0.; m=max(m,uScan2.w*step(.5,uScan2.w)); float rough=fz(w/64.)*.6+fz(w/23.)*.4; float see=smoothstep(.40,.60,m+(rough-.5)*.34*(1.-uScan2.w)); if(w.y<30.) see=max(see,smoothstep(30.,16.,w.y+rough*8.));
    vec3 dark=vec3(0.); if(see<.995) dark=unknown(p,w);
    if(see>.004){
      int k=uKind[at]; vec3 n; float h; vec3 a=stone(k,vec2(w.x+float(at)*71.,dTop),dx,dy,n,h); float gloss=.12, wet=0.; vec3 glow=vec3(0.);
      // Every layer is a ledge: a lit upper lip, and a shadow under the one above
      float lip=exp(-dTop/3.2), sh=exp(-dTop/9.); n.y+=lip*.9-exp(-dLow/3.5)*.7; a*=1.-.55*sh*step(1.,float(at)); 
      vec4 S=land?texture(uSdf,vec2(p.x/uWide,p.y/uSdfH)):vec4(0.); float px=1.5/uView.z;
      if(S.g>.44){ vec2 e=vec2(4./uWide,4./uSdfH), uv=vec2(p.x/uWide,p.y/uSdfH); vec2 gr=vec2(texture(uSdf,uv+vec2(e.x,0.)).g-texture(uSdf,uv-vec2(e.x,0.)).g,texture(uSdf,uv+vec2(0.,e.y)).g-texture(uSdf,uv-vec2(0.,e.y)).g); float d=(S.g-.5)*80.; vec3 n2; float h2; vec3 b=stone(7,p*1.35+19.,dx*1.35,dy*1.35,n2,h2); float on=smoothstep(-px,px,d+(h2-.4)*3.); n2.xy+=vec2(-gr.x,gr.y)*9.*exp(-max(d,0.)/11.); a=mix(a*(1.-.6*exp(-max(-d,0.)/6.)),b,on); n=mix(n,n2,on); gloss=mix(gloss,.35,on); }
      float dm=arch(p,uMain,uBand.x), dp=(.5-S.r)*80., din=min(dm,dp);
      if(din<16.){ float kind=dm<dp?uBand.w:(S.b<.5?1.:2.); if(dm<dp&&uBand.w<.5){ if(p.y<uBand.y) kind=1.; else if(p.y>uBand.z) kind=2.; } float inn=smoothstep(px,-px,din), left=1.;
        if(dm<dp&&kind<.5){ left=texture(uCells,(vec2(w.x,w.y)-uBox.xy)/uBox.zw).r; }
        vec2 fl=w/85.; float r1=fz(fl+vec2(uT*.010,uT*.004)), r2=fz(fl*2.3-vec2(uT*.013,-uT*.006)); vec3 wv=vec3((r1-.5)*1.5,(r2-.5)*1.5,1.);
        if(kind<.5){ vec3 oil=a*vec3(.05,.03,.018)+vec3(.0035,.0022,.0013); a=mix(a,mix(a*.95+vec3(.02,.015,.008),oil,left),inn); n=mix(n,normalize(n)*.5+wv*.8,inn*.8*left); gloss=mix(gloss,.95,inn*left); wet=inn*left; glow+=vec3(1.,.42,.06)*(inn*exp(din/4.)*.5+(1.-inn)*exp(-din/5.)*.10)*(.35+.65*left); }
        else if(kind<1.5){ float puff=fz(w/110.+vec2(0.,uT*.045))*.6+fz(w/41.+vec2(.2,uT*.09))*.4; a=mix(a,a*vec3(1.05,.9,.45),inn); glow+=inn*vec3(.95,.62,.10)*(.04+.42*smoothstep(.42,.8,puff))+vec3(1.,.72,.2)*(inn*exp(din/5.)*.5); }
        else { float ca=pow(1.-abs(r1-r2)*2.2,7.); a=mix(a,a*vec3(.16,.42,.55)+vec3(.0,.012,.02),inn); n=mix(n,n*.6+wv*.6,inn); gloss=mix(gloss,1.3,inn); glow+=inn*vec3(.05,.34,.46)*(.08+.55*max(ca,0.))+vec3(.1,.6,.8)*inn*exp(din/4.)*.28; }
        if(dm<dp&&uBand.w<.5){ glow+=inn*vec3(.9,.8,.5)*smoothstep(1.6/uView.z*uPx,0.,abs(p.y-uBand.y))*.4+inn*vec3(.3,.75,.9)*smoothstep(1.6/uView.z*uPx,0.,abs(p.y-uBand.z))*.5; } }
      a*=1.-.8*smoothstep(4.5,.5,crack); n.x+=smoothstep(9.,2.,crack)*.8; n=normalize(n);
      vec3 L=normalize(vec3(-.5,.62,.52)); float day=mix(1.,.30,smoothstep(0.,700.,w.y))*uLand; vec3 li=vec3(1.,.86,.68)*max(dot(n,L),0.)*1.9*day+vec3(.16,.20,.25)*(.55+.45*n.y)*day*1.5+.02;
      vec3 v=vec3(0.,0.,1.); vec3 spec=vec3(1.,.85,.65)*pow(max(dot(n,normalize(L+v)),0.),42.)*gloss*day*.7;
      if(uBit.w>0.){ vec3 l=vec3(uBit.x-w.x,w.y-uBit.y,uBit.z*.30); float d=length(l); l/=d; float at2=1./(1.+pow(d/(uBit.z*.52),2.6)); vec3 lamp=vec3(1.,.74,.46)*uBit.w*at2; li+=lamp*max(dot(n,l),0.)*2.5; spec+=lamp*pow(max(dot(n,normalize(l+v)),0.),30.)*gloss*.9; }
      c=a*li+spec+glow*(.45+.55*day); c=mix(dark,c,see); c+=vec3(1.,.55,.2)*see*(1.-see)*.16*(1.-uScan2.w);
    } else c=dark;
    if(!land){ c=mix(vec3(dot(c,vec3(.33))),c,.35)*.30; }
    // The edge of your land, as a row of dashes
    float e=min(min(abs(w.x),abs(w.x-uWide)),w.y<uDeep+4.?abs(w.y-uDeep):1e3); if(w.x>-3.&&w.x<uWide+3.&&w.y<uDeep+3.&&uScan2.w<.5&&e*uView.z<uPx*.8&&fract((w.x+w.y)*uView.z/uPx/16.)<.55) c=mix(c,vec3(.85,.78,.66),.5);
    c*=1.-.6*exp(-w.y*uView.z/uPx/9.)*step(0.,w.y);
  }
  vec2 z=vUv-.5; c*=1.-dot(z,z)*.85; c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23))+uT)*43758.5)-.5)*.012; o=vec4(film(max(c,0.)),1.); }`;

export const HOLEV = 'in vec3 side; out vec3 vS; out vec2 vW; void main(){ vS=side; vW=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
// side: across the hole from -1 to 1, metres along it, and which way is up across it
export const HOLE = `precision highp float; in vec3 vS; in vec2 vW; out vec4 o; uniform float uT,uLook; uniform vec4 uBit; uniform sampler2D uFuzz;
vec3 film(vec3 c){ c*=1.12; return pow(clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.),vec3(1./2.2)); }
void main(){ float u=vS.x, s=vS.y, rag=texture(uFuzz,vec2(s/37.,u*.12+.5)).r; float edge=.80+.26*(rag-.3), a=smoothstep(1.,.93,abs(u)/edge); if(a<.01) discard; float q=clamp(abs(u)/edge,0.,1.);
  float day=mix(1.,.34,smoothstep(0.,700.,vW.y)), d=distance(vW,uBit.xy), lamp=uBit.w/(1.+pow(d/(uBit.z*.6),2.5)); vec3 lit=vec3(1.,.88,.72)*day+vec3(1.,.72,.42)*lamp*1.6;
  float up=u*vS.z; vec3 c=vec3(.035,.025,.018)*(.25+smoothstep(.45,1.,q)*(1.2+2.6*max(-up,0.)))*lit*(.6+rag);
  float J=abs(fract(s/46.)-.5)*46., joint=smoothstep(20.6,21.4,J), r=mix(.40,.52,joint); if(uLook>.5) r=.5; float f=abs(u)/r;
  if(f<1.){ float z=sqrt(1.-f*f), nU=u*vS.z/r; float di=max(0.,-nU*.62+z*.55), sp=pow(max(0.,-nU*.45+z*.89),26.); vec3 m=uLook>1.5?vec3(.16,.145,.125):mix(vec3(.30,.32,.34),vec3(.42,.40,.36),joint); m*=.8+.4*texture(uFuzz,vec2(s/90.,u*.4)).r; c=(m*(.10+1.15*di)+vec3(1.,.93,.82)*sp*(uLook>1.5?.05:.85))*lit; c*=1.-.5*smoothstep(.8,1.,f);
    if(uLook>.5&&uLook<1.5){ float g=fract(s/130.+uT*.35); c+=vec3(1.,.42,.06)*smoothstep(.0,.5,g)*smoothstep(1.,.6,g)*smoothstep(.55,.0,f)*.9; } }
  else if(uLook<.5){ float g=texture(uFuzz,vec2(s/60.+uT*.5,u)).r; c+=vec3(.20,.12,.05)*smoothstep(.5,.75,g)*lit*.35; }
  o=vec4(film(c),a); }`;
