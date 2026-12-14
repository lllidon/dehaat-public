"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccountingService = void 0;
const common_1 = require("@nestjs/common");
const mongoose_1 = require("mongoose");
let AccountingService = class AccountingService {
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
            sourceId,
            sourceEvent: 'received',
            description: 'دریافت وجه فاکتور ' + invoice.number,
            customerId: String(invoice.customerId),
            currencyCode: invoice.currencyCode,
            lines: [
                { accountCode: '1100', accountName: 'صندوق و بانک', debitMinor: amount, creditMinor: 0, customerId: String(invoice.customerId) },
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
        })).sort((a, b) => a.accountCode.localeCompare(b.accountCode) ||
            a.debitMinor - b.debitMinor || a.creditMinor - b.creditMinor ||
            String(a.customerId ?? '').localeCompare(String(b.customerId ?? '')));
        if (String(existing.currencyCode) !== String(input.currencyCode) ||
            this.money(existing.totalDebitMinor) !== debit || this.money(existing.totalCreditMinor) !== credit ||
            JSON.stringify(normalize(existing.lines)) !== JSON.stringify(normalize(input.lines))) {
            throw new common_1.ConflictException('کلید تکراری سند حسابداری با مبلغ یا اقلام متفاوت استفاده شده است.');
        }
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
    (0, common_1.Injectable)()
], AccountingService);
//# sourceMappingURL=accounting.service.js.map