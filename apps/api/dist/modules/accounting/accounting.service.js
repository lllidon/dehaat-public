"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccountingService = void 0;
const fiscal_year_service_1 = require("./fiscal-year.service");
const common_1 = require("@nestjs/common");
const mongoose_1 = require("mongoose");
const core_integration_service_1 = require("../core-integration/core-integration.service");
let AccountingService = class AccountingService {
    core;
    fiscal;
    constructor(core, fiscal) {
        this.core = core;
        this.fiscal = fiscal;
    }
    assertLocalPosting(request) { return this.fiscal.assertOpen(request); }
    walletStatement(request, page = 1, limit = 50) {
        return this.core.getBusinessWalletStatement(String(request.tenant.businessId), page, limit);
    }
    async postInvoiceIssue(request, invoice, cogsMinor) {
        const db = request.tenantConnection.db;
        if (!db)
            throw new Error('Tenant database is not connected.');
        const journals = db.collection('journal_entries');
        await journals.createIndex({ sourceType: 1, sourceId: 1, sourceEvent: 1 }, { unique: true });
        const sourceId = String(invoice._id);
        const existing = await journals.findOne({ sourceType: 'sales_invoice', sourceId, sourceEvent: 'issue' });
        if (existing)
            return existing;
        const subtotal = this.money(invoice.subtotalMinor);
        const discount = this.money(invoice.discountMinor);
        const tax = this.money(invoice.taxMinor);
        const total = this.money(invoice.totalMinor);
        const revenue = subtotal;
        if (revenue - discount + tax !== total) {
            throw new common_1.BadRequestException('جمع فاکتور با اقلام و تخفیف و مالیات مطابقت ندارد.');
        }
        const customerId = String(invoice.customerId);
        const lines = [
            { accountCode: '1200', accountName: 'حساب‌های دریافتنی', debitMinor: total, creditMinor: 0, customerId },
            { accountCode: '4100', accountName: 'فروش کالا', debitMinor: 0, creditMinor: revenue, customerId },
        ];
        if (discount > 0)
            lines.push({ accountCode: '5200', accountName: 'تخفیفات فروش', debitMinor: discount, creditMinor: 0, customerId });
        if (tax > 0)
            lines.push({ accountCode: '2100', accountName: 'مالیات پرداختنی', debitMinor: 0, creditMinor: tax, customerId });
        if (cogsMinor > 0) {
            lines.push({ accountCode: '5100', accountName: 'بهای تمام‌شده کالای فروش‌رفته', debitMinor: cogsMinor, creditMinor: 0 });
            lines.push({ accountCode: '1300', accountName: 'موجودی کالا', debitMinor: 0, creditMinor: cogsMinor });
        }
        return this.insertBalancedJournal(request, {
            sourceType: 'sales_invoice',
            localFiscalControl: invoice.marketplaceSource?.provider !== 'dehaat',
            sourceId,
            sourceEvent: 'issue',
            description: 'صدور فاکتور ' + invoice.number,
            customerId,
            currencyCode: invoice.currencyCode,
            lines,
        });
    }
    async ensureMarketplaceAccounts(request) {
        const db = request.tenantConnection.db;
        if (!db)
            throw new Error('Tenant database is not connected.');
        const accounts = db.collection('chart_of_accounts');
        await Promise.all([
            accounts.updateOne({ code: '1110' }, { $setOnInsert: { code: '1110', name: 'کیف پول ریالی دهات', type: 'asset', isSystem: true, isActive: true, createdAt: new Date() } }, { upsert: true }),
            accounts.updateOne({ code: '5300' }, { $setOnInsert: { code: '5300', name: 'هزینه پورسانت بازارگاه دهات', type: 'expense', isSystem: true, isActive: true, createdAt: new Date() } }, { upsert: true }),
        ]);
    }
    async postMarketplaceSettlement(request, invoice, settlement) {
        await this.ensureMarketplaceAccounts(request);
        const gross = this.money(settlement?.grossAmountMinor);
        const commission = this.money(settlement?.commissionAmountMinor);
        const payout = this.money(settlement?.payoutAmountMinor);
        if (String(invoice.currencyCode).toUpperCase() !== 'IRR' ||
            gross <= 0 || gross !== Number(invoice.totalMinor) ||
            commission + payout !== gross ||
            !Number.isFinite(Number(settlement?.exchangeRateTomanPerKarsha)) ||
            Number(settlement.exchangeRateTomanPerKarsha) <= 0) {
            throw new common_1.BadRequestException('اطلاعات تسویه ریالی سفارش دهات با فاکتور یا نرخ تبدیل مطابقت ندارد.');
        }
        const sourceId = String(settlement.orderId) + ':' + String(settlement.businessId);
        const lines = [];
        if (payout > 0)
            lines.push({
                accountCode: '1110', accountName: 'کیف پول ریالی دهات',
                debitMinor: payout, creditMinor: 0,
            });
        if (commission > 0)
            lines.push({
                accountCode: '5300', accountName: 'هزینه پورسانت بازارگاه دهات',
                debitMinor: commission, creditMinor: 0,
            });
        lines.push({
            accountCode: '1200', accountName: 'حساب‌های دریافتنی',
            debitMinor: 0, creditMinor: gross, customerId: String(invoice.customerId),
        });
        return this.insertBalancedJournal(request, {
            sourceType: 'marketplace_settlement',
            sourceId,
            sourceEvent: 'delivery_payout',
            description: 'تسویه سفارش دهات ' + String(settlement.orderNumber ?? settlement.orderId),
            customerId: String(invoice.customerId),
            currencyCode: 'IRR',
            lines,
        });
    }
    async financialSummary(request) {
        await this.ensureMarketplaceAccounts(request);
        const db = request.tenantConnection.db;
        if (!db)
            throw new Error('Tenant database is not connected.');
        const journals = db.collection('journal_entries');
        const invoices = db.collection('invoices');
        const [walletRows, receivableRows, pendingRows, settledRows] = await Promise.all([
            journals.aggregate([
                { $unwind: '$lines' },
                { $match: { 'lines.accountCode': '1110', currencyCode: 'IRR' } },
                { $group: { _id: null, debit: { $sum: '$lines.debitMinor' }, credit: { $sum: '$lines.creditMinor' } } },
            ]).toArray(),
            journals.aggregate([
                { $unwind: '$lines' },
                { $match: { 'lines.accountCode': '1200', currencyCode: 'IRR' } },
                { $group: { _id: null, debit: { $sum: '$lines.debitMinor' }, credit: { $sum: '$lines.creditMinor' } } },
            ]).toArray(),
            invoices.aggregate([
                { $match: {
                        'marketplaceSource.provider': 'dehaat',
                        'marketplaceSource.settlementStatus': 'pending',
                        'marketplaceSource.fulfillmentStatus': { $in: ['accepted', 'preparing', 'ready', 'handed_over'] },
                    } },
                { $group: {
                        _id: null,
                        grossAmountMinor: { $sum: '$marketplaceSource.grossAmountMinor' },
                        commissionAmountMinor: { $sum: '$marketplaceSource.commissionAmountMinor' },
                        amountMinor: { $sum: '$marketplaceSource.payoutAmountMinor' },
                        count: { $sum: 1 },
                    } },
            ]).toArray(),
            invoices.aggregate([
                { $match: { 'marketplaceSource.provider': 'dehaat', 'marketplaceSource.settlementStatus': 'settled' } },
                { $group: {
                        _id: null,
                        grossAmountMinor: { $sum: '$marketplaceSource.grossAmountMinor' },
                        commissionAmountMinor: { $sum: '$marketplaceSource.commissionAmountMinor' },
                        amountMinor: { $sum: '$marketplaceSource.payoutAmountMinor' },
                        count: { $sum: 1 },
                    } },
            ]).toArray(),
        ]);
        const wallet = walletRows[0] ?? {};
        const receivable = receivableRows[0] ?? {};
        return {
            currencyCode: 'IRR',
            walletBalanceMinor: Number(wallet.debit ?? 0) - Number(wallet.credit ?? 0),
            accountBalanceMinor: Number(receivable.debit ?? 0) - Number(receivable.credit ?? 0),
            pendingSettlementGrossMinor: Number(pendingRows[0]?.grossAmountMinor ?? 0),
            pendingCommissionMinor: Number(pendingRows[0]?.commissionAmountMinor ?? 0),
            pendingSettlementMinor: Number(pendingRows[0]?.amountMinor ?? 0),
            pendingSettlementCount: Number(pendingRows[0]?.count ?? 0),
            settledMarketplaceGrossMinor: Number(settledRows[0]?.grossAmountMinor ?? 0),
            settledCommissionMinor: Number(settledRows[0]?.commissionAmountMinor ?? 0),
            settledMarketplaceTotalMinor: Number(settledRows[0]?.amountMinor ?? 0),
            settledMarketplaceCount: Number(settledRows[0]?.count ?? 0),
            updatedAt: new Date(),
        };
    }
    async postPayment(request, invoice, payment) {
        const db = request.tenantConnection.db;
        if (!db)
            throw new Error('Tenant database is not connected.');
        const journals = db.collection('journal_entries');
        await journals.createIndex({ sourceType: 1, sourceId: 1, sourceEvent: 1 }, { unique: true });
        const sourceId = String(invoice._id) + ':' + String(payment.idempotencyKey);
        const existing = await journals.findOne({ sourceType: 'invoice_payment', sourceId, sourceEvent: 'received' });
        if (existing)
            return existing;
        const amount = this.money(payment.amountMinor);
        if (amount <= 0)
            throw new common_1.BadRequestException('مبلغ پرداخت باید بیشتر از صفر باشد.');
        return this.insertBalancedJournal(request, {
            sourceType: 'invoice_payment',
            localFiscalControl: invoice.marketplaceSource?.provider !== 'dehaat',
            sourceId,
            sourceEvent: 'received',
            description: 'دریافت وجه فاکتور ' + invoice.number,
            customerId: String(invoice.customerId),
            currencyCode: invoice.currencyCode,
            lines: [
                { accountCode: payment.bankCode || '1100', accountName: payment.bankName || 'صندوق و بانک', debitMinor: amount, creditMinor: 0, customerId: String(invoice.customerId) },
                { accountCode: '1200', accountName: 'حساب‌های دریافتنی', debitMinor: 0, creditMinor: amount, customerId: String(invoice.customerId) },
            ],
        });
    }
    async accounts(request) {
        await this.ensureMarketplaceAccounts(request);
        const db = request.tenantConnection.db;
        if (!db)
            throw new Error('Tenant database is not connected.');
        return db.collection('chart_of_accounts').find({ isActive: true }).sort({ code: 1 }).toArray();
    }
    async journals(request, page = 1, limit = 50) {
        const db = request.tenantConnection.db;
        if (!db)
            throw new Error('Tenant database is not connected.');
        const safePage = Math.max(1, page);
        const safeLimit = Math.min(100, Math.max(1, limit));
        const collection = db.collection('journal_entries');
        const [items, total] = await Promise.all([
            collection.find({}).sort({ createdAt: -1, _id: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).toArray(),
            collection.countDocuments({}),
        ]);
        return { items, total, page: safePage, limit: safeLimit };
    }
    async trialBalance(request) {
        const db = request.tenantConnection.db;
        if (!db)
            throw new Error('Tenant database is not connected.');
        const rows = await db.collection('journal_entries').aggregate([
            { $unwind: '$lines' },
            { $group: {
                    _id: '$lines.accountCode',
                    name: { $first: '$lines.accountName' },
                    debitMinor: { $sum: '$lines.debitMinor' },
                    creditMinor: { $sum: '$lines.creditMinor' },
                } },
            { $sort: { _id: 1 } },
        ]).toArray();
        const totalDebit = rows.reduce((sum, row) => sum + Number(row.debitMinor), 0);
        const totalCredit = rows.reduce((sum, row) => sum + Number(row.creditMinor), 0);
        return { items: rows, totalDebitMinor: totalDebit, totalCreditMinor: totalCredit, isBalanced: totalDebit === totalCredit };
    }
    async customerBalances(request) {
        const db = request.tenantConnection.db;
        if (!db)
            throw new Error('Tenant database is not connected.');
        return db.collection('journal_entries').aggregate([
            { $unwind: '$lines' },
            { $match: { 'lines.accountCode': '1200', 'lines.customerId': { $exists: true } } },
            { $group: {
                    _id: '$lines.customerId',
                    debitMinor: { $sum: '$lines.debitMinor' },
                    creditMinor: { $sum: '$lines.creditMinor' },
                } },
            { $project: {
                    customerId: '$_id',
                    debitMinor: 1,
                    creditMinor: 1,
                    balanceMinor: { $subtract: ['$debitMinor', '$creditMinor'] },
                    _id: 0,
                } },
            { $sort: { balanceMinor: -1 } },
        ]).toArray();
    }
    assertIdempotentJournal(existing, input, debit, credit) {
        const normalize = (lines) => (lines ?? []).map(line => ({
            accountCode: String(line.accountCode),
            debitMinor: this.money(line.debitMinor),
            creditMinor: this.money(line.creditMinor),
            customerId: line.customerId ? String(line.customerId) : null,
            supplierId: line.supplierId ? String(line.supplierId) : null,
        })).sort((a, b) => a.accountCode.localeCompare(b.accountCode) ||
            a.debitMinor - b.debitMinor || a.creditMinor - b.creditMinor ||
            String(a.customerId ?? '').localeCompare(String(b.customerId ?? '')));
        if (String(existing.currencyCode) !== String(input.currencyCode) ||
            this.money(existing.totalDebitMinor) !== debit || this.money(existing.totalCreditMinor) !== credit ||
            JSON.stringify(normalize(existing.lines)) !== JSON.stringify(normalize(input.lines))) {
            throw new common_1.ConflictException('کلید تکراری سند حسابداری با مبلغ یا اقلام متفاوت استفاده شده است.');
        }
    }
    async postCoreMarketplaceSale(request, detail, cogsMinor) {
        const order = detail.order, meta = detail.meta;
        const code = String(order?.orderCode || '');
        if (!/^[A-Za-z0-9-]{1,80}$/.test(code) || order.currencyCode !== 'IRR' ||
            !['delivered', 'closed'].includes(meta?.orderStatus) || meta?.fulfillmentStatus !== 'fulfilled' || meta?.paymentStatus !== 'paid')
            throw new common_1.BadRequestException('سفارش برای ثبت مالی تأیید نشده است.');
        const gross = this.money(order.sellerSubtotalMinor);
        const lineGross = (detail.items || []).reduce((sum, l) => sum + Number(l.lineSellerSubtotalMinor || 0), 0);
        if (!Number.isSafeInteger(lineGross) || lineGross !== gross)
            throw new common_1.ConflictException('جمع اقلام فروش با سهم کسب‌وکار مطابقت ندارد.');
        if (gross <= 0 || !Number.isSafeInteger(cogsMinor) || cogsMinor < 0)
            throw new common_1.BadRequestException('مبلغ فروش معتبر نیست.');
        const db = request.tenantConnection.db;
        // Older marketplace invoices have their own posting flow.
        if (await db.collection('invoices').findOne({ $or: [
                { 'marketplaceSource.orderNumber': code }, { 'marketplaceSource.orderId': String(order._id) }
            ] }))
            return;
        const lines = [
            { accountCode: '1200', accountName: 'حساب‌های دریافتنی', debitMinor: gross, creditMinor: 0 },
            { accountCode: '4100', accountName: 'فروش کالا', debitMinor: 0, creditMinor: gross },
        ];
        if (cogsMinor > 0)
            lines.push({ accountCode: '5100', accountName: 'بهای تمام‌شده کالای فروش‌رفته', debitMinor: cogsMinor, creditMinor: 0 }, { accountCode: '1300', accountName: 'موجودی کالا', debitMinor: 0, creditMinor: cogsMinor });
        const date = new Date(meta.updatedAt || order.placedAt);
        await this.insertBalancedJournal(request, { sourceType: 'core_marketplace_sale', sourceId: code, sourceEvent: 'issue',
            description: 'فروش دهات ' + code, currencyCode: 'IRR', effectiveAt: Number.isFinite(+date) ? date : new Date(), lines });
        if (meta.producerSettlementStatus !== 'posted')
            return;
        const commission = this.money(order.commissionSnapshot?.commissionMinor ?? 0);
        if (commission > gross || order.commissionSnapshot && Number(order.commissionSnapshot.grossMinor) !== gross)
            throw new common_1.BadRequestException('پورسانت سفارش با مبلغ فروش مطابقت ندارد.');
        const payout = gross - commission;
        await this.ensureMarketplaceAccounts(request);
        const settlement = [];
        if (payout)
            settlement.push({ accountCode: '1110', accountName: 'کیف پول ریالی دهات', debitMinor: payout, creditMinor: 0 });
        if (commission)
            settlement.push({ accountCode: '5300', accountName: 'هزینه پورسانت بازارگاه دهات', debitMinor: commission, creditMinor: 0 });
        settlement.push({ accountCode: '1200', accountName: 'حساب‌های دریافتنی', debitMinor: 0, creditMinor: gross });
        await this.insertBalancedJournal(request, { sourceType: 'core_marketplace_settlement', sourceId: code, sourceEvent: 'posted',
            description: 'تسویه دهات ' + code, currencyCode: 'IRR', effectiveAt: new Date(), lines: settlement });
    }
    async insertBalancedJournal(request, input) {
        const db = request.tenantConnection.db;
        if (!db)
            throw new Error('Tenant database is not connected.');
        const debit = input.lines.reduce((sum, line) => sum + this.money(line.debitMinor), 0);
        const credit = input.lines.reduce((sum, line) => sum + this.money(line.creditMinor), 0);
        if (debit !== credit)
            throw new common_1.BadRequestException('سند حسابداری تراز نیست.');
        const collection = db.collection('journal_entries');
        await collection.createIndex({ sourceType: 1, sourceId: 1, sourceEvent: 1 }, { unique: true });
        const existing = await collection.findOne({
            sourceType: input.sourceType,
            sourceId: input.sourceId,
            sourceEvent: input.sourceEvent,
        });
        if (existing) {
            this.assertIdempotentJournal(existing, input, debit, credit);
            return existing;
        }
        const now = new Date();
        const save = async () => {
            const entry = {
                _id: new mongoose_1.Types.ObjectId(),
                journalNumber: 'JRN-' + new mongoose_1.Types.ObjectId().toString().slice(-10).toUpperCase(),
                sourceType: input.sourceType,
                sourceId: input.sourceId,
                sourceEvent: input.sourceEvent,
                description: input.description,
                customerId: input.customerId,
                currencyCode: input.currencyCode,
                lines: input.lines,
                totalDebitMinor: debit,
                totalCreditMinor: credit,
                effectiveAt: input.effectiveAt ?? now,
                createdBy: request.actor.id,
                createdAt: now,
                updatedAt: now,
            };
            try {
                await collection.insertOne(entry);
                return entry;
            }
            catch (error) {
                if (this.isDuplicateKey(error)) {
                    const duplicate = await collection.findOne({
                        sourceType: input.sourceType,
                        sourceId: input.sourceId,
                        sourceEvent: input.sourceEvent,
                    });
                    if (duplicate) {
                        this.assertIdempotentJournal(duplicate, input, debit, credit);
                        return duplicate;
                    }
                }
                throw error;
            }
        };
        const local = input.localFiscalControl || ['treasury_operation', 'treasury_reversal', 'supplier_payment', 'purchase_invoice'].includes(input.sourceType);
        return local ? this.fiscal.withPosting(request, input.effectiveAt ?? now, save) : save();
    }
    money(value) {
        const amount = Number(value ?? 0);
        if (!Number.isSafeInteger(amount) || amount < 0)
            throw new common_1.BadRequestException('مبلغ مالی باید عدد صحیح نامنفی باشد.');
        return amount;
    }
    isDuplicateKey(error) {
        return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
    }
};
exports.AccountingService = AccountingService;
exports.AccountingService = AccountingService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [core_integration_service_1.CoreIntegrationService, fiscal_year_service_1.FiscalYearService])
], AccountingService);
//# sourceMappingURL=accounting.service.js.map