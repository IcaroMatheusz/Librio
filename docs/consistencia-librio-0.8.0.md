# Consistência e estabilidade do Librio 0.8.0

A implementação foi feita em `feature/smart-library-organization`, a partir de `v0.7.0` (`e6cb0fb`). O ponto de recuperação local é `recovery/before-experience-stability`.

| Área | Causa observada | Correção |
| --- | --- | --- |
| Acervo | A visualização agrupada consultava as séries e ignorava os volumes. O acervo podia aparecer antes de carregar os vínculos | Índice de séries e volumes por identidade da obra, incluindo referências equivalentes de cópias verificadas. A grade aguarda a organização. A busca e a visualização de arquivos dão acesso às obras individuais |
| Volumes | O caminho legado exigia excluir os livros antes de remover um volume. Os controles estavam dispersos | Menu com edição, aparência, organização e exclusão confirmada. A remoção local afeta apenas o agrupamento. Para volumes sincronizados, a ação usa exclusivamente a linha do volume pertencente à conta. O cache descarta respostas antigas após a confirmação |
| Banners | O preenchimento central e a prévia usavam molduras diferentes e não preservavam o ponto escolhido | Arte compartilhada com cobertura proporcional e gradiente, ajuste de posição e zoom, prévia, e persistência apenas dos parâmetros. A arte editorial e os cartões reaproveitam o enquadramento |
| Autenticação | A tela de login começava com estado nulo e renderizava antes do retorno da recuperação assíncrona | Estados explícitos de preparação, conta e visitante. Rotas de conta aguardam a decisão e são remontadas quando muda o titular. Falha de rede recuperável pode abrir o cache da última conta. Uma sessão inválida, expirada de forma definitiva ou encerrada retorna ao login |
| Fluidez | Capas assinadas eram pedidas novamente ao voltar e entradas da grade podiam animar de novo após serem recicladas | Cache de URLs assinadas por conta e versão da capa, cache local mantido enquanto válido, grade com posição estável no retorno, carrossel compacto, filtro dentro da busca, densidade persistida e edição em lote de autoria, editora e categoria |

O filtro **Exibir obras pertencentes a volumes** recoloca essas obras na grade. Ao remover um volume, uma obra ainda vinculada a outro continua agrupada. A exclusão preserva arquivos, progresso individual, sessões, estatísticas, categorias e demais coleções. A edição em lote só aplica os campos selecionados.

O enquadramento usa recorte visual. Originais, capas e arquivos dos leitores não são regravados. A escala da fonte limita a quantidade de capas por linha. Ações de ajuste pelo teclado e pelo leitor de tela ficam disponíveis junto à prévia.

## Verificação

- Tipagem mobile, 28 testes Node, build Vite e exportações Expo Android e Web. A suíte verifica a geometria do banner, a associação a múltiplos grupos, a exclusão restrita por conta, as rotas de abertura de obras, o contrato de atualização e a persistência legada.
- Playwright no Edge em 393 × 852 e 1150 × 740, nos temas claro e escuro. A suíte verifica acervo, leitura correta, catálogo e estatísticas. Nos fluxos adicionais, verifica ajuste e persistência do banner, exclusão sucessiva dos dois volumes, preservação do índice e edição em lote.
- Playwright com servidor Supabase simulado em quatro cenários. Sessão válida e sessão offline conhecida chegaram à estante sem renderizar o login. Sessão expirada e visita anônima mostraram o login, e a estante de visitante permaneceu isolada.
- As chaves de atualização, assinatura, APK e instalador permanecem compatíveis com o processo por tag. O pacote não exige novas dependências nem migração remota. A política de acesso e a restrição referencial do ambiente Supabase publicado não foram exercitadas com dados reais.
- A verificação em Android físico deve repetir o arraste com toque, zoom, rotação e janela dividida. Deve também instalar o APK sobre a versão anterior, iniciar em modo avião com a conta conhecida, conferir o progresso e excluir volumes locais e de uma conta de teste. Se o servidor bloquear a exclusão do agrupamento legado, o aplicativo mantém o volume e informa a falha, sem pedir a exclusão das obras.
