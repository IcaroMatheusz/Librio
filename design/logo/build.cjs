// Gera os SVGs dos conceitos e a folha de comparação. Uso: node design/logo/build.cjs
const fs=require('fs'),path=require('path');const D=__dirname;
const n=v=>+v.toFixed(2), rad=a=>a*Math.PI/180;
// A: cavalo de Troia, crina = livros em leque
const C=[96,172], P=(r,a)=>[n(C[0]+r*Math.cos(rad(a))),n(C[1]+r*Math.sin(rad(a)))];
function block(a,w,r0,r1,small){const u=[Math.cos(rad(a)),Math.sin(rad(a))],v=[-u[1],u[0]];
 const q=(r,s)=>[n(C[0]+u[0]*r+v[0]*s),n(C[1]+u[1]*r+v[1]*s)].join(' ');
 const p=(a,b)=>`M${q(a,-w/2)}L${q(b,-w/2)}L${q(b,w/2)}L${q(a,w/2)}Z`;return small?p(r0,r1):p(r0,r1-20)+p(r1-14,r1)}
const mane=small=>[[-57,146],[-38,156],[-19,144],[0,154],[19,142]].map(([a,r])=>block(a,small?24:27,small?104:102,r,small)).join('');
const [px,py]=P(92,-66),[bx,by]=P(92,24);
const horse=(c1,c2,small)=>`<path fill="${c1}" fill-rule="evenodd" d="M122 36L${px} ${py}A92 92 0 0 1 ${bx} ${by}V232H88L112 164L76 180L56 196L28 172L36 144L82 75L88 76Z M78 118A15 15 0 0 0 108 118Z"/><path fill="${c2}" d="${mane(small)}"/>`;
// B: página de quadrinhos em L
const page=(c1,c2)=>`<path fill="${c1}" d="M56 24H100V172H216V216A16 16 0 0 1 200 232H56A16 16 0 0 1 40 216V40A16 16 0 0 1 56 24Z"/><path fill="${c2}" d="M116 24H170L146 156H116Z M187 24H200A16 16 0 0 1 216 40V156H163Z"/>`;
// C: coluna jônica, capitel = livro aberto
const pages='M80 92A20 20 0 0 1 60 112A34 34 0 0 1 60 44C88 44 114 54 128 78C142 54 168 44 196 44A34 34 0 0 1 196 112A20 20 0 0 1 176 92';
const column=(c1,c2)=>`<path fill="none" stroke="${c2}" stroke-width="22" stroke-linejoin="round" d="${pages}"/><path fill="${c1}" d="M92 116H112V204H92ZM118 104H138V204H118ZM144 116H164V204H144ZM64 212H192V234H64Z"/>`;
// D: capa de livro com o cavalo recortado (crina em ameias)
const cover=(c1,c2)=>{const k=.84,t=([x,y])=>n(74+(x-28)*k)+' '+n(232-(232-y)*k),pt=(q,a)=>[96+q*Math.cos(rad(a)),172+q*Math.sin(rad(a))];
 let m=[];for(let i=0;i<4;i++){const a=-60+i*22;m.push(pt(90,a),pt(114,a),pt(114,a+14),pt(90,a+14))}
 const h=[[122,36],...m,[pt(90,21)[0],232],[88,232],[112,164],[76,180],[56,196],[28,172],[36,144],[82,75],[88,76]];
 return `<path fill="${c2}" d="M32 28H48V232H32A16 16 0 0 1 16 216V44A16 16 0 0 1 32 28Z"/><path fill="${c1}" fill-rule="evenodd" d="M62 28H224A16 16 0 0 1 240 44V216A16 16 0 0 1 224 232H62Z M${h.map(t).join('L')}Z M${t([76,116])}A15 15 0 0 0 ${t([111,116])}Z"/>`};
// E: óculos cujas lentes são as páginas de um livro
const glasses=(c1,c2)=>{const o='M114 92C92 74 54 68 14 76V178C54 170 92 176 114 194Z',i='M94 104C76 94 56 91 34 93V155C56 153 76 156 94 163Z',mir=d=>d.replace(/(\d+) (\d+)/g,(_,a,b)=>(256-a)+' '+b).replace(/V(\d+)/g,(_,y)=>'L'+(y==178?242:222)+' '+y);
 return `<path fill="${c1}" fill-rule="evenodd" d="${o}${i}${mir(o)}${mir(i)}"/><path fill="${c1}" d="M108 100C116 84 140 84 148 100V122C140 104 116 104 108 122Z"/><path fill="${c2}" d="M46 118H86A20 20 0 0 1 46 118Z M170 118H210A20 20 0 0 1 170 118Z"/>`};
// F: livro aberto que é balão de fala
const balloon=(c1,c2)=>`<path fill="${c1}" d="M120 62C94 40 58 32 32 32A16 16 0 0 0 16 48V168A16 16 0 0 0 32 184H44V236L88 190C100 193 111 198 120 206Z"/><path fill="${c2}" d="M136 62C162 40 198 32 224 32A16 16 0 0 1 240 48V168A16 16 0 0 1 224 184C190 184 158 190 136 206Z"/>`;
// G: L é a estante, i é o leitor
const li=(c1,c2)=>`<path fill="${c1}" d="M32 24H88V176H224V232H48A16 16 0 0 1 32 216Z"/><path fill="${c2}" d="M128 96H184V160H128Z M184 52A28 28 0 1 1 128 52A28 28 0 1 1 184 52Z"/>`;
// Wordmark "Librio." construído: haste 34, altura-x 124, caixa-alta 176
function word(c,dot){let o='',x=0;const B=208,S=34,R=62,r=28,cy=B-R;
 const rect=(X,y,w,h)=>o+=`<path fill="${c}" d="M${X} ${y}h${w}v${h}h${-w}Z"/>`;
 const ring=cx=>o+=`<path fill="${c}" fill-rule="evenodd" d="M${cx-R} ${cy}a${R} ${R} 0 1 0 ${2*R} 0a${R} ${R} 0 1 0 ${-2*R} 0ZM${cx-r} ${cy}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0Z"/>`;
 const i=()=>{rect(x,B-122,S,122);o+=`<circle fill="${c}" cx="${x+17}" cy="50" r="20"/>`;x+=S+20};
 o+=`<path fill="${c}" d="M0 32H36V176H100V208H0Z"/>`;x=114;i();
 rect(x,28,S,180);ring(x+R);x+=2*R+16;
 rect(x,B-122,S,122);{const a=rad(-58),k=x+R,f=q=>`${n(k+q*Math.cos(a))} ${n(cy+q*Math.sin(a))}`;o+=`<path fill="${c}" d="M${x} ${cy}A${R} ${R} 0 0 1 ${f(R)}L${f(r)}A${r} ${r} 0 0 0 ${x+S} ${cy}Z"/>`;x+=106}
 i();x-=6;ring(x+R);x+=2*R+10;o+=`<circle fill="${dot}" cx="${x+20}" cy="188" r="20"/>`;return{o,w:x+40}}
const svg=(w,b,t)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 256" role="img"><title>${t}</title>${b}</svg>`;
const lock=(f,a,b,c,d)=>{const w=word(c,d);return svg(292+w.w+16,f(a,b)+`<g transform="translate(292 0)">${w.o}</g>`,'Librio')};
const K='#111111',G='#8A8A8A';
const L=[['a-cavalo-estante',horse,'Cavalo-estante','O cavalo de Troia do Librio, com livros no lugar da crina.'],['b-pagina-l',page,'Página L','Uma página de quadrinhos cujos painéis formam o L.'],['c-coluna-livro',column,'Coluna-livro','Uma coluna jônica cujo topo é um livro aberto.'],['d-capa-cavalo',cover,'Capa do cavalo','O cavalo de Troia recortado na capa de um livro.'],['e-oculos-livro',glasses,'Óculos-livro','Os óculos do cavalo, com páginas no lugar das lentes.'],['f-balao-livro',balloon,'Balão-livro','Um livro aberto que também é um balão de fala.'],['g-monograma-li',li,'Monograma Li','O L é a estante e o i é quem lê.']];
for(const[k,f]of L){fs.writeFileSync(path.join(D,k+'.svg'),svg(256,f(K,K),'Librio'));fs.writeFileSync(path.join(D,k+'-horizontal.svg'),lock(f,K,K,K,K));}
fs.writeFileSync(path.join(D,'a-cavalo-estante-pequeno.svg'),svg(256,horse(K,K,true),'Librio'));
module.exports={L,svg,lock,horse,page,column,cover,glasses,balloon,li,word};
if(require.main===module)(async()=>{
 const s=(f,z,a=K,b=a)=>`<span style="display:inline-block;width:${z}px;height:${z}px">${svg(256,f(a,b,z<=32),'')}</span>`;
 const html=`<meta charset=utf8><style>body{margin:0;background:#fff;font:18px Segoe UI;color:#222;width:1500px}.g{display:grid;grid-template-columns:repeat(3,1fr)}.c{padding:36px;border-right:1px solid #ddd}svg{display:block;width:100%;height:100%}.r{display:flex;gap:24px;align-items:center;margin-top:24px;height:72px}h2{margin:26px 0 6px;font-size:26px}p{margin:0;color:#555;height:52px}.t{width:132px;height:132px;border-radius:30px;display:grid;place-items:center}</style><div class=g>${L.map(([k,f,t,d],j)=>`<div class=c><center>${s(f,300)}</center><div style="height:76px;margin-top:30px">${lock(f,K,K,K,K)}</div><div class=r>${s(f,64)}${s(f,32)}${s(f,24)}${s(f,16)}</div><div class=r style="height:140px"><div class=t style="background:#171A27">${s(f,96,'#A685FF','#FEE685')}</div><div class=t style="background:#FFFAF0">${s(f,96,'#7008E7','#302347')}</div><div class=t style="background:#111">${s(f,96,'#fff')}</div></div><h2>${'ABCDEFG'[j]} · ${t}${j===3?' — recomendado':''}</h2><p>${d}</p></div>`).join('')}</div>`;
 const b=await require('playwright').chromium.launch({channel:'msedge'});const p=await b.newPage({viewport:{width:1500,height:900}});await p.setContent(html);await p.screenshot({path:path.join(D,'conceitos.png'),fullPage:true});await b.close()})();
