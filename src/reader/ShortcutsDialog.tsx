import { isDesktopApp } from "../services/localBooksService";
import { Dialog } from "../ui/controls";

const shortcuts: [string, string][] = [
  ["← →", "Trocar de página, respeitando o sentido do mangá"],
  ["Espaço / Shift + Espaço", "Avançar ou voltar um trecho"],
  ["Roda do mouse", "Rolar ou trocar de página"],
  ["Ctrl + roda, + e −", "Ampliar e diminuir"],
  ["0", "Voltar ao tamanho normal"],
  ["Duplo clique", "Ampliar um quadro"],
  ["W", "Ajustar à largura ou à página inteira"],
  ["D", "Ligar ou desligar página dupla"],
  ["O", "Corrigir pares trocados"],
  ["M / R", "Modo Mangá / Rolagem"],
  ["A", "Ligar ou pausar a rolagem automática, no modo Rolagem"],
  ["Q", "Ligar ou desligar o quadro a quadro"],
  ...(isDesktopApp() ? ([["L", "Ligar ou desligar o modo balões"], ["C", "Corrigir os balões da página"]] as [string, string][]) : []),
  ["P", "Ver todas as páginas"],
  ["G", "Ir para uma página"],
  ["Home / End", "Primeira ou última página"],
  ["N / B", "Próxima edição / edição anterior"],
  ["F ou F11", "Tela cheia"],
  ["H", "Mostrar ou esconder os controles"],
  ["Esc", "Voltar ao acervo"],
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Atalhos do leitor" onClose={onClose}>
      <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-5 gap-y-2.5 text-sm">
        {shortcuts.map(([keys, action]) => (
          <div key={keys} className="contents">
            <dt className="font-semibold text-accent-text">{keys}</dt>
            <dd className="text-soft">{action}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
