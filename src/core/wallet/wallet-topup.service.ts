import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, createHmac } from 'node:crypto';
import { Model, Types } from 'mongoose';
import { WalletDepositRequestStatus, WalletGatewayPaymentStatus } from './domain/wallet.enums';
import {
  WalletAuditEventRecord,
  WalletCardTransferRequestRecord,
  WalletGatewayPaymentRecord,
  WalletPaymentSettingsRecord,
} from './infrastructure/persistence/wallet.schema';
import { WalletService } from './wallet.service';

type TopUpActor = { actorType: 'user' | 'service' | 'system'; actorId?: string | null };
type CardTransferInput = {
  amountMinor: number;
  requestKey: string;
  bankName?: string;
  bankCode?: string;
  senderCardLast4: string;
  referenceNumber: string;
  transferredAt: string;
  receiptReference?: string;
};

function fingerprint(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function normalizeBankLabel(value: unknown) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\s\u200c\u200f\u202a-\u202e_-]+/g, '')
    .replace(/^بانک/, '');
}

@Injectable()
export class WalletTopUpService {
  constructor(
    private readonly wallets: WalletService,
    private readonly config: ConfigService,
    @InjectModel(WalletCardTransferRequestRecord.name) private readonly cardRequests: Model<WalletCardTransferRequestRecord>,
    @InjectModel(WalletGatewayPaymentRecord.name) private readonly gatewayPayments: Model<WalletGatewayPaymentRecord>,
    @InjectModel(WalletAuditEventRecord.name) private readonly audit: Model<WalletAuditEventRecord>,
    @InjectModel(WalletPaymentSettingsRecord.name) private readonly paymentSettings: Model<WalletPaymentSettingsRecord>,
  ) {}

  private objectId(value?: string | null) {
    return value && Types.ObjectId.isValid(value) ? new Types.ObjectId(value) : null;
  }

  private positiveAmount(value: number) {
    if (!Number.isSafeInteger(value) || value <= 0 || value > 2_000_000_000_000) {
      throw new BadRequestException('مبلغ باید عدد صحیح مثبت و در محدوده مجاز باشد.');
    }
  }

  private testGatewaySecret() {
    const nodeEnv = this.config.get<string>('NODE_ENV', 'development').toLowerCase();
    const configured = this.config.get<string>('WALLET_TEST_GATEWAY_SECRET')
      || this.config.get<string>('JWT_SECRET', '');
    const secret = Buffer.byteLength(configured, 'utf8') >= 32
      ? configured
      : nodeEnv !== 'production' ? 'dehaat-development-only-mock-gateway-secret-2026' : '';
    return Buffer.byteLength(secret, 'utf8') >= 32 ? secret : '';
  }

  private testGatewayEnabled() {
    const nodeEnv = this.config.get<string>('NODE_ENV', 'development').toLowerCase();
    const configured = this.config.get<string>('WALLET_TEST_GATEWAY_ENABLED')?.trim().toLowerCase();
    const allowedEnvironment = nodeEnv === 'development' || nodeEnv === 'test';
    const explicitlyEnabledOutsideDevelopment = configured === 'true' && nodeEnv !== 'production';
    const enabled = configured === 'false' ? false : allowedEnvironment || explicitlyEnabledOutsideDevelopment;
    return enabled && Boolean(this.testGatewaySecret());
  }

  private testGatewayToken(paymentId: string, requestKey: string) {
    const secret = this.testGatewaySecret();
    if (!secret) throw new ServiceUnavailableException('کلید امن درگاه آزمایشی در تنظیمات سرور تعریف نشده است.');
    return createHmac('sha256', secret).update(paymentId + ':' + requestKey).digest('hex');
  }

  private testGatewayTokenHash(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private async ownedWallet(walletId: string, customerId: string) {
    const wallet: any = await this.wallets.getWallet(walletId);
    const current = await this.wallets.getCustomerRialWallet(customerId);
    if (String(current._id) !== walletId) {
      throw new NotFoundException('کیف پول پیدا نشد.');
    }
    if (wallet.currencyCode !== 'IRR') {
      throw new BadRequestException('شارژ کیف پول مشتری در حال حاضر فقط با واحد ریال انجام می‌شود.');
    }
    if (wallet.status !== 'active') throw new ConflictException('کیف پول در حال حاضر فعال نیست.');
    return wallet;
  }

  async getCustomerWallet(customerId: string) {
    return this.wallets.getCustomerRialWallet(customerId);
  }

  gatewayReturnUrl(status: 'success' | 'failed' | 'processing', paymentId?: string) {
    const raw = this.config.get<string>('CUSTOMER_WALLET_RETURN_URL', 'http://localhost:3000/account?tab=wallet') || 'http://localhost:3000/account?tab=wallet';
    let url: URL;
    try { url = new URL(raw); } catch { url = new URL('http://localhost:3000/account?tab=wallet'); }
    url.searchParams.set('tab', 'wallet');
    url.searchParams.set('walletPayment', status);
    if (paymentId) url.searchParams.set('walletPaymentId', paymentId);
    return url.toString();
  }

  checkoutReturnUrl(paymentId: string) {
    const configured = this.config.get<string>('CUSTOMER_WALLET_CHECKOUT_RETURN_URL', '').trim();
    const fallback = this.config.get<string>('CUSTOMER_WALLET_RETURN_URL', 'http://localhost:3000/account?tab=wallet') || 'http://localhost:3000/account?tab=wallet';
    let url: URL;
    try {
      url = new URL(configured || fallback);
      if (!configured) url.pathname = '/payment/checkout/return';
    } catch {
      url = new URL('http://localhost:3000/payment/checkout/return');
    }
    url.search = '';
    url.hash = '';
    url.searchParams.set('paymentId', paymentId);
    return url.toString();
  }

  private readonly bankOptions = [
    { code: 'melli', name: 'بانک ملی ایران' },
    { code: 'sepah', name: 'بانک سپه' },
    { code: 'saderat', name: 'بانک صادرات ایران' },
    { code: 'tejarat', name: 'بانک تجارت' },
    { code: 'mellat', name: 'بانک ملت' },
    { code: 'refah', name: 'بانک رفاه کارگران' },
    { code: 'maskan', name: 'بانک مسکن' },
    { code: 'keshavarzi', name: 'بانک کشاورزی' },
    { code: 'sanat-madan', name: 'بانک صنعت و معدن' },
    { code: 'tose-saderat', name: 'بانک توسعه صادرات ایران' },
    { code: 'post-bank', name: 'پست بانک ایران' },
    { code: 'tose-taavon', name: 'بانک توسعه تعاون' },
    { code: 'parsian', name: 'بانک پارسیان' },
    { code: 'pasargad', name: 'بانک پاسارگاد' },
    { code: 'saman', name: 'بانک سامان' },
    { code: 'eghtesad-novin', name: 'بانک اقتصاد نوین' },
    { code: 'karafarin', name: 'بانک کارآفرین' },
    { code: 'sina', name: 'بانک سینا' },
    { code: 'shahr', name: 'بانک شهر' },
    { code: 'day', name: 'بانک دی' },
    { code: 'gardeshgari', name: 'بانک گردشگری' },
    { code: 'iran-zamin', name: 'بانک ایران زمین' },
    { code: 'mehr-iran', name: 'بانک قرض‌الحسنه مهر ایران' },
    { code: 'resalat', name: 'بانک قرض‌الحسنه رسالت' },
    { code: 'khavarmiane', name: 'بانک خاورمیانه' },
    { code: 'sarmaye', name: 'بانک سرمایه' },
  ] as const;

  private async paymentSettingsState() {
    const stored: any = await this.paymentSettings.findOne({ key: 'primary' }).lean().exec();
    const envCardNumber = this.config.get<string>('WALLET_CARD_TO_CARD_NUMBER', '').replace(/\s+/g, '').replace(/\D/g, '');
    const envAccountHolder = this.config.get<string>('WALLET_CARD_TO_CARD_ACCOUNT_HOLDER', '').trim();
    const envBankName = this.config.get<string>('WALLET_CARD_TO_CARD_BANK_NAME', '').trim();
    const envBank = this.bankOptions.find(bank => bank.name === envBankName || bank.code === envBankName.toLowerCase());
    const cardNumber = stored ? String(stored.cardNumber || '') : envCardNumber;
    const accountHolder = stored ? String(stored.accountHolder || '') : envAccountHolder;
    const bankCode = stored ? String(stored.cardTransferBankCode || '') : (envBank?.code || '');
    const bankName = stored ? String(stored.cardTransferBankName || '') : (envBank?.name || envBankName);
    const iban = stored ? String(stored.iban || '') : this.config.get<string>('WALLET_CARD_TO_CARD_IBAN', '').trim();
    const cardConfigured = /^\d{16}$/.test(cardNumber) && Boolean(accountHolder) && Boolean(bankCode) && this.bankOptions.some(bank => bank.code === bankCode);
    const merchantId = this.config.get<string>('ZARINPAL_MERCHANT_ID', '').trim();
    const callbackUrl = this.config.get<string>('WALLET_GATEWAY_CALLBACK_URL', '').trim();
    const sandbox = this.config.get<string>('ZARINPAL_SANDBOX', 'true').toLowerCase() !== 'false';
    let callbackIsValid = false;
    try {
      const callback = new URL(callbackUrl);
      const host = callback.hostname.toLowerCase();
      const publiclyReachable = !['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(host);
      callbackIsValid = publiclyReachable && (callback.protocol === 'https:' || (sandbox && callback.protocol === 'http:'));
    } catch { callbackIsValid = false; }
    const gatewayConfigured = Boolean(merchantId && callbackIsValid);
    return {
      stored,
      minimumAmountMinor: Math.max(1000, Number(this.config.get<string>('WALLET_TOPUP_MIN_IRR', '10000')) || 10000),
      maximumAmountMinor: Math.min(2_000_000_000_000, Number(this.config.get<string>('WALLET_TOPUP_MAX_IRR', '5000000000')) || 5000000000),
      cardTransfer: {
        enabled: stored ? Boolean(stored.cardTransferEnabled) : cardConfigured,
        configured: cardConfigured,
        bankCode,
        bankName: bankName || this.bankOptions.find(bank => bank.code === bankCode)?.name || '',
        cardNumber,
        accountHolder,
        iban,
      },
      gateway: {
        provider: 'zarinpal',
        enabled: stored ? Boolean(stored.gatewayEnabled) : gatewayConfigured,
        configured: gatewayConfigured,
        sandbox,
      },
    };
  }

  async getPublicConfig() {
    const state = await this.paymentSettingsState();
    const testMode = this.testGatewayEnabled();
    return {
      currencyCode: 'IRR',
      minimumAmountMinor: state.minimumAmountMinor,
      maximumAmountMinor: state.maximumAmountMinor,
      banks: this.bankOptions,
      cardTransfer: {
        enabled: state.cardTransfer.enabled && state.cardTransfer.configured,
        bankName: state.cardTransfer.enabled && state.cardTransfer.configured ? state.cardTransfer.bankName : '',
        cardNumber: state.cardTransfer.enabled && state.cardTransfer.configured ? state.cardTransfer.cardNumber : '',
        accountHolder: state.cardTransfer.enabled && state.cardTransfer.configured ? state.cardTransfer.accountHolder : '',
        iban: state.cardTransfer.enabled && state.cardTransfer.configured ? state.cardTransfer.iban : '',
      },
      gateway: {
        provider: testMode ? 'dehaat-test' : state.gateway.provider,
        enabled: (state.gateway.enabled && state.gateway.configured) || testMode,
        sandbox: state.gateway.sandbox || testMode,
        testMode,
      },
    };
  }

  async getAdminConfig() {
    const state = await this.paymentSettingsState();
    return {
      currencyCode: 'IRR',
      minimumAmountMinor: state.minimumAmountMinor,
      maximumAmountMinor: state.maximumAmountMinor,
      banks: this.bankOptions,
      cardTransfer: { ...state.cardTransfer },
      gateway: { ...state.gateway },
    };
  }

  async savePaymentSettings(input: {
    cardTransferEnabled: boolean;
    cardTransferBankCode?: string;
    cardNumber?: string;
    accountHolder?: string;
    iban?: string;
    gatewayEnabled: boolean;
  }, actor: TopUpActor) {
    const bankCode = String(input.cardTransferBankCode || '').trim();
    const bank = this.bankOptions.find(item => item.code === bankCode);
    const cardNumber = String(input.cardNumber || '').replace(/\s+/g, '').replace(/\D/g, '');
    const accountHolder = String(input.accountHolder || '').trim();
    const iban = String(input.iban || '').replace(/\s+/g, '').toUpperCase();
    if (cardNumber && !/^\d{16}$/.test(cardNumber)) throw new BadRequestException('شماره کارت مقصد باید دقیقاً ۱۶ رقم باشد.');
    if (iban && !/^IR\d{24}$/.test(iban)) throw new BadRequestException('شماره شبای مقصد باید با IR و ۲۴ رقم وارد شود.');
    if (input.cardTransferEnabled && (!bank || !/^\d{16}$/.test(cardNumber) || !accountHolder)) {
      throw new BadRequestException('برای فعال‌سازی کارت‌به‌کارت، بانک مقصد، شماره کارت ۱۶ رقمی و نام صاحب حساب الزامی است.');
    }
    const current = await this.paymentSettingsState();
    if (input.gatewayEnabled && !current.gateway.configured) {
      throw new ServiceUnavailableException('برای فعال‌سازی درگاه، شناسه پذیرنده و نشانی بازگشت معتبر باید ابتدا در تنظیمات سرور تعریف شوند.');
    }
    const before = {
      cardTransferEnabled: current.cardTransfer.enabled,
      cardTransferBankCode: current.cardTransfer.bankCode,
      cardLast4: current.cardTransfer.cardNumber.slice(-4),
      gatewayEnabled: current.gateway.enabled,
    };
    await this.paymentSettings.findOneAndUpdate(
      { key: 'primary' },
      { $set: {
        cardTransferEnabled: Boolean(input.cardTransferEnabled),
        cardTransferBankCode: bank?.code || '',
        cardTransferBankName: bank?.name || '',
        cardNumber,
        accountHolder,
        iban,
        gatewayEnabled: Boolean(input.gatewayEnabled),
        updatedBy: this.objectId(actor.actorId),
      } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    ).exec();
    await this.audit.create({
      action: 'wallet.payment_settings.updated',
      resourceType: 'wallet_payment_settings',
      resourceId: 'primary',
      actorType: actor.actorType,
      actorId: this.objectId(actor.actorId),
      before,
      after: {
        cardTransferEnabled: Boolean(input.cardTransferEnabled),
        cardTransferBankCode: bank?.code || '',
        cardLast4: cardNumber.slice(-4),
        gatewayEnabled: Boolean(input.gatewayEnabled),
      },
      occurredAt: new Date(),
    });
    return this.getAdminConfig();
  }

  async submitCardTransfer(walletId: string, customerId: string, input: CardTransferInput, actor: TopUpActor) {
    const wallet = await this.ownedWallet(walletId, customerId);
    this.positiveAmount(input.amountMinor);
    const limits = await this.getPublicConfig();
    if (!limits.cardTransfer.enabled) throw new ServiceUnavailableException('روش کارت‌به‌کارت در تنظیمات سامانه فعال نشده است.');
    if (input.amountMinor < limits.minimumAmountMinor || input.amountMinor > limits.maximumAmountMinor) {
      throw new BadRequestException('مبلغ شارژ خارج از محدوده مجاز است.');
    }
    if (!input.requestKey || !/^[A-Za-z0-9._:-]{12,160}$/.test(input.requestKey)) {
      throw new BadRequestException('شناسه یکتای درخواست معتبر نیست.');
    }
    const submittedBank = String(input.bankCode || input.bankName || '').trim();
    const normalizedSubmittedBank = normalizeBankLabel(submittedBank);
    const selectedBank = this.bankOptions.find(bank =>
      bank.code.toLowerCase() === submittedBank.toLowerCase()
      || normalizeBankLabel(bank.name) === normalizedSubmittedBank
    );
    if (!selectedBank) throw new BadRequestException('بانک مبدأ را از فهرست بانک‌ها انتخاب کنید.');
    const bankName = selectedBank.name;
    const senderCardLast4 = String(input.senderCardLast4 || '').trim();
    const referenceNumber = String(input.referenceNumber || '').trim();
    const transferredAt = new Date(input.transferredAt);
    if (!bankName || bankName.length > 100) throw new BadRequestException('نام بانک مبدأ را وارد کنید.');
    if (!/^\d{4}$/.test(senderCardLast4)) throw new BadRequestException('چهار رقم پایانی کارت مبدأ معتبر نیست.');
    if (referenceNumber.length < 4 || referenceNumber.length > 120) throw new BadRequestException('شماره پیگیری انتقال معتبر نیست.');
    if (!Number.isFinite(transferredAt.getTime()) || transferredAt.getTime() > Date.now() + 5 * 60 * 1000 || transferredAt.getTime() < Date.now() - 90 * 86400000) {
      throw new BadRequestException('تاریخ انتقال باید در بازه ۹۰ روز گذشته باشد.');
    }
    if (input.receiptReference && input.receiptReference.length > 500) throw new BadRequestException('شناسه رسید بیش از حد طولانی است.');
    const data = {
      walletId, customerId, currencyCode: wallet.currencyCode, amountMinor: input.amountMinor,
      bankName, senderCardLast4, referenceNumber, transferredAt: transferredAt.toISOString(),
      receiptReference: input.receiptReference?.trim() || undefined,
    };
    const requestFingerprint = fingerprint(data);
    const existing = await this.cardRequests.findOne({ requestKey: input.requestKey }).lean().exec();
    if (existing) {
      if (existing.requestFingerprint !== requestFingerprint) throw new ConflictException('شناسه درخواست قبلاً با اطلاعات متفاوت استفاده شده است.');
      return existing;
    }
    const pendingCount = await this.cardRequests.countDocuments({ walletId: new Types.ObjectId(walletId), status: WalletDepositRequestStatus.PENDING }).exec();
    if (pendingCount >= 5) throw new ConflictException('حداکثر پنج درخواست شارژ در انتظار بررسی برای هر کیف پول مجاز است.');
    try {
      const created = await this.cardRequests.create({
        ...data,
        requestKey: input.requestKey,
        requestFingerprint,
        status: WalletDepositRequestStatus.PENDING,
        submittedBy: this.objectId(actor.actorId),
      });
      await this.audit.create({
        action: 'wallet.card_transfer.submitted', resourceType: 'wallet_card_transfer',
        resourceId: String(created._id), actorType: actor.actorType, actorId: this.objectId(actor.actorId),
        before: null, after: { walletId, amountMinor: input.amountMinor, currencyCode: wallet.currencyCode, referenceNumber },
        occurredAt: new Date(),
      });
      return created.toObject();
    } catch (error: any) {
      if (error?.code === 11000) {
        const duplicate = await this.cardRequests.findOne({ $or: [{ requestKey: input.requestKey }, { bankName, referenceNumber }] }).lean().exec();
        if (duplicate?.requestKey === input.requestKey && duplicate.requestFingerprint === requestFingerprint) return duplicate;
        throw new ConflictException('این شماره پیگیری بانکی قبلاً برای یک درخواست دیگر ثبت شده است.');
      }
      throw error;
    }
  }

  async listCustomerCardTransfers(walletId: string, customerId: string, limit = 50) {
    await this.ownedWallet(walletId, customerId);
    const rows = await this.cardRequests.find({ walletId: new Types.ObjectId(walletId), customerId: new Types.ObjectId(customerId) })
      .sort({ createdAt: -1, _id: -1 }).limit(Math.min(100, Math.max(1, Number(limit) || 50))).lean().exec();
    return rows.map((row: any) => {
      const { requestFingerprint: _fingerprint, requestKey: _key, submittedBy: _submittedBy,
        walletOperationId: _operationId, walletDepositAttemptKey: _depositKey, ...safe } = row;
      return safe;
    });
  }

  async listPanelCardTransfers(status?: string, limit = 100) {
    if (status && !Object.values(WalletDepositRequestStatus).includes(status as WalletDepositRequestStatus)) {
      throw new BadRequestException('وضعیت درخواست شارژ معتبر نیست.');
    }
    return this.cardRequests.find(status ? { status: status as WalletDepositRequestStatus } : {})
      .sort({ createdAt: -1, _id: -1 }).limit(Math.min(300, Math.max(1, Number(limit) || 100))).lean().exec();
  }

  async reviewCardTransfer(id: string, decision: 'approved' | 'rejected', reviewNote: string, actor: TopUpActor) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('شناسه درخواست معتبر نیست.');
    if (!reviewNote?.trim()) throw new BadRequestException('ثبت توضیح بررسی الزامی است.');
    const requestId = new Types.ObjectId(id);
    const current = await this.cardRequests.findById(requestId).lean().exec();
    if (!current) throw new NotFoundException('درخواست شارژ پیدا نشد.');
    if (current.status === decision) return { request: current, duplicate: true };
    if (current.status !== WalletDepositRequestStatus.PENDING) throw new ConflictException('این درخواست قبلاً بررسی شده است.');
    if (actor.actorId && current.submittedBy && String(current.submittedBy) === actor.actorId) {
      throw new ConflictException('ثبت‌کننده رسید نمی‌تواند درخواست خودش را تأیید یا رد کند.');
    }
    const lockId = new Types.ObjectId();
    const staleBefore = new Date(Date.now() - 2 * 60 * 1000);
    const locked = await this.cardRequests.findOneAndUpdate({
      _id: requestId, status: WalletDepositRequestStatus.PENDING,
      $or: [{ reviewLockId: null }, { reviewLockAt: { $lt: staleBefore } }],
    }, { $set: { reviewLockId: lockId, reviewLockAt: new Date() } }, { returnDocument: 'after' }).exec();
    if (!locked) throw new ConflictException('درخواست توسط مدیر دیگری در حال بررسی است. کمی بعد دوباره تلاش کنید.');
    try {
      if (decision === 'rejected') {
        const depositKey = current.walletDepositAttemptKey || `wallet:card-transfer:${id}:deposit:v1`;
        const operationStatus = await this.wallets.getOperationStatus(depositKey);
        const posted = await this.wallets.listTransactionsByReference('wallet_card_transfer', id, 5);
        if (posted.length || (operationStatus && operationStatus !== 'failed')) {
          throw new ConflictException('برای این درخواست عملیات مالی در حال انجام یا ثبت شده است و امکان رد آن وجود ندارد.');
        }
        const rejected = await this.cardRequests.findOneAndUpdate(
          { _id: requestId, status: WalletDepositRequestStatus.PENDING, reviewLockId: lockId },
          { $set: { status: WalletDepositRequestStatus.REJECTED, reviewNote: reviewNote.trim(), reviewedBy: this.objectId(actor.actorId), reviewedAt: new Date(), reviewLockId: null, reviewLockAt: null } },
          { returnDocument: 'after' },
        ).lean().exec();
        if (!rejected) throw new ConflictException('وضعیت درخواست هم‌زمان تغییر کرده است.');
        await this.audit.create({
          action: 'wallet.card_transfer.rejected', resourceType: 'wallet_card_transfer', resourceId: id,
          actorType: actor.actorType, actorId: this.objectId(actor.actorId), before: { status: 'pending' },
          after: { status: 'rejected', reviewNote: reviewNote.trim() }, occurredAt: new Date(),
        });
        return { request: rejected, duplicate: false };
      }
      let depositKey = locked.walletDepositAttemptKey || `wallet:card-transfer:${id}:deposit:v1`;
      if (locked.walletDepositAttemptKey && await this.wallets.getOperationStatus(depositKey) === 'failed') {
        depositKey = `wallet:card-transfer:${id}:deposit:${new Types.ObjectId()}`;
      }
      await this.cardRequests.updateOne({ _id: requestId, status: WalletDepositRequestStatus.PENDING, reviewLockId: lockId }, { $set: { walletDepositAttemptKey: depositKey } }).exec();
      const document: any = await this.wallets.deposit(
        String(locked.walletId), locked.amountMinor, depositKey,
        {
          description: 'شارژ کیف پول از طریق کارت‌به‌کارت',
          referenceType: 'wallet_card_transfer',
          referenceId: id,
          metadata: { bankName: locked.bankName, referenceNumber: locked.referenceNumber, senderCardLast4: locked.senderCardLast4 },
        },
        actor,
      );
      const approved = await this.cardRequests.findOneAndUpdate(
        { _id: requestId, status: WalletDepositRequestStatus.PENDING, reviewLockId: lockId },
        { $set: { status: WalletDepositRequestStatus.APPROVED, reviewNote: reviewNote.trim(), reviewedBy: this.objectId(actor.actorId), reviewedAt: new Date(), walletOperationId: this.objectId(document?.operationId), reviewLockId: null, reviewLockAt: null } },
        { returnDocument: 'after' },
      ).lean().exec();
      if (!approved) {
        const latest = await this.cardRequests.findById(requestId).lean().exec();
        if (latest?.status === WalletDepositRequestStatus.APPROVED) return { request: latest, duplicate: true };
        throw new ServiceUnavailableException('سند مالی ثبت شده اما وضعیت درخواست نیازمند بازیابی است.');
      }
      await this.audit.create({
        action: 'wallet.card_transfer.approved', resourceType: 'wallet_card_transfer', resourceId: id,
        actorType: actor.actorType, actorId: this.objectId(actor.actorId), before: { status: 'pending' },
        after: { status: 'approved', amountMinor: locked.amountMinor, walletOperationId: String(document?.operationId ?? '') },
        occurredAt: new Date(),
      });
      return { request: approved, document, duplicate: false };
    } catch (error) {
      await this.cardRequests.updateOne({ _id: requestId, status: WalletDepositRequestStatus.PENDING, reviewLockId: lockId }, { $set: { reviewLockId: null, reviewLockAt: null } }).exec().catch(() => undefined);
      throw error;
    }
  }

  async createTestGatewayPayment(walletId: string, customerId: string, amountMinor: number, requestKey: string, actor: TopUpActor, checkoutGroupId?: string) {
    if (!this.testGatewayEnabled()) throw new ServiceUnavailableException('درگاه آزمایشی در این محیط فعال نیست.');
    const wallet = await this.ownedWallet(walletId, customerId);
    this.positiveAmount(amountMinor);
    const config = await this.getPublicConfig();
    if (amountMinor < config.minimumAmountMinor || amountMinor > config.maximumAmountMinor) {
      throw new BadRequestException('مبلغ شارژ خارج از محدوده مجاز است.');
    }
    if (!requestKey || !/^[A-Za-z0-9._:-]{12,160}$/.test(requestKey)) {
      throw new BadRequestException('شناسه یکتای درخواست معتبر نیست.');
    }
    if (checkoutGroupId && !/^[A-Za-z0-9_-]{12,120}$/.test(checkoutGroupId)) {
      throw new BadRequestException('شناسه گروه خرید معتبر نیست.');
    }

    const data = {
      walletId, customerId, amountMinor, currencyCode: wallet.currencyCode, provider: 'dehaat-test',
      purpose: checkoutGroupId ? 'cart_checkout' : 'wallet_topup',
      ...(checkoutGroupId ? { checkoutGroupId } : {}),
    };
    const requestFingerprint = fingerprint(data);
    const existing: any = await this.gatewayPayments.findOne({ requestKey }).exec();
    if (existing) {
      if (existing.provider !== 'dehaat-test' || existing.requestFingerprint !== requestFingerprint) {
        throw new ConflictException('شناسه درخواست قبلاً با مبلغ یا اطلاعات متفاوت استفاده شده است.');
      }
      if (existing.status === WalletGatewayPaymentStatus.PENDING
        && (!existing.expiresAt || new Date(existing.expiresAt).getTime() > Date.now())) {
        const token = this.testGatewayToken(String(existing._id), String(existing.requestKey));
        return { id: String(existing._id), status: existing.status, redirectUrl: '/payment/test-gateway/' + token };
      }
      if (existing.status === WalletGatewayPaymentStatus.PAID) {
        return { id: String(existing._id), status: existing.status, redirectUrl: null, duplicate: true };
      }
      throw new ConflictException('درخواست آزمایشی قبلی دیگر قابل استفاده نیست؛ درخواست تازه‌ای ایجاد کنید.');
    }

    await this.gatewayPayments.updateMany(
      {
        walletId: new Types.ObjectId(walletId),
        provider: 'dehaat-test',
        status: WalletGatewayPaymentStatus.PENDING,
        expiresAt: { $lte: new Date() },
      },
      { $set: { status: WalletGatewayPaymentStatus.EXPIRED, failureCode: 'EXPIRED', failureMessage: 'مهلت پرداخت به پایان رسیده است.' } },
    ).exec();
    const pendingCount = await this.gatewayPayments.countDocuments({
      walletId: new Types.ObjectId(walletId),
      status: { $in: [WalletGatewayPaymentStatus.INITIATING, WalletGatewayPaymentStatus.PENDING] },
    }).exec();
    if (pendingCount >= 5) throw new ConflictException('حداکثر پنج درخواست پرداخت در انتظار برای هر کیف پول مجاز است.');

    const id = new Types.ObjectId();
    const token = this.testGatewayToken(id.toString(), requestKey);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 15 * 60 * 1000);
    const redirectUrl = '/payment/test-gateway/' + token;
    try {
      const payment: any = await this.gatewayPayments.create({
        ...data,
        _id: id,
        requestKey,
        requestFingerprint,
        provider: 'dehaat-test',
        testTokenHash: this.testGatewayTokenHash(token),
        expiresAt,
        status: WalletGatewayPaymentStatus.PENDING,
        initiatedAt: now,
      });
      await this.audit.create({
        action: 'wallet.test_gateway.created',
        resourceType: 'wallet_gateway_payment',
        resourceId: String(payment._id),
        actorType: actor.actorType,
        actorId: this.objectId(actor.actorId),
        before: null,
        after: {
          amountMinor, currencyCode: wallet.currencyCode, expiresAt, testMode: true,
          purpose: data.purpose, checkoutGroupId: data.checkoutGroupId ?? null,
        },
        occurredAt: now,
      });
      return { id: String(payment._id), status: payment.status, redirectUrl };
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
      const duplicate: any = await this.gatewayPayments.findOne({ requestKey }).exec();
      if (duplicate?.provider === 'dehaat-test' && duplicate.requestFingerprint === requestFingerprint
        && duplicate.status === WalletGatewayPaymentStatus.PENDING) {
        const duplicateToken = this.testGatewayToken(String(duplicate._id), String(duplicate.requestKey));
        return { id: String(duplicate._id), status: duplicate.status, redirectUrl: '/payment/test-gateway/' + duplicateToken };
      }
      throw new ConflictException('درخواست شارژ تکراری یا ناسازگار است.');
    }
  }

  async getTestGatewayPayment(token: string) {
    if (!this.testGatewayEnabled()) throw new ServiceUnavailableException('درگاه آزمایشی در این محیط فعال نیست.');
    if (!/^[a-f0-9]{64}$/i.test(token)) throw new NotFoundException('نشانی پرداخت معتبر نیست.');
    let payment: any = await this.gatewayPayments.findOne({
      provider: 'dehaat-test',
      testTokenHash: this.testGatewayTokenHash(token),
    }).lean().exec();
    if (!payment) throw new NotFoundException('درخواست پرداخت پیدا نشد.');

    if (payment.status === WalletGatewayPaymentStatus.PENDING && payment.expiresAt
      && new Date(payment.expiresAt).getTime() <= Date.now()) {
      payment = await this.gatewayPayments.findOneAndUpdate(
        { _id: payment._id, status: WalletGatewayPaymentStatus.PENDING },
        { $set: { status: WalletGatewayPaymentStatus.EXPIRED, failureCode: 'EXPIRED', failureMessage: 'مهلت پرداخت به پایان رسیده است.' } },
        { returnDocument: 'after' },
      ).lean().exec() ?? payment;
    }

    if (payment.status === WalletGatewayPaymentStatus.INITIATING && payment.walletDepositAttemptKey) {
      const operationStatus = await this.wallets.getOperationStatus(String(payment.walletDepositAttemptKey)).catch(() => null);
      if (operationStatus === 'posted') {
        payment = await this.gatewayPayments.findOneAndUpdate(
          { _id: payment._id, status: WalletGatewayPaymentStatus.INITIATING },
          { $set: { status: WalletGatewayPaymentStatus.PAID, verifiedAt: new Date(), failureCode: null, failureMessage: null } },
          { returnDocument: 'after' },
        ).lean().exec() ?? payment;
      }
    }

    return {
      id: String(payment._id),
      status: payment.status,
      amountMinor: payment.amountMinor,
      currencyCode: payment.currencyCode,
      createdAt: payment.createdAt,
      expiresAt: payment.expiresAt ?? null,
      verifiedAt: payment.verifiedAt ?? null,
      gatewayReference: payment.gatewayReference ?? null,
      failureMessage: payment.failureMessage ?? null,
      purpose: payment.purpose || 'wallet_topup',
      checkoutGroupId: payment.checkoutGroupId ?? null,
      merchant: payment.purpose === 'cart_checkout' ? 'دهات | پرداخت سفارش' : 'دهات | کیف پول مشتری',
      description: payment.purpose === 'cart_checkout' ? 'پرداخت سبد خرید؛ شارژ کیف پول و تسویه خودکار سفارش‌ها' : 'افزایش موجودی کیف پول ریالی',
      testMode: true,
    };
  }

  async resolveTestGatewayPayment(token: string, action: 'confirm' | 'cancel') {
    if (!this.testGatewayEnabled()) throw new ServiceUnavailableException('درگاه آزمایشی در این محیط فعال نیست.');
    if (!/^[a-f0-9]{64}$/i.test(token)) throw new NotFoundException('نشانی پرداخت معتبر نیست.');
    const tokenHash = this.testGatewayTokenHash(token);
    let payment: any = await this.gatewayPayments.findOne({ provider: 'dehaat-test', testTokenHash: tokenHash }).exec();
    if (!payment) throw new NotFoundException('درخواست پرداخت پیدا نشد.');

    if (payment.status === WalletGatewayPaymentStatus.PAID) {
      return { status: WalletGatewayPaymentStatus.PAID, duplicate: true, paymentId: String(payment._id) };
    }
    if (payment.status === WalletGatewayPaymentStatus.CANCELLED || payment.status === WalletGatewayPaymentStatus.EXPIRED || payment.status === WalletGatewayPaymentStatus.FAILED) {
      return { status: payment.status, duplicate: true, paymentId: String(payment._id) };
    }

    if (payment.status === WalletGatewayPaymentStatus.PENDING && payment.expiresAt
      && new Date(payment.expiresAt).getTime() <= Date.now()) {
      const expired = await this.gatewayPayments.findOneAndUpdate(
        { _id: payment._id, status: WalletGatewayPaymentStatus.PENDING },
        { $set: { status: WalletGatewayPaymentStatus.EXPIRED, failureCode: 'EXPIRED', failureMessage: 'مهلت پرداخت به پایان رسیده است.' } },
        { returnDocument: 'after' },
      ).exec();
      return { status: expired?.status ?? WalletGatewayPaymentStatus.EXPIRED, duplicate: false, paymentId: String(payment._id) };
    }

    if (action === 'cancel') {
      const cancelled = await this.gatewayPayments.findOneAndUpdate(
        { _id: payment._id, status: WalletGatewayPaymentStatus.PENDING },
        { $set: { status: WalletGatewayPaymentStatus.CANCELLED, failureCode: 'CUSTOMER_CANCELLED', failureMessage: 'پرداخت توسط کاربر لغو شد.' } },
        { returnDocument: 'after' },
      ).exec();
      if (cancelled) {
        await this.audit.create({
          action: 'wallet.test_gateway.cancelled',
          resourceType: 'wallet_gateway_payment',
          resourceId: String(payment._id),
          actorType: 'system',
          actorId: null,
          before: { status: WalletGatewayPaymentStatus.PENDING },
          after: { status: WalletGatewayPaymentStatus.CANCELLED, testMode: true },
          occurredAt: new Date(),
        });
        return { status: WalletGatewayPaymentStatus.CANCELLED, duplicate: false, paymentId: String(payment._id) };
      }
      const latest: any = await this.gatewayPayments.findById(payment._id).lean().exec();
      return { status: latest?.status ?? WalletGatewayPaymentStatus.FAILED, duplicate: true, paymentId: String(payment._id) };
    }

    let depositKey = String(payment.walletDepositAttemptKey || '');
    if (payment.status === WalletGatewayPaymentStatus.PENDING) {
      depositKey = 'wallet:test-gateway:' + String(payment._id) + ':deposit:v1';
      const locked = await this.gatewayPayments.findOneAndUpdate(
        { _id: payment._id, status: WalletGatewayPaymentStatus.PENDING, expiresAt: { $gt: new Date() } },
        { $set: { status: WalletGatewayPaymentStatus.INITIATING, initiatedAt: new Date(), walletDepositAttemptKey: depositKey } },
        { returnDocument: 'after' },
      ).exec();
      if (!locked) {
        const latest: any = await this.gatewayPayments.findById(payment._id).lean().exec();
        return { status: latest?.status ?? WalletGatewayPaymentStatus.EXPIRED, duplicate: true, paymentId: String(payment._id) };
      }
      payment = locked;
    }

    if (payment.status !== WalletGatewayPaymentStatus.INITIATING) {
      return { status: payment.status, duplicate: true, paymentId: String(payment._id) };
    }

    depositKey = String(payment.walletDepositAttemptKey || depositKey);
    if (!depositKey) throw new ServiceUnavailableException('شناسه ثبت شارژ آزمایشی موجود نیست.');
    const operationStatus = await this.wallets.getOperationStatus(depositKey).catch(() => null);
    if (operationStatus === 'failed') {
      const previousKey = depositKey;
      const nextKey = 'wallet:test-gateway:' + String(payment._id) + ':deposit:' + new Types.ObjectId().toString();
      const rotated: any = await this.gatewayPayments.findOneAndUpdate(
        { _id: payment._id, status: WalletGatewayPaymentStatus.INITIATING, walletDepositAttemptKey: previousKey },
        { $set: { walletDepositAttemptKey: nextKey } },
        { returnDocument: 'after' },
      ).exec();
      if (!rotated) {
        const latest: any = await this.gatewayPayments.findById(payment._id).lean().exec();
        return { status: latest?.status ?? WalletGatewayPaymentStatus.INITIATING, duplicate: true, paymentId: String(payment._id) };
      }
      payment = rotated;
      depositKey = nextKey;
    }

    try {
      const document: any = await this.wallets.deposit(
        String(payment.walletId),
        payment.amountMinor,
        depositKey,
        {
          description: payment.purpose === 'cart_checkout' ? 'تأمین وجه پرداخت سفارش از درگاه آزمایشی' : 'شارژ آزمایشی کیف پول مشتری',
          referenceType: 'wallet_test_gateway_payment',
          referenceId: String(payment._id),
          metadata: {
            provider: 'dehaat-test', testMode: true,
            purpose: payment.purpose || 'wallet_topup',
            checkoutGroupId: payment.checkoutGroupId ?? null,
          },
        },
        { actorType: 'service' },
      );
      const updated: any = await this.gatewayPayments.findOneAndUpdate(
        { _id: payment._id, status: WalletGatewayPaymentStatus.INITIATING },
        { $set: {
          status: WalletGatewayPaymentStatus.PAID,
          verifiedAt: new Date(),
          walletOperationId: this.objectId(document?.operationId),
          failureCode: null,
          failureMessage: null,
        } },
        { returnDocument: 'after' },
      ).lean().exec();
      if (!updated) {
        const latest: any = await this.gatewayPayments.findById(payment._id).lean().exec();
        if (latest?.status === WalletGatewayPaymentStatus.PAID) {
          return { status: WalletGatewayPaymentStatus.PAID, duplicate: true, paymentId: String(payment._id) };
        }
        throw new ServiceUnavailableException('ثبت نهایی وضعیت شارژ در حال بازیابی است.');
      }
      await this.audit.create({
        action: 'wallet.test_gateway.confirmed',
        resourceType: 'wallet_gateway_payment',
        resourceId: String(payment._id),
        actorType: 'system',
        actorId: null,
        before: { status: WalletGatewayPaymentStatus.PENDING },
        after: { status: WalletGatewayPaymentStatus.PAID, amountMinor: payment.amountMinor, walletOperationId: String(document?.operationId ?? ''), testMode: true },
        occurredAt: new Date(),
      });
      return { status: WalletGatewayPaymentStatus.PAID, duplicate: false, paymentId: String(payment._id) };
    } catch (error) {
      const latestOperationStatus = await this.wallets.getOperationStatus(depositKey).catch(() => null);
      if (latestOperationStatus === 'posted') {
        const updated: any = await this.gatewayPayments.findOneAndUpdate(
          { _id: payment._id, status: WalletGatewayPaymentStatus.INITIATING },
          { $set: { status: WalletGatewayPaymentStatus.PAID, verifiedAt: new Date(), failureCode: null, failureMessage: null } },
          { returnDocument: 'after' },
        ).lean().exec();
        if (updated) return { status: WalletGatewayPaymentStatus.PAID, duplicate: true, paymentId: String(payment._id) };
      }
      if (latestOperationStatus === 'failed') {
        await this.gatewayPayments.updateOne(
          { _id: payment._id, status: WalletGatewayPaymentStatus.INITIATING, walletDepositAttemptKey: depositKey },
          { $set: { status: WalletGatewayPaymentStatus.PENDING, failureCode: 'DEPOSIT_FAILED', failureMessage: 'ثبت شارژ ناموفق بود؛ دوباره تلاش کنید.' },
            $unset: { walletDepositAttemptKey: 1 } },
        ).exec();
        throw new ServiceUnavailableException('ثبت شارژ آزمایشی انجام نشد؛ دوباره تلاش کنید.');
      }
      return { status: WalletGatewayPaymentStatus.INITIATING, duplicate: false, processing: true };
    }
  }

  async createGatewayPayment(walletId: string, customerId: string, amountMinor: number, requestKey: string, customer: { mobile?: string; email?: string | null }, actor: TopUpActor, checkoutGroupId?: string) {
    const wallet = await this.ownedWallet(walletId, customerId);
    this.positiveAmount(amountMinor);
    const gatewaySettings = await this.paymentSettingsState();
    if (!gatewaySettings.gateway.enabled || !gatewaySettings.gateway.configured) {
      throw new ServiceUnavailableException('درگاه اینترنتی در تنظیمات سامانه فعال نشده است.');
    }
    const config = await this.getPublicConfig();
    if (!requestKey || !/^[A-Za-z0-9._:-]{12,160}$/.test(requestKey)) throw new BadRequestException('شناسه یکتای درخواست معتبر نیست.');
    if (checkoutGroupId && !/^[A-Za-z0-9_-]{12,120}$/.test(checkoutGroupId)) throw new BadRequestException('شناسه گروه خرید معتبر نیست.');
    if (amountMinor < config.minimumAmountMinor || amountMinor > config.maximumAmountMinor) throw new BadRequestException('مبلغ شارژ خارج از محدوده مجاز است.');
    const data = {
      walletId, customerId, amountMinor, currencyCode: wallet.currencyCode, provider: 'zarinpal',
      purpose: checkoutGroupId ? 'cart_checkout' : 'wallet_topup',
      ...(checkoutGroupId ? { checkoutGroupId } : {}),
    };
    const requestFingerprint = fingerprint(data);
    let payment: any = await this.gatewayPayments.findOne({ requestKey }).exec();
    if (payment) {
      if (payment.requestFingerprint !== requestFingerprint) throw new ConflictException('شناسه درخواست قبلاً با مبلغ یا اطلاعات متفاوت استفاده شده است.');
      if (payment.status === WalletGatewayPaymentStatus.PENDING && payment.redirectUrl
        && (!payment.expiresAt || new Date(payment.expiresAt).getTime() > Date.now())) {
        return { id: String(payment._id), status: payment.status, redirectUrl: payment.redirectUrl };
      }
      if (payment.status === WalletGatewayPaymentStatus.PENDING && payment.expiresAt
        && new Date(payment.expiresAt).getTime() <= Date.now()) {
        await this.gatewayPayments.updateOne(
          { _id: payment._id, status: WalletGatewayPaymentStatus.PENDING },
          { $set: { status: WalletGatewayPaymentStatus.EXPIRED, failureCode: 'EXPIRED', failureMessage: 'مهلت پرداخت به پایان رسیده است.' } },
        ).exec();
        throw new ConflictException('مهلت درخواست درگاه به پایان رسیده است؛ درخواست تازه‌ای ایجاد کنید.');
      }
      if (payment.status === WalletGatewayPaymentStatus.PAID) return { id: String(payment._id), status: payment.status, redirectUrl: null, duplicate: true };
      throw new ConflictException('درخواست درگاه قبلاً ایجاد شده یا در حال بازیابی است. از تاریخچه کیف پول وضعیت را بررسی کنید.');
    }
    const pendingCount = await this.gatewayPayments.countDocuments({ walletId: new Types.ObjectId(walletId), status: { $in: [WalletGatewayPaymentStatus.INITIATING, WalletGatewayPaymentStatus.PENDING] } }).exec();
    if (pendingCount >= 5) throw new ConflictException('حداکثر پنج درخواست پرداخت در انتظار برای هر کیف پول مجاز است.');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    try {
      payment = await this.gatewayPayments.create({
        ...data, requestKey, requestFingerprint, expiresAt, status: WalletGatewayPaymentStatus.INITIATING,
      });
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
      payment = await this.gatewayPayments.findOne({ requestKey }).exec();
      if (!payment || payment.requestFingerprint !== requestFingerprint) throw new ConflictException('درخواست شارژ تکراری یا ناسازگار است.');
      if (payment.status === WalletGatewayPaymentStatus.PENDING && payment.redirectUrl) return { id: String(payment._id), status: payment.status, redirectUrl: payment.redirectUrl };
      throw new ConflictException('درخواست درگاه در حال پردازش است. کمی بعد وضعیت را بررسی کنید.');
    }
    const merchantId = this.config.get<string>('ZARINPAL_MERCHANT_ID', '').trim();
    const callbackUrl = this.config.get<string>('WALLET_GATEWAY_CALLBACK_URL', '').trim();
    const sandbox = this.config.get<string>('ZARINPAL_SANDBOX', 'true').toLowerCase() !== 'false';
    if (!callbackUrl || (!sandbox && !callbackUrl.startsWith('https://'))) {
      throw new ServiceUnavailableException('نشانی بازگشت امن درگاه در تنظیمات تعریف نشده است.');
    }
    const apiBase = sandbox ? 'https://sandbox.zarinpal.com/pg/v4/payment' : 'https://api.zarinpal.com/pg/v4/payment';
    try {
      const response = await fetch(apiBase + '/request.json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          merchant_id: merchantId,
          amount: amountMinor,
          currency: 'IRR',
          callback_url: callbackUrl,
          description: payment.purpose === 'cart_checkout'
            ? `پرداخت سفارش دهات - ${String(payment.checkoutGroupId || payment._id)}`
            : `شارژ کیف پول دهات - ${String(payment._id)}`,
          metadata: {
            mobile: customer.mobile || undefined,
            email: customer.email || undefined,
            purpose: payment.purpose || 'wallet_topup',
            checkoutGroupId: payment.checkoutGroupId || undefined,
          },
        }),
        signal: AbortSignal.timeout(15000),
      });
      const payload: any = await response.json().catch(() => ({}));
      const authority = payload?.data?.authority;
      if (!response.ok || Number(payload?.data?.code) !== 100 || typeof authority !== 'string' || !authority.trim()) {
        const failureCode = String(payload?.errors?.code ?? payload?.data?.code ?? response.status);
        const failureMessage = String(payload?.errors?.message ?? payload?.data?.message ?? 'درخواست درگاه ناموفق بود.').slice(0, 500);
        await this.gatewayPayments.updateOne({ _id: payment._id, status: WalletGatewayPaymentStatus.INITIATING }, { $set: { status: WalletGatewayPaymentStatus.FAILED, failureCode, failureMessage } }).exec();
        throw new ServiceUnavailableException('ایجاد درخواست پرداخت در درگاه ناموفق بود.');
      }
      const redirectBase = sandbox ? 'https://sandbox.zarinpal.com/pg/StartPay/' : 'https://www.zarinpal.com/pg/StartPay/';
      const updated = await this.gatewayPayments.findOneAndUpdate(
        { _id: payment._id, status: WalletGatewayPaymentStatus.INITIATING },
        { $set: { authority, redirectUrl: redirectBase + encodeURIComponent(authority), status: WalletGatewayPaymentStatus.PENDING, initiatedAt: new Date() } },
        { returnDocument: 'after' },
      ).lean().exec();
      if (!updated) throw new ServiceUnavailableException('ثبت پاسخ درگاه ناموفق بود.');
      return { id: String(updated._id), status: updated.status, redirectUrl: updated.redirectUrl };
    } catch (error: any) {
      if (error instanceof ServiceUnavailableException) throw error;
      await this.gatewayPayments.updateOne({ _id: payment._id, status: WalletGatewayPaymentStatus.INITIATING }, { $set: { status: WalletGatewayPaymentStatus.FAILED, failureCode: 'NETWORK_ERROR', failureMessage: 'Gateway request could not be completed.' } }).exec();
      throw new ServiceUnavailableException('ارتباط با درگاه پرداخت برقرار نشد.');
    }
  }

  async getCustomerGatewayPayment(paymentId: string, customerId: string) {
    if (!Types.ObjectId.isValid(paymentId) || !Types.ObjectId.isValid(customerId)) {
      throw new NotFoundException('تراکنش پرداخت پیدا نشد.');
    }
    const payment: any = await this.gatewayPayments.findOne({
      _id: new Types.ObjectId(paymentId),
      customerId: new Types.ObjectId(customerId),
    }).lean().exec();
    if (!payment) throw new NotFoundException('تراکنش پرداخت برای حساب شما پیدا نشد.');
    return {
      id: String(payment._id),
      status: payment.status,
      amountMinor: payment.amountMinor,
      currencyCode: payment.currencyCode,
      createdAt: payment.createdAt,
      expiresAt: payment.expiresAt ?? null,
      verifiedAt: payment.verifiedAt ?? null,
      gatewayReference: payment.gatewayReference ?? null,
      failureMessage: payment.failureMessage ?? null,
      purpose: payment.purpose || 'wallet_topup',
      checkoutGroupId: payment.checkoutGroupId ?? null,
      merchant: payment.purpose === 'cart_checkout' ? 'دهات | پرداخت سفارش' : 'دهات | کیف پول مشتری',
      description: payment.purpose === 'cart_checkout' ? 'پرداخت سبد خرید؛ شارژ کیف پول و تسویه خودکار سفارش‌ها' : 'افزایش موجودی کیف پول ریالی',
      testMode: payment.provider === 'dehaat-test',
    };
  }

  async reconcileCustomerGatewayPayment(paymentId: string, customerId: string) {
    if (!Types.ObjectId.isValid(paymentId) || !Types.ObjectId.isValid(customerId)) {
      throw new NotFoundException('تراکنش پرداخت پیدا نشد.');
    }
    const payment: any = await this.gatewayPayments.findOne({
      _id: new Types.ObjectId(paymentId),
      customerId: new Types.ObjectId(customerId),
    }).lean().exec();
    if (!payment) throw new NotFoundException('تراکنش پرداخت برای حساب شما پیدا نشد.');
    if (payment.status === WalletGatewayPaymentStatus.PAID ||
        payment.provider !== 'zarinpal' ||
        !payment.authority ||
        ![WalletGatewayPaymentStatus.PENDING, WalletGatewayPaymentStatus.INITIATING].includes(payment.status)) {
      return this.getCustomerGatewayPayment(paymentId, customerId);
    }
    await this.handleGatewayCallback(String(payment.authority), 'OK');
    return this.getCustomerGatewayPayment(paymentId, customerId);
  }

  async getPaidCheckoutGatewayPayment(customerId: string, checkoutGroupId: string) {
    if (!Types.ObjectId.isValid(customerId) || !/^[A-Za-z0-9_-]{12,120}$/.test(checkoutGroupId)) {
      throw new BadRequestException('شناسه گروه خرید معتبر نیست.');
    }
    const ownerId = new Types.ObjectId(customerId);
    const pendingCandidates: any[] = await this.gatewayPayments.find({
      customerId: ownerId,
      purpose: 'cart_checkout',
      checkoutGroupId,
      currencyCode: 'IRR',
      status: { $in: [WalletGatewayPaymentStatus.PENDING, WalletGatewayPaymentStatus.INITIATING, WalletGatewayPaymentStatus.FAILED] },
      walletDepositAttemptKey: { $exists: true, $ne: null },
    }).sort({ createdAt: -1 }).limit(10).lean().exec();
    for (const pending of pendingCandidates) {
      const operationStatus = await this.wallets.getOperationStatus(String(pending.walletDepositAttemptKey)).catch(() => null);
      if (operationStatus === 'posted') {
        await this.gatewayPayments.updateOne(
          { _id: pending._id, status: { $in: [WalletGatewayPaymentStatus.PENDING, WalletGatewayPaymentStatus.INITIATING, WalletGatewayPaymentStatus.FAILED] } },
          { $set: { status: WalletGatewayPaymentStatus.PAID, verifiedAt: new Date(), failureCode: null, failureMessage: null } },
        ).exec();
      }
    }
    const payment: any = await this.gatewayPayments.findOne({
      customerId: ownerId,
      purpose: 'cart_checkout',
      checkoutGroupId,
      currencyCode: 'IRR',
      status: WalletGatewayPaymentStatus.PAID,
    }).sort({ verifiedAt: -1, createdAt: -1 }).select('_id amountMinor currencyCode provider status verifiedAt').lean().exec();
    return payment ? {
      id: String(payment._id),
      amountMinor: payment.amountMinor,
      currencyCode: payment.currencyCode,
      provider: payment.provider,
      status: payment.status,
      verifiedAt: payment.verifiedAt ?? null,
    } : null;
  }

  async getReusableCheckoutGatewayPayment(customerId: string, checkoutGroupId: string) {
    if (!Types.ObjectId.isValid(customerId) || !/^[A-Za-z0-9_-]{12,120}$/.test(checkoutGroupId)) {
      throw new BadRequestException('شناسه گروه خرید معتبر نیست.');
    }
    let payment: any = await this.gatewayPayments.findOne({
      customerId: new Types.ObjectId(customerId),
      purpose: 'cart_checkout',
      checkoutGroupId,
      status: { $in: [WalletGatewayPaymentStatus.PENDING, WalletGatewayPaymentStatus.INITIATING] },
    }).sort({ createdAt: -1 }).lean().exec();
    if (!payment) return null;
    if (payment.status === WalletGatewayPaymentStatus.INITIATING) {
      throw new ConflictException('درخواست پرداخت این سبد در حال پردازش است؛ چند لحظه بعد دوباره تلاش کنید.');
    }
    if (payment.expiresAt && new Date(payment.expiresAt).getTime() <= Date.now()) {
      await this.gatewayPayments.updateOne(
        { _id: payment._id, status: WalletGatewayPaymentStatus.PENDING },
        { $set: { status: WalletGatewayPaymentStatus.EXPIRED, failureCode: 'EXPIRED', failureMessage: 'مهلت پرداخت به پایان رسیده است.' } },
      ).exec();
      return null;
    }
    const redirectUrl = payment.provider === 'dehaat-test'
      ? '/payment/test-gateway/' + this.testGatewayToken(String(payment._id), String(payment.requestKey))
      : String(payment.redirectUrl || '');
    if (!redirectUrl) throw new ServiceUnavailableException('نشانی پرداخت قبلی قابل بازیابی نیست.');
    return {
      id: String(payment._id),
      amountMinor: payment.amountMinor,
      provider: payment.provider,
      redirectUrl,
    };
  }

  async getConfirmedCheckoutPayment(paymentId: string, customerId: string, checkoutGroupId: string) {
    if (!Types.ObjectId.isValid(paymentId) || !/^[A-Za-z0-9_-]{12,120}$/.test(checkoutGroupId)) {
      throw new NotFoundException('تراکنش پرداخت سبد خرید پیدا نشد.');
    }
    const payment: any = await this.gatewayPayments.findOne({
      _id: new Types.ObjectId(paymentId),
      customerId: new Types.ObjectId(customerId),
      purpose: 'cart_checkout',
      checkoutGroupId,
      currencyCode: 'IRR',
    }).lean().exec();
    if (!payment) throw new NotFoundException('تراکنش درگاه به این سبد خرید تعلق ندارد.');
    if (payment.status !== WalletGatewayPaymentStatus.PAID) {
      throw new ConflictException('پرداخت درگاه هنوز به‌صورت قطعی تأیید نشده است.');
    }
    await this.ownedWallet(String(payment.walletId), customerId);
    if (!Number.isSafeInteger(payment.amountMinor) || payment.amountMinor <= 0) {
      throw new ConflictException('مبلغ تراکنش درگاه معتبر نیست.');
    }
    return {
      id: String(payment._id),
      amountMinor: payment.amountMinor,
      currencyCode: payment.currencyCode,
      provider: payment.provider,
      checkoutGroupId: payment.checkoutGroupId,
    };
  }

  async getGatewayPaymentByAuthority(authority: string) {
    if (!authority || authority.length > 80) return null;
    const payment: any = await this.gatewayPayments.findOne({ authority }).select('_id purpose checkoutGroupId status').lean().exec();
    return payment ? { id: String(payment._id), purpose: payment.purpose, checkoutGroupId: payment.checkoutGroupId, status: payment.status } : null;
  }

  async listCustomerGatewayPayments(walletId: string, customerId: string, limit = 50) {
    await this.ownedWallet(walletId, customerId);
    const rows = await this.gatewayPayments.find({ walletId: new Types.ObjectId(walletId), customerId: new Types.ObjectId(customerId) })
      .sort({ createdAt: -1, _id: -1 }).limit(Math.min(100, Math.max(1, Number(limit) || 50))).lean().exec();
    return rows.map((row: any) => {
      const { requestFingerprint: _fingerprint, requestKey: _key, walletOperationId: _operationId,
        walletDepositAttemptKey: _depositKey, redirectUrl: _redirectUrl, ...safe } = row;
      return safe;
    });
  }

  async handleGatewayCallback(authority: string, status: string) {
    if (!authority || authority.length > 80) throw new BadRequestException('شناسه درگاه معتبر نیست.');
    let payment: any = await this.gatewayPayments.findOne({ authority }).exec();
    if (!payment) throw new NotFoundException('درخواست پرداخت پیدا نشد.');
    if (payment.status === WalletGatewayPaymentStatus.PAID) return { success: true, duplicate: true, payment: payment.toObject() };
    if (status.toUpperCase() !== 'OK') {
      const failed = await this.gatewayPayments.findOneAndUpdate(
        { _id: payment._id, status: { $in: [WalletGatewayPaymentStatus.PENDING, WalletGatewayPaymentStatus.INITIATING] } },
        { $set: { status: WalletGatewayPaymentStatus.FAILED, failureCode: 'CUSTOMER_CANCELLED', failureMessage: 'پرداخت توسط کاربر تکمیل نشد.' } },
        { returnDocument: 'after' },
      ).lean().exec();
      return { success: false, duplicate: false, payment: failed ?? payment.toObject() };
    }
    const merchantId = this.config.get<string>('ZARINPAL_MERCHANT_ID', '').trim();
    const sandbox = this.config.get<string>('ZARINPAL_SANDBOX', 'true').toLowerCase() !== 'false';
    if (!merchantId) throw new ServiceUnavailableException('تنظیمات درگاه پرداخت ناقص است.');
    const apiBase = sandbox ? 'https://sandbox.zarinpal.com/pg/v4/payment' : 'https://api.zarinpal.com/pg/v4/payment';
    const response = await fetch(apiBase + '/verify.json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ merchant_id: merchantId, amount: payment.amountMinor, authority }),
      signal: AbortSignal.timeout(15000),
    });
    const payload: any = await response.json().catch(() => ({}));
    const code = Number(payload?.data?.code);
    if (!response.ok || ![100, 101].includes(code)) {
      const failureCode = String(payload?.errors?.code ?? payload?.data?.code ?? response.status);
      const failureMessage = String(payload?.errors?.message ?? payload?.data?.message ?? 'تأیید پرداخت از سوی درگاه انجام نشد.').slice(0, 500);
      await this.gatewayPayments.updateOne({ _id: payment._id, status: { $ne: WalletGatewayPaymentStatus.PAID } }, { $set: { status: WalletGatewayPaymentStatus.FAILED, failureCode, failureMessage } }).exec();
      return { success: false, duplicate: false, payment: await this.gatewayPayments.findById(payment._id).lean().exec() };
    }
    let depositKey = String(payment.walletDepositAttemptKey || `wallet:zarinpal:${payment._id}:deposit:v1`);
    const operationStatus = payment.walletDepositAttemptKey
      ? await this.wallets.getOperationStatus(depositKey).catch(() => null)
      : null;

    if (payment.walletDepositAttemptKey && operationStatus === 'failed') {
      const previousKey = depositKey;
      const nextKey = `wallet:zarinpal:${payment._id}:deposit:${new Types.ObjectId()}`;
      const rotated: any = await this.gatewayPayments.findOneAndUpdate(
        { _id: payment._id, status: { $ne: WalletGatewayPaymentStatus.PAID }, walletDepositAttemptKey: previousKey },
        { $set: { walletDepositAttemptKey: nextKey, status: WalletGatewayPaymentStatus.INITIATING } },
        { returnDocument: 'after' },
      ).exec();
      if (rotated) {
        payment = rotated;
        depositKey = nextKey;
      } else {
        const latest: any = await this.gatewayPayments.findById(payment._id).exec();
        if (latest?.status === WalletGatewayPaymentStatus.PAID) {
          return { success: true, duplicate: true, payment: latest.toObject() };
        }
        if (!latest) throw new ServiceUnavailableException('وضعیت درخواست پرداخت قابل بازیابی نیست.');
        payment = latest;
        depositKey = String(latest.walletDepositAttemptKey || previousKey);
      }
    } else {
      const claimed: any = await this.gatewayPayments.findOneAndUpdate(
        {
          _id: payment._id,
          status: { $ne: WalletGatewayPaymentStatus.PAID },
          $or: [
            { walletDepositAttemptKey: { $exists: false } },
            { walletDepositAttemptKey: null },
            { walletDepositAttemptKey: depositKey },
          ],
        },
        { $set: { walletDepositAttemptKey: depositKey, status: WalletGatewayPaymentStatus.INITIATING } },
        { returnDocument: 'after' },
      ).exec();
      if (!claimed) {
        const latest: any = await this.gatewayPayments.findById(payment._id).exec();
        if (latest?.status === WalletGatewayPaymentStatus.PAID) {
          return { success: true, duplicate: true, payment: latest.toObject() };
        }
        if (!latest) throw new ServiceUnavailableException('وضعیت درخواست پرداخت قابل بازیابی نیست.');
        payment = latest;
        depositKey = String(latest.walletDepositAttemptKey || depositKey);
      } else {
        payment = claimed;
        depositKey = String(claimed.walletDepositAttemptKey || depositKey);
      }
    }
    const document: any = await this.wallets.deposit(
      String(payment.walletId), payment.amountMinor, depositKey,
      {
        description: payment.purpose === 'cart_checkout' ? 'تأمین وجه سفارش از طریق درگاه اینترنتی زرین‌پال' : 'شارژ کیف پول از طریق درگاه اینترنتی زرین‌پال',
        referenceType: 'wallet_gateway_payment',
        referenceId: String(payment._id),
        metadata: {
          provider: 'zarinpal', authority, gatewayReference: String(payload?.data?.ref_id ?? ''),
          purpose: payment.purpose || 'wallet_topup',
          checkoutGroupId: payment.checkoutGroupId ?? null,
        },
      },
      { actorType: 'service' },
    );
    const updated = await this.gatewayPayments.findOneAndUpdate(
      { _id: payment._id, status: { $ne: WalletGatewayPaymentStatus.PAID } },
      { $set: {
        status: WalletGatewayPaymentStatus.PAID,
        gatewayReference: String(payload?.data?.ref_id ?? ''),
        maskedCardPan: String(payload?.data?.card_pan ?? '').slice(0, 30) || undefined,
        verifiedAt: new Date(),
        walletOperationId: this.objectId(document?.operationId),
        failureCode: null,
        failureMessage: null,
      } },
      { returnDocument: 'after' },
    ).lean().exec();
    return { success: true, duplicate: false, payment: updated };
  }

  async listCustomerTopUps(walletId: string, customerId: string) {
    const [cardTransfers, gatewayPayments] = await Promise.all([
      this.listCustomerCardTransfers(walletId, customerId, 100),
      this.listCustomerGatewayPayments(walletId, customerId, 100),
    ]);
    return {
      cardTransfers,
      gatewayPayments,
    };
  }
}

