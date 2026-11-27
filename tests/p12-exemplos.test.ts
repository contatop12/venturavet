// Passo 9 do pacote do Rankeando (rankeando-blog/INSTRUCOES-PARA-IA.md): cada arquivo de rankeando-blog/exemplos/ é enviado
// ao recebimento com os cabeçalhos e o corpo exatos, a chave de teste do exemplo e o `t` do exemplo como "agora".
// A chave de teste e o relógio fixo valem só aqui; em produção o Worker usa RANKEANDO_WEBHOOK_SECRET e o relógio do servidor.
// Sem a pasta do pacote (ela pode não estar no clone), os testes são pulados.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { FonteDoSite } from '../worker/p12/posts';
import { handleP12Webhook, type Dependencias } from '../worker/p12/webhook';
import { MemoriaStore } from './memoria';

const PASTA = join(import.meta.dirname, '..', 'rankeando-blog', 'exemplos');
const temPacote = existsSync(PASTA);

type Exemplo = { chave_de_teste: string; cabecalhos: Record<string, string>; corpo: string; resposta_esperada: Record<string, any> };
const exemplo = (nome: string): Exemplo => JSON.parse(readFileSync(join(PASTA, `${nome}.json`), 'utf8'));

// Posts "do site" com os ids dos exemplos (post-42 e post-37), dentro da janela que o posts-listar.json pede.
const POSTS = [
  { id: 'post-42', slug: 'como-escolher-racao-para-caes', path: '/2026/09/12/como-escolher-racao-para-caes/', title: 'Como escolher a ração ideal para o seu cão', date: '2026-09-12T13:00:00.000Z', updated: '2026-09-20T09:30:00.000Z', categories: ['caes'], primary: 'caes' },
  { id: 'post-37', slug: 'banho-e-tosa-em-casa', path: '/2026/08/02/banho-e-tosa-em-casa/', title: 'Banho e tosa em casa', date: '2026-08-02T13:00:00.000Z', updated: '2026-08-02T13:00:00.000Z', categories: ['caes'], primary: 'caes' },
];
const site: FonteDoSite = {
  indice: async () => POSTS,
  dados: async (slug) => {
    const p = POSTS.find((x) => x.slug === slug);
    return p ? { ...p, author: 'Equipe', seoTitle: 'SEO original', seoDescription: 'Descrição original', excerpt: 'Resumo', capa: null, markdown: 'Original', html: '<p>Original</p>' } : null;
  },
};

function ambiente() {
  const store = new MemoriaStore();
  const deps = (agora: number, segredo: string): Dependencias => ({
    segredo, store, site, agora,
    slugDoSite: async (s) => POSTS.some((p) => p.slug === s),
    categoriasDoSite: async () => [{ slug: 'caes', nome: 'Cães' }],
  });
  /** Envia o exemplo como veio; `mudar` troca um cabeçalho (para o teste da assinatura errada e da entrega nova). */
  async function enviar(nome: string, mudar: Record<string, string> = {}) {
    const e = exemplo(nome);
    const cabecalhos = { ...e.cabecalhos, ...mudar };
    const t = Number(/t=(\d+)/.exec(e.cabecalhos['X-Rankeando-Assinatura'])![1]);
    const res = await handleP12Webhook(new Request('https://venturavet.com.br/api/p12/webhook', { method: 'POST', headers: cabecalhos, body: e.corpo }), deps(t, e.chave_de_teste));
    return { status: res.status, corpo: (await res.json()) as Record<string, any>, esperado: e.resposta_esperada };
  }
  return { store, enviar };
}

const chaves = (o: object) => Object.keys(o).sort();

test('exemplos do pacote: ping devolve exatamente a resposta esperada e a assinatura errada é 401', { skip: !temPacote }, async () => {
  const { enviar } = ambiente();
  const r = await enviar('ping');
  assert.equal(r.status, 200);
  assert.deepEqual(r.corpo, r.esperado);
  const ruim = await enviar('ping', { 'X-Rankeando-Assinatura': 't=1760000000,v1=' + '0'.repeat(64), 'X-P12-Assinatura': 't=1760000000,v1=' + '0'.repeat(64) });
  assert.equal(ruim.status, 401);
});

test('exemplos do pacote: categorias mescla sem apagar a criada no site, lista no formato do exemplo e remove só os slugs pedidos', { skip: !temPacote }, async () => {
  const { store, enviar } = ambiente();
  // "bastidores" criada direto no banco do site, antes da lista do Rankeando: tem de continuar depois da mescla.
  await store.salvarCategorias({ categorias: [{ slug: 'bastidores', nome: 'Bastidores', descricao: null, ordem: 9, pai: null, atualizadoEm: '2026-10-01T00:00:00.000Z' }] as never, atualizadoEm: '2026-10-01T00:00:00.000Z', entrega: { id: 'local:bastidores', evento: 'categorias', status: 200, resposta: '{"ok":true}' } as never, agora: '2026-10-01T00:00:00.000Z' });

  const mescla = await enviar('categorias');
  assert.equal(mescla.status, 200);
  assert.deepEqual(mescla.corpo, mescla.esperado);
  assert.deepEqual((await enviar('categorias')).corpo, mescla.corpo, 'entrega repetida responde igual');

  const lista = await enviar('categorias-listar');
  assert.equal(lista.status, 200);
  const slugs = lista.corpo.categorias.map((c: { slug: string }) => c.slug);
  for (const s of ['internet-e-wi-fi', 'seguranca-digital', 'wi-fi-em-casa', 'bastidores']) assert.ok(slugs.includes(s), `falta a categoria ${s}`);
  const filha = lista.corpo.categorias.find((c: { slug: string }) => c.slug === 'wi-fi-em-casa');
  assert.equal(filha.pai, 'internet-e-wi-fi');
  // Contrato: a resposta do categorias.listar vai sem o `ok`; slug e nome sempre, pai = slug da mãe ou null; descricao, ordem e total_posts são opcionais.
  assert.deepEqual(chaves(lista.corpo), chaves(lista.esperado));
  for (const c of lista.corpo.categorias) for (const k of ['slug', 'nome', 'pai']) assert.ok(k in c, `categoria ${c.slug} sem ${k}`);
  // As que estão no banco levam a contagem de posts (a "bastidores", criada no site e sem post, conta 0, como no exemplo).
  assert.equal(lista.corpo.categorias.find((c: { slug: string }) => c.slug === 'bastidores').total_posts, 0);
  const permitidas = new Set(['slug', 'nome', 'descricao', 'pai', 'ordem', 'total_posts']);
  for (const c of lista.corpo.categorias) for (const k of Object.keys(c)) assert.ok(permitidas.has(k), `campo fora do contrato: ${k}`);

  const remove = await enviar('categorias-remover');
  assert.equal(remove.status, 200);
  assert.deepEqual(remove.corpo, remove.esperado);
  const depois = (await enviar('categorias-listar', { 'X-Rankeando-Entrega': 'categorias.listar:depois', 'X-P12-Entrega': 'categorias.listar:depois' })).corpo.categorias.map((c: { slug: string }) => c.slug);
  assert.ok(!depois.includes('wi-fi-em-casa'));
  assert.ok(depois.includes('bastidores') && depois.includes('internet-e-wi-fi'));
});

test('exemplos do pacote: posts.listar e post.ler respondem no formato do exemplo, com os posts do site', { skip: !temPacote }, async () => {
  const { enviar } = ambiente();
  const lista = await enviar('posts-listar');
  assert.equal(lista.status, 200);
  assert.equal(lista.corpo.ok, true);
  assert.deepEqual(chaves(lista.corpo), chaves(lista.esperado));
  assert.deepEqual(lista.corpo.posts.map((p: { id_no_site: string }) => p.id_no_site), ['post-42', 'post-37']);
  for (const p of lista.corpo.posts) assert.deepEqual(chaves(p), chaves(lista.esperado.posts[0]));
  assert.equal(lista.corpo.posts[0].origem, null);
  assert.equal(lista.corpo.posts[0].url, 'https://venturavet.com.br/2026/09/12/como-escolher-racao-para-caes/');

  const lido = await enviar('post-ler');
  assert.equal(lido.status, 200);
  for (const k of ['ok', 'id_no_site', 'slug', 'url', 'titulo', 'conteudo_html', 'publicado_em']) assert.ok(k in lido.corpo, `post.ler sem ${k}`);
  for (const k of Object.keys(lido.corpo)) assert.ok(k in lido.esperado, `post.ler devolve campo fora do exemplo: ${k}`);
  assert.equal(lido.corpo.id_no_site, 'post-42');
  assert.ok(!/<h1[\s>]/i.test(lido.corpo.conteudo_html), 'conteudo_html não leva o <h1>');
});

test('exemplos do pacote: teste da troca (substituir, ler, listar, restaurar e restaurar de novo)', { skip: !temPacote }, async () => {
  const { store, enviar } = ambiente();
  const url = 'https://venturavet.com.br/2026/09/12/como-escolher-racao-para-caes/';
  const corpoDaTroca = JSON.parse(exemplo('post-substituir').corpo);

  const troca = await enviar('post-substituir');
  assert.equal(troca.status, 200);
  assert.deepEqual(troca.corpo, { ok: true, url });
  assert.deepEqual((await enviar('post-substituir')).corpo, troca.corpo, 'entrega repetida responde igual');

  const lido = await enviar('post-ler');
  assert.equal(lido.corpo.titulo, corpoDaTroca.post.titulo);
  assert.equal(lido.corpo.conteudo_html, corpoDaTroca.post.conteudo_html);
  assert.equal(lido.corpo.atualizado_em, corpoDaTroca.atualizado_em);
  // Slug, data de publicação e endereço não mudam com a troca.
  assert.equal(lido.corpo.slug, 'como-escolher-racao-para-caes');
  assert.equal(lido.corpo.publicado_em, '2026-09-12T13:00:00.000Z');
  assert.equal(lido.corpo.url, url);

  const lista = await enviar('posts-listar');
  assert.equal(lista.corpo.posts[0].id_no_site, 'post-42');
  assert.equal(lista.corpo.posts[0].titulo, corpoDaTroca.post.titulo);
  assert.equal(lista.corpo.posts[0].atualizado_em, corpoDaTroca.atualizado_em);

  const volta = await enviar('post-restaurar');
  assert.equal(volta.status, 200);
  assert.deepEqual(volta.corpo, { ok: true, url });
  assert.equal((await store.substituicoes()).length, 0, 'a linha da troca some');
  const original = await enviar('post-ler', { 'X-Rankeando-Entrega': 'post.ler:post-42:depois', 'X-P12-Entrega': 'post.ler:post-42:depois' });
  assert.equal(original.corpo.titulo, 'Como escolher a ração ideal para o seu cão');
  assert.equal(original.corpo.conteudo_html, '<p>Original</p>');
  assert.equal(original.corpo.seo.titulo, 'SEO original');

  // Restaurar de novo, em outra entrega: 200, sem mudar nada.
  const deNovo = await enviar('post-restaurar', { 'X-Rankeando-Entrega': 'restaurar:post-42:outra-entrega', 'X-P12-Entrega': 'restaurar:post-42:outra-entrega' });
  assert.equal(deNovo.status, 200);
  assert.equal(deNovo.corpo.ok, true);
});

test('exemplos do pacote: post.publicar (com e sem assinatura do autor) devolve o endereço real e post.remover apaga', { skip: !temPacote }, async () => {
  const { store, enviar } = ambiente();
  const pub = await enviar('post-publicar');
  assert.equal(pub.status, 200);
  // A url do exemplo é ilustrativa: o site devolve o endereço real do post nele.
  assert.deepEqual(pub.corpo, { ok: true, url: 'https://venturavet.com.br/blog/como-escolher-um-plano-de-internet/' });
  assert.deepEqual((await enviar('post-publicar')).corpo, pub.corpo, 'entrega repetida responde igual');
  const gravado = await store.post('como-escolher-um-plano-de-internet');
  assert.ok(gravado, 'o post foi gravado');
  assert.equal((gravado as { categoria?: { slug: string } | null }).categoria?.slug, JSON.parse(exemplo('post-publicar').corpo).post.categoria.slug, 'o post fica ligado à categoria do corpo');

  const assinado = await enviar('post-publicar-com-assinatura');
  assert.equal(assinado.status, 200);
  assert.deepEqual(assinado.corpo, { ok: true, url: 'https://venturavet.com.br/blog/como-cuidar-do-pelo-do-seu-cao/' });
  const comCaixa = (await store.post('como-cuidar-do-pelo-do-seu-cao')) as { assinatura?: unknown } | null;
  assert.ok(comCaixa?.assinatura, 'a assinatura do autor foi guardada com o post');

  const rem = await enviar('post-remover');
  assert.equal(rem.status, 200);
  assert.deepEqual(rem.corpo, rem.esperado);
  assert.equal(await store.post('como-escolher-um-plano-de-internet'), null);
});
