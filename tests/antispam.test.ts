// Testes das travas anti-spam do formulário de contato (worker/antispam.ts).
// Rodar: npm test. Caso real que motivou: 08/12/2026, envio dos EUA com telefone (10) 00000-0000 e link de "catálogo para viajantes".
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { telefoneBrasileiro, temLink } from '../worker/antispam';

test('telefone: celular e fixo brasileiros válidos viram E.164', () => {
  assert.equal(telefoneBrasileiro('(11) 97663-5211'), '+5511976635211');
  assert.equal(telefoneBrasileiro('(11) 3884-7758'), '+551138847758');
  assert.equal(telefoneBrasileiro('5511950481577'), '+5511950481577');
  assert.equal(telefoneBrasileiro('+55 21 2222-3333'), '+552122223333');
  assert.equal(telefoneBrasileiro('(33) 99856-5042'), '+5533998565042');
});

test('telefone: DDD inexistente é recusado', () => {
  assert.equal(telefoneBrasileiro('(10) 00000-0000'), ''); // o spam de 08/12
  assert.equal(telefoneBrasileiro('5510000000000'), '');
  assert.equal(telefoneBrasileiro('(20) 98765-4321'), '');
  assert.equal(telefoneBrasileiro('(01) 98765-4321'), '');
  assert.equal(telefoneBrasileiro('(23) 3333-4444'), '');
});

test('telefone: número repetido ou fora do formato é recusado', () => {
  assert.equal(telefoneBrasileiro('(11) 00000-0000'), '');
  assert.equal(telefoneBrasileiro('(11) 99999-9999'), '');
  assert.equal(telefoneBrasileiro('(11) 90000-0000'), '');
  assert.equal(telefoneBrasileiro('(11) 1111-1111'), '');
  assert.equal(telefoneBrasileiro('(11) 87663-5211'), ''); // 11 dígitos: celular começa com 9
  assert.equal(telefoneBrasileiro('(11) 0884-7758'), ''); // fixo não começa com 0 ou 1
  assert.equal(telefoneBrasileiro('(11) 9766-35'), '');
  assert.equal(telefoneBrasileiro(''), '');
});

test('link: URL, www e domínio solto contam', () => {
  assert.equal(temLink('Or add it yourself here: touristinvited.info'), true); // o spam de 08/12
  assert.equal(temLink('veja https://exemplo.com.br/oferta'), true);
  assert.equal(temLink('acesse www.qualquercoisa.com.br'), true);
  assert.equal(temLink('http://bit.ly/abc'), true);
  assert.equal(temLink('visit seo-ranking.online today'), true);
});

test('link: e-mail e texto comum de tutor não contam', () => {
  assert.equal(temLink('meu email é joana@gmail.com, pode mandar por lá'), false);
  assert.equal(temLink('reply "yes" to matteo@touristinvited.info'), false);
  assert.equal(temLink('Meu cachorro está com muita diarréia e vomitando!'), false);
  assert.equal(temLink('Ele está vomitando.Com isso não come nada.Me ajuda'), false);
  assert.equal(temLink('Tudo bem? Eu vi aqui e tenho interesse, me chama no Whatsapp;'), false);
  assert.equal(temLink('Ragnar, 3 anos, castrado. Vacinas em dia.'), false);
  assert.equal(temLink(''), false);
});
