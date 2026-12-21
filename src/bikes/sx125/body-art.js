import { decal } from '../../core/materials.js';
import { skinDecal } from '../xr650r/util.js';

// Draw in side elevation, millimetres. Mirror the cut vinyl but reset the
// type baseline for the far side so both sides read from left to right.
export function graphics(side, rally) {
  const white='#fbfaf8', ink='#10121b', scarlet='#fa182d';
  const dark=rally?'#192864':ink, light=rally?white:'#dfe1e2';
  function paint(id, cx, cy, w, h, draw) {
    if(typeof document==='undefined') return () => {};
    const material=decal((c,W,H)=>{
      c.translate(W/2,H/2);
      c.scale(side*W/w,-H/h);
      c.translate(-cx,-cy);
      const cut=(color,...xy)=>{
        c.fillStyle=color;
        c.beginPath();
        for(let i=0;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);
        c.closePath();
        c.fill();
      };
      const label=(word,x,y,width,size,angle,color)=>{
        c.save();
        c.translate(x,y);
        c.rotate(angle);
        c.scale(side,-1);
        c.fillStyle=color;
        c.font='900 '+size+'px Arial, sans-serif';
        c.textAlign='center';
        c.scale(width/c.measureText(word).width,1);
        c.fillText(word,0,0);
        c.restore();
      };
      draw(cut,label);
    },{width:w*2,height:h*2,key:'sx125:v2:'+id+':'+side+':'+rally});
    return mesh=>skinDecal(mesh,material,{cx:cx/1000,cy:cy/1000,w:w/1000,h:h/1000,side,minN:.26,offset:.00055});
  }
  return {
    blade:paint('blade',960,825,560,360,(cut,label)=>{
      cut(scarlet,773,964,961,961,1013,920,1164,841,1167,814,1096,796,835,884);
      cut('#b3132b',787,949,933,903,849,918);
      cut(light,794,949,923,893,845,918);
      cut(dark,982,941,1142,865,1155,852);
      cut(dark,831,877,1035,818,1081,793);
      label('aprilia',991,857,211,74,-.418,rally?white:ink);
    }),
    scoop:paint('scoop',960,755,560,220,(cut,label)=>{
      cut(dark,692,762,871,754,1003,848,1198,697,1052,719,923,691);
      cut('#535868',818,756,1001,812,925,764,1078,734);
      cut(scarlet,910,802,1145,740,1130,749);
      cut(scarlet,864,760,1065,727,945,701);
      cut('#039858',803,747,886,756,921,745,850,733);
      cut(white,850,733,921,745,957,733,895,720);
      cut(dark,910,795,1007,839,1104,799,1166,736,1000,766);
      // Interlocking angular SX strokes, first drawn on a level baseline.
      const stroke=(...points)=>cut(light,...points.flatMap(([x,y])=>{
        const u=side>0?x:232-x;
        return [926+u+y*.27,767+y-u*.27];
      }));
      stroke([12,58],[112,58],[95,44],[22,44],[106,27],[91,7],[0,7],[14,20],[79,20],[0,37]);
      stroke([100,58],[136,58],[163,41],[198,58],[232,58],[183,32],[215,7],[179,7],[154,24],[116,7],[82,7],[137,33]);
      cut(light,905,812,940,808,917,805);
      label('SUPERMOTO',969,739,83,10,-.27,white);
    }),
    tail:paint('tail',70,845,640,360,(cut,label)=>{
      cut(scarlet,-231,1011,53,961,93,927);
      cut(dark,-200,984,70,921,243,748,123,843);
      cut(dark,15,912,151,800,351,652,228,711,119,806);
      cut(scarlet,77,860,157,788,213,749,158,779);
      label('125',255,719,84,29,-.54,rally?dark:white);
    }),
    mud:paint('mud',1450,858,560,160,(cut)=>{
      cut(scarlet,1224,889,1392,849,1542,851,1318,826);
      cut(dark,1210,902,1443,865,1295,885);
    })
  };
}
