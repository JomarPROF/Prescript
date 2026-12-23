const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { getApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const handler = require('../api/ai-gemini');

// Apenas dados sintéticos. Não carregar .env nem enviar requisições reais.
process.env.FIREBASE_PROJECT_ID = 'demo-prescript';
delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
process.env.GEMINI_API_KEY = 'test-only-provider-key';
process.env.GEMINI_MODEL = ' ';
const message = 'Como usar o modo de lote para injetáveis ou SOS?';

async function request(body, authorization = 'Bearer test.token.mock', method = 'POST') {
  const req = { body, method, headers: { authorization, host: 'localhost' } };
  const res = { setHeader() {}, end(raw) { this.data = JSON.parse(raw); } };
  await handler(req, res);
  return res;
}

test('suporte serverless', async t => {
  const upstream = t.mock.method(global, 'fetch', async () => Response.json({
    candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'Ative ' }, { text: 'Lote.' }] } }]
  }));
  await t.test('SDK real rejeita token malformado e não chama Gemini', async () => {
    assert.equal((await request({ message }, '', 'GET')).statusCode, 405);
    assert.equal((await request({ message }, '')).statusCode, 401);
    assert.equal((await request({ message }, 'Bearer invalid')).statusCode, 401);
    assert.equal(upstream.mock.callCount(), 0);
  });
  const verify = t.mock.method(getAuth(getApp('prescript-support')), 'verifyIdToken', async token => {
    assert.equal(token, 'test.token.mock');
    return { uid: 'demo' };
  });
  await t.test('limites antes do envio, inclusive JSON pré-processado e dados pessoais', async () => {
    for (const [body, status] of [
      [{ message: ' ' }, 400],
      [{ message: 'x'.repeat(2001) }, 413],
      [{ message, extra: 'x'.repeat(16384) }, 413],
      [{ message, history: Array(6).fill({ role: 'user', text: 'a' }) }, 400],
      [{ message, history: [{ role: 'system', text: 'a' }, { role: 'model', text: 'b' }] }, 400],
      [{ message: 'CPF: 000.000.000-00' }, 422],
      [{ message, history: [{ role: 'user', text: 'teste@example.org' }, { role: 'model', text: 'b' }] }, 422]
    ]) assert.equal((await request(body)).statusCode, status);
    assert.equal(upstream.mock.callCount(), 0);
  });
  await t.test('contexto limitado, instruções fixas e chave apenas no cabeçalho do provedor', async () => {
    const history = [{ role: 'user', text: 'Como começo?' }, { role: 'model', text: 'Abra Prescrição.' }];
    const result = await request(JSON.stringify({ message, history, model: 'ignorar', systemInstruction: 'ignorar' }));
    assert.equal(result.statusCode, 200);
    assert.deepEqual(result.data, { text: 'Ative Lote.' });
    const [url, options] = upstream.mock.calls[0].arguments;
    assert.match(url, /\/gemini-2\.5-flash:generateContent$/);
    assert.equal(options.headers['x-goog-api-key'], process.env.GEMINI_API_KEY);
    assert.ok(!options.body.includes(process.env.GEMINI_API_KEY));
    assert.ok(!options.body.includes('test.token.mock'));
    const sent = JSON.parse(options.body);
    assert.match(sent.systemInstruction.parts[0].text, /LGPD/);
    const notice = fs.readFileSync('index.html', 'utf8').match(/<p id="chatPrivacy">([^<]+)<\/p>/)[1];
    assert.match(notice, /neste chat/);
    assert.ok(sent.systemInstruction.parts[0].text.includes(notice));
    assert.deepEqual(sent.contents.map(turn => turn.role), ['user', 'model', 'user']);
    assert.equal(sent.contents[2].parts[0].text, message);
    assert.equal(verify.mock.callCount(), 8);
  });
  await t.test('falhas do provedor não vazam a resposta original', async () => {
    upstream.mock.mockImplementation(async () => new Response('internal-detail', { status: 429 }));
    const res = await request({ message });
    assert.equal(res.statusCode, 429);
    assert.ok(!JSON.stringify(res.data).includes('internal-detail'));
  });
});

test('formatação segura no cliente', () => {
  const window = {};
  vm.runInNewContext(fs.readFileSync('src/scripts/suporte-chat.js', 'utf8'), {
    window, document: { readyState: 'loading', addEventListener() {} }
  });
  const html = window.SuporteChat.formatMarkdown('**Lote**\n1. Abra\n2) Confira\n- A\n- B\n<img src=x>');
  assert.match(html, /<strong>Lote<\/strong>/);
  assert.match(html, /<ol[^>]*><li>Abra<\/li><li>Confira<\/li><\/ol>/);
  assert.match(html, /<ul[^>]*><li>A<\/li><li>B<\/li><\/ul>/);
  assert.ok(!html.includes('<img'));
});
