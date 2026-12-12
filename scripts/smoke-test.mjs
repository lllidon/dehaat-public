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


const baseUnitResponse = await fetch(baseUrl + '/panel/catalog/units', {
  method: 'POST',
  headers: authorization,
  body: JSON.stringify({
    code: 'smoke-kg', symbol: 'skg', nameFa: 'کیلوگرم تست',
    dimension: 'mass', baseUnitCode: 'smoke-kg', factorToBase: 1,
    isBase: true, decimalPlaces: 3,
  }),
});
assert.equal(baseUnitResponse.status, 201, 'Catalog base unit creation must succeed.');

const alternateUnitResponse = await fetch(baseUrl + '/panel/catalog/units', {
  method: 'POST',
  headers: authorization,
  body: JSON.stringify({
    code: 'smoke-g', symbol: 'sg', nameFa: 'گرم تست',
    dimension: 'mass', baseUnitCode: 'smoke-kg', factorToBase: 0.001,
    isBase: false, decimalPlaces: 0,
  }),
});
assert.equal(alternateUnitResponse.status, 201, 'Convertible unit creation must succeed.');

const categoryResponse = await fetch(baseUrl + '/panel/catalog/categories', {
  method: 'POST',
  headers: authorization,
  body: JSON.stringify({ name: 'Smoke catalog', code: 'SMOKE_CAT', slug: 'smoke-catalog' }),
});
assert.equal(categoryResponse.status, 201, 'Catalog category creation must succeed.');
const category = await readJson(categoryResponse);
assert.ok(category._id, 'Created category must have an identifier.');

const moistureDefinitionResponse = await fetch(baseUrl + '/panel/catalog/categories/' + category._id + '/attributes', {
  method: 'POST',
  headers: authorization,
  body: JSON.stringify({
    key: 'moisture', label: 'Moisture', type: 'range', required: false,
    isFilterable: true, isVariantAxis: false, validation: { min: 0, max: 100 },
  }),
});
assert.equal(moistureDefinitionResponse.status, 201, 'Category technical attribute creation must succeed.');

const gradeDefinitionResponse = await fetch(baseUrl + '/panel/catalog/categories/' + category._id + '/attributes', {
  method: 'POST',
  headers: authorization,
  body: JSON.stringify({
    key: 'grade', label: 'Grade', type: 'select', options: ['A', 'B'],
    required: true, isFilterable: true, isVariantAxis: true,
  }),
});
assert.equal(gradeDefinitionResponse.status, 201, 'Category variant-axis creation must succeed.');

const productResponse = await fetch(baseUrl + '/panel/catalog/products', {
  method: 'POST',
  headers: authorization,
  body: JSON.stringify({
    name: 'Smoke product', slug: 'smoke-product', sku: 'SMOKE-PROD-001',
    categoryId: category._id, baseUnitCode: 'smoke-kg', alternativeUnitCodes: ['smoke-g'],
    attributes: [{ key: 'moisture', label: 'Moisture', value: '15', valueType: 'range' }],
  }),
});
assert.equal(productResponse.status, 201, 'Master product creation with category attributes must succeed.');
const product = await readJson(productResponse);
assert.equal(product.kind, 'master');

const variantResponse = await fetch(baseUrl + '/panel/catalog/products/' + product._id + '/variants', {
  method: 'POST',
  headers: authorization,
  body: JSON.stringify({
    name: 'Smoke product grade A', slug: 'smoke-product-grade-a',
    sku: 'SMOKE-PROD-001-A', baseUnitCode: 'smoke-kg',
    alternativeUnitCodes: ['smoke-g'],
    attributes: [{ key: 'grade', label: 'Grade', value: 'A', valueType: 'select' }],
  }),
});
assert.equal(variantResponse.status, 201, 'Product variant creation must succeed.');
const variant = await readJson(variantResponse);
assert.equal(variant.kind, 'variant');
assert.equal(variant.masterProductId, product._id);
assert.ok(variant.attributes.some((attribute) => attribute.key === 'moisture'), 'Shared master attributes must be inherited by variants.');

const variantListResponse = await fetch(baseUrl + '/panel/catalog/products/' + product._id + '/variants', { headers: authorization });
assert.equal(variantListResponse.status, 200);
assert.equal((await readJson(variantListResponse)).length, 1);

const rangeFilters = encodeURIComponent(JSON.stringify({ moisture: { min: 10, max: 20 } }));
const filteredProductsResponse = await fetch(
  baseUrl + '/panel/catalog/products?categoryId=' + category._id + '&kind=variant&filters=' + rangeFilters,
  { headers: authorization },
);
assert.equal(filteredProductsResponse.status, 200, 'Category numeric range filters must execute successfully.');
const filteredProducts = await readJson(filteredProductsResponse);
assert.equal(filteredProducts.total, 1, 'Range filters must match the variant inherited technical attribute.');

const archiveProductResponse = await fetch(baseUrl + '/panel/catalog/products/' + product._id, {
  method: 'DELETE', headers: authorization,
});
assert.equal(archiveProductResponse.status, 200, 'Master product and its variants must archive successfully.');
const archiveCategoryResponse = await fetch(baseUrl + '/panel/catalog/categories/' + category._id, {
  method: 'DELETE', headers: authorization,
});
assert.equal(archiveCategoryResponse.status, 200, 'An empty category can be archived.');

console.log('Core landing, Swagger, HTTP and MongoDB smoke tests passed.');
