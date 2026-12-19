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


const customerPhone = '+989991112233';
const otpRequestResponse = await fetch(baseUrl + '/customer/auth/otp/request', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ phone: customerPhone, purpose: 'register' }),
});
assert.equal(otpRequestResponse.status, 201, 'Public customer registration OTP request must succeed.');
const otpRequest = await readJson(otpRequestResponse);
assert.equal(otpRequest.debugCode, '123456', 'Development OTP autofill must return the configured test code.');

const customerRegisterResponse = await fetch(baseUrl + '/customer/auth/register', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    firstName: 'Customer', lastName: 'Smoke', phone: customerPhone,
    email: 'customer-smoke@dehaat.test', password: 'Dehaat-Test-2026!', code: otpRequest.debugCode,
  }),
});
assert.equal(customerRegisterResponse.status, 201, 'Public customer registration must create an account.');
const registeredCustomer = await readJson(customerRegisterResponse);
assert.ok(registeredCustomer.member.id);
assert.ok(registeredCustomer.customer.id);
const registrationCookie = customerRegisterResponse.headers.get('set-cookie')?.split(';')[0];
assert.ok(registrationCookie?.startsWith('dehaat_customer_session='), 'Registration must issue an HttpOnly customer session cookie.');

const customerMeResponse = await fetch(baseUrl + '/customer/auth/me', {
  headers: { Cookie: registrationCookie },
});
assert.equal(customerMeResponse.status, 200, 'New customer session must resolve its profile.');
assert.equal((await readJson(customerMeResponse)).customer.mobile, customerPhone);

const customerPasswordLoginResponse = await fetch(baseUrl + '/customer/auth/login/password', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ phone: customerPhone, password: 'Dehaat-Test-2026!' }),
});
assert.equal(customerPasswordLoginResponse.status, 201, 'Customer password login must succeed.');
assert.ok(customerPasswordLoginResponse.headers.get('set-cookie')?.includes('dehaat_customer_session='));

const customerOtpRequestResponse = await fetch(baseUrl + '/customer/auth/otp/request', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ phone: customerPhone, purpose: 'login' }),
});
assert.equal(customerOtpRequestResponse.status, 201, 'Customer OTP login request must succeed.');
const customerOtpRequest = await readJson(customerOtpRequestResponse);
assert.equal(customerOtpRequest.debugCode, '123456');

const customerOtpLoginResponse = await fetch(baseUrl + '/customer/auth/login/otp', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ phone: customerPhone, code: '000000' }),
});
assert.equal(customerOtpLoginResponse.status, 401, 'An incorrect customer OTP must be rejected.');

const validCustomerOtpLoginResponse = await fetch(baseUrl + '/customer/auth/login/otp', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ phone: customerPhone, code: customerOtpRequest.debugCode }),
});
assert.equal(validCustomerOtpLoginResponse.status, 201, 'A verified customer OTP must create a session.');
assert.ok(validCustomerOtpLoginResponse.headers.get('set-cookie')?.includes('dehaat_customer_session='));

const customerLogoutResponse = await fetch(baseUrl + '/customer/auth/logout', {
  method: 'POST',
});
assert.equal(customerLogoutResponse.status, 201, 'Customer logout endpoint must succeed.');
assert.ok(customerLogoutResponse.headers.get('set-cookie')?.includes('dehaat_customer_session='));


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


const zoneResponse = await fetch(baseUrl + '/panel/structure/zones', {
  method: 'POST', headers: authorization,
  body: JSON.stringify({ code: 'SMOKE-MAZ', name: 'زون تست مازندران', provinceCode: '29' }),
});
assert.equal(zoneResponse.status, 201, 'Platform admin must be able to create a province zone. HTTP ' + zoneResponse.status + ': ' + await zoneResponse.clone().text());
const zone = await readJson(zoneResponse);

const branchResponse = await fetch(baseUrl + '/panel/structure/zones/' + zone._id + '/branches', {
  method: 'POST', headers: authorization,
  body: JSON.stringify({ code: 'SMOKE-SARI', name: 'شعبه تست ساری', cityCode: '332', cityName: 'قائم شهر' }),
});
assert.equal(branchResponse.status, 201, 'Platform admin must be able to provision a branch.');
const sariBranch = await readJson(branchResponse);

const zonedCustomerResponse = await fetch(baseUrl + '/panel/customer', {
  method: 'POST', headers: authorization,
  body: JSON.stringify({
    firstName: 'Zone', lastName: 'Customer', mobile: '+989121234567',
    email: 'zone-customer@example.com', provinceCode: '29', province: 'مازندران',
    cityCode: '332', city: 'قائم شهر',
  }),
});
assert.equal(zonedCustomerResponse.status, 201, 'Customer profile must be assigned to the province zone.');
const zonedCustomer = await readJson(zonedCustomerResponse);
assert.equal(String(zonedCustomer.zoneId), String(zone._id), 'Customer zone must be derived from the selected province.');

const zoneManagerCreateResponse = await fetch(baseUrl + '/panel/structure/staff', {
  method: 'POST', headers: authorization,
  body: JSON.stringify({
    email: 'smoke-zone-manager@example.com', username: 'smoke.zone.manager',
    password: 'SmokeZone#2026', firstName: 'Zone', lastName: 'Manager',
    zoneId: zone._id, roleCode: 'zone_manager',
  }),
});
assert.equal(zoneManagerCreateResponse.status, 201, 'Platform admin must appoint a zone manager.');

const zoneManagerLoginResponse = await fetch(baseUrl + '/panel/auth/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'smoke-zone-manager@example.com', password: 'SmokeZone#2026' }),
});
assert.equal(zoneManagerLoginResponse.status, 200, 'Zone manager must be able to sign in.');
const zoneManagerLogin = await readJson(zoneManagerLoginResponse);
const zoneManagerAuthorization = { ...authorization, Authorization: 'Bearer ' + zoneManagerLogin.accessToken };

const babolBranchResponse = await fetch(baseUrl + '/panel/structure/zones/' + zone._id + '/branches', {
  method: 'POST', headers: zoneManagerAuthorization,
  body: JSON.stringify({ code: 'SMOKE-BABOL', name: 'شعبه تست بابل', cityCode: '342', cityName: 'بابل' }),
});
assert.equal(babolBranchResponse.status, 201, 'Zone manager must be able to create branches within the zone.');
const babolBranch = await readJson(babolBranchResponse);

const branchManagerCreateResponse = await fetch(baseUrl + '/panel/structure/staff', {
  method: 'POST', headers: zoneManagerAuthorization,
  body: JSON.stringify({
    email: 'smoke-sari-manager@example.com', username: 'smoke.sari.manager',
    password: 'SmokeSari#2026', firstName: 'Sari', lastName: 'Manager',
    zoneId: zone._id, branchId: sariBranch._id, roleCode: 'branch_manager',
  }),
});
assert.equal(branchManagerCreateResponse.status, 201, 'Zone manager must appoint a branch manager.');

const babolManagerCreateResponse = await fetch(baseUrl + '/panel/structure/staff', {
  method: 'POST', headers: zoneManagerAuthorization,
  body: JSON.stringify({
    email: 'smoke-babol-manager@example.com', username: 'smoke.babol.manager',
    password: 'SmokeBabol#2026', firstName: 'Babol', lastName: 'Manager',
    zoneId: zone._id, branchId: babolBranch._id, roleCode: 'branch_manager',
  }),
});
assert.equal(babolManagerCreateResponse.status, 201, 'Zone manager must appoint managers for other branches.');

const zoneBranchesResponse = await fetch(baseUrl + '/panel/structure/zones/' + zone._id + '/branches', {
  headers: zoneManagerAuthorization,
});
assert.equal(zoneBranchesResponse.status, 200);
assert.equal((await readJson(zoneBranchesResponse)).length, 2, 'Zone manager must see all branches in the zone.');

const sariManagerLoginResponse = await fetch(baseUrl + '/panel/auth/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'smoke-sari-manager@example.com', password: 'SmokeSari#2026' }),
});
assert.equal(sariManagerLoginResponse.status, 200);
const sariManagerLogin = await readJson(sariManagerLoginResponse);
const sariManagerAuthorization = { ...authorization, Authorization: 'Bearer ' + sariManagerLogin.accessToken };

const sariBranchesResponse = await fetch(baseUrl + '/panel/structure/zones/' + zone._id + '/branches', {
  headers: sariManagerAuthorization,
});
assert.equal(sariBranchesResponse.status, 200);
const sariVisibleBranches = await readJson(sariBranchesResponse);
assert.equal(sariVisibleBranches.length, 1, 'Branch manager must only see their own branch.');
assert.equal(String(sariVisibleBranches[0]._id), String(sariBranch._id));

const sharedCustomersResponse = await fetch(baseUrl + '/panel/customer', { headers: sariManagerAuthorization });
assert.equal(sharedCustomersResponse.status, 200);
const sharedCustomers = await readJson(sharedCustomersResponse);
assert.ok(sharedCustomers.items.some((item) => item.id === zonedCustomer.id), 'Sari branch must see all customers in its zone.');

const salesStaffCreateResponse = await fetch(baseUrl + '/panel/structure/staff', {
  method: 'POST', headers: sariManagerAuthorization,
  body: JSON.stringify({
    email: 'smoke-sari-sales@example.com', username: 'smoke.sari.sales',
    password: 'SmokeSales#2026', firstName: 'Sari', lastName: 'Sales',
    zoneId: zone._id, branchId: sariBranch._id, roleCode: 'sales',
  }),
});
assert.equal(salesStaffCreateResponse.status, 201, 'Branch manager must be able to create sales staff in their own branch. HTTP ' + salesStaffCreateResponse.status + ': ' + await salesStaffCreateResponse.clone().text());



const salesLoginResponse = await fetch(baseUrl + '/panel/auth/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'smoke-sari-sales@example.com', password: 'SmokeSales#2026' }),
});
assert.equal(salesLoginResponse.status, 200);
const salesLogin = await readJson(salesLoginResponse);
const salesAuthorization = { ...authorization, Authorization: 'Bearer ' + salesLogin.accessToken };

const financeStaffCreateResponse = await fetch(baseUrl + '/panel/structure/staff', {
  method: 'POST', headers: sariManagerAuthorization,
  body: JSON.stringify({
    email: 'smoke-sari-finance@example.com', username: 'smoke.sari.finance',
    password: 'SmokeFinance#2026', firstName: 'Sari', lastName: 'Finance',
    zoneId: zone._id, branchId: sariBranch._id, roleCode: 'finance',
  }),
});
assert.equal(financeStaffCreateResponse.status, 201, 'Branch manager must be able to create finance staff in their own branch.');

const babolManagerLoginResponse = await fetch(baseUrl + '/panel/auth/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'smoke-babol-manager@example.com', password: 'SmokeBabol#2026' }),
});
assert.equal(babolManagerLoginResponse.status, 200);
const babolManagerLogin = await readJson(babolManagerLoginResponse);
const babolManagerAuthorization = { ...authorization, Authorization: 'Bearer ' + babolManagerLogin.accessToken };
const babolSharedCustomersResponse = await fetch(baseUrl + '/panel/customer', { headers: babolManagerAuthorization });
assert.equal(babolSharedCustomersResponse.status, 200);
const babolSharedCustomers = await readJson(babolSharedCustomersResponse);
assert.ok(babolSharedCustomers.items.some((item) => item.id === zonedCustomer.id), 'Babol branch must see the same zone customers as Sari.');


const financeLoginResponse = await fetch(baseUrl + '/panel/auth/login', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'smoke-sari-finance@example.com', password: 'SmokeFinance#2026' }),
});
assert.equal(financeLoginResponse.status, 200);
const financeLogin = await readJson(financeLoginResponse);
const financeAuthorization = { ...authorization, Authorization: 'Bearer ' + financeLogin.accessToken };

const scopedOrdersResponse = await fetch(baseUrl + '/panel/orders', { headers: sariManagerAuthorization });
assert.equal(scopedOrdersResponse.status, 200, 'Branch manager must have access to the branch-scoped order board.');


const orderResponse = await fetch(baseUrl + '/integration/orders', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-core-integration-key': 'ci-core-integration-key-for-smoke-tests-2026' },
  body: JSON.stringify({
    channel: 'b2c', sourceSystem: 'dehaat-b2c', idempotencyKey: 'ci:smoke:payment:order',
    buyerType: 'customer', buyerId: zonedCustomer.id, branchId: sariBranch._id,
    buyerSnapshot: { name: 'Zone Customer', mobile: '+989121234567' },
    paymentMethod: 'bank_transfer', paymentTerms: 'prepaid', currencyCode: 'KARSA',
    items: [{ productName: 'Smoke Product', quantityMilli: 1000, unitCode: 'EA', unitName: 'عدد', baseUnitCode: 'EA', sellerUnitPriceMinor: 100, customerUnitPriceMinor: 100 }],
  }),
});
assert.equal(orderResponse.status, 201, 'Trusted integration must create an order.');
const paymentOrder = await readJson(orderResponse);
const paymentOrderCode = paymentOrder.order.orderCode;

const branchOrderResponse = await fetch(baseUrl + '/panel/orders', { headers: sariManagerAuthorization });
assert.equal(branchOrderResponse.status, 200);
assert.ok((await readJson(branchOrderResponse)).items.some(item => item.order.orderCode === paymentOrderCode));

const deniedPaymentResponse = await fetch(baseUrl + '/panel/orders/' + paymentOrderCode + '/payments', {
  method: 'POST', headers: sariManagerAuthorization,
  body: JSON.stringify({ paymentMethod: 'bank_transfer', amountMinor: 40, currencyCode: 'KARSA', transactionReference: 'CI-UNAUTHORIZED-01', idempotencyKey: paymentOrderCode + ':payment:denied' }),
});
assert.equal(deniedPaymentResponse.status, 403, 'A branch manager without finance permission cannot register payment evidence.');

const firstPaymentResponse = await fetch(baseUrl + '/panel/orders/' + paymentOrderCode + '/payments', {
  method: 'POST', headers: salesAuthorization,
  body: JSON.stringify({ paymentMethod: 'bank_transfer', amountMinor: 40, currencyCode: 'KARSA', transactionReference: 'CI-BANK-001', idempotencyKey: paymentOrderCode + ':payment:first' }),
});
assert.equal(firstPaymentResponse.status, 201);
const firstPayment = await readJson(firstPaymentResponse);
const firstReviewResponse = await fetch(baseUrl + '/panel/orders/' + paymentOrderCode + '/payments/' + firstPayment.payment._id + '/review', {
  method: 'POST', headers: salesAuthorization,
  body: JSON.stringify({ decision: 'approved', reviewNote: 'The submitter must not approve their own receipt.' }),
});
assert.equal(firstReviewResponse.status, 403, 'Sales staff cannot review payment transactions; finance approval is a separate permission.');
const financeFirstReviewResponse = await fetch(baseUrl + '/panel/orders/' + paymentOrderCode + '/payments/' + firstPayment.payment._id + '/review', {
  method: 'POST', headers: financeAuthorization,
  body: JSON.stringify({ decision: 'approved', reviewNote: 'CI finance reviewer verified the receipt and amount.' }),
});
assert.equal(financeFirstReviewResponse.status, 201);
assert.equal((await readJson(financeFirstReviewResponse)).paymentStatus, 'partially_paid');

const secondPaymentResponse = await fetch(baseUrl + '/panel/orders/' + paymentOrderCode + '/payments', {
  method: 'POST', headers: salesAuthorization,
  body: JSON.stringify({ paymentMethod: 'bank_transfer', amountMinor: 60, currencyCode: 'KARSA', transactionReference: 'CI-BANK-002', idempotencyKey: paymentOrderCode + ':payment:second' }),
});
assert.equal(secondPaymentResponse.status, 201);
const secondPayment = await readJson(secondPaymentResponse);
const secondReviewResponse = await fetch(baseUrl + '/panel/orders/' + paymentOrderCode + '/payments/' + secondPayment.payment._id + '/review', {
  method: 'POST', headers: financeAuthorization,
  body: JSON.stringify({ decision: 'approved', reviewNote: 'Remaining CI receipt verified.' }),
});
assert.equal(secondReviewResponse.status, 201);
const secondReview = await readJson(secondReviewResponse);
assert.equal(secondReview.paymentStatus, 'paid');
assert.equal(secondReview.outstandingMinor, 0);

const paymentSummaryResponse = await fetch(baseUrl + '/panel/orders/' + paymentOrderCode + '/payments', { headers: financeAuthorization });
assert.equal(paymentSummaryResponse.status, 200);
const paymentSummary = await readJson(paymentSummaryResponse);
assert.equal(paymentSummary.totals.approvedAmountMinor, 100);
assert.equal(paymentSummary.totals.outstandingMinor, 0);
const paymentMetaResponse = await fetch(baseUrl + '/panel/orders/' + paymentOrderCode + '/meta', { headers: financeAuthorization });
assert.equal((await readJson(paymentMetaResponse)).paymentStatus, 'paid');


 // Verify the actual checkout ledger and both wallet snapshots, not only order statuses.
 const financeHeaders={'Content-Type':'application/json','x-core-integration-key':process.env.CORE_INTEGRATION_API_KEY || 'ci-core-integration-key-for-smoke-tests-2026'};
 const testCustomerId=registeredCustomer.customer.id;
 const producerOrgId='507f1f77bcf86cd799439099';
 const testCookie=validCustomerOtpLoginResponse.headers.get('set-cookie')?.split(';')[0];
 const customerHeaders={Cookie:testCookie,'Content-Type':'application/json'};
 async function financeRequest(path,method='GET',body,headers=financeHeaders,expected=method==='GET'?200:201){
   const response=await fetch(baseUrl+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
   const data=await readJson(response);
   assert.equal(response.status,expected,path+': '+JSON.stringify(data));
   return data;
 }
 await financeRequest('/customer/wallet','GET',undefined,customerHeaders);
 const customerWallet=await financeRequest('/integration/wallets/owner/customer/'+testCustomerId+'/IRR');
 const sellerWallet=await financeRequest('/integration/wallets','POST',{ownerType:'organization',ownerId:producerOrgId,currencyCode:'IRR'});
 await financeRequest('/integration/wallets/'+customerWallet._id+'/deposits','POST',{amountMinor:5000,idempotencyKey:'ci:smoke:marketplace-fund',referenceType:'test',referenceId:'ci:smoke:marketplace-fund'});
 const startingBalance=(await financeRequest('/integration/wallets/'+customerWallet._id)).availableMinor;
 const sellerStart=sellerWallet.availableMinor;
 const sale=await financeRequest('/integration/orders','POST',{
   channel:'b2c',sourceSystem:'dehaat-b2c',idempotencyKey:'ci:smoke:marketplace-sale',
   buyerType:'customer',buyerId:testCustomerId,buyerSnapshot:{name:'Customer Smoke'},
   sellerOrganizationId:producerOrgId,sellerSnapshot:{id:producerOrgId,type:'producer',name:'CI producer'},
   paymentMethod:'wallet',paymentTerms:'prepaid',currencyCode:'IRR',fulfillmentMode:'pickup',shippingMethod:'customer_pickup',
   items:[{productName:'CI sale',quantityMilli:1000,unitCode:'EA',baseUnitCode:'EA',sellerOrganizationId:producerOrgId,sellerUnitPriceMinor:1500,customerUnitPriceMinor:1500}],
 });
 const saleCode=sale.order.orderCode;
 const paymentPath='/customer/orders/'+saleCode+'/pay-wallet';
 await financeRequest(paymentPath,'POST',{},customerHeaders);
 await financeRequest(paymentPath,'POST',{},customerHeaders); // same order, no second debit
 let paidWallet=await financeRequest('/integration/wallets/'+customerWallet._id);
 assert.equal(paidWallet.availableMinor,startingBalance-1500,'Customer available balance must decrease exactly once.');
 assert.equal(paidWallet.reservedMinor,customerWallet.reservedMinor,'Checkout must not leave funds reserved.');
 assert.equal((await financeRequest('/integration/wallets/'+sellerWallet._id)).availableMinor,sellerStart,'Producer cannot be credited before delivery.');
 for(const toStatus of ['accepted','preparing','ready_for_dispatch']){
   await financeRequest('/integration/orders/seller/'+producerOrgId+'/'+saleCode+'/status','POST',{toStatus,idempotencyKey:saleCode+':ci:'+toStatus});
 }
 for(const [scope,toStatus] of [['order','in_fulfillment'],['fulfillment','fulfilled'],['order','delivered']]){
   const body={scope,toStatus,eventType:'seller_pickup_confirmed',sourceSystem:'dehaat-service',idempotencyKey:saleCode+':ci:'+toStatus};
   await financeRequest('/integration/orders/'+saleCode+'/meta/events','POST',body);
   if(toStatus==='delivered')await financeRequest('/integration/orders/'+saleCode+'/meta/events','POST',body);
 }
 assert.equal((await financeRequest('/integration/wallets/'+sellerWallet._id)).availableMinor,sellerStart+1500,'Producer is credited exactly once at final delivery.');
 assert.equal((await financeRequest('/integration/wallets/'+customerWallet._id)).availableMinor,startingBalance-1500);
 const saleFinance=await financeRequest('/panel/orders/'+saleCode+'/financial','GET',undefined,authorization);
 const debitDocs=saleFinance.documents.filter(d=>d.documentType==='marketplace_payment');
 const creditDocs=saleFinance.documents.filter(d=>d.documentType==='producer_sale_settlement');
 assert.equal(debitDocs.length,1);assert.equal(creditDocs.length,1);
 assert.equal(debitDocs[0].lines.find(l=>l.accountKey==='system:marketplace-order:'+saleCode).creditMinor,1500);
 assert.equal(creditDocs[0].lines.find(l=>l.accountKey==='system:marketplace-order:'+saleCode).debitMinor,1500);
 for(const id of [customerWallet._id,sellerWallet._id]){
   const reconciliation=await financeRequest('/panel/wallets/'+id+'/reconciliation','GET',undefined,authorization);
   assert.equal(reconciliation.balanced,true,'Ledger and wallet snapshot must reconcile.');
 }

console.log('Core landing, Swagger, HTTP and MongoDB smoke tests passed.');
