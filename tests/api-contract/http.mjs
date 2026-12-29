// Client HTTP minimal (sans dépendance) : accepte le certificat de développement auto-signé
// de localhost sans désactiver la vérification TLS pour tout le processus.
import http from 'node:http';
import https from 'node:https';

const agents = {
  'https:': new https.Agent({ keepAlive: true, rejectUnauthorized: false, maxSockets: 4 }),
  'http:': new http.Agent({ keepAlive: true, maxSockets: 4 })
};

/** Envoie une requête et renvoie { status, headers, body: Buffer }. */
export function httpRequest(base, method, path, { headers = {}, body = null, timeoutMs = 120_000 } = {}) {
  const url = new URL(path, base);
  const lib = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.request(url, {
      method,
      agent: agents[url.protocol],
      headers: { 'User-Agent': 'YedPro-contract-test/1.0', ...headers, ...(body ? { 'Content-Length': body.length } : {}) }
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => req.destroy(new Error(`Délai dépassé : ${method} ${url}`)));
    if (body) req.write(body);
    req.end();
  });
}

/** Corps multipart/form-data. parts : [{ name, value }] ou [{ name, filename, type, data: Buffer }]. */
export function multipart(parts) {
  const boundary = '----YedProContractBoundary7MA4YWxkTrZu0gW';
  const chunks = [];
  for (const p of parts) {
    let head = `--${boundary}\r\nContent-Disposition: form-data; name="${p.name}"`;
    if (p.filename !== undefined) head += `; filename="${p.filename}"\r\nContent-Type: ${p.type || 'application/octet-stream'}`;
    chunks.push(Buffer.from(head + '\r\n\r\n', 'utf8'), Buffer.isBuffer(p.data) ? p.data : Buffer.from(String(p.value ?? ''), 'utf8'), Buffer.from('\r\n'));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` };
}
