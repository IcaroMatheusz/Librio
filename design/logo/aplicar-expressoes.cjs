// Leva as expressões do mago para o app: componente do site e PNGs do celular. Uso: node design/logo/aplicar-expressoes.cjs
const fs=require('fs'),path=require('path');const {HAT,PG,C}=require('./kit-mago.cjs'),{cara2,face2}=require('./expressoes.cjs');const at=(...p)=>path.join(__dirname,'../..',...p);
const nome={neutro:'neutral',lendo:'reading',feliz:'happy',piscando:'winking',confuso:'confused',bravo:'angry',triste:'sad',dormindo:'sleeping'};
const site=Object.keys(nome),celular=site.filter(k=>k!=='feliz');
const jsx=k=>cara2(k,'A','B').replace(/ transform="translate\(0 0\)"/g,'').replace(/<g><path([^>]*)\/><\/g>/g,'<path$1/>')
 .replace(/fill="A" fill-rule="evenodd"/g,'className="fill-accent" fillRule="evenodd"').replace(/fill="B" fill-rule="evenodd"/g,'className="fill-mark" fillRule="evenodd"')
 .replace(/fill="none" stroke="A"/g,'fill="none" className="stroke-accent"').replace(/fill="none" stroke="B"/g,'fill="none" className="stroke-mark"')
 .replace(/stroke-(width|linecap|linejoin)=/g,(_,n)=>'stroke'+n[0].toUpperCase()+n.slice(1)+'=')
 .replace('class="lendo"','className="wizard-read"').replace('class="respira"','className="wizard-breathe"').replace('class="zzz"','className="wizard-snore"')
 .split(`d="${HAT}"`).join('d={hat}').split(`d="${PG}"`).join('d={book}').replace(/(<\/?g[^>]*>|<path[^>]*\/>)/g,'\n      $1');
fs.writeFileSync(at('src/components/Wizard.tsx'),`// Gerado por design/logo/aplicar-expressoes.cjs. Não edite à mão.
import type { ReactNode } from "react";

const hat = "${HAT}";
const book = "${PG}";

export type WizardMood = ${site.map(k=>`"${nome[k]}"`).join(' | ')};

const moods: Record<WizardMood, ReactNode> = {
${site.map(k=>`  ${nome[k]}: (\n    <>${jsx(k)}\n    </>\n  ),`).join('\n')}
};

/** O mago como personagem. Decorativo: o texto ao lado precisa dizer o mesmo. Use a partir de 64 px. */
export function Wizard({ mood, className }: { mood: WizardMood; className?: string }) {
  return (
    <svg viewBox="-12 -24 280 296" aria-hidden="true" className={className}>
      {moods[mood]}
    </svg>
  );
}
`);
(async()=>{const b=await require('playwright').chromium.launch({channel:'msedge'}),p=await b.newPage({viewport:{width:420,height:444}});const dir=at('mobile/assets/wizard');fs.mkdirSync(dir,{recursive:true});
 for(const k of celular)for(const[t,c]of[['dark','escuro'],['light','claro']]){await p.setContent(`<style>*{margin:0}svg{display:block;width:420px;height:444px}</style>${face2(k,C[c])}`);fs.writeFileSync(path.join(dir,`${nome[k]}-${t}.png`),await p.screenshot({omitBackground:true}))}
 fs.writeFileSync(at('mobile/src/components/Wizard.tsx'),`// Gerado por design/logo/aplicar-expressoes.cjs. Não edite à mão.
/* eslint-disable @typescript-eslint/no-require-imports -- O Metro resolve as imagens pelo require. */
import { Image } from 'react-native';
import { useLibraryTheme } from '../design/libraryTheme';

const art = {
${celular.map(k=>`  ${nome[k]}: { dark: require('../../assets/wizard/${nome[k]}-dark.png'), light: require('../../assets/wizard/${nome[k]}-light.png') },`).join('\n')}
};

export type WizardMood = keyof typeof art;

/** O mago como personagem. Decorativo: o texto ao lado precisa dizer o mesmo. */
export function Wizard({ mood, size = 120 }: { mood: WizardMood; size?: number }) {
  const { mode } = useLibraryTheme();
  return <Image source={art[mood][mode]} accessible={false} accessibilityElementsHidden importantForAccessibility="no"
    resizeMode="contain" style={{ width: size, height: size * 296 / 280 }} />;
}
`);await b.close()})();
