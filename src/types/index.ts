export interface Partner {
  id: 'partner1' | 'partner2' | string;
  name: string;
  colorBadge: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  size: string;
  color: string;
  costPrice: number;
  salePrice: number;
  stock: number;
  minStockAlert: number;
  partnerId: 'partner1' | 'partner2';
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  name: string;
  dni: string;
  phone: string;
  email?: string;
  address?: string;
  notes?: string;
  creditLimit: number;
  currentAccountBalance: number; // > 0: customer owes money; < 0: customer has positive balance
  createdAt: string;
}

export interface SaleItem {
  productId: string;
  productName: string;
  sku: string;
  size: string;
  color: string;
  partnerId: 'partner1' | 'partner2';
  quantity: number;
  unitCost: number;
  unitPrice: number;
  subtotal: number;
}

export type DeliveryPaymentMethod =
  | 'efectivo'
  | 'tarjeta_debito'
  | 'tarjeta_credito'
  | 'transferencia';

export type PaymentMethod =
  | DeliveryPaymentMethod
  | 'cuenta_corriente'
  | 'mixto';

export interface Sale {
  id: string;
  receiptNumber: string;
  date: string; // ISO
  customerId?: string;
  customerName: string;
  items: SaleItem[];
  totalAmount: number;
  totalCost: number;
  paymentMethod: PaymentMethod;
  partialPaymentMethod?: DeliveryPaymentMethod;
  status: 'completada' | 'a_cuenta' | 'parcial';
  amountPaid: number;
  amountToAccount: number;
  // Allocation of the collected cash to each partner
  collectedPartner1: number;
  collectedPartner2: number;
  // Breakdown of garment value per partner in this sale
  partner1Subtotal: number;
  partner2Subtotal: number;
  notes?: string;
}

export interface CustomerLedgerEntry {
  id: string;
  customerId: string;
  date: string;
  type: 'cargo' | 'pago' | 'ajuste';
  concept: string;
  amount: number; // positive number
  saleId?: string;
  // Split of this payment between partners
  partner1Allocated: number;
  partner2Allocated: number;
  paymentMethod?: string;
  notes?: string;
}

export interface AppConfig {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  storeLogo?: string;
  currency: string;
  partner1: {
    id: 'partner1';
    name: string;
  };
  partner2: {
    id: 'partner2';
    name: string;
  };
}

export interface Supplier {
  id: string;
  name: string;
  cuit?: string;
  phone: string;
  email?: string;
  address?: string;
  category: string;
  partnerId: 'partner1' | 'partner2' | 'shared';
  balanceOwed: number; // > 0: store owes supplier
  notes?: string;
  createdAt: string;
}

export interface SupplierMovement {
  id: string;
  supplierId: string;
  date: string;
  type: 'compra' | 'pago';
  invoiceNumber?: string;
  concept: string;
  amount: number;
  partnerId: 'partner1' | 'partner2';
  paymentMethod?: string;
  notes?: string;
}

export interface CashMovement {
  id: string;
  date: string;
  type: 'ingreso' | 'egreso';
  concept: string;
  amount: number;
  partnerId: 'partner1' | 'partner2' | 'shared';
  notes?: string;
}

export interface CashShift {
  id: string;
  openedAt: string;
  closedAt?: string;
  status: 'abierta' | 'cerrada';
  openedBy: string;
  openingCash: number;
  movements: CashMovement[];
  // Recorded on close:
  expectedCash?: number;
  countedCash?: number;
  difference?: number;
  totalCashSales?: number;
  totalAccountCashPayments?: number;
  totalTransfer?: number;
  totalCard?: number;
  partner1CashNet?: number;
  partner2CashNet?: number;
  notes?: string;
}

export type WriteOffReason = 'falla' | 'uso_propio' | 'perdida_robo' | 'otro';

export interface StockWriteOff {
  id: string;
  date: string;
  productId: string;
  productName: string;
  sku: string;
  size: string;
  color: string;
  partnerId: 'partner1' | 'partner2';
  quantity: number;
  unitCost: number;
  totalCost: number;
  reason: WriteOffReason;
  takenBy?: string;
  notes?: string;
}
