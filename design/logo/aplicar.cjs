// Gera os ícones e o componente de marca usados pelo app. Uso: node design/logo/aplicar.cjs
const fs=require('fs'),path=require('path');const K=require('./kit-mago.cjs'),{V,C,icone,mago,mini,svg}=K;const R=path.join(__dirname,'../..'),at=(...p)=>path.join(R,...p);
const n=v=>+v.toFixed(2);
// "Librio" como um único contorno (nonzero: furos em sentido contrário)
const B=208,S=34,A=62,I=28,cy=B-A;let x=0,d='M0 32H36V176H100V208H0Z',dot;
const rect=(X,y,h)=>d+=`M${X} ${y}h${S}v${h}h${-S}Z`,circ=(cx,y,r,s=1)=>`M${cx-r} ${y}a${r} ${r} 0 1 ${s} ${2*r} 0a${r} ${r} 0 1 ${s} ${-2*r} 0Z`;
const i=()=>{rect(x,86,122);d+=circ(x+17,50,20);x+=54},ring=c=>d+=circ(c,cy,A)+circ(c,cy,I,0);
x=114;i();rect(x,28,180);
// a haste do b invade o furo só na borda, então nada se sobrepõe a ele
ring(x+A);x+=140;rect(x,86,122);{const a=-58*Math.PI/180,k=x+A,f=q=>`${n(k+q*Math.cos(a))} ${n(cy+q*Math.sin(a))}`;d+=`M${x} ${cy}A${A} ${A} 0 0 1 ${f(A)}L${f(I)}A${I} ${I} 0 0 0 ${x+S} ${cy}Z`;x+=106}
i();x-=6;ring(x+A);x+=134;dot=circ(x+20,188,20);const W=x+40;
const lens=(xs,y,o,q,r)=>xs.map(c=>circ(c,y,o)+circ(c,y,q,0)).join('')+r;
const G=lens([92,164],156,26,14,'M117 151H139V161H117Z'),GP=lens([88,168],160,30,15,'M117 153H139V167H117Z'),GC=lens([90,166],157,30,20,'M119 152H137V162H119Z');
const miniD=mini('a','b').match(/ d="([^"]+)"/)[1];
fs.writeFileSync(at('src/components/Brand.tsx'),`// Traçados gerados por design/logo/aplicar.cjs.
const hat = "${K.HAT}";
const book = "${K.PG}";
const glasses = "${G}";
const compact = "${miniD}";
const compactGlasses = "${GP}";
const wideGlasses = "${GC}";
const word = "${d}";
const dot = "${dot}";

type Props = { className?: string };

/** Símbolo com o nome. O nome acessível vem do próprio desenho. */
export function BrandLogo({ className }: Props) {
  return (
    <svg viewBox="0 0 ${292+W+16} 256" role="img" aria-label="Librio" className={className}>
      <path d={hat + book} className="fill-accent" />
      <path d={glasses} className="fill-mark" />
      <g transform="translate(292)">
        <path d={word} className="fill-ink" />
        <path d={dot} className="fill-mark" />
      </g>
    </svg>
  );
}

/** Símbolo com traços reforçados, para 32 px ou menos. */
export function BrandSymbolSmall({ className }: Props) {
  return (
    <svg viewBox="0 0 256 256" aria-hidden="true" className={className}>
      <path d={compact} className="fill-accent" />
      <path d={compactGlasses} className="fill-mark" />
    </svg>
  );
}

export function BrandSymbol({ className }: Props) {
  return (
    <svg viewBox="0 0 256 256" aria-hidden="true" className={className}>
      <path d={hat + book} className="fill-accent" />
      <path d={glasses} className="fill-mark" />
    </svg>
  );
}

/** O mago como personagem: um olho aberto, outro cerrado e o chapéu torto. */
export function ConfusedWizard({ className }: Props) {
  return (
    <svg viewBox="-12 -24 280 296" aria-hidden="true" className={className}>
      <path d={hat} transform="translate(0 -11) rotate(-8 128 114)" className="fill-accent" />
      <path d={book} transform="translate(0 9)" className="fill-accent" />
      <path d={wideGlasses} className="fill-mark" />
      <path d="${circ(90,157,10)}M155 153H177V161H155Z" className="fill-accent" />
    </svg>
  );
}
`);
(async()=>{const b=await require('playwright').chromium.launch({channel:'msedge'}),p=await b.newPage();
 const png=async(s,w,h,f)=>{await p.setViewportSize({width:w,height:h});await p.setContent(`<style>*{margin:0}svg{display:block;width:${w}px;height:${h}px}</style>${s}`);const o=await p.screenshot({omitBackground:!f});if(f&&typeof f==='string')fs.writeFileSync(f,o);return o};
 const save=async(s,w,h,f)=>fs.writeFileSync(at(f),await png(s,w,h));const c=C.escuro,bg='#171A27';
 const app=icone(bg,c[0],c[1],56,.76),peq=icone(bg,c[0],c[1],48,.88,mini);
 const solto=(a,b2)=>svg(256,256,`<g transform="translate(${128-128*.56} ${128-130*.56}) scale(.56)">${mago(a,b2)}</g>`);
 await save(app,1024,1024,'public/librio-icon.png');fs.writeFileSync(at('public/favicon.svg'),peq);await save(peq,32,32,'public/favicon-32.png');await save(icone(bg,c[0],c[1],0,.66),180,180,'public/apple-touch-icon.png');
 const ico=[];for(const z of[16,24,32,48,64,128,256])ico.push([z,await png(z<=48?peq:app,z,z)]);const hd=Buffer.alloc(6+16*ico.length);hd.writeUInt16LE(1,2);hd.writeUInt16LE(ico.length,4);let off=hd.length;ico.forEach(([z,q],k)=>{const o=6+16*k;hd[o]=z%256;hd[o+1]=z%256;hd.writeUInt16LE(1,o+4);hd.writeUInt16LE(32,o+6);hd.writeUInt32LE(q.length,o+8);hd.writeUInt32LE(off,o+12);off+=q.length});fs.writeFileSync(at('electron/icon.ico'),Buffer.concat([hd,...ico.map(q=>q[1])]));
 await p.setViewportSize({width:1024,height:1024});await png(icone(bg,c[0],c[1],0,.66),1024,1024,at('mobile/assets/librio-icon.png'));
 await save(solto(c[0],c[1]),1024,1024,'mobile/assets/librio-icon-foreground.png');await save(solto('#FFFFFF','#FFFFFF'),1024,1024,'mobile/assets/librio-icon-monochrome.png');
 const ar=(292+W+16)/256,H=44,w=Math.round(ar*H);for(const[t,k]of[['dark','escuro'],['light','claro']])for(const q of[1,2,3])await save(V.horizontal(...C[k]),w*q,H*q,`mobile/assets/librio-logo-${t}${q>1?'@'+q+'x':''}.png`);
 console.log('logo mobile',w+'x'+H);await b.close()})();
