"use strict";
/* 「短い声」だけを拾う判定。言葉は聞き分けない。録音も送信もしない。
   ・200〜700Hz だけを見る（風のゴーという音と、読み上げ・合図の高い音を除く）
   ・声の高さの繰り返し（周期性）がある音だけを声とみなす
   ・前後が静かで 0.07〜0.9 秒の声だけを合図にする（長い会話は無視）
   feed() は連続した音の塊を受け取り、合図があれば声の出始めの時刻(秒)を返す */
class VoiceGate{
  constructor(sr,sens=1){
    this.sr=sr;this.dec=Math.max(1,Math.round(sr/6000));this.r=sr/this.dec;
    const bq=(type,f,q)=>{const w=2*Math.PI*f/sr,c=Math.cos(w),a=Math.sin(w)/(2*q),n=1+a,h=type==="hp";
      return{b0:(h?1+c:1-c)/2/n,b1:(h?-(1+c):1-c)/n,b2:(h?1+c:1-c)/2/n,a1:-2*c/n,a2:(1-a)/n,x1:0,x2:0,y1:0,y2:0}};
    this.f=[.51,.601,.9,2.563].flatMap(q=>[bq("hp",200,q),bq("lp",700,q)]); // 8次。急な傾きで風と読み上げを切り離す
    this.lo=Math.floor(this.r/400);this.hi=Math.ceil(this.r/90);this.win=Math.round(this.r*.04);
    this.buf=new Float32Array(this.win+this.hi);this.fill=0;this.phase=0;this.n=0;
    this.floor=.002;this.level=0;this.thr=.01;this.voiced=false;
    this.first=null;this.lastV=-9;this.cnt=0;this.prevEnd=-9;this.setSens(sens);
  }
  setSens(s){this.base=[.03,.012,.005][s]??.012}
  feed(x){
    const hop=Math.max(1,Math.round(this.r*.02));let hit=null;
    for(let i=0;i<x.length;i++){
      let v=x[i];
      for(const q of this.f){const y=q.b0*v+q.b1*q.x1+q.b2*q.x2-q.a1*q.y1-q.a2*q.y2;q.x2=q.x1;q.x1=v;q.y2=q.y1;q.y1=y;v=y}
      this.n++;
      if(++this.phase<this.dec)continue;this.phase=0;
      this.buf.copyWithin(0,1);this.buf[this.buf.length-1]=v;
      if(++this.fill>=hop){this.fill=0;const h=this.frame(this.n/this.sr);if(h!=null)hit=h}
    }
    return hit;
  }
  frame(t){
    const b=this.buf,N=this.win,o=this.hi;let e0=0;
    for(let i=0;i<N;i++)e0+=b[o+i]*b[o+i];
    const rms=Math.sqrt(e0/N);this.level=rms;this.thr=Math.max(this.base,this.floor*2);
    let best=0;
    if(rms>this.thr)for(let L=this.lo;L<=this.hi;L++){let c=0,e=0;
      for(let i=0;i<N;i++){const y=b[o+i-L];c+=b[o+i]*y;e+=y*y}
      const r=c/Math.sqrt(e0*e+1e-20);if(r>best)best=r}
    const v=this.voiced=best>.7;
    if(!v)this.floor+=(rms-this.floor)*(rms<this.floor?.1:.02);
    if(v){
      if(this.first==null){this.first=t-.04;this.cnt=0}
      this.lastV=t;this.cnt++;
    }else if(this.first!=null&&t-this.lastV>.35){
      const s=this.first,end=this.lastV,d=end-s,quiet=s-this.prevEnd>.5,dense=this.cnt*.02/d;
      this.first=null;
      if(this.cnt>=4)this.prevEnd=end;          // 一瞬の雑音は「前の声」に数えない
      if(this.cnt>=4&&d>=.07&&d<=.9&&dense>.5&&quiet)return s;
    }
    return null;
  }
}
if(typeof module!=="undefined")module.exports=VoiceGate;
