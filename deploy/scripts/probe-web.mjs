import { lookup } from 'node:dns/promises';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { checkServerIdentity } from 'node:tls';

const publicHost = process.argv[2];
const request = publicHost ? httpsRequest : httpRequest;
const webAddress = (await lookup('web', { family: 4 })).address;
const tlsOptions = publicHost
  ? {
      servername: isIP(publicHost) ? '' : publicHost,
      checkServerIdentity: (_hostname, certificate) => checkServerIdentity(publicHost, certificate),
      headers: { Host: publicHost },
    }
  : {};

const expectStatus = (method, path, status) =>
  new Promise((resolve, reject) => {
    const req = request(
      {
        hostname: webAddress,
        ...tlsOptions,
        method,
        path,
        timeout: 5000,
      },
      (response) => {
        response.resume();
        if (response.statusCode === status) resolve();
        else
          reject(new Error(`${method} ${path}: HTTP ${response.statusCode}, ожидался ${status}`));
      },
    );
    req.on('timeout', () => req.destroy(new Error(`${method} ${path}: превышено время ожидания`)));
    req.on('error', reject);
    req.end();
  });

await expectStatus('GET', '/', 200);
await expectStatus('POST', '/api/auth/logout', 204);
console.log(publicHost ? `HTTPS и API отвечают на ${publicHost}` : 'Веб-интерфейс и API отвечают');
