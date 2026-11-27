# Instruções para a IA — blog do Rankeando

Você vai ligar este site ao Rankeando. O Rankeando escreve os posts do blog, cuida das categorias do blog e envia tudo, assinado, para um endereço de recebimento no servidor do site. O site grava cada post e cada categoria no próprio banco e mostra no blog. Leia o `CONTRATO.md` inteiro antes de escrever código: ele é a regra (versão 3). Siga os passos na ordem. Estes arquivos vieram no pacote `rankeando-blog-<slug>.zip`, baixado na tela do Rankeando.

**O site já recebe posts do Rankeando?** Então é uma atualização: se está na versão 1, siga "Se o site já está na versão 1"; se está na versão 2, siga "Se o site já está na versão 2: passe para a 3", no fim deste arquivo, em vez de refazer tudo.

Os dados deste projeto estão em `projeto.json` (nome, domínio, id do conector, endereço do Rankeando e endereço de recebimento). A chave secreta **não** está no pacote.

## Passo 1 — Leia o projeto e diga à pessoa qual é a stack

Antes de mudar qualquer arquivo, descubra e conte à pessoa:

- se é **Lovable novo** (TanStack Start, com servidor), **Lovable antigo** (Vite, só navegador), **Next.js**, **Astro** ou outro;
- se o site gera páginas fixas (Astro com `output: 'static'`, Next com `output: 'export'`);
- onde está hospedado (Cloudflare, Vercel, Lovable Cloud…) e que banco já usa (Supabase, D1, outro, nenhum);
- se **já existe blog**: em que caminho (`/blog/`, `/blogs/`…), de onde vêm os posts (arquivos no código, CMS, banco) e como são a lista, o post, o sitemap, o RSS e a busca.

## Passo 2 — Casos que pedem a confirmação da pessoa

- **Lovable antigo (só navegador):** avise que, sem migrar para a versão com servidor, o blog não aparece para o Google nem para os robôs de IA. Pergunte se quer seguir assim mesmo e só continue com o "sim".
- **Site de páginas fixas:** só as páginas do blog passam a ser geradas no servidor; o resto do site continua fixo.
  - Astro: use o adaptador da hospedagem do site (`@astrojs/cloudflare`, `@astrojs/vercel` ou `@astrojs/netlify`) com `export const prerender = false` só nas rotas do blog (lista e post), ou sirva essas rotas pelo Worker que o site já tem.
  - Next com `output: 'export'`: deixe de exportar (por exemplo com OpenNext na Cloudflare), ou sirva o blog pelo Worker.
  - Se nada disso for possível, avise a pessoa (o blog não aparece para os robôs, como no Lovable antigo) e peça confirmação.

## Passo 3 — As tabelas `p12_posts` e `p12_categorias`

Use o banco que o site já tem (Supabase, D1…). Sem banco e na Cloudflare, crie um D1. Sem banco e fora da Cloudflare, pergunte à pessoa onde guardar os posts antes de criar qualquer coisa.

- `p12_posts`: os campos do `post` do contrato (`id`, `slug`, `titulo`, `resumo`, `conteudo_html`, `conteudo_markdown`, a capa, os campos de `seo`, `faq_jsonld`, `autor`, `publicado_em`, `atualizado_em`), mais `categoria_slug` (a categoria do post; vazia quando ele não tem), `assinatura` (JSON opcional da caixa do autor), `slugs_antigos` (para os 301) e `recebido_em`. Unicidade por `id` e por `slug`.
- `p12_categorias`: `slug` (único), `nome`, `descricao`, `ordem` e `pai_slug` (opcional: o `pai` do contrato, só nas subcategorias). Guarde também o `atualizado_em` da última lista aplicada (numa linha de configuração ou noutra tabela pequena), para ignorar uma lista mais velha.
- `p12_substituicoes` (só se implementar `post.substituir`, versão 3): `id_no_site` (único), `titulo`, `conteudo_html`, `conteudo_markdown`, `seo_titulo`, `seo_descricao`, `seo_palavra_chave`, `faq_jsonld` (JSON opcional) e `atualizado_em`. É onde fica o conteúdo novo de um post que já existia no site; o post original não é tocado.

Guarde também cada `X-Rankeando-Entrega` respondida com sucesso (2xx) dos eventos que **gravam** (`post.publicar`, `post.remover`, `categorias`, `categorias.remover`, `post.substituir`, `post.restaurar`) e a resposta dada, para responder igual se ela chegar de novo. **Não guarde as leituras** (`ping`, `categorias.listar`, `posts.listar`, `post.ler`): cada pedido delas tem uma entrega nova. Não guarde as que deram erro (409, 400…): o Rankeando pode reenviar a mesma entrega depois de o problema ser corrigido.

## Passo 4 — O endereço de recebimento, no servidor

- Rota `POST /api/p12/webhook` no servidor do site. Sem servidor próprio (Lovable Cloud, Supabase), use uma edge function e use o endereço dela. Publique a função com a verificação de JWT desligada (`verify_jwt = false` na configuração, ou `--no-verify-jwt`): a assinatura HMAC é a autenticação, e com o JWT ligado até o ping certo volta `401`.
- Leia o corpo como texto e confira a assinatura com `RANKEANDO_WEBHOOK_SECRET` usando `referencia/verificar-assinatura.ts` (leia os cabeçalhos com `lerCabecalhoDoRankeando`, que aceita `X-Rankeando-*` e, sem eles, `X-P12-*`; e a chave com `segredoDoRankeando`, que lê `RANKEANDO_WEBHOOK_SECRET` e, sem ela, `P12_WEBHOOK_SECRET`) (comparação em tempo constante); recuse com mais de 300 s de diferença; responda igual a uma `X-Rankeando-Entrega` repetida; trate `ping`, `post.publicar`, `post.remover`, `categorias`, `categorias.listar`, `categorias.remover`, `posts.listar`, `post.ler`, `post.substituir` e `post.restaurar` exatamente como o `CONTRATO.md` manda.
- Versão: responda `"contrato":3` no `ping`, aceite `contrato` 1, 2 e 3 nos eventos e ignore campos que você não conhece.
- **Posts do site (versão 3):** responda `posts.listar` (uma página dos posts do blog, dos mais recentes para os mais antigos, **todos**, não só os do Rankeando: os escritos no código, no CMS ou no banco do site e os da tabela `p12_posts`, cada um com um `id_no_site` estável (sem quebra de linha) e `origem` = o `id` do Rankeando quando o post veio dele, senão `null`; com `desde`/`ate` e `cursor`; `proximo_cursor` é `null` na última página, senão um texto de 1 a 512 caracteres; datas em ISO 8601) e `post.ler` (o post completo; `conteudo_html` sem o `<h1>`; sem inventar `seo`, `faq_jsonld` ou `capa` que o post não tem). Os dois só leem, não gravam nada. `post.substituir` troca título, HTML, markdown, SEO e FAQ de um post pelo `id_no_site`, **sem mudar slug, data de publicação, categoria nem capa**, e `post.restaurar` desfaz a troca. **Não reescreva nem apague o arquivo ou a linha original do post**: guarde o conteúdo novo numa tabela à parte (`p12_substituicoes`, uma linha por `id_no_site`); `post.restaurar` **apaga a linha** e o original volta inteiro (inclusive o SEO e o FAQ que `post.ler` omitia), e `post.publicar` de um post que tem linha também a apaga. **A linha vale em todo o site, não só na página do post:** `post.ler` e `posts.listar` (título e `atualizado_em` novos; `post.ler.atualizado_em` é igual ao do corpo da troca), a página, os cartões de lista e de busca, `<title>`, meta description, Open Graph, JSON-LD `Article` e `FAQPage` (troque `<` por `\u003c` ao imprimir dentro do `<script>`), `lastmod` do sitemap, RSS, páginas pré-renderizadas e cache. Declare `"recursos":["categorias.listar","categorias.mesclar","posts.listar","post.ler","post.substituir","post.restaurar"]` no `ping` (declare `post.substituir` e `post.restaurar` juntos, só se implementou os dois).
- **Categorias:** o evento `categorias` traz `"modo":"mesclar"` e todas as categorias, cada uma com a sua `atualizado_em`: crie ou atualize cada uma pelo `slug` (com o `pai`), ignore só o item cujo `atualizado_em` é mais velho que o guardado, `"pai":null` põe a categoria de cima e a chave `pai` ausente mantém a mãe que ela já tem, e **nunca apague** as que não vieram, nem as criadas no próprio site, **com ou sem `modo`**. Só o evento `categorias.remover` apaga, e só os `slugs` que ele traz (os posts delas ficam sem categoria, nunca apague post; as filhas de uma mãe removida viram de cima). Responda ao `categorias.listar` com todas as categorias do site (`{"categorias":[{"slug","nome","descricao","pai","ordem","total_posts"}]}`, sem gravar nada). No `post.publicar`, grave o `slug` de `categoria` no post e crie a categoria se ela ainda não existir. **No `ping`, responda `"recursos":["categorias.listar","categorias.mesclar","posts.listar","post.ler","post.substituir","post.restaurar"]`** junto de `"contrato":3`: é por isso que o Rankeando passa a importar as categorias do site e a não apagar nada nele. Sem `recursos`, o Rankeando não envia categorias a este site.
- **Slug que já existe** num post que não veio do Rankeando (escrito no código do site, num CMS ou direto no banco): recuse com `409` (erro `slug_em_uso`) e a mensagem `slug já usado por um post do site`.
- A `url` devolvida é o endereço real do post (com a barra no fim, se o site usa).
- As respostas levam só o que o `CONTRATO.md` manda para cada evento (`ok`, `desafio`, `contrato`, `recursos`, `url`; as categorias, os posts e o post lido; nos erros, `erro` e `mensagem`). Nunca dado de visitante nem campo que o contrato não pede.
- Em produção, a conferência usa sempre `RANKEANDO_WEBHOOK_SECRET` e o relógio do servidor. Nunca aceite chave ou horário vindos da requisição, nem uma variável de ambiente que troque a chave ou o relógio: a chave de teste e o `t` fixo dos exemplos valem só no teste local do Passo 9.

## Passo 5 — A chave secreta

- Lovable: peça à pessoa para criar o segredo `RANKEANDO_WEBHOOK_SECRET` em Cloud › Secrets.
- Claude Code: guarde `RANKEANDO_WEBHOOK_SECRET` no `.env` (local) e confirme que o `.env` está no `.gitignore` (se não estiver, acrescente); na hospedagem, crie a mesma variável (por exemplo `wrangler secret put RANKEANDO_WEBHOOK_SECRET` na Cloudflare, ou o painel da Vercel ou da Netlify). O código lê a chave dessa variável.
- Se o site já tem a chave com o nome antigo `P12_WEBHOOK_SECRET`, ela continua valendo: o código lê `RANKEANDO_WEBHOOK_SECRET` e, se não existir, `P12_WEBHOOK_SECRET`. Ninguém precisa mexer na hospedagem; renomear é opcional.
- **Nunca** ponha a chave no código do navegador, no repositório, em log ou em mensagem.

## Passo 6 — As páginas do blog, renderizadas no servidor

**Se o site já tem blog**, junte os posts do Rankeando a ele: mesmo caminho, mesmo layout de post, e a lista, o sitemap, o RSS e a busca passam a juntar os posts que já existiam (do código, do CMS ou do banco) e os do Rankeando, mais recentes primeiro. Não crie um segundo blog.

**Se não tem**, crie `/blog` (lista, mais recentes primeiro, paginada) e `/blog/<slug>` (post).

Nos dois casos, cada post tem, gerado no servidor:

- `<title>` (`seo.titulo`), meta description (`seo.descricao`), canonical (`seo.canonical` ou o endereço do post) e Open Graph (título, descrição e capa);
- JSON-LD `Article` montado pelo site (título, datas, autor, imagem) e, quando vier, o `faq_jsonld` numa segunda `<script type="application/ld+json">`;
- imagens com `alt`, no endereço do Rankeando (`/blog-img/…`): não copie as imagens;
- `301` de cada slug antigo para o atual;
- o link da categoria do post (perto do título), para `/blog/categoria/<slug>` (em subcategoria, mostre também a mãe: `Mãe › Sub`);
- breadcrumb visível `Blog › Categoria › Post` e o JSON-LD `BreadcrumbList` com os três níveis (sem categoria: `Blog › Post`).
- a assinatura do autor, quando o post trouxer o campo opcional `assinatura`: uma caixa `rankeando-assinatura` no fim do post (foto, "Escrito por" ou "Publicado por", nome, função e registro, currículo e o link), com todo texto escapado, exatamente como o `CONTRATO.md` descreve em "Assinatura do autor". Guarde o objeto junto do post (coluna JSON `assinatura`, vazia quando o campo não vem). Sem o campo, nenhuma caixa;
- o `conteudo_html` traz blocos com classes `p12-linha-fina` (subtítulo), `p12-resumo`, `p12-leia-tambem`, `p12-fontes` e `p12-caixa-titulo`; estilizar é opcional, não remova as classes.
- **Artigo pilar (opcional, sem versão nova do contrato):** o `conteudo_html` do pilar traz, logo depois da abertura, um índice `<nav class="rankeando-sumario">` (título "Índice" e uma lista de links `#âncora`), e cada `<h2>` do texto tem um `id` (as âncoras). Renderize o HTML como está: os links funcionam sozinhos. Para ficar como nos grandes guias, estilize `.rankeando-sumario` (fundo discreto, borda, lista numerada) e, em tela larga (a partir de 1100 px), pode fixá-lo ao lado do texto (`position: sticky`) marcando a seção atual com um script pequeno (`IntersectionObserver` nos `h2[id]`); no celular ele fica no topo. Não troque nem remova os `id` dos títulos e não os duplique com outro índice. O `scroll-margin-top` dos `h2[id]` evita que o cabeçalho fixo do site cubra o título.

### Páginas de categoria

Crie `/blog/categoria/<slug>` (no mesmo caminho do blog, se ele já existe: `/blogs/categoria/<slug>`, por exemplo), gerada no servidor:

- o nome da categoria como título (`<h1>`) e a descrição, quando houver;
- a lista dos posts dela, mais recentes primeiro, paginada como a lista do blog;
- `<title>` (o nome da categoria e o nome do site), meta description (a descrição da categoria ou um texto curto com o nome), canonical da própria página (a primeira página sem `?page=`) e Open Graph;
- breadcrumb `Blog › Categoria` com o JSON-LD `BreadcrumbList`;
- `404` para categoria que não existe ou que ainda não tem nenhum post publicado.

Na lista do `/blog`, mostre as categorias na ordem do campo `ordem` como um filtro: cada uma é um link para a página dela (só as que têm post).

Siga o visual do site.

## Passo 7 — Sitemap

Use o sitemap que o site já publica: o que está na linha `Sitemap:` do `robots.txt` (no Astro, por exemplo, o `sitemap-index.xml`). Ponha nele os posts do Rankeando, com `lastmod` = `atualizado_em`, e as páginas de categoria **que têm post** (`lastmod` = o post mais recente dela). Só se o site não tiver sitemap nenhum, crie o `/sitemap.xml` e acrescente a linha `Sitemap:` no `robots.txt`. O Rankeando lê o sitemap por esse caminho.

## Passo 8 — Limites

Não mexa em outras páginas. Não instale pacote sem necessidade; se instalar, diga qual e por quê.

## Passo 9 — Teste

**Claude Code:**

1. Com o servidor local rodando, envie os arquivos de `exemplos/` (cabeçalhos e corpo exatos) para o endereço de recebimento local, nesta ordem: `ping.json`, `categorias.json`, `categorias-listar.json` (a resposta tem de trazer as categorias que o site tem, no formato do exemplo), `categorias-remover.json`, `posts-listar.json`, `post-ler.json` (as respostas têm de ter o formato do exemplo, com os posts reais do site), `post-substituir.json` e `post-restaurar.json` (com um post de teste, veja o "Teste da troca" abaixo), `post-publicar.json`, `post-publicar-com-assinatura.json` (a caixa do autor: confira que ela aparece no fim do post) e `post-remover.json`, com a chave de teste do exemplo e o `t` do exemplo como "agora" na conferência. As respostas têm de ser as de `resposta_esperada`, menos a `url` do `post.publicar`, que é só ilustrativa: o site devolve o endereço real do post nele (o domínio e o caminho do blog do próprio site). Envie o mesmo exemplo de novo: a resposta tem de ser igual. Depois do `post-publicar.json`, a página `/blog/categoria/<slug>` da categoria do exemplo mostra o post; depois do `post-remover.json`, ela responde `404`. A chave de teste e o `t` fixo como "agora" valem só neste teste local; o código de produção continua com `RANKEANDO_WEBHOOK_SECRET` e o relógio do servidor.
   Antes do `categorias.json`, crie uma categoria `bastidores` direto no banco do site: depois de enviar o `categorias.json`, o `categorias-listar.json` tem de devolver `bastidores` junto das do exemplo. Se ela sumir, o site está substituindo a lista em vez de mesclar: corrija antes de publicar.
   **Teste da troca (v3), em ordem:** (a) `post-substituir.json` num post de teste; (b) `post-ler.json` do mesmo id tem de devolver o conteúdo **novo** e `atualizado_em` igual ao do corpo da troca; (c) `posts-listar.json` tem de mostrar o `titulo` novo desse post (o exemplo assinado pede `limite` 2 e `ate` 2026-10-31: o post de teste precisa ter `publicado_em` dentro dessa janela e estar entre os dois mais novos dela, senão não aparece; para outro post, mande o pedido com a janela dele, assinando de novo com a chave de teste); (d) a página do post, o cartão na lista, `<title>`, meta description, Open Graph, JSON-LD, `lastmod` do sitemap e o RSS mostram o conteúdo novo e o slug, a data, a categoria e a capa continuam os mesmos; (e) `post-restaurar.json`: tudo volta ao original, inclusive o SEO e o FAQ, e a linha da troca some; (f) restaurar de novo (outra entrega) responde `200` sem mudar nada; (g) um `post.publicar` de um post com linha de troca apaga a linha. Se alguma superfície ainda mostra o original depois de (a), corrija antes de publicar.
2. Mande um `ping` com a assinatura errada: tem de voltar `401`.
3. Com o OK da pessoa, publique o site e avise o Rankeando, assinando com a chave real: `POST <avisar_url>` (está em `projeto.json`) com os cabeçalhos `Content-Type: application/json`, `X-Rankeando-Conector: <conector_id>` e `X-Rankeando-Assinatura: t=<agora>,v1=<HMAC de "<t>.<corpo>">` (a mesma `assinarCorpo` da referência) e o corpo `{"url_recebimento":"<endereço de recebimento publicado>"}`. A resposta diz se conectou (`{"conectado":true,"erro":null}`) ou o que falta (`{"conectado":false,"erro":"…"}`). Corrija e avise de novo até `conectado: true`. Se o `avisar` recusar, a resposta é `401`, `429` ou `400` com `{"error":"…"}`: leia a mensagem e corrija antes de tentar de novo. Ele aceita no máximo 10 chamadas por minuto: não chame em laço.

**Lovable:** publique o site e peça à pessoa para voltar à tela do Rankeando e clicar em **Verificar agora**. Se o endereço de recebimento publicado não for o que está em `projeto.json` (por exemplo, o de uma edge function), peça à pessoa para colar o endereço novo no campo "endereço de recebimento" do Rankeando antes de clicar em **Verificar agora**.

## Passo 10 — Conte à pessoa o que mudou

Liste tudo o que foi criado ou alterado (arquivos, tabelas, rota, páginas do blog e de categoria, sitemap, segredo, pacotes instalados) e como desfazer (veja `LEIA-ME.md`).

## Se o blog mudar de domínio

O Rankeando só aceita trocar dentro do mesmo domínio (por exemplo, de `blog.site.com.br` para `www.site.com.br`). Ao mudar:

- o endereço de recebimento passa a existir no domínio novo, com a mesma `RANKEANDO_WEBHOOK_SECRET` (a chave não muda);
- a tabela `p12_posts` vai junto, com os posts que já existem;
- cada post no endereço antigo redireciona com `301` para o mesmo caminho no domínio novo, senão o Google perde esses posts;
- o sitemap passa a ser publicado no domínio novo, com os endereços novos;
- a pessoa troca o domínio em Configurações › Dados do Rankeando e clica em **Verificar agora** (Integrações › Site).

## Se o site já está na versão 1

O site já recebe posts do Rankeando e agora passa a receber as categorias. Não refaça o que já funciona:

- crie a tabela `p12_categorias` e a coluna `categoria_slug` em `p12_posts` (os posts que já existem ficam sem categoria até serem publicados de novo);
- no recebimento: responda `"contrato":3` no `ping`, aceite `contrato` 1, 2 e 3, trate o evento `categorias` e o campo `categoria` do post como o `CONTRATO.md` manda, e continue ignorando campos que você não conhece; depois siga também "Se o site já está na versão 2: passe para a 3" (os eventos da versão 3 são obrigatórios nesta versão do pacote);
- crie as páginas `/blog/categoria/<slug>`, o link da categoria no post, o filtro no `/blog`, o breadcrumb com o JSON-LD e as categorias no sitemap (Passos 6 e 7);
- teste com os exemplos (Passo 9) e publique o site;
- a pessoa clica em **Verificar agora** em Integrações › Site: o Rankeando lê a versão no ping, manda a lista de categorias e, dali em diante, cada post com a sua categoria. Até essa verificação, o Rankeando continua mandando a versão 1.

## Se o site tem o pacote antigo (pasta `p12-blog`)

O Rankeando mudou de nome. O site já instalado continua funcionando sem nenhuma mudança: o Rankeando manda os cabeçalhos novos (`X-Rankeando-*`) e os antigos (`X-P12-*`), e a chave com o nome antigo (`P12_WEBHOOK_SECRET`) segue valendo. Atualize só se a pessoa pedir, assim:

- a pasta nova `rankeando-blog` **substitui** a antiga `p12-blog`: descompacte a nova, copie para o código do site a `referencia/verificar-assinatura.ts` atualizada e **apague a pasta `p12-blog`**, para não ficar código duplicado;
- no recebimento, passe a ler `X-Rankeando-Evento`, `X-Rankeando-Entrega` e `X-Rankeando-Assinatura` e, se não vierem, os `X-P12-*` (`lerCabecalhoDoRankeando`);
- a chave pode continuar em `P12_WEBHOOK_SECRET` (o código novo cai nela) ou ser renomeada para `RANKEANDO_WEBHOOK_SECRET`; se renomear, crie a nova na hospedagem antes de tirar a antiga. Ninguém é obrigado a mexer em variável da hospedagem;
- o endereço de recebimento (`/api/p12/webhook`), as tabelas `p12_posts` e `p12_categorias` e as páginas do blog **não mudam**;
- teste com os exemplos (Passo 9), publique o site e a pessoa clica em **Verificar agora** em Integrações › Site.

## Se o site já está na versão 2, mas sem `recursos` no ping

O site já recebe posts e categorias. Enquanto o `ping` não declarar `categorias.mesclar`, o Rankeando **não envia a lista de categorias sozinho** (para não apagar as que a pessoa criou no site); o post continua levando a sua categoria. Para passar a **importar** as categorias que o site já tem e a **nunca apagar** nada nele:

- no `ping`, junto de `"contrato":3` (veja a seção "passe para a 3"), responda `"recursos":["categorias.listar","categorias.mesclar","posts.listar","post.ler","post.substituir","post.restaurar"]`;
- trate o evento `categorias.listar` (devolva todas as categorias do site, com `pai`) e `categorias.remover` (apague só os `slugs`), e trate o evento `categorias` com `"modo":"mesclar"` sem apagar o que não veio (veja `CONTRATO.md`);
- teste com `exemplos/categorias.json`, `exemplos/categorias-listar.json` e `exemplos/categorias-remover.json` (Passo 9), publique o site e a pessoa clica em **Verificar agora** em Integrações › Site; depois, em Configurações › Categorias, o Rankeando importa as categorias do site.

## Se o site já está na versão 2: passe para a 3

O site já recebe posts e categorias. A versão 3 só acrescenta eventos e não muda nenhum dos antigos; não refaça o que já funciona:

- no recebimento: responda `"contrato":3` no `ping`, aceite `contrato` 1, 2 e 3 e trate `posts.listar`, `post.ler`, `post.substituir` e `post.restaurar` como o `CONTRATO.md` manda (veja o item "Posts do site (versão 3)" do Passo 4); `categorias.listar` passa a ser obrigatório;
- crie a tabela à parte para o conteúdo trocado pelo `post.substituir` (por exemplo `p12_substituicoes`) e faça **todas** as superfícies do site usá-la (`post.ler`, `posts.listar`, página, listas, SEO, JSON-LD, sitemap, RSS, pré-renderização e cache; veja o Passo 4); não mexa nos posts originais;
- no `ping`, declare `"recursos":["categorias.listar","categorias.mesclar","posts.listar","post.ler","post.substituir","post.restaurar"]`;
- teste com `exemplos/posts-listar.json`, `exemplos/post-ler.json`, `exemplos/post-substituir.json` e `exemplos/post-restaurar.json` (Passo 9, "Teste da troca"), publique o site e a pessoa clica em **Verificar agora** em Integrações › Site. Até essa verificação o Rankeando continua tratando o site como a versão 2, e a tela diz "atualize o pacote do site" onde precisaria dos recursos novos.
