import mongoose, { Types } from 'mongoose';
import { WalletFinancialDocumentRecord, WalletFinancialDocumentSchema } from './wallet.schema';

const WalletDocumentModel = mongoose.model<WalletFinancialDocumentRecord>('WalletFinancialDocumentSchemaSpec', WalletFinancialDocumentSchema);

describe('Wallet financial document journal schema', () => {
  it('accepts complete ledger account metadata on immutable journal lines', async () => {
    const walletId = new Types.ObjectId();
    const document = new WalletDocumentModel({
      documentNo: 'WFD-202612-000001',
      documentType: 'deposit',
      operationId: new Types.ObjectId(),
      idempotencyKey: 'wallet-schema-test:deposit:1',
      lines: [
        {
          ledgerAccountId: new Types.ObjectId(),
          accountKey: `wallet:${walletId}:available`,
          accountCode: '2100',
          accountName: 'Wallet available',
          accountType: 'liability',
          normalSide: 'credit',
          walletId,
          currencyCode: 'KARSA',
          debitMinor: 0,
          creditMinor: 100,
        },
        {
          ledgerAccountId: new Types.ObjectId(),
          accountKey: 'system:cash-clearing',
          accountCode: '1000',
          accountName: 'Cash clearing',
          accountType: 'asset',
          normalSide: 'debit',
          walletId: null,
          currencyCode: 'KARSA',
          debitMinor: 100,
          creditMinor: 0,
        },
      ],
      currencyTotals: [{ currencyCode: 'KARSA', debitMinor: 100, creditMinor: 100 }],
      status: 'posted',
      postedAt: new Date(),
      actorType: 'service',
    });

    await expect(document.validate()).resolves.toBeUndefined();
    expect(document.lines[0].accountType).toBe('liability');
    expect(document.lines[0].normalSide).toBe('credit');
    expect(document.lines[0].walletId?.toString()).toBe(walletId.toString());
  });

  it('keeps strict validation enabled for journal lines', () => {
    const lineSchema = (WalletFinancialDocumentSchema.path('lines') as any).schema;
    expect(lineSchema.options.strict).toBe('throw');
    expect(lineSchema.path('accountType')).toBeDefined();
    expect(lineSchema.path('normalSide')).toBeDefined();
    expect(lineSchema.path('walletId')).toBeDefined();
  });
});

afterAll(() => {
  mongoose.deleteModel('WalletFinancialDocumentSchemaSpec');
});
