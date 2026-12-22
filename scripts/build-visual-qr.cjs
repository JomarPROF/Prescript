// Gera só as matrizes dos URLs fixos. Execute na raiz do projeto com Node e qrcode-terminal.
const fs = require('node:fs');
const path = require('node:path');
const QRCode = require(require.resolve('qrcode-terminal/vendor/QRCode', {
  paths: [process.cwd(), path.join(path.dirname(process.execPath),'node_modules/npm')]
}));
global.window = {};
require('../visual-library.js');
const matrices = {};
for (const {url} of window.PrescriptLibrary) {
  if (matrices[url]) continue;
  if (!/^https:\/\/[a-z0-9.-]+\/(?:[A-Za-z0-9./_-]+)?$/.test(url)) throw new Error(url);
  const qr = new QRCode(-1,0); // correção M
  qr.addData(url);
  qr.make();
  const bytes = Buffer.alloc(Math.ceil(qr.moduleCount**2/8));
  qr.modules.flat().forEach((on,i)=>{ if (on) bytes[i>>3] |= 1<<(i%8); });
  matrices[url] = [qr.moduleCount, bytes.toString('base64')];
}
fs.writeFileSync('visual-qr.js','// Gerado por scripts/build-visual-qr.cjs\nwindow.PrescriptQR = '+JSON.stringify(matrices,null,2)+';\n');
