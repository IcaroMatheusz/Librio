# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Leitores de livros, quadrinhos e mangás que já têm os próprios arquivos (PDF, EPUB, CBR, CBZ). Hoje são principalmente os amigos do autor, que leem no computador com Windows e no celular Android.

## Product Purpose

O Librio organiza e abre livros, quadrinhos e mangás do próprio leitor, no computador e no celular, e guarda onde ele parou. O site existe para apresentar o Librio e levar a pessoa a baixar o desktop ou o app Android.

## Positioning

Uma estante só para livro, quadrinho e mangá, com os arquivos que a pessoa já tem. No desktop, os arquivos ficam nas pastas originais e o uso dispensa conta.

## Operating Context

- Desktop (Windows) e celular (Android) são os lugares onde se lê de verdade.
- O site também permite ler no navegador, mas isso é secundário por enquanto. Adaptar melhor a leitura no navegador fica para o futuro.
- Site e desktop compartilham o mesmo código em `src/`. O desktop já agrada: nada do site pode alterá-lo sem o autor escolher.

## Capabilities and Constraints

- Leitor de PDF, CBR e CBZ com página dupla, modo mangá, rolagem, zoom, miniaturas e tela cheia.
- Leitor de EPUB com colunas, rolagem, fontes, temas e leitura rápida.
- Detecção de séries pelo nome dos arquivos; volumes montados pelo leitor.
- Progresso sincronizado entre computador e celular com a mesma conta; leitura sem internet do que já está no aparelho.
- Estatísticas de leitura guardadas no aparelho.
- Nuvem com limite de 100 MB por conta e por arquivo.
- Instalador do Windows e APK do Android saem das releases do GitHub. O desktop se atualiza sozinho. Não há versão para iPhone, Mac ou Linux publicada.

## Brand Commitments

- Nome Librio e logo do Mago leitor: chapéu, óculos e a barba que é um livro aberto.
- Na logo, as lentes ficam redondas e vazias. Como personagem, o mago tem olhos e os óculos mudam de forma com a expressão.
- Cores da marca: Noite #171A27, Lilás feitiço #A685FF, Vela #FEE685, Roxo mago #7008E7, Tinta #302347, Papel #FFFAF0.
- Textos em português do Brasil.

## Evidence on Hand

- Telas reais do app em `design/logo/telas/`, com obras fictícias criadas para demonstração.
- Kit da marca em `design/logo/kit-mago-v2.html`.
- Não há depoimentos, números de usuários, prêmios nem imprensa. Não inventar.
- As ilustrações de personagens famosos em `src/assets/` são de terceiros. O autor pediu para usá-las na página de apresentação, com a Zatanna à frente, porque ela sempre representou o Librio. A página refaz as cenas do site antigo (v0.5.0): noite azulada, lilás e amarelo, Spawn no PC e Flash no celular. Fundo roxo chapado e tipografia de gibi foram recusados. O rodapé avisa que não há ligação com os donos.

## Product Principles

1. O site apresenta; quem lê vai para o desktop ou o celular.
2. Livro, quadrinho e mangá têm o mesmo peso.
3. Dizer só o que o Librio faz hoje.
4. O mago dá personalidade; a obra do leitor continua sendo a protagonista dentro do app.
