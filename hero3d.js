/* Hero 3D: una gru da studio sostituisce il vecchio sito con quello nuovo (Three.js r128) */
(function(){
'use strict';
const rnd=(a,b)=>a+Math.random()*(b-a);
const clamp=(x,a,b)=>Math.min(b===undefined?1:b,Math.max(a===undefined?0:a,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const outCubic=t=>1-Math.pow(1-t,3);
const inOut=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;

function init(opts){
  const THREE=window.THREE;
  if(!THREE)return null;
  const canvas=opts.canvas,host=opts.host;
  let renderer;
  try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})}catch(e){return null}
  if(!renderer.getContext())return null;

  const V3=(x,y,z)=>new THREE.Vector3(x,y,z);
  const C=hex=>new THREE.Color(hex).convertSRGBToLinear();
  const MOBILE=matchMedia('(pointer:coarse)').matches||innerWidth<900;
  let pr=MOBILE?Math.min(window.devicePixelRatio||1,1.75):Math.min(Math.max(window.devicePixelRatio||1,1.5),2);
  renderer.setPixelRatio(pr);
  renderer.outputEncoding=THREE.sRGBEncoding;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.15;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=MOBILE?THREE.PCFShadowMap:THREE.PCFSoftShadowMap;

  const BG=0x0a1420;
  const scene=new THREE.Scene();
  scene.background=C(BG);
  scene.fog=new THREE.Fog(C(BG),22,44);
  const camera=new THREE.PerspectiveCamera(30,1,.5,100);
  const maxAniso=renderer.capabilities.getMaxAnisotropy();

  /* ---------- helpers ---------- */
  const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
  function ctex(c){const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=maxAniso;return t}
  function box(parent,w,h,d,mat,x,y,z){
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    m.position.set(x||0,y||0,z||0);m.castShadow=m.receiveShadow=true;parent.add(m);return m;
  }
  function cyl(parent,r,h,mat,x,y,z,axis,seg){
    const g=new THREE.CylinderGeometry(r,r,h,seg||28);
    if(axis==='z')g.rotateX(Math.PI/2);if(axis==='x')g.rotateZ(Math.PI/2);
    const m=new THREE.Mesh(g,mat);m.position.set(x||0,y||0,z||0);m.castShadow=m.receiveShadow=true;parent.add(m);return m;
  }
  function beamGeo(a,b,w,h){
    const dir=new THREE.Vector3().subVectors(b,a),len=dir.length();
    const g=new THREE.BoxGeometry(len,w,h);
    const q=new THREE.Quaternion().setFromUnitVectors(V3(1,0,0),dir.clone().normalize());
    g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5),q,V3(1,1,1)));
    return g;
  }
  function mergeGeos(list){
    const gs=list.map(g=>g.index?g.toNonIndexed():g);
    let n=0;gs.forEach(g=>n+=g.attributes.position.count);
    const pos=new Float32Array(n*3),nor=new Float32Array(n*3),uv=new Float32Array(n*2);
    let o=0;
    gs.forEach(g=>{pos.set(g.attributes.position.array,o*3);nor.set(g.attributes.normal.array,o*3);uv.set(g.attributes.uv.array,o*2);o+=g.attributes.position.count});
    const out=new THREE.BufferGeometry();
    out.setAttribute('position',new THREE.BufferAttribute(pos,3));
    out.setAttribute('normal',new THREE.BufferAttribute(nor,3));
    out.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    return out;
  }
  function setCylinder(mesh,a,b){
    const d=new THREE.Vector3().subVectors(b,a),len=d.length();
    mesh.position.copy(a).add(b).multiplyScalar(.5);
    mesh.scale.set(1,Math.max(len,.001),1);
    mesh.quaternion.setFromUnitVectors(V3(0,1,0),d.normalize());
  }

  /* ---------- studio environment (soft boxes for glossy reflections) ---------- */
  const pm=new THREE.PMREMGenerator(renderer);
  (function(){
    const ec=cv(1024,512),x=ec.getContext('2d');
    x.fillStyle='#04080e';x.fillRect(0,0,1024,512);
    const g=x.createLinearGradient(0,0,0,512);g.addColorStop(0,'#152438');g.addColorStop(.5,'#0a1420');g.addColorStop(1,'#04080e');
    x.fillStyle=g;x.fillRect(0,0,1024,512);
    function soft(px,py,w,h,a){const r=x.createRadialGradient(px,py,0,px,py,Math.max(w,h));r.addColorStop(0,'rgba(255,248,240,'+a+')');r.addColorStop(.55,'rgba(255,240,225,'+a*.55+')');r.addColorStop(1,'rgba(255,240,225,0)');x.save();x.translate(px,py);x.scale(w/Math.max(w,h),h/Math.max(w,h));x.translate(-px,-py);x.fillStyle=r;x.fillRect(px-Math.max(w,h),py-Math.max(w,h),Math.max(w,h)*2,Math.max(w,h)*2);x.restore()}
    soft(250,150,150,80,1);       // key box, front-left, high
    soft(760,190,70,150,.9);      // tall strip right
    soft(520,60,260,30,.7);       // top bar
    soft(60,260,40,120,.55);
    x.fillStyle='rgba(255,196,50,.5)';x.fillRect(880,230,60,120);
    const et=new THREE.CanvasTexture(ec);et.mapping=THREE.EquirectangularReflectionMapping;et.encoding=THREE.sRGBEncoding;
    scene.environment=pm.fromEquirectangular(et).texture;et.dispose();
  })();

  /* ---------- lights ---------- */
  scene.add(new THREE.HemisphereLight(C(0x9fb4d8),C(0x1a1410),.28));
  const key=new THREE.SpotLight(C(0xfff6ee),3.4,60,.62,.85,1);
  key.position.set(-5.5,10.5,9.5);key.target.position.set(2,1.2,.6);
  key.castShadow=true;key.shadow.mapSize.set(MOBILE?1024:2048,MOBILE?1024:2048);key.shadow.bias=-.0003;key.shadow.normalBias=.03;key.shadow.radius=4;
  scene.add(key,key.target);
  const rim=new THREE.DirectionalLight(C(0xffc04a),2.4);rim.position.set(9,6,-9);scene.add(rim);
  const fill=new THREE.DirectionalLight(C(0x7fa6ff),.75);fill.position.set(-9,4,4);scene.add(fill);
  const flashLight=new THREE.PointLight(C(0xffb27a),0,9,2);flashLight.position.set(-1.2,2.2,2.4);scene.add(flashLight);

  /* ---------- materials ---------- */
  const paint=new THREE.MeshPhysicalMaterial({color:C(0xffc61a),roughness:.26,metalness:.35,clearcoat:1,clearcoatRoughness:.1});
  const black=new THREE.MeshStandardMaterial({color:C(0x0f1a29),roughness:.42,metalness:.7});
  const steel=new THREE.MeshStandardMaterial({color:C(0xb9bec4),roughness:.3,metalness:.95});
  const rubber=new THREE.MeshStandardMaterial({color:C(0x0f0f10),roughness:.85,metalness:0});
  const glass=new THREE.MeshPhysicalMaterial({color:C(0x0d141c),roughness:.05,metalness:.2,envMapIntensity:1.6});
  const yellow=new THREE.MeshStandardMaterial({color:C(0xf2efe8),roughness:.4,metalness:.3});

  /* ---------- floor, plinth, motes ---------- */
  const floorMat=new THREE.MeshStandardMaterial({color:C(0x0b1624),roughness:.4,metalness:.45});
  const floor=new THREE.Mesh(new THREE.CircleGeometry(60,96),floorMat);
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  const disc=new THREE.Mesh(new THREE.CylinderGeometry(7.4,7.6,.14,96),new THREE.MeshStandardMaterial({color:C(0x15263a),roughness:.3,metalness:.6}));
  disc.position.set(1.8,.07,.4);disc.castShadow=disc.receiveShadow=true;scene.add(disc);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(7.5,.03,8,140),new THREE.MeshBasicMaterial({color:C(0xffc61a)}));
  ring.rotation.x=Math.PI/2;ring.position.set(1.8,.145,.4);scene.add(ring);
  const GY=.14; // ground level on the disc

  const moteTex=(function(){const c=cv(32,32),x=c.getContext('2d'),g=x.createRadialGradient(16,16,0,16,16,16);g.addColorStop(0,'rgba(255,255,255,.9)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,32,32);return new THREE.CanvasTexture(c)})();
  const motePos=new Float32Array(90*3);
  for(let i=0;i<90;i++){motePos[i*3]=rnd(-5,9);motePos[i*3+1]=rnd(.2,8);motePos[i*3+2]=rnd(-4,5)}
  const motes=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(motePos,3)),new THREE.PointsMaterial({map:moteTex,size:.09,transparent:true,opacity:.5,depthWrite:false,color:C(0xffd2b0)}));
  scene.add(motes);

  /* ---------- the two sites (canvas textures) ---------- */
  const PW=2.2,PH=1.5,PD=.14,LW=1040,LH=Math.round(1040*PH/PW);
  const TS=MOBILE?1.5:2; // texture scale over the logical size
  const cOld=cv(LW*TS,LH*TS),cNew=cv(LW*TS,LH*TS);
  const tOld=ctex(cOld),tNew=ctex(cNew);
  function drawSites(){
    const CS='"Comic Sans MS","Comic Neue",cursive';
    let x=cOld.getContext('2d');x.setTransform(TS,0,0,TS,0,0);
    const w=LW,h=LH;
    x.fillStyle='#c0c0c0';x.fillRect(0,0,w,h);
    x.fillStyle='#0000a8';x.fillRect(0,0,w,52);x.fillStyle='#fff';x.font='bold 28px monospace';x.textBaseline='middle';x.fillText('Benvenuti nel sito!',18,28);x.textAlign='right';x.fillText('_ □ X',w-18,28);x.textAlign='left';
    x.fillStyle='#000';x.fillRect(26,76,w-52,46);x.fillStyle='#0f0';x.font='26px monospace';x.fillText('*** NOVITÀ *** Ristrutturato nel 2009 *** Chiamaci ***',36,100);
    x.textAlign='center';x.font='bold 68px '+CS;x.fillStyle='#0ff';x.fillText('Fioreria Margherita',w/2+5,200);x.fillStyle='#f0f';x.fillText('Fioreria Margherita',w/2,195);
    ['HOME','MENU','FOTO'].forEach((t,i)=>{
      const cols=['#ffff00','#ff8800','#00ccff'],bw=(w-80)/3-14,bx=36+i*(bw+14);
      x.fillStyle=cols[i];x.fillRect(bx,262,bw,92);x.fillStyle='#fff';x.fillRect(bx,262,bw,5);x.fillRect(bx,262,5,92);x.fillStyle='#555';x.fillRect(bx,349,bw,5);x.fillRect(bx+bw-5,262,5,92);
      x.fillStyle='#000';x.font='bold 40px "Times New Roman",serif';x.fillText(t,bx+bw/2,310);
    });
    x.font='32px "Times New Roman",serif';x.fillStyle='#000';x.fillText('Sito ottimizzato per Internet Explorer 6.',w/2,410);
    x.fillStyle='#000';x.fillRect(26,h-84,w-52,52);x.fillStyle='#f00';x.font='28px monospace';x.fillText('Sei il visitatore n. 004127',w/2,h-58);
    x.fillStyle='#e00';x.beginPath();for(let i=0;i<20;i++){const a=i*Math.PI/10,r=i%2?30:50;x.lineTo(w-96+Math.cos(a)*r,160+Math.sin(a)*r)}x.fill();
    x.fillStyle='#ff0';x.font='bold 22px Arial';x.fillText('NEW!',w-96,162);
    tOld.needsUpdate=true;

    x=cNew.getContext('2d');x.setTransform(TS,0,0,TS,0,0);
    const FD='"Bricolage Grotesque","Arial Narrow",sans-serif',FT='"DM Sans",Arial,sans-serif';
    x.fillStyle='#f3f7ef';x.fillRect(0,0,w,h);
    const gg=x.createRadialGradient(w*.74,h*.5,10,w*.74,h*.5,w*.5);gg.addColorStop(0,'rgba(244,163,187,.45)');gg.addColorStop(1,'rgba(244,163,187,0)');x.fillStyle=gg;x.fillRect(0,0,w,h);
    x.textBaseline='middle';x.textAlign='left';
    x.fillStyle='#12372a';x.font='800 36px '+FD;x.fillText('Margherita',48,58);
    x.font='500 22px '+FT;x.fillStyle='#4c6a5c';x.fillText('Bouquet',470,58);x.fillText('Piante',586,58);x.fillText('Consegne',690,58);
    x.fillStyle='#12372a';x.beginPath();x.roundRect?x.roundRect(w-206,30,158,56,28):x.rect(w-206,30,158,56);x.fill();
    x.fillStyle='#fff';x.textAlign='center';x.font='700 22px '+FT;x.fillText('Ordina',w-127,59);
    x.textAlign='left';x.fillStyle='#c2410c';x.font='600 22px '+FT;x.fillText('Consegna in giornata in tutta la città',48,170);
    x.fillStyle='#12372a';x.font='800 104px '+FD;
    x.fillText('Fiori freschi,',48,262);x.fillText('ogni giorno.',48,364);
    x.fillStyle='#4c6a5c';x.font='400 26px '+FT;x.fillText('Bouquet fatti a mano e piante da interno.',48,444);
    x.fillStyle='#12372a';x.beginPath();x.roundRect?x.roundRect(48,490,290,64,32):x.rect(48,490,290,64);x.fill();
    x.fillStyle='#fff';x.font='700 24px '+FT;x.fillText('Scegli il bouquet',82,523);
    x.fillStyle='rgba(18,55,42,.08)';x.beginPath();x.roundRect?x.roundRect(48,h-110,520,66,33):x.rect(48,h-110,520,66);x.fill();
    x.fillStyle='#12372a';x.font='600 22px '+FT;x.fillText('★ 4,9   ·   Ritiro in negozio o consegna a casa',76,h-77);
    // flower
    const fx=w-262,fy=h*.43;
    x.strokeStyle='#2f7d4f';x.lineWidth=14;x.lineCap='round';x.beginPath();x.moveTo(fx,fy+90);x.bezierCurveTo(fx-10,fy+190,fx+14,fy+260,fx,fy+330);x.stroke();
    x.fillStyle='#3f9a63';x.beginPath();x.moveTo(fx,fy+230);x.bezierCurveTo(fx-80,fy+196,fx-140,fy+210,fx-164,fy+248);x.bezierCurveTo(fx-90,fy+270,fx-30,fy+262,fx,fy+230);x.fill();
    x.beginPath();x.moveTo(fx+4,fy+190);x.bezierCurveTo(fx+84,fy+160,fx+140,fy+172,fx+164,fy+206);x.bezierCurveTo(fx+92,fy+228,fx+36,fy+222,fx+4,fy+190);x.fill();
    for(let i=0;i<10;i++){x.save();x.translate(fx,fy);x.rotate(i*Math.PI/5);x.fillStyle=i%2?'#f4a3bb':'#f7b8cb';x.beginPath();x.ellipse(0,-98,46,86,0,0,7);x.fill();x.restore()}
    x.fillStyle='#ffc61a';x.beginPath();x.arc(fx,fy,48,0,7);x.fill();x.fillStyle='#e0a800';x.beginPath();x.arc(fx+8,fy+8,24,0,7);x.fill();
    tNew.needsUpdate=true;
  }

  const bezel=new THREE.MeshStandardMaterial({color:C(0x0f1a29),roughness:.35,metalness:.8});
  function makePanel(tex,emissive){
    const front=new THREE.MeshStandardMaterial({map:tex,roughness:.5,metalness:0,emissive:C(0xffffff),emissiveMap:tex,emissiveIntensity:emissive});
    const m=new THREE.Mesh(new THREE.BoxGeometry(PW,PH,PD),[bezel,bezel,bezel,bezel,front,bezel]);
    m.castShadow=m.receiveShadow=true;
    [-1,1].forEach(s=>{const t=new THREE.Mesh(new THREE.TorusGeometry(.1,.025,8,16),yellow);t.position.set(s*(PW/2-.35),PH/2+.09,0);t.castShadow=true;m.add(t)});
    m.userData.front=front;
    return m;
  }
  const oldP=makePanel(tOld,.12),newP=makePanel(tNew,.28);
  scene.add(oldP,newP);

  /* stands: plinth for the site, pallet for the delivery, skip for the rubbish */
  const A=V3(-1.2,0,.6),B=V3(1.7,0,2.3),Cp=V3(4.9,0,2.4);
  const plinth=new THREE.Mesh(new THREE.BoxGeometry(2.7,.12,.8),new THREE.MeshStandardMaterial({color:C(0x1d3047),roughness:.35,metalness:.7}));
  plinth.position.set(A.x,GY+.06,A.z);plinth.castShadow=plinth.receiveShadow=true;scene.add(plinth);
  box(scene,2.7,.025,.8,new THREE.MeshBasicMaterial({color:C(0xffc61a)}),A.x,GY+.125,A.z).castShadow=false;
  const PLINTH=GY+.12;
  const pallet=new THREE.Group();pallet.position.set(Cp.x,0,Cp.z);scene.add(pallet);
  box(pallet,2.6,.1,1.0,new THREE.MeshStandardMaterial({color:C(0x6a5238),roughness:.8}),0,GY+.2,0);
  [-1.1,0,1.1].forEach(x=>box(pallet,.2,.12,.9,new THREE.MeshStandardMaterial({color:C(0x5a4630),roughness:.85}),x,GY+.09,0));
  const PALLET=GY+.25;
  // skip bin
  const skip=new THREE.Group();skip.position.set(B.x,GY,B.z);scene.add(skip);
  (function(){
    const sm=new THREE.MeshStandardMaterial({color:C(0x20262c),roughness:.5,metalness:.7});
    box(skip,2.9,.12,1.6,sm,0,.2,0);
    box(skip,2.9,.9,.1,sm,0,.62,.75);box(skip,2.9,.9,.1,sm,0,.62,-.75);
    box(skip,.1,.9,1.6,sm,1.4,.62,0);box(skip,.1,.9,1.6,sm,-1.4,.62,0);
    box(skip,3.05,.08,.18,paint,0,1.1,.75);box(skip,3.05,.08,.18,paint,0,1.1,-.75);
    box(skip,.18,.08,1.7,paint,1.45,1.1,0);box(skip,.18,.08,1.7,paint,-1.45,1.1,0);
    [-1,1].forEach(s=>{for(let i=0;i<4;i++){const st=box(skip,.28,.7,.012,yellow,s*(-1.0+i*.65)*.0+(-1.05+i*.7),.62,.806);st.rotation.z=.6}});
    box(skip,2.95,.1,.1,black,0,.12,.0);
  })();
  const SKIP_RIM=GY+1.15;

  /* ---------- tower crane ---------- */
  const T0=V3(5.2,GY,-1.6),JY=6.4,TROLLEY_Y=JY-.2+GY,H0=1.3;
  const crane=new THREE.Group();crane.position.copy(T0);scene.add(crane);
  const jib=new THREE.Group();jib.position.y=JY;crane.add(jib);
  (function(){
    cyl(crane,.8,.2,black,0,.1,0,'y',40);
    cyl(crane,.62,.14,paint,0,.26,0,'y',40);
    const geos=[],H=JY,n=7,s=(H-.3)/n,w=.32;
    const corners=[[-w,-w],[w,-w],[w,w],[-w,w]];
    corners.forEach(c=>geos.push(beamGeo(V3(c[0],.3,c[1]),V3(c[0],H,c[1]),.09,.09)));
    for(let i=0;i<=n;i++){const y=.3+i*s;for(let k=0;k<4;k++){const a=corners[k],b=corners[(k+1)%4];geos.push(beamGeo(V3(a[0],y,a[1]),V3(b[0],y,b[1]),.05,.05))}}
    for(let i=0;i<n;i++)for(let k=0;k<4;k++){const a=corners[k],b=corners[(k+1)%4],y0=.3+i*s,y1=y0+s;if((i+k)%2===0)geos.push(beamGeo(V3(a[0],y0,a[1]),V3(b[0],y1,b[1]),.04,.04));else geos.push(beamGeo(V3(b[0],y0,b[1]),V3(a[0],y1,a[1]),.04,.04))}
    const mast=new THREE.Mesh(mergeGeos(geos),paint);mast.castShadow=mast.receiveShadow=true;crane.add(mast);

    const g2=[],X0=-2.7,X1=8.4,st=.75,zz=.28,ty=.62;
    const B1=x=>V3(x,0,-zz),B2=x=>V3(x,0,zz),T=x=>V3(x,ty,0);
    g2.push(beamGeo(B1(X0),B1(X1),.08,.08),beamGeo(B2(X0),B2(X1),.08,.08),beamGeo(T(X0),T(X1),.08,.08));
    for(let x=X0,i=0;x<X1-.01;x+=st,i++){
      g2.push(beamGeo(B1(x),B2(x),.045,.045),beamGeo(B1(x),T(x),.045,.045),beamGeo(B2(x),T(x),.045,.045));
      if(i%2===0)g2.push(beamGeo(B1(x),T(x+st),.04,.04),beamGeo(B2(x),T(x+st),.04,.04));
      else g2.push(beamGeo(T(x),B1(x+st),.04,.04),beamGeo(T(x),B2(x+st),.04,.04));
    }
    const apex=V3(0,1.9,0);
    [[-.45,-zz],[-.45,zz],[.45,-zz],[.45,zz]].forEach(p=>g2.push(beamGeo(V3(p[0],0,p[1]),apex,.07,.07)));
    g2.push(beamGeo(apex,T(4.2),.03,.03),beamGeo(apex,T(7.8),.03,.03),beamGeo(apex,T(-2.4),.03,.03));
    const jm=new THREE.Mesh(mergeGeos(g2),paint);jm.castShadow=jm.receiveShadow=true;jib.add(jm);
    cyl(jib,.55,.3,black,0,-.15,0,'y',36);
    box(jib,.9,.8,.7,paint,.7,-.65,.55);box(jib,.02,.5,.5,glass,1.16,-.6,.55);box(jib,.5,.45,.02,glass,.7,-.6,.91);
    [0,1,2].forEach(i=>box(jib,.7,.6,.72,black,-2.1+i*.74,-.4,0));
    // decal
    const dc=cv(512,96),dx=dc.getContext('2d');dx.fillStyle='#f2efe8';dx.font='800 70px "Bricolage Grotesque",Arial Narrow,sans-serif';dx.textBaseline='middle';dx.textAlign='center';dx.fillText('RISTRUTTURA',256,50);
    const dm=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(dc),transparent:true});
    [1,-1].forEach(s=>{const p=new THREE.Mesh(new THREE.PlaneGeometry(2.1,.4),dm);p.position.set(3.2,.08,s*(zz+.012));if(s<0)p.rotation.y=Math.PI;jib.add(p)});
    const beacon=new THREE.Mesh(new THREE.SphereGeometry(.07,12,10),new THREE.MeshBasicMaterial({color:0xff2a1a}));beacon.position.set(0,2.0,0);jib.add(beacon);crane.userData.beacon=beacon;
  })();
  const trolleyMesh=new THREE.Group();jib.add(trolleyMesh);
  box(trolleyMesh,.5,.14,.7,black,0,-.12,0);
  const ropeM=new THREE.MeshStandardMaterial({color:C(0x0c0c0d),roughness:.6,metalness:.5});
  const cable=new THREE.Mesh(new THREE.CylinderGeometry(.014,.014,1,6),ropeM);scene.add(cable);
  const hook=new THREE.Group();scene.add(hook);
  box(hook,.28,.3,.22,black,0,-.15,0);box(hook,.3,.06,.24,paint,0,-.02,0);
  const hk=new THREE.Mesh(new THREE.TorusGeometry(.1,.025,8,16,Math.PI*1.4),steel);hk.position.set(0,-.4,0);hk.rotation.z=Math.PI*1.3;hook.add(hk);
  const slingA=new THREE.Mesh(new THREE.CylinderGeometry(.01,.01,1,6),ropeM),slingB=slingA.clone();
  scene.add(slingA,slingB);slingA.visible=slingB.visible=false;
  const loadGroup=new THREE.Group();scene.add(loadGroup);
  hook.traverse(o=>{if(o.isMesh)o.castShadow=true});

  /* ---------- dust and sparks ---------- */
  const dustTex=(function(){const c=cv(128,128),x=c.getContext('2d');for(let i=0;i<14;i++){const px=rnd(34,94),py=rnd(34,94),r=rnd(16,40),g=x.createRadialGradient(px,py,0,px,py,r);g.addColorStop(0,'rgba(255,255,255,.34)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128)}return new THREE.CanvasTexture(c)})();
  const puffs=[];
  for(let i=0;i<50;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:dustTex,transparent:true,depthWrite:false,opacity:0,color:0xcfc6ba}));s.visible=false;scene.add(s);puffs.push({s,age:0,life:1,vel:V3(0,0,0),size:1,grow:2,max:.4,on:false})}
  function puff(pos,o){
    o=o||{};const p=puffs.find(q=>!q.on)||puffs[0];
    p.on=true;p.age=0;p.life=o.life||rnd(1.2,2);p.size=o.size||.7;p.grow=o.grow||2.4;p.max=o.max===undefined?.4:o.max;
    p.s.position.copy(pos);p.vel.set(rnd(-.3,.3),rnd(.15,.5),rnd(-.3,.3));p.s.material.rotation=rnd(0,6.28);p.s.visible=true;p.s.scale.setScalar(p.size);p.s.material.opacity=0;
  }
  const sparkTex=(function(){const c=cv(32,32),x=c.getContext('2d'),g=x.createRadialGradient(16,16,0,16,16,16);g.addColorStop(0,'rgba(255,255,230,1)');g.addColorStop(.3,'rgba(255,160,60,.9)');g.addColorStop(1,'rgba(255,80,0,0)');x.fillStyle=g;x.fillRect(0,0,32,32);return new THREE.CanvasTexture(c)})();
  const sparks=[];
  for(let i=0;i<50;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:sparkTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0}));s.visible=false;scene.add(s);sparks.push({s,age:0,life:.5,vel:V3(0,0,0),on:false})}
  function spark(pos,v){const p=sparks.find(q=>!q.on)||sparks[0];p.on=true;p.age=0;p.life=rnd(.4,.9);p.s.position.copy(pos);p.vel.copy(v);p.s.scale.setScalar(rnd(.05,.12));p.s.visible=true}

  /* ---------- crane control (pendulum on a moving pivot) ---------- */
  const polar=P=>({r:Math.hypot(P.x-T0.x,P.z-T0.z),th:Math.atan2(-(P.z-T0.z),P.x-T0.x)});
  const PA=polar(A),PBp=polar(B),PCp=polar(Cp);
  const LC=.45,G=9.81;
  const K={r:PCp.r,rv:0,rt:PCp.r,th:PCp.th,thv:0,tht:PCp.th,L:2.2,Lv:0,Lt:2.2,pr:.03,wr:0,pt:0,wt:0,loaded:null};
  function profile(e,v,amax,vmax,tau){const vd=clamp(Math.sign(e)*Math.sqrt(2*amax*.75*Math.abs(e)),-vmax,vmax);return clamp((vd-v)/tau,-amax,amax)}
  function craneStep(dt){
    const ar=profile(K.rt-K.r,K.rv,.7,2.6,.6);K.rv+=ar*dt;K.r+=K.rv*dt;
    const ath=profile(K.tht-K.th,K.thv,.14,.5,.8);K.thv+=ath*dt;K.th+=K.thv*dt;
    const aL=profile(K.Lt-K.L,K.Lv,2.6,2.6,.3);const oldL=K.L;K.Lv+=aL*dt;K.L=Math.max(LC*.5,K.L+K.Lv*dt);
    const Ld=(K.L-oldL)/Math.max(dt,1e-4);
    const Lp=Math.max(3.4,K.L+(K.loaded?H0+PH/2:.35)),aRad=ar-K.r*K.thv*K.thv,aTan=-K.r*ath,c=1.4;
    K.wr+=(-(G/Lp)*Math.sin(K.pr)-(aRad/Lp)*Math.cos(K.pr)-2*(Ld/Lp)*K.wr-c*K.wr)*dt;K.pr=clamp(K.pr+K.wr*dt,-.25,.25);
    K.wt+=(-(G/Lp)*Math.sin(K.pt)-(aTan/Lp)*Math.cos(K.pt)-2*(Ld/Lp)*K.wt-c*K.wt)*dt;K.pt=clamp(K.pt+K.wt*dt,-.25,.25);
  }
  const tA=V3(0,0,0),tB=V3(0,0,0),tQ=new THREE.Quaternion(),tC=V3(0,0,0),tD=V3(0,0,0),hb=V3(0,0,0);
  function renderCrane(dt){
    jib.rotation.y=K.th;trolleyMesh.position.set(K.r,-.2,0);
    jib.updateMatrixWorld(true);
    tA.set(K.r,-.2,0);jib.localToWorld(tA);jib.getWorldQuaternion(tQ);
    tB.set(K.L*Math.sin(K.pr),-K.L*Math.cos(K.pr)*Math.cos(K.pt),K.L*Math.sin(K.pt)).applyQuaternion(tQ).add(tA);
    setCylinder(cable,tA,tB);hook.position.copy(tB);hook.rotation.y=K.th;
    hb.copy(tB);hb.y-=.4;
    loadGroup.position.set(hb.x,hb.y-.9,hb.z);loadGroup.rotation.set(K.pt*.3,0,-K.pr*.4);loadGroup.updateMatrixWorld(true);
    if(K.loaded){
      const m=K.loaded,k=clamp(dt*5);
      m.position.x=lerp(m.position.x,0,k);m.position.z=lerp(m.position.z,0,k);
      m.rotation.x=lerp(m.rotation.x,0,k);m.rotation.y=lerp(m.rotation.y,0,k);m.rotation.z=lerp(m.rotation.z,0,k);
      m.updateMatrixWorld(true);
      tC.set(-(PW/2-.35),PH/2+.09,0);m.localToWorld(tC);tD.set(PW/2-.35,PH/2+.09,0);m.localToWorld(tD);
      setCylinder(slingA,hb,tC);setCylinder(slingB,hb,tD);slingA.visible=slingB.visible=true;
    }else slingA.visible=slingB.visible=false;
  }
  const swayed=()=>Math.abs(K.pr)<.03&&Math.abs(K.pt)<.03&&Math.abs(K.wr)<.06&&Math.abs(K.wt)<.06;
  const Lfor=top=>TROLLEY_Y-H0-top;
  const at=P=>{const p=polar(P);return Math.abs(K.r-p.r)<.06&&Math.abs(K.th-p.th)<.01&&Math.abs(K.rv)<.12&&Math.abs(K.thv)<.03};
  function go(P){const p=polar(P);K.rt=p.r;K.tht=p.th}

  /* ---------- clock & scheduler ---------- */
  let sim=0,timeScale=opts.speed||1.5,runId=0,waiters=[],ready=false,visible=false;
  const wait=s=>new Promise(r=>waiters.push({k:'t',t:sim+s,r}));
  const until=(cond,max)=>new Promise(r=>waiters.push({k:'c',cond,t:sim+(max||12),r}));
  const tween=(dur,fn,ease)=>new Promise(r=>waiters.push({k:'w',t0:sim,dur,fn,ease:ease||(t=>t),r}));
  function stepWaiters(dt){
    for(let i=waiters.length-1;i>=0;i--){
      const w=waiters[i];
      if(w.k==='t'){if(sim>=w.t){waiters.splice(i,1);w.r(true)}}
      else if(w.k==='c'){if(w.cond()||sim>=w.t){waiters.splice(i,1);w.r(true)}}
      else{const p=clamp((sim-w.t0)/w.dur);w.fn(w.ease(p),p,dt);if(p>=1){const j=waiters.indexOf(w);if(j>=0)waiters.splice(j,1);w.r(true)}}
    }
  }

  /* ---------- scene logic ---------- */
  function placeAt(m,P,base,h){scene.add(m);m.position.set(P.x,base+h/2,P.z);m.rotation.set(0,0,0);m.scale.set(1,1,1);m.visible=true}
  function resetAll(){
    placeAt(oldP,A,PLINTH,PH);placeAt(newP,Cp,PALLET,PH);
    newP.userData.front.emissiveIntensity=.28;flashLight.intensity=0;
    puffs.forEach(p=>{p.on=false;p.s.visible=false});sparks.forEach(p=>{p.on=false;p.s.visible=false});
    Object.assign(K,{r:PCp.r,rv:0,rt:PCp.r,th:PCp.th,thv:0,tht:PCp.th,L:2.2,Lv:0,Lt:2.2,pr:.03,wr:0,pt:0,wt:0,loaded:null});
  }
  function showFinal(){
    resetAll();oldP.visible=false;placeAt(newP,A,PLINTH,PH);
    go(PBp);Object.assign(K,{r:PBp.r,rt:PBp.r,th:PBp.th,tht:PBp.th});
    render(0,0);
  }
  async function pickAt(P,top,m,id){
    go(P);K.Lt=LC;
    await until(()=>at(P),20);await until(swayed,6);
    K.Lt=Lfor(top);
    await until(()=>Math.abs(K.L-K.Lt)<.04&&swayed(),8);
    await wait(.45);
    loadGroup.attach(m);K.loaded=m;
    K.Lt=LC;
    await until(()=>K.L<LC+.05,8);
  }
  async function cycle(){
    const id=++runId;waiters.length=0;resetAll();
    await wait(1.2);
    // 1. the crane takes the old site away
    await pickAt(A,PLINTH+PH,oldP,id);
    go(B);
    await until(()=>at(B),20);await until(swayed,6);
    K.Lt=Lfor(SKIP_RIM+.35+PH/2*0+PH-PH);   // lower into the skip
    K.Lt=Lfor(GY+.4+PH);
    await until(()=>Math.abs(K.L-K.Lt)<.04&&swayed(),10);
    await wait(.3);
    // let go: the old site is crushed in the skip
    scene.attach(oldP);K.loaded=null;
    puff(V3(B.x,SKIP_RIM,B.z),{size:1.2,grow:3,life:2,max:.45});puff(V3(B.x-.6,SKIP_RIM,B.z),{size:.9});puff(V3(B.x+.6,SKIP_RIM,B.z),{size:.9});
    for(let i=0;i<14;i++)spark(V3(B.x+rnd(-.8,.8),SKIP_RIM,B.z+rnd(-.3,.3)),V3(rnd(-1.5,1.5),rnd(1.5,3.5),rnd(-.5,.5)));
    const y0=oldP.position.y;
    tween(.55,e=>{oldP.position.y=y0-e*.55;oldP.scale.set(1-e*.2,1-e*.9,1-e*.2);oldP.rotation.z=e*.12},t=>t*t).then(()=>{oldP.visible=false});
    K.Lt=LC;await wait(.9);
    // 2. delivery of the new site
    await pickAt(Cp,PALLET+PH,newP,id);
    go(A);
    await until(()=>at(A),20);await until(swayed,6);
    K.Lt=Lfor(PLINTH+PH);
    await until(()=>Math.abs(K.L-K.Lt)<.04&&swayed(),10);
    await wait(.3);
    scene.attach(newP);K.loaded=null;
    const tgt=V3(A.x,PLINTH+PH/2,A.z);
    await tween(.2,e=>{newP.position.lerp(tgt,.4+.6*e);newP.rotation.x*=.6;newP.rotation.y*=.6;newP.rotation.z*=.6},t=>t);
    newP.position.copy(tgt);newP.rotation.set(0,0,0);
    for(let i=0;i<5;i++)puff(V3(A.x+rnd(-1.1,1.1),PLINTH,A.z+rnd(.2,.6)),{size:.5,grow:2,life:1.4,max:.3});
    // glow of the finished site
    tween(1.6,e=>{newP.userData.front.emissiveIntensity=.28+Math.sin(Math.PI*Math.min(1,e*1.4))*.6;flashLight.intensity=Math.sin(Math.PI*e)*2.2},t=>t);
    K.Lt=LC;await wait(.8);
    go(PBp);K.Lt=1.4;
    await wait(5.2);
    // 3. new round: the finished site dissolves, a fresh delivery arrives
    await tween(.7,e=>{newP.scale.setScalar(1-e);newP.position.y=PLINTH+PH/2*(1-e)},t=>t*t);
    newP.visible=false;
    cycle();
  }

  /* ---------- camera & loop ---------- */
  const mouse={x:0,y:0,tx:0,ty:0};
  addEventListener('pointermove',e=>{mouse.tx=(e.clientX/innerWidth-.5);mouse.ty=(e.clientY/innerHeight-.5)},{passive:true});
  let compact=false;
  function resize(){
    const w=host.clientWidth,h=host.clientHeight;
    renderer.setSize(w,h,false);camera.aspect=w/h;
    compact=w<900;
    camera.clearViewOffset();
    if(!compact)camera.setViewOffset(w,h,w*.235,0,w,h);
    camera.updateProjectionMatrix();
  }
  function updateCamera(dt,t){
    mouse.x+=(mouse.tx-mouse.x)*clamp(dt*2);mouse.y+=(mouse.ty-mouse.y)*clamp(dt*2);
    const asp=camera.aspect;
    const orbit=Math.sin(t*.13)*.55;
    const dist=compact?clamp(11.2/(2*.2679*asp),15,34):21.5;
    camera.position.set(2.3+orbit+mouse.x*1.6,3.3-mouse.y*.7,dist);
    camera.lookAt(2.2+orbit*.4,3.3,.4);
  }
  let last=0,raf=0,loopOn=false,started=false;
  function render(dt,real){
    renderCrane(dt);
    crane.userData.beacon.visible=((sim*1.2)%1)<.5;
    const arr=motes.geometry.attributes.position.array;
    for(let i=0;i<90;i++){arr[i*3+1]+=dt*.08;arr[i*3]+=Math.sin(real*.4+i)*dt*.04;if(arr[i*3+1]>8)arr[i*3+1]=.2}
    motes.geometry.attributes.position.needsUpdate=true;
    updateCamera(dt,real);
    renderer.render(scene,camera);
  }
  let clock=0;
  // adaptive resolution: if the device struggles, lower the pixel ratio step by step
  let slow=0,prevT=0;
  function adapt(now){
    if(prevT){
      const ft=now-prevT;
      slow=ft>34?slow+1:Math.max(0,slow-2);
      if(slow>80&&pr>1){pr=Math.max(1,pr-.25);renderer.setPixelRatio(pr);resize();slow=0}
    }
    prevT=now;
  }
  function frame(now){
    raf=0;if(!loopOn)return;adapt(now);
    const real=Math.min(.05,(now-(last||now))/1000);last=now;clock+=real;
    const dt=real*timeScale,subs=Math.max(1,Math.ceil(dt/.02)),sdt=dt/subs;
    for(let i=0;i<subs;i++){sim+=sdt;craneStep(sdt);stepWaiters(sdt)}
    puffs.forEach(p=>{if(!p.on)return;p.age+=dt;const t=p.age/p.life;if(t>=1){p.on=false;p.s.visible=false;return}p.s.position.addScaledVector(p.vel,dt);p.s.scale.setScalar(p.size*(1+(p.grow-1)*Math.sqrt(t)));p.s.material.opacity=p.max*Math.min(1,t*6)*(1-t)});
    sparks.forEach(p=>{if(!p.on)return;p.age+=dt;if(p.age>p.life){p.on=false;p.s.visible=false;return}p.vel.y-=7*dt;p.s.position.addScaledVector(p.vel,dt);p.s.material.opacity=1-p.age/p.life});
    render(dt,clock);
    raf=requestAnimationFrame(frame);
  }
  function start(){if(loopOn)return;loopOn=true;last=0;if(!raf)raf=requestAnimationFrame(frame)}
  function stop(){loopOn=false;if(raf){cancelAnimationFrame(raf);raf=0}}

  const io=new IntersectionObserver(es=>{es.forEach(e=>{
    visible=e.isIntersecting;
    if(visible&&ready){start();if(!started&&!opts.reduce){started=true;cycle()}}else if(!visible)stop();
  })},{threshold:.05});
  io.observe(host);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else if(visible&&ready)start()});
  new ResizeObserver(()=>{resize();if(!loopOn&&ready)render(0,clock)}).observe(host);

  const fonts=(document.fonts&&document.fonts.load)?Promise.race([
    Promise.all([document.fonts.load('800 60px "Bricolage Grotesque"'),document.fonts.load('500 24px "DM Sans"')]),
    new Promise(r=>setTimeout(r,2500))
  ]):Promise.resolve();
  fonts.catch(()=>{}).then(()=>{
    drawSites();resize();resetAll();ready=true;host.classList.add('ready');
    if(opts.reduce)showFinal();
    else if(visible){start();if(!started){started=true;cycle()}}
    else render(0,0);
    if(opts.onReady)opts.onReady();
  });

  return {
    setSpeed(v){timeScale=v},
    debug:{K,sim:()=>sim,scene,camera,renderer}
  };
}
window.Hero3D={init};
})();
