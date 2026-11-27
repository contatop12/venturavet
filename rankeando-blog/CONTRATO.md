# Contrato do Rankeando com o site — versão 3

O Rankeando envia os posts do blog e as categorias para o site e, na versão 3, também lê e troca os posts que o site já tinha. O site confere a assinatura, grava no próprio banco e responde. Este arquivo é a regra; o resto do pacote só explica.

## Versões

- Esta é a **versão 3**. A versão 2 acrescentou as categorias do blog à versão 1 (o campo `categoria` no post e o evento `categorias`). A versão 3 só **acrescenta eventos**, para o Rankeando ler os posts que o site já tinha antes dele e, com a confirmação da pessoa, melhorá-los: `posts.listar`, `post.ler`, `post.substituir` e `post.restaurar` (e `categorias.listar` passa a ser obrigatório). Nada dos eventos antigos muda.
- O site diz a versão que implementa na resposta do `ping` (`"contrato":3`). O Rankeando manda o que o site declarou: até o site responder 3 numa verificação, ele continua recebendo a versão 1 ou 2, como antes. Um site que ficou na versão 1 ou 2 continua funcionando; só não ganha os recursos novos (a tela do Rankeando avisa "atualize o pacote do site").
- Aceite `contrato` **1, 2 e 3** em todos os eventos. Um post da versão 1 é um post sem categoria. Os eventos antigos (`post.publicar`, `post.remover`, `categorias`, `categorias.listar`, `categorias.remover`) continuam chegando com `"contrato":2` mesmo a um site da versão 3; os quatro eventos novos chegam com `"contrato":3`.
- **Ignore campos que você não conhece.** As versões novas só acrescentam campos e eventos.
- **Recursos.** Além da versão, o site declara na resposta do `ping` o que ele sabe fazer, em `"recursos":[…]`. Hoje: `categorias.listar` (o site devolve as categorias que ele já tem; veja `### categorias.listar`), `categorias.mesclar` (o site mescla a lista de categorias em vez de substituí-la, e entende `categorias.remover`) e, na versão 3, `posts.listar`, `post.ler`, `post.substituir` e `post.restaurar`. Implemente e declare todos. **Quem declara `post.substituir` tem de declarar `post.restaurar`** (e o contrário): o Rankeando só troca um post se puder desfazer, então sem os dois ele não oferece "Substituir" e mostra "atualize o pacote do site". Um site da versão 3 **tem** `categorias.listar`, `posts.listar` e `post.ler` mesmo que não os escreva em `recursos` (o Rankeando já conta com eles e os envia a um site v3 sem `recursos`); os demais eventos opcionais só são enviados se o site os declarou: `post.substituir` e `post.restaurar` pelo nome, e `categorias.remover` a quem declarou `categorias.mesclar`. Um site da versão 1 ou 2 sem `recursos` no `ping` é tratado como o de antes: a lista de `categorias` substitui a do site e ele não recebe os eventos novos.

## Endereço de recebimento

- Uma rota `POST` no **servidor** do site. Caminho sugerido: `/api/p12/webhook` (o endereço completo está em `projeto.json`).
- Só `https`, porta 443. O Rankeando **não segue redirecionamento**: se o site responder 301 ou 302, o envio falha.
- Responda em até 15 segundos, com no máximo 64 KB. **Exceção (só `post.ler`): `post.ler` pode responder até 1 MB, em até 20 segundos** (o HTML de um artigo longo passa de 64 KB). Resposta maior que o limite do evento é recusada.

## Cabeçalhos de toda chamada

O Rankeando manda cada cabeçalho duas vezes, com o mesmo valor: `X-Rankeando-*` (o nome atual) e `X-P12-*` (o nome antigo, que mantém funcionando os sites instalados antes). Leia `X-Rankeando-*` e, se ele não vier, `X-P12-*`.

| Cabeçalho | Valor |
|---|---|
| `Content-Type` | `application/json` |
| `X-Rankeando-Evento` | `ping`, `post.publicar`, `post.remover`, `categorias`, `categorias.listar`, `categorias.remover`, `posts.listar`, `post.ler`, `post.substituir` ou `post.restaurar` |
| `X-Rankeando-Entrega` | id estável da entrega: `<id do post>:<versão>` ao publicar, `<id do post>:remover` ao remover, `categorias:<atualizado_em>` na lista de categorias, `categorias.remover:<atualizado_em>:<slugs>` ao remover categorias, `categorias.listar:<atualizado_em>:<aleatório>` ao pedir a lista (cada pedido tem a sua), `posts.listar:<data>:<aleatório>` e `post.ler:<id_no_site>:<data>:<aleatório>` nas leituras (cada pedido tem a sua), `substituir:<id_no_site>:<hash>` ao substituir um post, `restaurar:<id_no_site>:<hash>` ao restaurá-lo, aleatório no ping |
| `X-Rankeando-Assinatura` | `t=<segundos unix>,v1=<assinatura>` |

## Assinatura

1. Leia o corpo **como texto, exatamente como chegou**, antes de qualquer `JSON.parse`.
2. Separe `t` e `v1`. Formato exato: `t=` + dígitos, vírgula, `v1=` + 64 caracteres hexadecimais minúsculos.
3. Calcule o HMAC-SHA256 do texto `<t>.<corpo>` (o valor de `t`, um ponto e o corpo) com a chave `RANKEANDO_WEBHOOK_SECRET` (o texto da chave, em UTF-8). Se essa variável não existir, use `P12_WEBHOOK_SECRET`, o nome dos pacotes antigos: é a mesma chave. Em hexadecimal minúsculo, ele tem de ser igual a `v1`. Compare em tempo constante.
4. Recuse se `t` estiver a mais de 300 segundos do relógio do servidor, para trás ou para a frente.
5. A conferência pronta está em `referencia/verificar-assinatura.ts` (Web Crypto, sem dependências), com o vetor de teste.

Confira a assinatura **antes de qualquer outra coisa**, inclusive no `ping`.

- Assinatura ausente ou errada → `401` `{"ok":false,"erro":"assinatura_invalida","mensagem":"assinatura inválida"}`
- Fora dos 300 s → `401` `{"ok":false,"erro":"fora_do_horario","mensagem":"horário fora da janela de 300 s"}`

## Entrega repetida

Nos eventos que **gravam** (`post.publicar`, `post.remover`, `categorias`, `categorias.remover`, `post.substituir`, `post.restaurar`), guarde cada `X-Rankeando-Entrega` respondida com sucesso e a resposta dada. Se a mesma entrega chegar de novo, responda **exatamente a mesma coisa** e não grave nada. **Não guarde as leituras** (`ping`, `categorias.listar`, `posts.listar`, `post.ler`): cada pedido tem uma entrega nova e a resposta de uma leitura nunca pode vir de um guardado. O Rankeando repete o que falhou depois de 1 min, 5 min, 30 min e 2 h.

## Eventos

### `ping`

- Corpo: `{"evento":"ping","contrato":1,"desafio":"<texto aleatório>"}`. O ping é o mesmo em todas as versões (por isso vem com `contrato: 1`): é por ele que o Rankeando descobre a versão do site.
- Resposta `200`: `{"ok":true,"desafio":"<o mesmo texto>","contrato":3,"recursos":["categorias.listar","categorias.mesclar","posts.listar","post.ler","post.substituir","post.restaurar"]}`. O `contrato` da resposta é a versão que o site implementa; `recursos` são os extras que ele sabe fazer (veja "Versões"). Um site que não declara `recursos` continua certo.

Para conectar, o Rankeando manda dois pings: um com a assinatura **errada** (o site tem de responder `401`) e um certo (o site tem de devolver o desafio). Só com os dois certos o site fica conectado.

### `post.publicar`

- Corpo: `{"evento":"post.publicar","contrato":2,"post":{…}}`

| Campo de `post` | Tipo | O que é |
|---|---|---|
| `id` | texto | id fixo do post no Rankeando. Grave e atualize **por ele** |
| `slug` | texto | o endereço do post (`/blog/<slug>`) |
| `titulo` | texto | título (o `<h1>` da página) |
| `resumo` | texto | meta description |
| `conteudo_html` | texto | corpo pronto em HTML, sem `<h1>`, com as imagens no endereço do Rankeando. No artigo pilar traz um índice `<nav class="rankeando-sumario">` com links `#âncora` e um `id` em cada `<h2>`: mostre o HTML como veio, sem mexer nos `id` (campo e versão do contrato não mudam) |
| `conteudo_markdown` | texto | o mesmo corpo em Markdown |
| `capa` | `{"url","alt"}` ou `null` | imagem destacada |
| `seo` | `{"titulo","descricao","palavra_chave","canonical"}` | `canonical` pode ser `null`: use o endereço do próprio post |
| `faq_jsonld` | objeto ou `null` | JSON-LD `FAQPage` pronto, para uma `<script type="application/ld+json">`. Ao imprimir o JSON dentro do `<script>`, troque todo `<` por `\u003c` (o texto vem de artigo e `</script>` fecharia a tag) |
| `autor` | texto | nome a mostrar como autor |
| `publicado_em` | texto ISO 8601 (UTC) | data de publicação; não muda nos reenvios |
| `atualizado_em` | texto ISO 8601 (UTC) | data desta versão |
| `categoria` | `{"slug","nome","descricao"}` ou `null` | a categoria do post (versão 2). `descricao` pode ser `null`. Sem o campo (versão 1) ou com `null`: o post fica sem categoria. Quando é uma subcategoria, vem também `"pai"` (o `slug` da categoria-mãe); sem `pai`, é uma categoria de cima |
| `assinatura` | objeto, **opcional** (versão 2) | a caixa "Escrito por" do fim do post. O campo **só existe** quando o cliente ligou a assinatura; sem ele, o post sai sem a caixa. Veja "Assinatura do autor" abaixo |

Regras:

- `id` já gravado: atualize. Se o `slug` mudou, guarde o antigo em `slugs_antigos` e responda `301` do endereço antigo para o novo.
- `slug` já usado por um post **que não veio do Rankeando** (por exemplo, um post escrito no código do site): não grave e responda `409` `{"ok":false,"erro":"slug_em_uso","mensagem":"slug já usado por um post do site"}`.
- `categoria` que ainda não existe na tabela de categorias (a lista ainda não chegou): crie com esses dados, no fim da ordem. Grave no post o `slug` da categoria.
- Resposta `200`: `{"ok":true,"url":"https://<site>/blog/<slug>"}` — o endereço real do post como o site publica (com a barra no fim, se o site usa). Tem de ser `https`.

#### Assinatura do autor (campo opcional `post.assinatura`)

Quando o cliente liga a assinatura no Rankeando, o post traz `assinatura`: `{"tipo","nome","funcao","registro","curriculo","foto_url","link_url"}`. `tipo` é `pessoa` ou `empresa`; `nome` nunca é vazio; `funcao`, `registro` e `curriculo` são texto (podem ser `""`; o `curriculo` pode ter quebras de linha `\n`: mostre cada uma como `<br>`, depois de escapar o texto); `foto_url` e `link_url` são `https` ou `null`. Sem o campo, não mostre caixa nenhuma. Não é uma versão nova do contrato: sites que não conhecem o campo o ignoram e continuam certos.

- Grave o objeto no post (atualize a cada envio; se o campo deixou de vir, apague a assinatura gravada).
- No fim do post (depois do `conteudo_html`, antes de posts relacionados), mostre uma caixa com a classe `rankeando-assinatura`: foto redonda de 88 px à esquerda (se `foto_url`), o rótulo "Escrito por" (`tipo` `pessoa`) ou "Publicado por" (`empresa`), o `nome` em destaque, `funcao` e `registro` na linha de baixo separados por " · ", o `curriculo` em parágrafo e, se houver `link_url`, o link "Conheça a formação completa" (`pessoa`) ou "Saiba mais" (`empresa`), com `rel="noopener"`.
- **Escape todos os textos** ao montar o HTML (vêm de uma pessoa) e use o `alt` da foto = `nome`. Não crie JSON-LD novo com a assinatura (o `Article` do site pode usar o `nome` como autor, mas nada além disso).
- Exemplo completo e assinado: `exemplos/post-publicar-com-assinatura.json`.
- Siga o visual do site; o estilo é livre, a classe `rankeando-assinatura` e os textos acima não mudam. Não baixe a foto: use o endereço do Rankeando, como nas outras imagens.

### `post.remover`

- Corpo: `{"evento":"post.remover","contrato":2,"post":{"id":"<id>"}}`
- Apague ou esconda o post desse `id`. Se ele não existir, responda igual.
- Resposta `200`: `{"ok":true}`

### `categorias`

- Corpo: `{"evento":"categorias","contrato":2,"modo":"mesclar","atualizado_em":"<ISO 8601 UTC>","categorias":[{"slug","nome","descricao","ordem","pai"}]}`. O `pai` é opcional: só vem nas subcategorias (1 nível) e traz o `slug` da categoria-mãe (que já existe no site ou vem na mesma lista). Sem `pai`, a categoria é de cima. Site que não conhece o campo pode ignorá-lo
- **Site que declarou `categorias.mesclar` NUNCA apaga no evento `categorias`, com ou sem `modo`.** Só o `categorias.remover` apaga. O Rankeando manda `"modo":"mesclar"` a esse site e a lista traz **todas** as categorias que ele conhece, cada uma com a sua `atualizado_em`. Grave cada uma pelo `slug` (crie ou atualize nome, descrição, `pai` e `ordem`) e **NUNCA apague uma categoria que não veio**, nem as que foram criadas no próprio site. Um `pai` que o site não tem ainda: grave a categoria de cima e ligue a mãe quando ela chegar. No modo `mesclar`, `"pai":"<slug>"` põe a categoria dentro dessa mãe e **`"pai":null` tira a categoria da mãe** (ela vira de cima); item **sem a chave `pai`**: não mude a mãe que a categoria já tem no site (o Rankeando omite o `pai` quando a mãe da categoria no site não é uma categoria dele).
- **Item a item:** cada item de `categorias` traz `atualizado_em` (ISO 8601 UTC, a hora em que aquela categoria mudou no Rankeando). Guarde a de cada categoria e, se chegar um item com `atualizado_em` mais velho que o guardado (por exemplo, a categoria foi editada no próprio site depois), **ignore só aquele item** e aplique os outros. **Não ignore a lista inteira** por causa do `atualizado_em` dela.
- **Site que NÃO declarou `categorias.mesclar`** (pacote antigo ou ainda não verificado) não recebe o evento `categorias` sozinho: o Rankeando não manda nada, para não apagar o que a pessoa criou no site. Só quando a pessoa clica em "Enviar categorias ao site (substitui as do site)" e digita o nome do projeto, o Rankeando manda a lista **completa**, sem `modo`, que substitui a do site (apague as que não vierem; os posts delas ficam sem categoria, nunca apague os posts). O Rankeando nunca manda uma lista vazia.
- Na lista sem `modo` (a substituição manual), guarde o `atualizado_em` da lista e, se chegar uma lista com `atualizado_em` mais velho, responda `{"ok":true}` sem aplicar nada.
- O `slug` de uma categoria que já tem post publicado não muda; o nome e a descrição podem mudar.
- Resposta `200`: `{"ok":true}`
- O Rankeando manda a lista quando ela muda e logo depois de cada verificação certa.

### `categorias.listar`

- Só se o `ping` declarou `categorias.listar` em `recursos` ou se o site responde `"contrato":3` (a versão 3 já conta com ele). O Rankeando pede as categorias que o site **já tem** (criadas no código ou no banco do próprio site) para importá-las, com as subcategorias, para a lista dele. Ele nunca apaga nada do site por causa disso.
- Corpo: `{"evento":"categorias.listar","contrato":2}`
- Resposta `200` (sem o `ok`): `{"categorias":[{"slug","nome","descricao","pai","ordem","total_posts"}]}`. Mande **todas** as categorias do site, com `slug` e `nome`. `descricao`, `ordem` e `total_posts` são opcionais; `pai` é o `slug` da categoria-mãe ou `null` (só 1 nível). A resposta tem de caber em 64 KB.
- É uma leitura: não grave nada. Cada pedido tem uma `X-Rankeando-Entrega` nova.

### `categorias.remover`

- Só se o `ping` declarou `categorias.mesclar`. O Rankeando manda quando a pessoa **exclui** uma categoria em Configurações › Categorias. É o único jeito de o Rankeando apagar uma categoria do site.
- Corpo: `{"evento":"categorias.remover","contrato":2,"slugs":["<slug>", …]}`
- Apague **só** esses `slug`. Os posts dessas categorias ficam sem categoria (nunca apague os posts); as subcategorias de uma mãe removida viram categorias de cima. Slug que o site não tem: ignore.
- Resposta `200`: `{"ok":true}`

### `posts.listar` (versão 3)

- Corpo: `{"evento":"posts.listar","contrato":3,"limite":50,"cursor":"<opcional>","desde":"<ISO 8601 opcional>","ate":"<ISO 8601 opcional>"}`. `limite` vai de 1 a 50. `desde` e `ate` são datas de **publicação** (inclusive nos dois lados); quando faltam, não há limite daquele lado.
- Resposta `200`: `{"ok":true,"posts":[{"id_no_site","slug","url","titulo","publicado_em","atualizado_em","categoria_slug","origem"}],"total":<inteiro, opcional>,"proximo_cursor":"<texto>"}`. Os posts vêm dos **mais recentes para os mais antigos** (por `publicado_em`) e são **todos os posts do blog**, qualquer que seja a origem: os que o site já tinha, escritos no código, no CMS ou no banco, e os que o Rankeando publicou. Só posts do blog, nunca páginas do site. **Um post trocado por `post.substituir` aparece com o `titulo` e o `atualizado_em` novos.**
- `id_no_site` é um texto estável de 1 a 128 caracteres, sem quebra de linha nem outro caractere de controle, que identifica o post no site (o mesmo para sempre; `post.ler`, `post.substituir` e `post.restaurar` o usam). `slug` tem até 200 caracteres e `url`, o endereço público (`https`), até 2048. `titulo` é texto puro. `publicado_em` e `atualizado_em` são ISO 8601 (`2026-09-12T13:00:00Z`; um texto que não é ISO descarta o post da lista). `categoria_slug` é o slug da categoria ou `null`. `origem` é o `id` que o Rankeando mandou no `post.publicar` quando foi ele que publicou o post; para os demais, `null`. Um post fora desse formato é ignorado pelo Rankeando, então não o mande assim.
- No máximo 50 posts por resposta e 64 KB. `total` (opcional) é quantos posts existem dentro de `desde`/`ate`; ajuda a mostrar a contagem antes de avaliar. **`proximo_cursor`:** ausente ou `null` na última página; senão um **texto de 1 a 512 caracteres** (opaco: pode ser um id, uma data ou um deslocamento em texto) que o Rankeando devolve em `cursor` para pedir a página seguinte. Número, texto vazio, texto de mais de 512 caracteres ou o mesmo cursor que o Rankeando acabou de mandar são erro do site: o Rankeando para com "resposta fora do contrato" e não avalia a lista como se tivesse acabado.
- É uma leitura: não grave nada. Cada pedido tem uma `X-Rankeando-Entrega` nova.

### `post.ler` (versão 3)

- Corpo: `{"evento":"post.ler","contrato":3,"id_no_site":"<id>"}`
- Resposta `200`: o post completo, com os campos na raiz ao lado do `ok`: `{"ok":true,"id_no_site","slug","url","titulo","conteudo_html","publicado_em", …}`. **Obrigatórios:** `id_no_site` (o mesmo do pedido), `slug`, `url`, `titulo`, `conteudo_html` e `publicado_em`. **Opcionais** (podem faltar num post antigo; o Rankeando completa o que faltar): `atualizado_em`, `conteudo_markdown`, `seo` (`{"titulo","descricao","palavra_chave"}`), `faq_jsonld` (objeto ou `null`) e `capa` (`{"url","alt"}`).
- `conteudo_html` é o corpo do post em HTML, sem o `<h1>`. A resposta pode ter até **1 MB** e o site tem até **20 segundos**.
- **Devolva o que o site mostra hoje.** Se o post tem uma troca feita por `post.substituir`, `post.ler` devolve o conteúdo **novo** (`titulo`, `conteudo_html`, `conteudo_markdown`, `seo`, `faq_jsonld`) e `atualizado_em` **igual ao `atualizado_em` do corpo da troca**; nunca o original. Sem isso, a nota que o Rankeando calcula depois da troca seria a de um texto que não está mais no ar.
- Id que o site não tem: `404` `{"ok":false,"erro":"nao_encontrado","mensagem":"post não existe"}` (o `erro` é o que o Rankeando usa para distinguir de uma rota que nem existe).
- É uma leitura: não grave nada.

### `post.substituir` (versão 3)

- Só se o `ping` declarou `post.substituir` **e** `post.restaurar` em `recursos`. O Rankeando só manda este evento **depois de a pessoa confirmar** a troca. Nunca é automático.
- Corpo: `{"evento":"post.substituir","contrato":3,"id_no_site":"<id>","post":{"titulo","conteudo_html","conteudo_markdown","seo":{"titulo","descricao","palavra_chave"},"faq_jsonld"},"atualizado_em":"<ISO 8601 UTC>"}`. `faq_jsonld` é **só** o JSON-LD `FAQPage` pronto (o Rankeando tira do grafo o `Article` e o `BreadcrumbList`, como no `post.publicar`) ou `null`. Ao imprimir esse JSON dentro de um `<script type="application/ld+json">`, troque todo `<` por `\u003c` (o texto vem de artigo e `</script>` fecharia a tag).
- **`conteudo_html` é o que deve ser mostrado na página.** Ele traz o corpo inteiro do post, inclusive trechos que não vêm do texto da IA (incorporações, tabelas, formulários, shortcodes, comentários): renderize-o como está. `conteudo_markdown` é só o texto de apoio (busca, resumo, nota) e pode não ter esses trechos.
- Troque `titulo`, `conteudo_html`, `conteudo_markdown`, o SEO e o FAQ do post. **Mantenha o `slug` (e o endereço), a data de publicação (`publicado_em`), a categoria e a capa**: este evento nunca muda esses quatro. **Não apague nem reescreva o post original** nos arquivos do site: guarde o conteúdo novo à parte (numa tabela do site, uma linha por `id_no_site`) e faça **o site inteiro** usar a linha no lugar do original, em todo lugar onde o post aparece: `post.ler` e `posts.listar` (`titulo` e `atualizado_em`), a página do post, os cartões das listas e da busca, `<title>`, meta description, Open Graph, o JSON-LD `Article` e o `FAQPage`, o `lastmod` do sitemap, o RSS, as páginas já pré-renderizadas e qualquer cache (invalide-os). Grave o `atualizado_em` do corpo como a data de atualização do post. **Campo vazio em `seo` (`titulo`, `descricao` ou `palavra_chave` com `""`) quer dizer "use o do original"**, não "apague".
- **`post.publicar` de um post que tem linha de troca apaga essa linha** (o conteúdo que o Rankeando acabou de publicar passa a valer).
- Resposta `200`: `{"ok":true,"url":"https://<site>/blog/<slug>"}`, o endereço real do post. `404` se o site não tem o `id_no_site`; `400` `corpo_invalido` se faltar `titulo` ou `conteudo_html`.
- É idempotente: a entrega `substituir:<id_no_site>:<hash>` repetida devolve a mesma resposta e não grava de novo.

### `post.restaurar` (versão 3)

- Só se o `ping` declarou `post.restaurar` (junto de `post.substituir`). Só chega depois de a pessoa confirmar, nunca automático.
- Corpo: `{"evento":"post.restaurar","contrato":3,"id_no_site":"<id>","atualizado_em":"<ISO 8601 UTC>"}`.
- **Apague a linha da troca** desse `id_no_site`: o post **original** volta inteiro, com o `titulo`, o conteúdo, o SEO e o FAQ que tinha (inclusive o que `post.ler` omitia num post antigo), em todo lugar da lista de `post.substituir` (cache e páginas pré-renderizadas também). Grave o `atualizado_em` do corpo como a data de atualização do post **quando puder**; num post cujo original fica em arquivo do código (que não dá para reescrever), a data pode voltar à do original, e o Rankeando não depende dela depois de uma restauração. Post sem linha de troca: responda `200` sem mudar nada. Nunca altere slug, data de publicação, categoria nem capa.
- Resposta `200`: `{"ok":true,"url":"https://<site>/blog/<slug>"}`. `404` `nao_encontrado` se o site não tem o `id_no_site`.
- É idempotente: a entrega `restaurar:<id_no_site>:<hash>` repetida devolve a mesma resposta.

## Erros

| Situação | Resposta |
|---|---|
| assinatura ausente ou errada | `401` `assinatura_invalida` |
| fora de 300 s | `401` `fora_do_horario` |
| corpo que não é JSON ou sem campo obrigatório | `400` `{"ok":false,"erro":"corpo_invalido","mensagem":"…"}` |
| post que o site não tem (`post.ler`, `post.substituir`, `post.restaurar`) | `404` `{"ok":false,"erro":"nao_encontrado","mensagem":"post não existe"}` |
| `contrato` diferente de 1, 2 e 3 ou evento desconhecido (o site só precisa tratar `categorias.remover` se declarou `categorias.mesclar`, e `post.substituir` e `post.restaurar` se os declarou em `recursos`; `categorias.listar`, `posts.listar` e `post.ler` são obrigatórios na versão 3) | `400` `{"ok":false,"erro":"contrato_desconhecido","mensagem":"…"}` |
| slug de post que não veio do Rankeando | `409` `slug_em_uso` |
| falha do próprio site (banco fora do ar) | `500` ou `503`: o Rankeando tenta de novo depois |

O Rankeando trata `408`, `429`, `5xx` e a falta de resposta em 15 segundos (20 no `post.ler`) como temporários e repete. Qualquer outro `4xx` vira erro no artigo, com o começo da resposta.

## Exemplos

`exemplos/ping.json`, `exemplos/post-publicar.json`, `exemplos/post-publicar-com-assinatura.json`, `exemplos/post-remover.json`, `exemplos/categorias.json`, `exemplos/categorias-listar.json` (o pedido e a resposta), `exemplos/categorias-remover.json`, `exemplos/posts-listar.json`, `exemplos/post-ler.json` e `exemplos/post-substituir.json` e `exemplos/post-restaurar.json` (os quatro da versão 3, com a resposta esperada) trazem os cabeçalhos e o corpo exato de cada evento, assinados com a chave de teste `p12-vetor-de-teste-1` (só para teste; a chave real fica em `RANKEANDO_WEBHOOK_SECRET`). Envie o `corpo` sem mudar nenhum caractere. Como o `t` dos exemplos é antigo, no teste passe esse `t` como "agora" para a conferência (`verificarAssinatura(chave, cabecalho, corpo, t)`); nunca desligue a conferência da assinatura.
