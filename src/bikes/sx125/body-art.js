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
      // One word in several colours. Laid out along the reading direction, so
      // both sides of the bike read from left to right.
      const word=(pieces,x,y,size,angle)=>{
        const total=pieces.reduce((n,p)=>n+p[1],0);
        let u=-total/2;
        for(const [text,width,color] of pieces){
          const d=(u+width/2)*side;
          label(text,x+d*Math.cos(angle),y+d*Math.sin(angle),width-1.5,size,angle,color);
          u+=width;
        }
      };
      const edge=(color,width,...xy)=>{
        c.strokeStyle=color; c.lineWidth=width; c.lineJoin='miter'; c.miterLimit=3;
        c.beginPath();
        for(let i=0;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);
        c.closePath(); c.stroke();
      };
      draw(cut,label,word,edge);
    },{width:w*2,height:h*2,key:'sx125:v4:'+id+':'+side+':'+rally});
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
    scoop:paint('scoop',960,755,560,220,(cut,label,word,edge)=>{
      cut(dark,692,762,871,754,1003,848,1198,697,1052,719,923,691);
      if(!rally)cut(light,688,752,752,779,872,768,905,745,802,716);
      cut('#535868',818,756,1001,812,925,764,1078,734);
      cut(scarlet,910,802,1145,740,1130,749);
      cut(scarlet,864,760,1065,727,945,701);
      cut('#039858',803,747,886,756,921,745,850,733);
      cut(white,850,733,921,745,957,733,895,720);
      cut(dark,910,795,1007,839,1104,799,1166,736,1000,766);
      // Interlocking angular SX strokes, first drawn on a level baseline.
      const place=points=>points.flatMap(([x,y])=>{
        const u=side>0?x:232-x;
        return [926+u+y*.27,767+y-u*.27];
      });
      const S=place([[12,58],[112,58],[95,44],[22,44],[106,27],[91,7],[0,7],[14,20],[79,20],[0,37]]);
      const X=place([[100,58],[136,58],[163,41],[198,58],[232,58],[183,32],[215,7],[179,7],[154,24],[116,7],[82,7],[137,33]]);
      // The black bike has a thin red line around the letters, read from the 2021 right photo.
      if(!rally)for(const [color,width] of [[scarlet,17],[dark,11]])for(const letter of [S,X])edge(color,width,...letter);
      if(!rally)cut(dark,...place([[99,47],[132,33],[108,13],[96,26]]));
      cut(light,...S); cut(light,...X);
      cut(light,905,812,940,808,917,805);
    }),
    tail:paint('tail',70,805,640,430,(cut,label,word)=>{
      cut(light,-206,986,46,949,46,957,-206,994);
      cut(scarlet,-196,981,46,948,50,914,-52,940);
      cut(dark,92,846,204,752,152,739,120,744);
      cut(scarlet,30,842,64,832,86,776,186,708,180,692,104,728,66,768);
      word([['SX',42,scarlet],['125',49,rally?dark:white]],238,678,26,-.55);
    }),
    mud:paint('mud',1450,858,560,160,(cut)=>{
      cut(scarlet,1206,874,1312,846,1482,848,1290,822);
      cut('#8f1622',1290,822,1345,832,1482,848,1312,846);
    })
  };
}
