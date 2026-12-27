// Kit de marca do Mago leitor. Uso: node design/logo/kit-mago.cjs [pasta-de-capturas]
const fs=require('fs'),path=require('path');const {word}=require('./build.cjs');const OUT=path.join(__dirname,'mago-leitor');
const P=(c,d)=>`<path fill="${c}" fill-rule="evenodd" d="${d}"/>`,O=(x,y,r)=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0Z`;
const HAT='M70 92L116 26C134 4 170 4 194 32C172 30 162 40 168 54L186 92Z M30 104H226A10 10 0 0 1 226 124H30A10 10 0 0 1 30 104Z';
const PG='M134 202C152 188 180 184 212 188V212C184 214 156 228 134 250Z M122 202C104 188 76 184 44 188V212C72 214 100 228 122 250Z';
const mago=(a,b)=>P(a,HAT+PG)+P(b,O(92,156,26)+O(92,156,14)+O(164,156,26)+O(164,156,14))+P(b,'M117 151H139V161H117Z');
// Até 32 px: chapéu e aba unidos, óculos e livro mais pesados
const mini=(a,b)=>P(a,'M58 96L110 24C132 2 176 2 202 36C178 34 170 44 176 58L196 96H232A14 14 0 0 1 232 124H24A14 14 0 0 1 24 96Z M137 210C156 198 184 194 220 196V226C188 228 160 238 137 254Z M119 210C100 198 72 194 36 196V226C68 228 96 238 119 254Z')+P(b,O(88,160,30)+O(88,160,15)+O(168,160,30)+O(168,160,15))+P(b,'M117 153H139V167H117Z');
// Personagem: lentes maiores, com olhos
const X=[90,166],arc=(d,c)=>`<path fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round" d="${d}"/>`;
const eyes={neutro:c=>P(c,X.map(x=>O(x,157,9)).join('')),lendo:c=>`<g class="lendo">${P(c,X.map(x=>O(x,163,9)).join(''))}</g>`,feliz:c=>arc(X.map(x=>`M${x-10} 161A10 10 0 0 1 ${x+10} 161`).join(''),c),dormindo:c=>arc(X.map(x=>`M${x-10} 156A10 10 0 0 0 ${x+10} 156`).join(''),c),surpreso:c=>P(c,X.map(x=>O(x,157,5)).join('')),confuso:c=>P(c,O(90,157,10)+'M155 153H177V161H155Z')};
const hatT={surpreso:'translate(0 -16)',confuso:'translate(0 -11) rotate(-8 128 114)',dormindo:'translate(0 -6) rotate(5 128 114)'};
const cara=(k,a,b)=>`<g transform="${hatT[k]||'translate(0 0)'}">${P(a,HAT)}</g><g transform="translate(0 9)">${P(a,PG)}</g>${P(b,O(90,157,30)+O(90,157,20)+O(166,157,30)+O(166,157,20))}${P(b,'M119 152H137V162H119Z')}${eyes[k](a)}`;
const svg=(w,h,b,x=0,y=0)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" role="img"><title>Librio</title>${b}</svg>`;
const W=word('#000','#000').w;
const V={simbolo:(a,b)=>svg(256,256,mago(a,b)),pequeno:(a,b)=>svg(256,256,mini(a,b)),
 horizontal:(a,b,t)=>svg(292+W+16,256,mago(a,b)+`<g transform="translate(292 0)">${word(t,b).o}</g>`),
 empilhada:(a,b,t)=>svg(W+40,640,`<g transform="translate(${((W+40-400)/2).toFixed(1)} 0) scale(1.5625)">${mago(a,b)}</g><g transform="translate(20 408)">${word(t,b).o}</g>`),
 nome:(a,b,t)=>svg(W+16,196,word(t,b).o,-8,20)};
const C={escuro:['#A685FF','#FEE685','#FFFFFF'],claro:['#7008E7','#302347','#292524'],preto:['#111111','#111111','#111111'],branco:['#FFFFFF','#FFFFFF','#FFFFFF']};
const icone=(bg,a,b,r,k,f=mago)=>svg(256,256,`<rect width="256" height="256" rx="${r}" fill="${bg}"/><g transform="translate(${128-128*k} ${128-130*k}) scale(${k})">${f(a,b)}</g>`);
module.exports={mago,mini,cara,V,C,icone,eyes,HAT,PG,P,O,svg};
if(require.main===module)(async()=>{const w=(f,d)=>fs.writeFileSync(path.join(OUT,f),d);
 for(const n in V)for(const c in C)w(`librio-${n}-${c}.svg`,V[n](...C[c]));
 for(const k in eyes)w(`mago-${k}.svg`,svg(280,296,cara(k,...C.escuro),-12,-24));
 const I={app:icone('#171A27','#A685FF','#FEE685',56,.72),quadrado:icone('#171A27','#A685FF','#FEE685',0,.62),favicon:icone('#171A27','#A685FF','#FEE685',48,.86,mini)};
 for(const k in I)w(`icone-${k}.svg`,I[k]);
 const b=await require('playwright').chromium.launch({channel:'msedge'}),p=await b.newPage();
 const png=async(s,z)=>{await p.setViewportSize({width:z,height:z});await p.setContent(`<style>*{margin:0}svg{display:block;width:${z}px;height:${z}px}</style>${s}`);return p.screenshot({omitBackground:true})};
 const ico=[];for(const z of[16,32,48]){const d=await png(I.favicon,z);ico.push([z,d]);w(`favicon-${z}.png`,d)}
 for(const[k,z,n]of[['app',256,'icone-256'],['app',512,'icone-512'],['quadrado',180,'apple-touch-180'],['quadrado',1024,'icone-quadrado-1024']])w(n+'.png',await png(I[k],z));
 const hd=Buffer.alloc(6+16*ico.length);hd.writeUInt16LE(1,2);hd.writeUInt16LE(ico.length,4);let off=hd.length;ico.forEach(([z,d],i)=>{const q=6+16*i;hd[q]=z;hd[q+1]=z;hd.writeUInt16LE(1,q+4);hd.writeUInt16LE(32,q+6);hd.writeUInt32LE(d.length,q+8);hd.writeUInt32LE(off,q+12);off+=d.length});w('favicon.ico',Buffer.concat([hd,...ico.map(x=>x[1])]));
 const S=process.argv[2];if(S){await p.setViewportSize({width:1400,height:900});const d=C.escuro,B=(s,z)=>`<span style="width:${z}px;display:block">${s}</span>`;
 await p.setContent(`<style>body{margin:20px;background:#171A27;font:14px Segoe UI;color:#fff}div{display:flex;gap:26px;align-items:center;margin-bottom:26px}svg{display:block;width:100%}</style><div>${B(V.simbolo(...d),200)}${B(V.pequeno(...d),200)}${B(V.horizontal(...d),420)}${B(V.empilhada(...d),220)}</div><div>${Object.keys(eyes).map(k=>B(svg(280,296,cara(k,...d),-12,-24),190)).join('')}</div><div>${B(I.app,160)}${B(I.quadrado,160)}${B(I.favicon,160)}${[48,32,24,16].map(z=>B(V.simbolo(...d),z)+B(V.pequeno(...d),z)+B(I.favicon,z)).join('')}</div>`);await p.screenshot({path:path.join(S,'kit1.png'),fullPage:true})}
 await b.close()})();
