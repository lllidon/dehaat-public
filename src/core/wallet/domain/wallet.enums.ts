export enum WalletOwnerType { CUSTOMER='customer', ORGANIZATION='organization', DRIVER='driver', PLATFORM='platform', EXTERNAL='external' }
export enum WalletStatus { ACTIVE='active', FROZEN='frozen', CLOSED='closed' }
export enum WalletOperationType { DEPOSIT='deposit', WITHDRAWAL='withdrawal', TRANSFER='transfer', RESERVE='reserve', RELEASE='release', CAPTURE='capture', ADJUSTMENT='adjustment', FX_TRANSFER='fx_transfer', MARKETPLACE_PAYMENT='marketplace_payment', PRODUCER_SALE_SETTLEMENT='producer_sale_settlement', DRIVER_FREIGHT_SETTLEMENT='driver_freight_settlement' }
export enum WalletOperationStatus { PENDING='pending', POSTED='posted', FAILED='failed' }
export enum WalletDocumentType { DEPOSIT='deposit', WITHDRAWAL='withdrawal', TRANSFER='transfer', RESERVATION='reservation', RESERVATION_RELEASE='reservation_release', RESERVATION_CAPTURE='reservation_capture', ADJUSTMENT='adjustment', FX_TRANSFER='fx_transfer', MARKETPLACE_PAYMENT='marketplace_payment', PRODUCER_SALE_SETTLEMENT='producer_sale_settlement', DRIVER_FREIGHT_SETTLEMENT='driver_freight_settlement' }
export enum WalletAccountType { ASSET='asset', LIABILITY='liability', EQUITY='equity', INCOME='income', EXPENSE='expense' }
export enum WalletWithdrawalStatus { PENDING='pending', PAID='paid', REJECTED='rejected' }
export enum WalletDepositRequestStatus { PENDING='pending', APPROVED='approved', REJECTED='rejected' }
export enum WalletGatewayPaymentStatus { INITIATING='initiating', PENDING='pending', PAID='paid', FAILED='failed', CANCELLED='cancelled', EXPIRED='expired' }

