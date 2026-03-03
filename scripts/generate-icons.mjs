import fs from 'node:fs';
import path from 'node:path';

const png1x1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=';
const buffer = Buffer.from(png1x1, 'base64');

for (const name of ['pwa-192.png', 'pwa-512.png']) {
  fs.writeFileSync(path.join(process.cwd(), 'public', name), buffer);
}
