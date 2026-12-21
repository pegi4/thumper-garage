import { M,P,T,sides,group,rod,disc,box,bolt,plate,turn,tube,rings,put } from './kit.js';

// Raised geometric lettering, readable on both sides without a canvas or fonts.
function badge(g,text,x,y,z,width,height,angle,mat) {
  const pitch=width/text.length;
  for(const s of sides) {
    const row=group(g,[x,y,s*z],angle);
    if(s<0) row.rotation.y=Math.PI;
    row.rotation.order='ZYX';
    for(let i=0;i<text.length;i++) {
      const letter=group(row,[(i-(text.length-1)/2)*pitch,0,0]);
      letter.scale.set(pitch/12,height/12,1);
      const shape=(xy,holes=[])=>plate(letter,mat,xy,0,1.6,.1,0,holes);
      const rect=(x,y,w,h,a=0)=>box(letter,mat,[x,y,0],[w,h,1.6],0,a);
      switch(text[i]) {
        case 'T': rect(0,4.5,10,3);rect(0,-1.5,3.2,9);break;
        case 'O': shape(P.circlePoints(5.8,24),[{x:0,y:0,r:2.9,n:18}]);break;
        case 'M': shape([[-6,-6],[-4.5,6],[-1.8,6],[0,1],[1.8,6],[4.5,6],[6,-6],[3,-6],[2,1],[.7,-5],[-.7,-5],[-2,1],[-3,-6]]);break;
        case 'S': shape([[-5,-6],[2,-6],[5,-4],[5,-1],[3,1],[-2,2],[-2,3],[5,3],[5,6],[-2,6],[-5,4],[-5,1],[-3,-1],[2,-2],[2,-3],[-5,-3]]);break;
        case 'A': shape([[-5.7,-6],[-1.8,6],[1.8,6],[5.7,-6],[2.5,-6],[1.9,-4],[-1.9,-4],[-2.5,-6]],[[[-1,-1.5],[1,-1.5],[0,2]]]);break;
        case 'P': shape([[-5,-6],[-5,6],[2,6],[5,4],[5,0],[2,-2],[-2,-2],[-2,-6]],[[[-2,1],[2,1],[2,3],[-2,3]]]);break;
        case 'N': rect(-3.5,0,3,12);rect(3.5,0,3,12);rect(0,0,3,12,35);break;
        case '6': shape(P.circlePoints(4.6,20,0,-1.5),[{x:0,y:-1.5,r:1.9,n:16}]);rect(-1.3,3,3,6,-34);break;
      }
    }
  }
}

function saddle({part,seat}) {
  const cushion=part('seat','Hinged saddle','bodywork',[-85,330,0],'Short vinyl cushion with pressed pan and a tool tray underneath.',undefined,'Vinyl over foam','217.492');
  // X, bottom, crown, width. Higher bolsters at each end.
  const stations=[[-5,716,722,116],[2,711,743,157],[18,706,780,184],[40,699,806,202],[57,694,817,211],
    [80,689,816,218],[125,681,809,218],[190,677,801,210],[251,677,799,197],[308,682,801,184],
    [355,694,806,168],[379,701,803,154],[397,706,787,146],[409,710,763,130],[420,716,735,104],[424,719,723,80]];
  const sections=stations.map(([x,b,t,w])=>P.sectionRing({w,h:t-b,nTop:3.1,nBottom:6},32).map(p=>[x,(t+b)/2+p.y,p.x]));
  rings(cushion,seat,sections);
  for(const s of sides) {
    const line=sections.map(r=>r[s>0?10:22]);
    tube(cushion,seat,line,2);
  }
  for(const i of [5,6,7,8,9,10]) {
    const loop=sections[i].slice(10,23).map(([x,y,z])=>[x,y-.5,z]);
    tube(cushion,seat,loop,1.6,6);
  }
  const tray=part('seat_pan','Seat hinges & tool tray','frame',[-45,206,0],'Hinged steel saddle base with shallow tool compartment.');
  box(tray,M.blackSteel,[192,680,0],[310,16,136],6);
  for(const s of sides) {
    box(tray, M.blackSteel,[180,669,s*54],[245,28,5]);
    disc(tray,M.zincBolt,275,670,s*59,9,12);
  }
}

function tins(K) {
  const {part,red,tank,black}=K;
  const frame=part('frame_backbone','Pressed-steel frame','frame',[0,0,0],'Welded halves form a deep spine, upright seat post and rear box section.',undefined,'Painted sheet steel','223.078');
  plate(frame,red,[[298,678],[389,400],[404,300],[346,276],[225,674]],0,83,7,13);
  plate(frame,red,[[346,396],[543,438],[954,642],[892,751],[445,515],[308,512]],0,79,8,31);
  plate(frame,red,[[-173,678],[303,683],[278,625],[175,639],[-100,639],[-169,640]],0,96,6,13);
  tube(frame,red,[[353,388,0],[498,421,0],[700,514,0],[932,631,0]],4);
  for(const s of sides) {
    box(frame,red,[299,489,41*s],[18,344,6],2,16);
    plate(frame,red,[[320,404],[387,292],[461,371],[554,421],[545,453]],s*40,6,2,10);
    disc(frame,red,214,656,63*s,16,35);
    bolt(frame,421,372,s*45,8);
  }
  const shell=part('fuel_tank','Four-litre fuel tank','fuel',[55,292,0],'Sloping steel tank carried on rubber rings above the spine.',undefined,'Enamelled steel','217.575 · 4 L');
  const outline=[[574,576],[611,677],[747,747],[774,781],[830,805],[900,752],[863,660],[644,550]];
  const mould=P.plate(P.filletPolygon(outline,42,8),162,{material:tank,bevel:32,bevelSegments:7});
  // Narrow the tail of the tank. The script sits on the same shallow plane.
  const positions=mould.geometry.attributes.position;
  const slope=.081;
  for(let i=0;i<positions.count;i++) {
    positions.setZ(i,positions.getZ(i)+Math.sign(positions.getZ(i))*slope*(positions.getX(i)-790));
  }
  put(shell,mould);
  // Narrow flange around the two pressed halves.
  plate(shell,tank,outline,0,5,1,42);
  const mark=part('tank_badges','TOMOS tank script','bodywork',[32,254,175],'Raised satin-grey lettering on both flanks.');
  badge(mark,'TOMOS',762,687,81.8,142,28,25,new T.MeshStandardMaterial({color:0x454549,roughness:.36,metalness:.18}));
  for(const row of mark.children) {
    const sign=Math.sign(row.position.z);
    const shear=new T.Matrix4().makeShear(0,sign*slope,0,0,0,0);
    row.position.z-=sign*790*slope;
    row.applyMatrix4(shear);
    // Keep shear exact when baking the letters.
    row.matrixAutoUpdate=false;
  }
  const cap=part('fuel_cap','Tank cap','fuel',[80,423,0],'Knurled screw cap.',undefined,'Black plastic','217.576');
  const neck=group(cap,[795,785,0],24);
  rod(neck,M.steel,[0,-17,0],[0,12,0],24,28);
  rod(neck,M.blackPlastic,[0,8,0],[0,24,0],31,36);
  for(let i=0;i<36;i++) {
    const grip=group(neck);
    grip.rotation.y=i*Math.PI/18;
    box(grip,M.blackPlastic,[31,16,0],[2,13,2],0);
  }
  const cover=part('side_cover','Step-through shroud','bodywork',[-30,62,-254],'Moulded cover above the intake, with a folded lower lip.',undefined,'Black plastic','217.581');
  plate(cover,black,[[314,516],[450,517],[548,554],[606,484],[512,429],[349,416]],0,131,12,19);
  for(const s of sides) {
    tube(cover,black,[[339,443,s*60],[392,438,s*65],[501,444,s*65],[592,477,s*61]],5);
    plate(cover,red,[[438,509],[545,555],[593,484],[537,478]],s*65,3,1,8);
    box(cover,black,[516,505,s*68],[93,26,4],1,23);
  }
  badge(cover,'APN 6',516,505,70.6,81,18,23,M.sparkPlugCeramic);
}

function guards({part,black,steering}) {
  const rack=part('rear_rack','Luggage carrier','bodywork',[-300,220,0],'Bent chrome rails secured at the top damper eyes.',undefined,'Chromed steel','217.655');
  put(rack,P.bentTube([[214,656,-76],[143,678,-77],[25,680,-85],[-213,720,-85],[-213,720,85],[25,680,85],[143,678,77],[214,656,76]],6,
    {material:M.polishedAlu,bendRadius:29,radial:12}));
  for(const x of [-153,-58,30,125]) {
    const y=680+Math.max(0,25-x)*.168;
    rod(rack,M.polishedAlu,[x,y,-85],[x,y,85],4.7);
    if(x===-153) box(rack,M.polishedAlu,[x,y-14,0],[9,38,86]);
  }
  // Folded transverse sections run over each wheel. Each lip curls down.
  function mudguard(g,stations,m) {
    const profile=[[-1,-1],[-.88,-.43],[-.61,-.1],[0,0],[.61,-.1],[.88,-.43],[1,-1],[.91,-1],[.8,-.52],[.55,-.26],[0,-.17],[-.55,-.26],[-.8,-.52],[-.91,-1]];
    rings(g,m,stations.map(([x,y,w,h,a])=>profile.map(([u,f])=>[x-Math.sin(a)*h*f,y+Math.cos(a)*h*f,w*u])));
  }
  const rear=part('rear_fender','Rear mudguard','bodywork',[-325,64,0],'Rear splash guard and rectangular tail-lamp mount.',undefined,'Plastic','217.452');
  mudguard(rear,[[-301,387,53,22,1.27],[-275,473,53,28,1.18],[-229,555,55,33,.88],[-170,623,56,35,.58],[-108,658,54,30,.32],[5,665,49,22,0]],black);
  plate(rear,black,[[-194,676],[-90,661],[-69,637],[-170,595],[-200,608]],0,101,5,7);
  for(const s of sides) bolt(rear,-95,638,s*50);
  const tail=part('tail_light','Rear lamp','electrical',[-442,100,0],'Large rectangular 6 V, 3 W tail lamp.',undefined,'Red lens','217.120');
  const lens=new T.MeshStandardMaterial({color:0xb60010,roughness:.22,emissive:0x480000});
  box(tail,M.blackPlastic,[-191,641,0],[37,75,111],8);
  box(tail,lens,[-220,644,0],[36,68,104],7);
  for(let y=621;y<668;y+=5) box(tail,lens,[-238,y,0],[3,2,86],0);
  const front=part('front_fender','Front mudguard','bodywork',[315,74,0],'High plastic mudguard carried by the lower crown.',steering,'Plastic','217.442');
  mudguard(front,[[808,241,46,16,1.25],[888,491,52,30,1.23],[909,531,52,35,.83],[980,593,52,41,.63],[1039,626,51,54,.24],
    [1112,641,51,56,.09],[1216,647,51,46,0],[1286,644,52,33,-.04],[1313,645,49,26,0],[1326,647,42,15,.1],[1330,647,33,8,0]],black);
}
export function bodywork(K) {
  tins(K);
  saddle(K);
  guards(K);
}
