// 把 index.html 及其 CSS / JS 内联成一个独立文件 show-hand.html，双击即可离线游玩。
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

let html = read('index.html');
html = html.replace(/<link rel="stylesheet" href="([^"]+)" \/>/g, (_, href) => '<style>\n' + read(href) + '\n</style>');
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) =>
  '<script>\n' + read(src).replace(/<\/script/gi, '<\\/script') + '\n</script>'
);

fs.writeFileSync(path.join(root, 'show-hand.html'), html);
console.log('已生成 show-hand.html (' + Math.round(html.length / 1024) + ' KB)');
