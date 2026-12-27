// Personagem v2: os óculos mudam de forma com a expressão. Uso: node design/logo/expressoes.cjs [captura.png]
const fs=require('fs'),path=require('path');const {HAT,PG,P,O,C,svg}=require('./kit-mago.cjs');
const circ=r=>`M${-r} 0a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0Z`;
// Lentes centradas em 0,0, desenhadas para o lado esquerdo; a direita é espelhada
const L={redonda:circ(25),grande:circ(31),meia:'M-26 -9H26C27 13 15 25 0 25S-27 13 -26 -9Z',
 riso:'M-28 20C-34 -8 -21 -27 0 -27S34 -8 28 20Q0 6 -28 20Z',brava:'M-26 -19L26 -3C26 15 14 25 0 25C-17 25 -28 8 -26 -19Z',
 triste:'M26 -19L-26 -3C-26 15 -14 25 0 25C17 25 28 8 26 -19Z',cerrada:'M-22 -7H22C22 9 12 16 0 16S-22 9 -22 -7Z',
 coracao:'M0 27C-13 16 -29 5 -29 -10C-29 -20 -22 -26 -14 -26C-7 -26 -2 -22 0 -17C2 -22 7 -26 14 -26C22 -26 29 -20 29 -10C29 5 13 16 0 27Z',piscada:'M-26 9Q-6 -15 26 0',
 sono:'M-27 -13Q0 -3 27 -13C30 11 16 26 0 26S-30 11 -27 -13Z'};
const ponto=(x,y,r)=>({d:O(x,y,r)}),arco=(x,y,s,r=9)=>({s:`M${x-r} ${y}A${r} ${r} 0 0 ${s} ${x+r} ${y}`});
// l: lentes [esq, dir]; x: centros; o: olhos relativos ao centro de cada lente; p: ponte [x1,x2,y]; g: óculos; h: chapéu; b: livro
const E={
 neutro:{l:['redonda','redonda'],o:[ponto(0,0,9),ponto(0,0,9)],p:[116,140,157]},
 lendo:{l:['meia','meia'],o:[ponto(0,7,8),ponto(0,7,8)],p:[116,140,152],g:'translate(0 8)',h:'translate(0 3)',ler:1},
 feliz:{l:['riso','riso'],o:[arco(0,-1,1,10),arco(0,-1,1,10)],p:[118,138,153],g:'translate(0 -3)',h:'translate(0 -11) rotate(-4 128 114)'},
 apaixonado:{l:['coracao','coracao'],o:[ponto(0,0,8),ponto(0,0,8)],p:[118,138,148],x:[88,168],h:'translate(0 -9) rotate(4 128 114)'},
 piscando:{l:['redonda','piscada'],o:[ponto(2,0,9),null],p:[116,140,157],h:'translate(0 -3) rotate(5 128 114)',g:'rotate(4 128 157)'},
 surpreso:{l:['grande','grande'],o:[ponto(0,0,5),ponto(0,0,5)],p:[117,139,157],x:[86,170],h:'translate(0 -22)',b:'translate(0 14)'},
 confuso:{l:['grande','cerrada'],o:[ponto(3,-3,9),ponto(0,3,6)],p:[119,144,157],x:[88,168],g:'translate(0 -5) rotate(-6 128 157)',h:'translate(0 -17) rotate(9 128 114)'},
 bravo:{l:['brava','brava'],o:[ponto(5,8,8),ponto(-5,8,8)],p:[116,140,160],h:'translate(0 7)',g:'translate(0 2)'},
 triste:{l:['triste','triste'],o:[ponto(3,9,7),ponto(-3,9,7)],p:[116,140,150],g:'translate(0 5)',h:'translate(0 4) rotate(3 128 114)'}};
const BRIM='M30 104H226A10 10 0 0 1 226 124H30A10 10 0 0 1 30 104Z';
// Chapéu mole e livro amassado pelo rosto
const MOLE='M70 92L104 44C122 16 158 10 188 28C214 44 226 66 224 92C210 72 194 62 176 64L186 92Z'+BRIM;
const CAMA='M122 236C108 216 64 200 2 204V236C52 232 98 242 122 268Z M134 238C160 226 206 224 254 212V244C210 254 164 254 134 268Z';
const Z=(x,y,k)=>`M${x} ${y}h${k}v${k*.27}l${-k*.6} ${k*.46}h${k*.6}v${k*.27}h${-k}v${-k*.27}l${k*.6} ${-k*.46}h${-k*.6}Z`;
E.dormindo={l:['sono','sono'],o:[arco(0,5,0,9),arco(0,5,0,9)],p:[117,139,150],sono:1};
const oculos=(e,a,b)=>{const x=e.x||[90,166],f=(i)=>`<g transform="translate(${x[i]} 157)${i?' scale(-1 1)':''}"><path d="${L[e.l[i]]}"/></g>`;
 const olho=i=>{const o=e.o[i];return o?`<g transform="translate(${x[i]} 157)">${o.d?P(a,o.d):`<path fill="none" stroke="${a}" stroke-width="6.5" stroke-linecap="round" d="${o.s}"/>`}</g>`:''};
 return `<g fill="none" stroke="${b}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round">${f(0)+f(1)}<path stroke-linecap="butt" d="M${e.p[0]-2} ${e.p[2]}H${e.p[1]+2}"/></g><g${e.ler?' class="lendo"':''}>${olho(0)+olho(1)}</g>`};
const cara2=(k,a,b)=>{const e=E[k];if(e.sono)return `<g class="respira"><g transform="translate(-2 28) rotate(14 128 150)">${P(a,MOLE)}${oculos(e,a,b)}</g></g>${P(a,CAMA)}<g class="zzz">${[[206,24,18],[232,-10,26]].map(z=>`<g>${P(b,Z(...z))}</g>`).join('')}</g>`;
 return `<g transform="${e.h||'translate(0 0)'}">${P(a,HAT)}</g><g transform="translate(0 9)"><g transform="${e.b||'translate(0 0)'}">${P(a,PG)}</g></g><g transform="${e.g||'translate(0 0)'}">${oculos(e,a,b)}</g>`};
const VB=[280,296,-12,-24],face2=(k,c)=>{const[w,h,x,y]=VB;return svg(w,h,cara2(k,...c),x,y)};
module.exports={cara2,face2,E};
if(require.main===module)(async()=>{const OUT=path.join(__dirname,'mago-leitor','expressoes');fs.mkdirSync(OUT,{recursive:true});
 for(const k in E)for(const c of['escuro','claro'])fs.writeFileSync(path.join(OUT,`mago-${k}-${c}.svg`),face2(k,C[c]));
 const S=process.argv[2];if(!S)return;const b=await require('playwright').chromium.launch({channel:'msedge'}),p=await b.newPage({viewport:{width:1300,height:900}});
 const row=(c,z,bg)=>`<div style="background:${bg};display:flex;flex-wrap:wrap;gap:${z>99?20:14}px;padding:16px">${Object.keys(E).map(k=>`<span style="width:${z}px">${face2(k,C[c])}</span>`).join('')}</div>`;
 await p.setContent(`<style>body{margin:0}svg{display:block}</style>${row('escuro',235,'#171A27')}${row('claro',110,'#FFFAF0')}${row('escuro',48,'#171A27')}`);await p.screenshot({path:S,fullPage:true});await b.close()})();
