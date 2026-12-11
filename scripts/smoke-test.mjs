import assert from 'node:assert/strict';

const port = process.env.PORT ?? '3124';
const origin = 'http://127.0.0.1:' + port;
const baseUrl = origin + '/api';
const pause = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitUntilReady() {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      const response = await fetch(baseUrl + '/health/ready');
      if (response.ok) {
        return;
      }
    } catch {
      // The API may still be starting.
    }
    await pause(1000);
  }
  throw new Error('Core API did not become ready within 30 seconds.');
}

async function readJson(response) {
  const body = await response.text();
  try {
    return body ? JSON.parse(body) : {};
  } catch {
    throw new Error('Expected JSON response but received: ' + body);
  }
}

await waitUntilReady();

const landingResponse = await fetch(origin + '/');
assert.equal(landingResponse.status, 200, 'The root landing page must be available.');
const landingHtml = await landingResponse.text();
assert.match(landingHtml, /دهات/);
assert.match(landingHtml, /font-family: "Vazir"/);
assert.match(landingHtml, /Vazir-Variable\.woff2/);
assert.ok(landingHtml.includes('href="/api/docs"'));

const swaggerResponse = await fetch(origin + '/api/docs/');
assert.equal(swaggerResponse.status, 200, 'Swagger UI must be available.');
const swaggerHtml = await swaggerResponse.text();
assert.match(swaggerHtml, /swagger-ui/);
assert.match(
  swaggerResponse.headers.get('content-security-policy') ?? '',
  /script-src[^;]*'unsafe-inline'/,
  'Swagger bootstrap script must be allowed by its route-specific CSP.',
);
assert.doesNotMatch(
  landingResponse.headers.get('content-security-policy') ?? '',
  /script-src[^;]*'unsafe-inline'/,
  'The public landing page must retain the default restrictive script policy.',
);

const liveness = await fetch(baseUrl + '/health/live');
assert.equal(liveness.status, 200);
assert.equal((await readJson(liveness)).service, 'dehaat-core');

const readiness = await fetch(baseUrl + '/health/ready');
assert.equal(readiness.status, 200);

const loginResponse = await fetch(baseUrl + '/panel/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email: process.env.BOOTSTRAP_ADMIN_EMAIL,
    password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
  }),
});
assert.equal(loginResponse.status, 200, 'Panel login must succeed.');
const login = await readJson(loginResponse);
assert.ok(login.accessToken, 'Login must return an access token.');

const authorization = {
  Authorization: 'Bearer ' + login.accessToken,
  'Content-Type': 'application/json',
};

const createResponse = await fetch(baseUrl + '/panel/customer', {
  method: 'POST',
  headers: authorization,
  body: JSON.stringify({
    firstName: 'Smoke',
    lastName: 'Test',
    mobile: '+491234567890',
    email: 'smoke@example.com',
  }),
});
assert.equal(createResponse.status, 201, 'Panel customer creation must succeed.');
const created = await readJson(createResponse);
assert.ok(created.id, 'Created customer must have an identifier.');

const listResponse = await fetch(baseUrl + '/panel/customer?search=Smoke', {
  headers: authorization,
});
assert.equal(listResponse.status, 200);
const list = await readJson(listResponse);
assert.ok(list.items.some((customer) => customer.id === created.id));

const updateResponse = await fetch(baseUrl + '/panel/customer/' + created.id, {
  method: 'PATCH',
  headers: authorization,
  body: JSON.stringify({ firstName: 'Smoke Updated' }),
});
assert.equal(updateResponse.status, 200);
assert.equal((await readJson(updateResponse)).firstName, 'Smoke Updated');

const archiveResponse = await fetch(baseUrl + '/panel/customer/' + created.id, {
  method: 'DELETE',
  headers: authorization,
});
assert.equal(archiveResponse.status, 200);
assert.equal((await readJson(archiveResponse)).status, 'archived');

const archivedCustomerResponse = await fetch(
  baseUrl + '/panel/customer/' + created.id,
  { headers: authorization },
);
assert.equal(archivedCustomerResponse.status, 404);

console.log('Core landing, Swagger, HTTP and MongoDB smoke tests passed.');
