# Refinamento editorial do Librio 0.7.0

O trabalho parte de `a161b16`, na branch `feature/smart-library-organization`. O ponto de recuperação local é `recovery/before-editorial-refinement`.

## Acervo e organização

A estante reúne pesquisa, filtros e ordenação em dois níveis compactos. A visualização alterna entre grupos e arquivos. Os filtros de leitura e de categoria continuam acessíveis. As capas usam a largura disponível e as séries abrem em grade, com opção de lista. As páginas de detalhes usam a capa representativa no banner quando o usuário ainda não escolheu uma imagem. Descrição, leitura, progresso e operações secundárias têm áreas próprias.

A edição separa informações, aparência, obras e catálogo. O botão de salvar permanece visível. A lista de obras oferece miniaturas, pesquisa, posição de leitura e controles de reordenação acessíveis. O editor salva somente as mudanças confirmadas. As sugestões recusam conflitos entre o título que identifica uma edição e a série declarada no arquivo. Uma coleção com edições de identidades incompatíveis não recebe novas associações sugeridas. A retomada valida o vínculo do contexto com a obra.

## Metadados e uso offline

A extração reaproveita ComicInfo para CBR/CBZ, manifesto EPUB e os dados disponíveis em PDF. A atualização amplia as datas e consulta strings e XMP de PDF nas janelas inicial e final. Os arquivos existentes são reavaliados por demanda ao abrir seus detalhes. O fluxo usa o índice local existente e grava a versão da extração. Capas usam o cache e os extratores já presentes. A leitura, o progresso e a organização continuam disponíveis no dispositivo.

O catálogo opcional recebe somente a consulta que a pessoa digita e envia. As páginas de edição e a revisão de uma importação oferecem o mesmo seletor. As descrições são consultadas pelo ID público do resultado escolhido. É possível revisar cada campo e confirmar o que será preenchido. Campos existentes começam desmarcados. O cache tem 32 entradas, validade de sete dias e reaproveitamento em falhas. O cliente espaça requisições, respeita `Retry-After` e limita a consulta a dez respostas. A interface oferece o link para a ficha e usa as URLs oficiais de imagens. Uma capa externa depende da disponibilidade da imagem, enquanto os dados textuais confirmados ficam no aparelho. [API e limites do Open Library](https://openlibrary.org/developers/api) · [Busca de obras](https://openlibrary.org/dev/docs/api/search) · [Diretrizes de capas](https://openlibrary.org/dev/docs/api/covers)

Google Books exige uma chave de projeto para dados públicos. AniList impõe condições de armazenamento e interoperabilidade que exigem avaliação adicional para um catálogo de mangás. Comic Vine exige conta e chave e restringiu a leitura integral da documentação neste ambiente. A Open Library foi escolhida para consulta manual sem credenciais. O resultado é bibliográfico, e cobertura ou editora podem variar conforme a edição. [Google Books API](https://developers.google.com/books/docs/v1/using) · [Termos do AniList](https://anilist.gitbook.io/anilist-apiv2-docs/docs/guide/terms-of-use) · [Comic Vine API](https://comicvine.gamespot.com/api/)

## Estatísticas e verificação

O painel usa as sessões gravadas localmente. Os totais filtrados, a frequência, o calendário mensal, o gráfico dos últimos sete dias e a distribuição por formato mantêm os escopos indicados. No navegador, a sessão pausa ao perder visibilidade e retoma apenas com o leitor em foco. Os testes usam amostras controladas para verificar exclusão de tempo em segundo plano, saltos de página, releituras, EPUB, conclusão, mudança de dia e persistência.

A validação inclui tipagem mobile, 24 testes automatizados, lint dos módulos alterados, build Vite e exportações Expo Android e Web. O smoke de interface cobre celular e tablet em temas claro e escuro, pesquisa de catálogo simulada e preservação de metadados editados. Uma chamada à API pública com título de referência confirmou o contrato real. A instalação e leitura em aparelho Android exigem verificação física.

A versão usa os identificadores de Android e Windows, o esquema de atualização e as dependências nativas existentes. O bytecode Android cresceu cerca de 179 KiB em relação à exportação local de 0.6.0. O fluxo publica o APK assinado e os arquivos de atualização do instalador Windows por tag. Nenhuma migração de banco foi necessária.
