import { relations } from 'drizzle-orm';
import {
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const storeConfigs = pgTable('store_configs', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  storeName: text('store_name').notNull(),
  storeAddress: text('store_address').notNull(),
  storePhone: text('store_phone').notNull(),
  storeLogo: text('store_logo'),
  currency: text('currency').notNull().default('$'),
  partner1Name: text('partner1_name').notNull().default('Luciano'),
  partner2Name: text('partner2_name').notNull().default('Martín (Socio 2)'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const products = pgTable(
  'products',
  {
    pk: serial('pk').primaryKey(),
    id: text('id').notNull(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    sku: text('sku').notNull(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    size: text('size').notNull(),
    color: text('color').notNull(),
    costPrice: doublePrecision('cost_price').notNull(),
    salePrice: doublePrecision('sale_price').notNull(),
    stock: integer('stock').notNull(),
    minStockAlert: integer('min_stock_alert').notNull(),
    partnerId: text('partner_id').notNull(),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [uniqueIndex('products_user_id_idx').on(table.userUid, table.id)]
);

export const customers = pgTable(
  'customers',
  {
    pk: serial('pk').primaryKey(),
    id: text('id').notNull(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    dni: text('dni').notNull(),
    phone: text('phone').notNull(),
    email: text('email'),
    address: text('address'),
    notes: text('notes'),
    creditLimit: doublePrecision('credit_limit').notNull().default(150000),
    currentAccountBalance: doublePrecision('current_account_balance').notNull().default(0),
    createdAt: text('created_at').notNull(),
  },
  (table) => [uniqueIndex('customers_user_id_idx').on(table.userUid, table.id)]
);

export const sales = pgTable(
  'sales',
  {
    pk: serial('pk').primaryKey(),
    id: text('id').notNull(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    receiptNumber: text('receipt_number').notNull(),
    date: text('date').notNull(),
    customerId: text('customer_id'),
    customerName: text('customer_name').notNull(),
    totalAmount: doublePrecision('total_amount').notNull(),
    totalCost: doublePrecision('total_cost').notNull(),
    paymentMethod: text('payment_method').notNull(),
    partialPaymentMethod: text('partial_payment_method'),
    status: text('status').notNull(),
    amountPaid: doublePrecision('amount_paid').notNull(),
    amountToAccount: doublePrecision('amount_to_account').notNull(),
    collectedPartner1: doublePrecision('collected_partner1').notNull(),
    collectedPartner2: doublePrecision('collected_partner2').notNull(),
    partner1Subtotal: doublePrecision('partner1_subtotal').notNull(),
    partner2Subtotal: doublePrecision('partner2_subtotal').notNull(),
    notes: text('notes'),
  },
  (table) => [uniqueIndex('sales_user_id_idx').on(table.userUid, table.id)]
);

export const saleItems = pgTable('sale_items', {
  pk: serial('pk').primaryKey(),
  salePk: integer('sale_pk')
    .references(() => sales.pk, { onDelete: 'cascade' })
    .notNull(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  productId: text('product_id').notNull(),
  productName: text('product_name').notNull(),
  sku: text('sku').notNull(),
  size: text('size').notNull(),
  color: text('color').notNull(),
  partnerId: text('partner_id').notNull(),
  quantity: integer('quantity').notNull(),
  unitCost: doublePrecision('unit_cost').notNull(),
  unitPrice: doublePrecision('unit_price').notNull(),
  subtotal: doublePrecision('subtotal').notNull(),
});

export const customerLedger = pgTable(
  'customer_ledger',
  {
    pk: serial('pk').primaryKey(),
    id: text('id').notNull(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    customerId: text('customer_id').notNull(),
    date: text('date').notNull(),
    type: text('type').notNull(),
    concept: text('concept').notNull(),
    amount: doublePrecision('amount').notNull(),
    saleId: text('sale_id'),
    partner1Allocated: doublePrecision('partner1_allocated').notNull().default(0),
    partner2Allocated: doublePrecision('partner2_allocated').notNull().default(0),
    paymentMethod: text('payment_method'),
    notes: text('notes'),
  },
  (table) => [uniqueIndex('ledger_user_id_idx').on(table.userUid, table.id)]
);

export const suppliers = pgTable(
  'suppliers',
  {
    pk: serial('pk').primaryKey(),
    id: text('id').notNull(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    cuit: text('cuit'),
    phone: text('phone').notNull(),
    email: text('email'),
    address: text('address'),
    category: text('category').notNull(),
    partnerId: text('partner_id').notNull(),
    balanceOwed: doublePrecision('balance_owed').notNull().default(0),
    notes: text('notes'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [uniqueIndex('suppliers_user_id_idx').on(table.userUid, table.id)]
);

export const supplierMovements = pgTable(
  'supplier_movements',
  {
    pk: serial('pk').primaryKey(),
    id: text('id').notNull(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    supplierId: text('supplier_id').notNull(),
    date: text('date').notNull(),
    type: text('type').notNull(),
    invoiceNumber: text('invoice_number'),
    concept: text('concept').notNull(),
    amount: doublePrecision('amount').notNull(),
    partnerId: text('partner_id').notNull(),
    paymentMethod: text('payment_method'),
    notes: text('notes'),
  },
  (table) => [uniqueIndex('sup_movements_user_id_idx').on(table.userUid, table.id)]
);

export const cashShifts = pgTable(
  'cash_shifts',
  {
    pk: serial('pk').primaryKey(),
    id: text('id').notNull(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    openedAt: text('opened_at').notNull(),
    closedAt: text('closed_at'),
    status: text('status').notNull(),
    openedBy: text('opened_by').notNull(),
    openingCash: doublePrecision('opening_cash').notNull(),
    expectedCash: doublePrecision('expected_cash'),
    countedCash: doublePrecision('counted_cash'),
    difference: doublePrecision('difference'),
    totalCashSales: doublePrecision('total_cash_sales'),
    totalAccountCashPayments: doublePrecision('total_account_cash_payments'),
    totalTransfer: doublePrecision('total_transfer'),
    totalCard: doublePrecision('total_card'),
    partner1CashNet: doublePrecision('partner1_cash_net'),
    partner2CashNet: doublePrecision('partner2_cash_net'),
    notes: text('notes'),
  },
  (table) => [uniqueIndex('cash_shifts_user_id_idx').on(table.userUid, table.id)]
);

export const cashMovements = pgTable(
  'cash_movements',
  {
    pk: serial('pk').primaryKey(),
    id: text('id').notNull(),
    shiftPk: integer('shift_pk')
      .references(() => cashShifts.pk, { onDelete: 'cascade' })
      .notNull(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    date: text('date').notNull(),
    type: text('type').notNull(),
    concept: text('concept').notNull(),
    amount: doublePrecision('amount').notNull(),
    partnerId: text('partner_id').notNull(),
    notes: text('notes'),
  },
  (table) => [uniqueIndex('cash_movements_user_id_idx').on(table.userUid, table.id)]
);

export const cloudBackups = pgTable(
  'cloud_backups',
  {
    pk: serial('pk').primaryKey(),
    id: text('id').notNull(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    label: text('label').notNull(),
    createdAt: text('created_at').notNull(),
    summaryJson: text('summary_json').notNull(),
    snapshotJson: text('snapshot_json').notNull(),
  },
  (table) => [uniqueIndex('cloud_backups_user_id_idx').on(table.userUid, table.id)]
);

export const apiTokens = pgTable(
  'api_tokens',
  {
    pk: serial('pk').primaryKey(),
    id: text('id').notNull(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    scope: text('scope').notNull().default('read_write'),
    tokenPrefix: text('token_prefix').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    createdAt: text('created_at').notNull(),
    lastUsedAt: text('last_used_at'),
  },
  (table) => [uniqueIndex('api_tokens_user_id_idx').on(table.userUid, table.id)]
);

export const stockWriteOffs = pgTable(
  'stock_write_offs',
  {
    pk: serial('pk').primaryKey(),
    id: text('id').notNull(),
    userUid: text('user_uid')
      .references(() => users.uid, { onDelete: 'cascade' })
      .notNull(),
    date: text('date').notNull(),
    productId: text('product_id').notNull(),
    productName: text('product_name').notNull(),
    sku: text('sku').notNull(),
    size: text('size').notNull(),
    color: text('color').notNull(),
    partnerId: text('partner_id').notNull(),
    quantity: integer('quantity').notNull(),
    unitCost: doublePrecision('unit_cost').notNull(),
    totalCost: doublePrecision('total_cost').notNull(),
    reason: text('reason').notNull(),
    takenBy: text('taken_by'),
    notes: text('notes'),
  },
  (table) => [uniqueIndex('stock_write_offs_user_id_idx').on(table.userUid, table.id)]
);

export const usersRelations = relations(users, ({ many, one }) => ({
  config: one(storeConfigs, {
    fields: [users.uid],
    references: [storeConfigs.userUid],
  }),
  products: many(products),
  customers: many(customers),
  sales: many(sales),
  suppliers: many(suppliers),
  cashShifts: many(cashShifts),
  cloudBackups: many(cloudBackups),
  apiTokens: many(apiTokens),
  stockWriteOffs: many(stockWriteOffs),
}));

export const salesRelations = relations(sales, ({ one, many }) => ({
  owner: one(users, {
    fields: [sales.userUid],
    references: [users.uid],
  }),
  items: many(saleItems),
}));

export const saleItemsRelations = relations(saleItems, ({ one }) => ({
  sale: one(sales, {
    fields: [saleItems.salePk],
    references: [sales.pk],
  }),
}));

export const cashShiftsRelations = relations(cashShifts, ({ one, many }) => ({
  owner: one(users, {
    fields: [cashShifts.userUid],
    references: [users.uid],
  }),
  movements: many(cashMovements),
}));

export const cashMovementsRelations = relations(cashMovements, ({ one }) => ({
  shift: one(cashShifts, {
    fields: [cashMovements.shiftPk],
    references: [cashShifts.pk],
  }),
}));
