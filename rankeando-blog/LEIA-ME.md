# Pacote do blog — Rankeando

Este pacote (o arquivo `rankeando-blog-<slug>.zip`, onde `<slug>` é o nome do projeto) liga o seu site ao Rankeando, que escreve os posts do blog. Você entrega o pacote à IA que cuida do site (Claude Code ou Lovable) e ela monta, no site, o recebimento dos posts.

## O que tem aqui

Só arquivos de texto: sem programas, nada que rode sozinho, sem segredos.

| Arquivo | Para que serve |
|---|---|
| `LEIA-ME.md` | Este texto. |
| `INSTRUCOES-PARA-IA.md` | O passo a passo para a IA. |
| `CONTRATO.md` | A regra de como o Rankeando envia os posts e o que o site responde. |
| `exemplos/` | Um exemplo assinado de cada envio (posts, lista de categorias e leitura dos posts do site), para a IA testar. |
| `referencia/verificar-assinatura.ts` | Uma função pronta para conferir a assinatura. |
| `projeto.json` | Nome e domínio do projeto e o endereço do Rankeando. Sem a chave secreta. |
| `MANIFESTO.txt` | A impressão digital (SHA-256) de cada arquivo. Confere com a lista da tela do Rankeando. |

## O que muda no seu site

- 3 tabelas no banco do site: `p12_posts`, para guardar os posts, `p12_categorias`, para as categorias do blog, e `p12_substituicoes`, para o conteúdo novo de um post que você pedir para trocar (o original nunca é apagado).
- 1 endereço de recebimento (`/api/p12/webhook`), que só aceita envios assinados pelo Rankeando.
- As páginas do blog: a lista, a página de cada post e a página de cada categoria (`/blog/categoria/<nome-da-categoria>`). Se o site já tem blog, os posts entram nele.
- O sitemap que o site já publica passa a listar os posts e as categorias que têm post (se o site não tiver sitemap, ele é criado).
- 1 segredo, `RANKEANDO_WEBHOOK_SECRET`, guardado nas configurações da hospedagem (em sites instalados antes, o nome antigo `P12_WEBHOOK_SECRET` continua valendo).

## As categorias

Você cria, edita e ordena as categorias no Rankeando (Configurações › Categorias). O Rankeando manda a lista para o site, e cada post vai com a sua categoria. Se o seu site já recebia posts antes das categorias (versão 1), peça à IA para seguir a seção "Se o site já está na versão 1" do `INSTRUCOES-PARA-IA.md` e depois clique em **Verificar agora** no Rankeando.

## Os posts que o site já tinha (versão 3)

Com este pacote (versão 3) o Rankeando consegue **ler** os posts que o seu site já tinha antes dele, para avaliar cada um. Ele só **troca** o conteúdo de um desses posts depois que você confirmar, e nunca muda o endereço, a data de publicação, a categoria nem a capa do post. O texto original nunca é apagado: o site guarda a troca à parte e, se você pedir para restaurar, o Rankeando manda o evento `post.restaurar` e o site apaga a troca, e o original volta inteiro (com o SEO e o resto que tinha). Site que ficou na versão 1 ou 2 continua funcionando como antes; só mostra "atualize o pacote do site" onde esses recursos seriam usados. Peça à IA para seguir a seção "Se o site já está na versão 2: passe para a 3" do `INSTRUCOES-PARA-IA.md` e depois clique em **Verificar agora** no Rankeando.

## Se o seu site tem o pacote antigo

Se o site foi ligado com a pasta `p12-blog`, ele continua funcionando como está. Para atualizar, peça à IA para seguir a seção "Se o site tem o pacote antigo (pasta `p12-blog`)" do `INSTRUCOES-PARA-IA.md`: a pasta `rankeando-blog` substitui a `p12-blog`, que deve ser apagada, e a chave pode ficar em `P12_WEBHOOK_SECRET`.

## O que sai do seu site

Só as respostas às chamadas do Rankeando, com o que o `CONTRATO.md` manda: `ok`, `desafio` (o código de conferência), `contrato` e `url` (o endereço do post publicado); nos erros, `erro` e `mensagem`. Nunca dado de visitante nem outro conteúdo do site.

## Onde ficam as imagens

As imagens dos posts ficam no endereço do Rankeando (`…/blog-img/…`), não no seu site. Se o projeto for apagado no Rankeando, as imagens somem dos posts; o texto fica.

## Se o blog mudar de domínio

Só dentro do mesmo domínio (o www ou um subdomínio). Peça à IA para seguir a seção "Se o blog mudar de domínio" do `INSTRUCOES-PARA-IA.md` (o recebimento e os posts vão para o domínio novo, e cada endereço antigo redireciona com 301). Depois troque o domínio em Configurações › Dados do Rankeando e clique em **Verificar agora**.

## Como desfazer

Apague o endereço `/api/p12/webhook`, as páginas do blog e de categoria feitas para o Rankeando, as tabelas `p12_posts`, `p12_categorias` e `p12_substituicoes` e o segredo `RANKEANDO_WEBHOOK_SECRET` (ou `P12_WEBHOOK_SECRET`, nos sites antigos), e tire os posts e as categorias do sitemap. No Rankeando, em Integrações, clique em **Desconectar**.
