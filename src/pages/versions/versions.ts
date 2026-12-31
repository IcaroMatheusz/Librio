/** Onde a mudança aparece, na ordem em que os grupos são mostrados. */
export const PLACES = {
  both: "No computador e no celular",
  desktop: "No computador",
  mobile: "No celular",
  site: "No site",
} as const;

export interface Version {
  version: string;
  /** Dia da publicação no Brasil, em AAAA-MM-DD. */
  date: string;
  title: string;
  changes: Partial<Record<keyof typeof PLACES, string[]>>;
}

/** Novidades de cada versão, da mais nova para a mais antiga. Acrescente a próxima no topo antes de criar a tag. */
export const VERSIONS: Version[] = [
  {
    version: "0.19.0",
    date: "2026-12-31",
    title: "A logo da obra também no celular",
    changes: {
      mobile: [
        "Coloque a logo da obra no lugar do título: use uma imagem sua ou recorte da capa com o dedo, tirando o fundo.",
        "O banner e a logo ficam juntos em Aparência, nas obras, séries e volumes.",
      ],
    },
  },
  {
    version: "0.18.0",
    date: "2026-12-31",
    title: "Instalador novo e atualização sem cliques",
    changes: {
      both: ["O perfil ganhou um atalho para as novidades de cada versão."],
      desktop: [
        "O instalador tem uma janela própria, com o maguinho animado em cada tela e só um clique para instalar.",
        "Atualizar não passa mais pelo instalador: uma janela mostra o progresso, e o Librio abre de novo sozinho.",
        "O aviso de atualização mostra o maguinho procurando, lendo enquanto baixa e comemorando quando está pronta.",
      ],
    },
  },
  {
    version: "0.17.0",
    date: "2026-12-31",
    title: "Banner com a arte da obra e logo",
    changes: {
      both: [
        "Monte o banner com páginas e ilustrações da própria obra. É opcional, e dá para trocar ou remover quando quiser.",
      ],
      desktop: [
        "As sugestões de banner já vêm enquadradas, e também há um fundo com as cores da capa.",
        "Coloque a logo da obra no lugar do título: use uma imagem sua ou recorte da capa, tirando o fundo.",
      ],
    },
  },
  {
    version: "0.16.0",
    date: "2026-12-29",
    title: "Anotações, personagens e mapas",
    changes: {
      both: [
        "Selecione uma palavra no livro para ver a definição, ou um trecho para grifar, anotar ou guardar.",
        "Uma lista de personagens da obra, com avatar, descrição e outros nomes.",
        "Guarde os mapas da história e abra-os sem sair da leitura.",
        "Banner próprio nas obras e coleções: use uma imagem sua ou busque o de um mangá, e remova quando quiser.",
      ],
      desktop: [
        "Os mapas podem ficar em um painel ao lado da página.",
        "Definições, grifos e notas também funcionam nos PDFs com texto.",
      ],
      mobile: [
        "A miniatura da página aparece assim que você toca na barra de progresso, agora também nos PDFs.",
        "Depois desta versão, a maioria das atualizações chega pelo próprio aplicativo, sem baixar outro APK.",
        "O instalador ficou menor.",
      ],
    },
  },
  {
    version: "0.15.0",
    date: "2026-12-28",
    title: "Páginas que folheiam e balões com luz",
    changes: {
      both: [
        "Folhear, uma nova troca de página: a folha gira presa à lombada, como num livro.",
        "O balão em destaque pode ganhar um brilho lilás ou um contorno desfocado.",
        "Os ajustes da leitura foram separados em seções, e você escolhe o que o rodapé mostra.",
        "Enquanto a página carrega, uma versão borrada dela já aparece no lugar.",
      ],
    },
  },
  {
    version: "0.14.0",
    date: "2026-12-28",
    title: "Quadro a quadro e uma leitura do seu jeito",
    changes: {
      both: [
        "Leitura quadro a quadro nos quadrinhos: cada avanço amplia o próximo quadro.",
        "Temas de página, margens e alinhamento para os livros.",
        "Escolha onde tocar na página para voltar, avançar ou abrir os controles.",
        "Rolagem automática, com a velocidade que você preferir.",
        "Depois de um salto, dá para voltar ao ponto em que você estava.",
        "Um controle para escurecer a tela durante a leitura.",
        "Um aviso mostra o que vem a seguir antes de abrir o próximo capítulo ou edição.",
      ],
      desktop: [
        "Mapa do livro, com o quanto falta em cada capítulo.",
        "A página se ajusta à altura ou fica no tamanho original.",
        "Corte das margens vazias da digitalização e sombra de lombada na página dupla.",
      ],
    },
  },
  {
    version: "0.13.0",
    date: "2026-12-28",
    title: "Leitura guiada pelos balões",
    changes: {
      both: [
        "Cada avanço amplia o próximo balão de fala antes de virar a página.",
        "Os balões são encontrados no próprio aparelho.",
        "Se algum sair errado, dá para mudar a ordem, juntar, remover ou acrescentar balões.",
        "Quadrinhos compactados em 7-Zip agora abrem.",
      ],
      desktop: ["PDFs com páginas em JPEG 2000 viram a página na hora."],
    },
  },
  {
    version: "0.12.0",
    date: "2026-12-28",
    title: "Aplicativo do celular redesenhado",
    changes: {
      mobile: [
        "Visual novo na estante, nas abas, na entrada e no cadastro.",
        "Grade com todas as páginas e miniatura enquanto você arrasta a barra.",
        "Modos de leitura à vista, com escolha de fundo, fonte e espaço entre linhas.",
      ],
      site: ["Página de apresentação com os downloads para Windows e Android."],
    },
  },
  {
    version: "0.11.0",
    date: "2026-12-27",
    title: "O mago chegou",
    changes: {
      both: [
        "Nova marca do Librio: um mago de óculos com a barba em forma de livro.",
        "Ele aparece enquanto o app carrega, quando falta internet, quando algo dá errado e no fim da leitura.",
      ],
    },
  },
  {
    version: "0.10.1",
    date: "2026-12-27",
    title: "O computador alcança o celular",
    changes: {
      desktop: [
        "Estante, volumes, detalhes, estatísticas e conta refeitos.",
        "Leitor novo, com página dupla, zoom, grade de páginas, modo mangá, rolagem e tela cheia.",
        "Continue pela série ou pelo volume e passe direto para a próxima edição.",
        "Séries reconhecidas pelo número no nome dos arquivos.",
        "Ajustes de texto e leitura rápida nos livros em EPUB.",
      ],
    },
  },
  {
    version: "0.9.0",
    date: "2026-11-30",
    title: "Estante de volumes refeita",
    changes: {
      mobile: ["Busca, ordenação e modos de visualização para os volumes.", "Monte um volume com obras do acervo e defina a ordem de leitura."],
    },
  },
  {
    version: "0.8.0",
    date: "2026-11-30",
    title: "Mais controle sobre a organização",
    changes: {
      mobile: [
        "Edite autoria, editora e categoria de várias obras de uma vez.",
        "Ajuste a posição e o zoom dos banners.",
        "Escolha quantas capas cabem em cada linha.",
        "Excluir um volume desfaz só o agrupamento. As obras continuam na estante.",
      ],
    },
  },
  {
    version: "0.7.0",
    date: "2026-11-30",
    title: "Séries, catálogo e estatísticas",
    changes: {
      mobile: [
        "Sugestões de séries a partir dos dados e dos nomes dos arquivos.",
        "Consulta opcional à Open Library para completar os dados de uma obra.",
        "Estatísticas de leitura guardadas no aparelho.",
      ],
    },
  },
  {
    version: "0.6.0",
    date: "2026-11-29",
    title: "Uma estante só",
    changes: {
      mobile: [
        "Obras do aparelho e da nuvem no mesmo lugar, com filtros.",
        "Importe uma pasta inteira, com as subpastas.",
        "Escolha se a leitura sincroniza entre os aparelhos.",
      ],
    },
  },
  {
    version: "0.5.0",
    date: "2026-11-29",
    title: "Páginas mais fluidas",
    changes: {
      mobile: ["As próximas páginas são preparadas com antecedência.", "Animação de deslizamento na troca de página."],
    },
  },
  {
    version: "0.4.1",
    date: "2026-11-28",
    title: "PDFs direto de outros aplicativos",
    changes: { mobile: ["Abra no Librio um PDF que está em outro aplicativo.", "Correções no leitor de PDF."] },
  },
  {
    version: "0.4.0",
    date: "2026-11-28",
    title: "Leitor redesenhado",
    changes: { mobile: ["Visual novo no leitor.", "Leitura rápida, palavra por palavra.", "Botão para mostrar a senha ao entrar."] },
  },
  {
    version: "0.3.2",
    date: "2026-11-27",
    title: "De um capítulo para o outro",
    changes: { mobile: ["Botões para o capítulo anterior e o próximo.", "Preferências de leitura.", "Tire uma obra de “Continuar lendo”."] },
  },
  {
    version: "0.3.1",
    date: "2026-11-27",
    title: "Estante do aparelho melhorada",
    changes: {
      mobile: [
        "Tempo restante calculado pelo seu ritmo de leitura.",
        "Edição de categorias.",
        "Mensagens mais claras ao entrar, criar conta e recuperar a senha.",
      ],
    },
  },
  {
    version: "0.3.0",
    date: "2026-11-27",
    title: "Leitura sem internet no celular",
    changes: { mobile: ["Leitor refeito para abrir as obras direto do aparelho, sem internet."] },
  },
];
