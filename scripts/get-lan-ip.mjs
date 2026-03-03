import os from 'node:os';

const nets = os.networkInterfaces();
const candidates = [];

for (const name of Object.keys(nets)) {
  for (const item of nets[name] || []) {
    if (item.family === 'IPv4' && !item.internal) {
      candidates.push({ name, address: item.address });
    }
  }
}

if (candidates.length === 0) {
  console.log('No LAN IPv4 address found.');
  process.exit(1);
}

for (const c of candidates) {
  console.log(`${c.name}: ${c.address}`);
}
