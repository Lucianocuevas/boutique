import crypto from 'node:crypto';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from './index.ts';
import {
  apiTokens,
  cashMovements,
  cashShifts,
  cloudBackups,
  customerLedger,
  customers,
  products,
  saleItems,
  sales,
  stockWriteOffs,
  storeConfigs,
  supplierMovements,
  suppliers,
} from './schema.ts';
import {
  initialCashShifts,
  initialConfig,
  initialCustomerLedger,
  initialCustomers,
  initialProducts,
  initialSales,
  initialSupplierMovements,
  initialSuppliers,
} from '../data/initialData.ts';
import type {
  AppConfig,
  CashMovement,
  CashShift,
  Customer,
  CustomerLedgerEntry,
  DeliveryPaymentMethod,
  PaymentMethod,
  Product,
  Sale,
  SaleItem,
  StockWriteOff,
  Supplier,
  SupplierMovement,
  WriteOffReason,
} from '../types/index.ts';

export interface StoreBundle {
  config: AppConfig;
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  customerLedger: CustomerLedgerEntry[];
  suppliers: Supplier[];
  supplierMovements: SupplierMovement[];
  cashShifts: CashShift[];
  stockWriteOffs?: StockWriteOff[];
}

const mapConfigRow = (row: typeof storeConfigs.$inferSelect): AppConfig => ({
  storeName: row.storeName,
  storeAddress: row.storeAddress,
  storePhone: row.storePhone,
  storeLogo: row.storeLogo || undefined,
  currency: row.currency,
  partner1: { id: 'partner1', name: row.partner1Name },
  partner2: { id: 'partner2', name: row.partner2Name },
});

const sanitizeCsvCell = (value: string | number | undefined | null): string => {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
};

async function insertBundleInTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  userUid: string,
  bundle: StoreBundle
) {
  await tx.insert(storeConfigs).values({
    userUid,
    storeName: bundle.config.storeName || 'Boutique',
    storeAddress: bundle.config.storeAddress || '',
    storePhone: bundle.config.storePhone || '',
    storeLogo: bundle.config.storeLogo || null,
    currency: bundle.config.currency || '$',
    partner1Name: bundle.config.partner1?.name || 'Socio 1',
    partner2Name: bundle.config.partner2?.name || 'Socio 2',
    updatedAt: new Date(),
  });

  if (bundle.products.length > 0) {
    await tx.insert(products).values(
      bundle.products.map((p) => ({
        id: p.id,
        userUid,
        sku: p.sku,
        name: p.name,
        category: p.category,
        size: p.size,
        color: p.color,
        costPrice: Number(p.costPrice) || 0,
        salePrice: Number(p.salePrice) || 0,
        stock: Number(p.stock) || 0,
        minStockAlert: Number(p.minStockAlert) || 0,
        partnerId: p.partnerId === 'partner2' ? 'partner2' : 'partner1',
        createdAt: p.createdAt || new Date().toISOString(),
        updatedAt: p.updatedAt || new Date().toISOString(),
      }))
    );
  }

  if (bundle.customers.length > 0) {
    await tx.insert(customers).values(
      bundle.customers.map((c) => ({
        id: c.id,
        userUid,
        name: c.name,
        dni: c.dni,
        phone: c.phone,
        email: c.email || null,
        address: c.address || null,
        notes: c.notes || null,
        creditLimit: Number(c.creditLimit) || 0,
        currentAccountBalance: Number(c.currentAccountBalance) || 0,
        createdAt: c.createdAt || new Date().toISOString(),
      }))
    );
  }

  for (const s of bundle.sales) {
    const [insertedSale] = await tx
      .insert(sales)
      .values({
        id: s.id,
        userUid,
        receiptNumber: s.receiptNumber,
        date: s.date,
        customerId: s.customerId || null,
        customerName: s.customerName,
        totalAmount: Number(s.totalAmount) || 0,
        totalCost: Number(s.totalCost) || 0,
        paymentMethod: s.paymentMethod,
        partialPaymentMethod: s.partialPaymentMethod || null,
        status: s.status,
        amountPaid: Number(s.amountPaid) || 0,
        amountToAccount: Number(s.amountToAccount) || 0,
        collectedPartner1: Number(s.collectedPartner1) || 0,
        collectedPartner2: Number(s.collectedPartner2) || 0,
        partner1Subtotal: Number(s.partner1Subtotal) || 0,
        partner2Subtotal: Number(s.partner2Subtotal) || 0,
        notes: s.notes || null,
      })
      .returning({ pk: sales.pk });

    if (s.items && s.items.length > 0) {
      await tx.insert(saleItems).values(
        s.items.map((it) => ({
          salePk: insertedSale.pk,
          userUid,
          productId: it.productId,
          productName: it.productName,
          sku: it.sku,
          size: it.size,
          color: it.color,
          partnerId: it.partnerId === 'partner2' ? 'partner2' : 'partner1',
          quantity: Number(it.quantity) || 1,
          unitCost: Number(it.unitCost) || 0,
          unitPrice: Number(it.unitPrice) || 0,
          subtotal: Number(it.subtotal) || 0,
        }))
      );
    }
  }

  if (bundle.customerLedger.length > 0) {
    await tx.insert(customerLedger).values(
      bundle.customerLedger.map((l) => ({
        id: l.id,
        userUid,
        customerId: l.customerId,
        date: l.date,
        type: l.type,
        concept: l.concept,
        amount: Number(l.amount) || 0,
        saleId: l.saleId || null,
        partner1Allocated: Number(l.partner1Allocated) || 0,
        partner2Allocated: Number(l.partner2Allocated) || 0,
        paymentMethod: l.paymentMethod || null,
        notes: l.notes || null,
      }))
    );
  }

  if (bundle.suppliers.length > 0) {
    await tx.insert(suppliers).values(
      bundle.suppliers.map((sup) => ({
        id: sup.id,
        userUid,
        name: sup.name,
        cuit: sup.cuit || null,
        phone: sup.phone,
        email: sup.email || null,
        address: sup.address || null,
        category: sup.category,
        partnerId: sup.partnerId,
        balanceOwed: Number(sup.balanceOwed) || 0,
        notes: sup.notes || null,
        createdAt: sup.createdAt || new Date().toISOString(),
      }))
    );
  }

  if (bundle.supplierMovements.length > 0) {
    await tx.insert(supplierMovements).values(
      bundle.supplierMovements.map((m) => ({
        id: m.id,
        userUid,
        supplierId: m.supplierId,
        date: m.date,
        type: m.type,
        invoiceNumber: m.invoiceNumber || null,
        concept: m.concept,
        amount: Number(m.amount) || 0,
        partnerId: m.partnerId === 'partner2' ? 'partner2' : 'partner1',
        paymentMethod: m.paymentMethod || null,
        notes: m.notes || null,
      }))
    );
  }

  for (const sh of bundle.cashShifts) {
    const [insertedShift] = await tx
      .insert(cashShifts)
      .values({
        id: sh.id,
        userUid,
        openedAt: sh.openedAt,
        closedAt: sh.closedAt || null,
        status: sh.status,
        openedBy: sh.openedBy,
        openingCash: Number(sh.openingCash) || 0,
        expectedCash: sh.expectedCash ?? null,
        countedCash: sh.countedCash ?? null,
        difference: sh.difference ?? null,
        totalCashSales: sh.totalCashSales ?? null,
        totalAccountCashPayments: sh.totalAccountCashPayments ?? null,
        totalTransfer: sh.totalTransfer ?? null,
        totalCard: sh.totalCard ?? null,
        partner1CashNet: sh.partner1CashNet ?? null,
        partner2CashNet: sh.partner2CashNet ?? null,
        notes: sh.notes || null,
      })
      .returning({ pk: cashShifts.pk });

    if (sh.movements && sh.movements.length > 0) {
      await tx.insert(cashMovements).values(
        sh.movements.map((mv) => ({
          id: mv.id,
          shiftPk: insertedShift.pk,
          userUid,
          date: mv.date,
          type: mv.type,
          concept: mv.concept,
          amount: Number(mv.amount) || 0,
          partnerId: mv.partnerId,
          notes: mv.notes || null,
        }))
      );
    }
  }

  if (bundle.stockWriteOffs && bundle.stockWriteOffs.length > 0) {
    await tx.insert(stockWriteOffs).values(
      bundle.stockWriteOffs.map((w) => ({
        id: w.id,
        userUid,
        date: w.date,
        productId: w.productId,
        productName: w.productName,
        sku: w.sku,
        size: w.size,
        color: w.color,
        partnerId: w.partnerId === 'partner2' ? 'partner2' : 'partner1',
        quantity: Math.max(1, Number(w.quantity) || 1),
        unitCost: Number(w.unitCost) || 0,
        totalCost: Number(w.totalCost) || 0,
        reason: w.reason,
        takenBy: w.takenBy || null,
        notes: w.notes || null,
      }))
    );
  }
}

export async function loadOrInitializeStoreBundle(userUid: string): Promise<StoreBundle> {
  try {
    let [cfgRow] = await db
      .select()
      .from(storeConfigs)
      .where(eq(storeConfigs.userUid, userUid))
      .limit(1);

    if (!cfgRow) {
      await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(storeConfigs)
          .where(eq(storeConfigs.userUid, userUid))
          .limit(1);
        if (!existing) {
          await insertBundleInTx(tx, userUid, {
            config: initialConfig,
            products: initialProducts,
            customers: initialCustomers,
            sales: initialSales,
            customerLedger: initialCustomerLedger,
            suppliers: initialSuppliers,
            supplierMovements: initialSupplierMovements,
            cashShifts: initialCashShifts,
          });
        }
      });

      [cfgRow] = await db
        .select()
        .from(storeConfigs)
        .where(eq(storeConfigs.userUid, userUid))
        .limit(1);
    }

    const [
      productRows,
      customerRows,
      saleRows,
      ledgerRows,
      supplierRows,
      supplierMovementRows,
      shiftRows,
      writeOffRows,
    ] = await Promise.all([
      db.select().from(products).where(eq(products.userUid, userUid)).orderBy(desc(products.pk)),
      db.select().from(customers).where(eq(customers.userUid, userUid)).orderBy(desc(customers.pk)),
      db.select().from(sales).where(eq(sales.userUid, userUid)).orderBy(desc(sales.pk)),
      db
        .select()
        .from(customerLedger)
        .where(eq(customerLedger.userUid, userUid))
        .orderBy(desc(customerLedger.pk)),
      db.select().from(suppliers).where(eq(suppliers.userUid, userUid)).orderBy(desc(suppliers.pk)),
      db
        .select()
        .from(supplierMovements)
        .where(eq(supplierMovements.userUid, userUid))
        .orderBy(desc(supplierMovements.pk)),
      db.select().from(cashShifts).where(eq(cashShifts.userUid, userUid)).orderBy(desc(cashShifts.pk)),
      db
        .select()
        .from(stockWriteOffs)
        .where(eq(stockWriteOffs.userUid, userUid))
        .orderBy(desc(stockWriteOffs.pk)),
    ]);

    const salePks = saleRows.map((s) => s.pk);
    const saleItemRows =
      salePks.length > 0
        ? await db.select().from(saleItems).where(inArray(saleItems.salePk, salePks))
        : [];

    const shiftPks = shiftRows.map((sh) => sh.pk);
    const cashMovementRows =
      shiftPks.length > 0
        ? await db
            .select()
            .from(cashMovements)
            .where(inArray(cashMovements.shiftPk, shiftPks))
            .orderBy(desc(cashMovements.pk))
        : [];

    const itemsBySalePk = new Map<number, SaleItem[]>();
    for (const item of saleItemRows) {
      const list = itemsBySalePk.get(item.salePk) || [];
      list.push({
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        size: item.size,
        color: item.color,
        partnerId: item.partnerId === 'partner2' ? 'partner2' : 'partner1',
        quantity: item.quantity,
        unitCost: item.unitCost,
        unitPrice: item.unitPrice,
        subtotal: item.subtotal,
      });
      itemsBySalePk.set(item.salePk, list);
    }

    const movementsByShiftPk = new Map<number, CashMovement[]>();
    for (const mv of cashMovementRows) {
      const list = movementsByShiftPk.get(mv.shiftPk) || [];
      list.push({
        id: mv.id,
        date: mv.date,
        type: mv.type === 'egreso' ? 'egreso' : 'ingreso',
        concept: mv.concept,
        amount: mv.amount,
        partnerId:
          mv.partnerId === 'partner1' || mv.partnerId === 'partner2' ? mv.partnerId : 'shared',
        notes: mv.notes || undefined,
      });
      movementsByShiftPk.set(mv.shiftPk, list);
    }

    return {
      config: cfgRow ? mapConfigRow(cfgRow) : initialConfig,
      products: productRows.map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        size: p.size,
        color: p.color,
        costPrice: p.costPrice,
        salePrice: p.salePrice,
        stock: p.stock,
        minStockAlert: p.minStockAlert,
        partnerId: p.partnerId === 'partner2' ? 'partner2' : 'partner1',
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      })),
      customers: customerRows.map((c) => ({
        id: c.id,
        name: c.name,
        dni: c.dni,
        phone: c.phone,
        email: c.email || undefined,
        address: c.address || undefined,
        notes: c.notes || undefined,
        creditLimit: c.creditLimit,
        currentAccountBalance: c.currentAccountBalance,
        createdAt: c.createdAt,
      })),
      sales: saleRows.map((s) => ({
        id: s.id,
        receiptNumber: s.receiptNumber,
        date: s.date,
        customerId: s.customerId || undefined,
        customerName: s.customerName,
        items: itemsBySalePk.get(s.pk) || [],
        totalAmount: s.totalAmount,
        totalCost: s.totalCost,
        paymentMethod: s.paymentMethod as PaymentMethod,
        partialPaymentMethod: (s.partialPaymentMethod as DeliveryPaymentMethod) || undefined,
        status: (s.status as Sale['status']) || 'completada',
        amountPaid: s.amountPaid,
        amountToAccount: s.amountToAccount,
        collectedPartner1: s.collectedPartner1,
        collectedPartner2: s.collectedPartner2,
        partner1Subtotal: s.partner1Subtotal,
        partner2Subtotal: s.partner2Subtotal,
        notes: s.notes || undefined,
      })),
      customerLedger: ledgerRows.map((l) => ({
        id: l.id,
        customerId: l.customerId,
        date: l.date,
        type: l.type === 'pago' ? 'pago' : l.type === 'ajuste' ? 'ajuste' : 'cargo',
        concept: l.concept,
        amount: l.amount,
        saleId: l.saleId || undefined,
        partner1Allocated: l.partner1Allocated,
        partner2Allocated: l.partner2Allocated,
        paymentMethod: l.paymentMethod || undefined,
        notes: l.notes || undefined,
      })),
      suppliers: supplierRows.map((sup) => ({
        id: sup.id,
        name: sup.name,
        cuit: sup.cuit || undefined,
        phone: sup.phone,
        email: sup.email || undefined,
        address: sup.address || undefined,
        category: sup.category,
        partnerId:
          sup.partnerId === 'partner1' || sup.partnerId === 'partner2'
            ? sup.partnerId
            : 'shared',
        balanceOwed: sup.balanceOwed,
        notes: sup.notes || undefined,
        createdAt: sup.createdAt,
      })),
      supplierMovements: supplierMovementRows.map((m) => ({
        id: m.id,
        supplierId: m.supplierId,
        date: m.date,
        type: m.type === 'pago' ? 'pago' : 'compra',
        invoiceNumber: m.invoiceNumber || undefined,
        concept: m.concept,
        amount: m.amount,
        partnerId: m.partnerId === 'partner2' ? 'partner2' : 'partner1',
        paymentMethod: m.paymentMethod || undefined,
        notes: m.notes || undefined,
      })),
      cashShifts: shiftRows.map((sh) => ({
        id: sh.id,
        openedAt: sh.openedAt,
        closedAt: sh.closedAt || undefined,
        status: sh.status === 'cerrada' ? 'cerrada' : 'abierta',
        openedBy: sh.openedBy,
        openingCash: sh.openingCash,
        movements: movementsByShiftPk.get(sh.pk) || [],
        expectedCash: sh.expectedCash ?? undefined,
        countedCash: sh.countedCash ?? undefined,
        difference: sh.difference ?? undefined,
        totalCashSales: sh.totalCashSales ?? undefined,
        totalAccountCashPayments: sh.totalAccountCashPayments ?? undefined,
        totalTransfer: sh.totalTransfer ?? undefined,
        totalCard: sh.totalCard ?? undefined,
        partner1CashNet: sh.partner1CashNet ?? undefined,
        partner2CashNet: sh.partner2CashNet ?? undefined,
        notes: sh.notes || undefined,
      })),
      stockWriteOffs: writeOffRows.map((w) => ({
        id: w.id,
        date: w.date,
        productId: w.productId,
        productName: w.productName,
        sku: w.sku,
        size: w.size,
        color: w.color,
        partnerId: w.partnerId === 'partner2' ? 'partner2' : 'partner1',
        quantity: w.quantity,
        unitCost: w.unitCost,
        totalCost: w.totalCost,
        reason: (w.reason as WriteOffReason) || 'falla',
        takenBy: w.takenBy || undefined,
        notes: w.notes || undefined,
      })),
    };
  } catch (error) {
    console.error('Failed to load store bundle:', error);
    throw new Error('Error al cargar los datos de la base en la nube.', { cause: error });
  }
}

export async function replaceStoreBundle(userUid: string, bundle: StoreBundle): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      await tx.delete(saleItems).where(eq(saleItems.userUid, userUid));
      await tx.delete(sales).where(eq(sales.userUid, userUid));
      await tx.delete(stockWriteOffs).where(eq(stockWriteOffs.userUid, userUid));
      await tx.delete(cashMovements).where(eq(cashMovements.userUid, userUid));
      await tx.delete(cashShifts).where(eq(cashShifts.userUid, userUid));
      await tx.delete(customerLedger).where(eq(customerLedger.userUid, userUid));
      await tx.delete(customers).where(eq(customers.userUid, userUid));
      await tx.delete(products).where(eq(products.userUid, userUid));
      await tx.delete(supplierMovements).where(eq(supplierMovements.userUid, userUid));
      await tx.delete(suppliers).where(eq(suppliers.userUid, userUid));
      await tx.delete(storeConfigs).where(eq(storeConfigs.userUid, userUid));

      await insertBundleInTx(tx, userUid, bundle);
    });
  } catch (error) {
    console.error('Failed to replace store bundle:', error);
    throw new Error('Error al guardar o restaurar la base de datos.', { cause: error });
  }
}

export async function upsertStoreConfig(userUid: string, config: AppConfig): Promise<void> {
  try {
    await db
      .insert(storeConfigs)
      .values({
        userUid,
        storeName: config.storeName,
        storeAddress: config.storeAddress,
        storePhone: config.storePhone,
        storeLogo: config.storeLogo || null,
        currency: config.currency,
        partner1Name: config.partner1.name,
        partner2Name: config.partner2.name,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: storeConfigs.userUid,
        set: {
          storeName: config.storeName,
          storeAddress: config.storeAddress,
          storePhone: config.storePhone,
          storeLogo: config.storeLogo || null,
          currency: config.currency,
          partner1Name: config.partner1.name,
          partner2Name: config.partner2.name,
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    console.error('Failed to upsert store config:', error);
    throw new Error('Error al actualizar la configuración.', { cause: error });
  }
}

export async function insertProductRepo(userUid: string, product: Product): Promise<void> {
  try {
    await db.insert(products).values({
      ...product,
      userUid,
    });
  } catch (error) {
    console.error('Failed to insert product:', error);
    throw new Error('Error al guardar la prenda.', { cause: error });
  }
}

export async function updateProductRepo(
  userUid: string,
  id: string,
  updates: Partial<Product>
): Promise<void> {
  try {
    await db
      .update(products)
      .set({
        ...(updates.sku !== undefined ? { sku: updates.sku } : {}),
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.category !== undefined ? { category: updates.category } : {}),
        ...(updates.size !== undefined ? { size: updates.size } : {}),
        ...(updates.color !== undefined ? { color: updates.color } : {}),
        ...(updates.costPrice !== undefined ? { costPrice: Number(updates.costPrice) } : {}),
        ...(updates.salePrice !== undefined ? { salePrice: Number(updates.salePrice) } : {}),
        ...(updates.stock !== undefined ? { stock: Math.max(0, Number(updates.stock)) } : {}),
        ...(updates.minStockAlert !== undefined
          ? { minStockAlert: Math.max(0, Number(updates.minStockAlert)) }
          : {}),
        ...(updates.partnerId !== undefined ? { partnerId: updates.partnerId } : {}),
        updatedAt: updates.updatedAt || new Date().toISOString(),
      })
      .where(and(eq(products.userUid, userUid), eq(products.id, id)));
  } catch (error) {
    console.error('Failed to update product:', error);
    throw new Error('Error al actualizar la prenda.', { cause: error });
  }
}

export async function deleteProductRepo(userUid: string, id: string): Promise<void> {
  try {
    await db.delete(products).where(and(eq(products.userUid, userUid), eq(products.id, id)));
  } catch (error) {
    console.error('Failed to delete product:', error);
    throw new Error('Error al eliminar la prenda.', { cause: error });
  }
}

export async function insertCustomerRepo(userUid: string, customer: Customer): Promise<void> {
  try {
    await db.insert(customers).values({
      id: customer.id,
      userUid,
      name: customer.name,
      dni: customer.dni,
      phone: customer.phone,
      email: customer.email || null,
      address: customer.address || null,
      notes: customer.notes || null,
      creditLimit: Number(customer.creditLimit) || 0,
      currentAccountBalance: Number(customer.currentAccountBalance) || 0,
      createdAt: customer.createdAt,
    });
  } catch (error) {
    console.error('Failed to insert customer:', error);
    throw new Error('Error al registrar el cliente.', { cause: error });
  }
}

export async function updateCustomerRepo(
  userUid: string,
  id: string,
  updates: Partial<Customer>
): Promise<void> {
  try {
    await db
      .update(customers)
      .set({
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.dni !== undefined ? { dni: updates.dni } : {}),
        ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
        ...(updates.email !== undefined ? { email: updates.email || null } : {}),
        ...(updates.address !== undefined ? { address: updates.address || null } : {}),
        ...(updates.notes !== undefined ? { notes: updates.notes || null } : {}),
        ...(updates.creditLimit !== undefined ? { creditLimit: Number(updates.creditLimit) } : {}),
        ...(updates.currentAccountBalance !== undefined
          ? { currentAccountBalance: Number(updates.currentAccountBalance) }
          : {}),
      })
      .where(and(eq(customers.userUid, userUid), eq(customers.id, id)));
  } catch (error) {
    console.error('Failed to update customer:', error);
    throw new Error('Error al actualizar el cliente.', { cause: error });
  }
}

export async function deleteCustomerRepo(userUid: string, id: string): Promise<void> {
  try {
    await db.delete(customers).where(and(eq(customers.userUid, userUid), eq(customers.id, id)));
  } catch (error) {
    console.error('Failed to delete customer:', error);
    throw new Error('Error al eliminar el cliente.', { cause: error });
  }
}

export async function importCustomersBulkRepo(params: {
  userUid: string;
  customersList: Array<{
    name: string;
    dni?: string;
    phone?: string;
    email?: string;
    address?: string;
    notes?: string;
    creditLimit?: number;
    currentAccountBalance?: number;
  }>;
  duplicateMode: 'skip' | 'update';
  balancePartnerAllocation: 'split' | 'partner1' | 'partner2';
}): Promise<{
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  customers: Customer[];
  ledgerEntries: CustomerLedgerEntry[];
}> {
  const { userUid, customersList, duplicateMode, balancePartnerAllocation } = params;
  try {
    return await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(customers)
        .where(eq(customers.userUid, userUid));

      const byDni = new Map<string, typeof existingRows[number]>();
      const byName = new Map<string, typeof existingRows[number]>();
      for (const row of existingRows) {
        const dniKey = row.dni.trim().toLowerCase();
        if (dniKey && dniKey !== '-' && dniKey !== 's/d') byDni.set(dniKey, row);
        byName.set(row.name.trim().toLowerCase(), row);
      }

      const now = new Date().toISOString();
      let importedCount = 0;
      let updatedCount = 0;
      let skippedCount = 0;

      const toInsertCustomers: Array<typeof customers.$inferInsert> = [];
      const toInsertLedger: Array<typeof customerLedger.$inferInsert> = [];
      const createdCustomers: Customer[] = [];
      const createdLedgerEntries: CustomerLedgerEntry[] = [];

      const computeSplit = (balance: number) => {
        if (balancePartnerAllocation === 'partner1') {
          return { p1: balance, p2: 0 };
        }
        if (balancePartnerAllocation === 'partner2') {
          return { p1: 0, p2: balance };
        }
        const half = Math.round((balance / 2) * 100) / 100;
        return { p1: half, p2: Math.round((balance - half) * 100) / 100 };
      };

      for (let idx = 0; idx < customersList.length; idx++) {
        const raw = customersList[idx];
        const cleanName = String(raw.name || '').trim().slice(0, 140);
        if (!cleanName) {
          skippedCount++;
          continue;
        }
        const cleanDni = String(raw.dni || '').trim().slice(0, 40) || 'S/D';
        const cleanPhone = String(raw.phone || '').trim().slice(0, 50) || '-';
        const cleanEmail = raw.email ? String(raw.email).trim().slice(0, 120) : undefined;
        const cleanAddress = raw.address ? String(raw.address).trim().slice(0, 200) : undefined;
        const cleanNotes = raw.notes ? String(raw.notes).trim().slice(0, 300) : undefined;
        const creditLimit = Math.max(0, Number(raw.creditLimit) || 150000);
        const balance = Math.max(0, Number(raw.currentAccountBalance) || 0);

        const existingMatch =
          (cleanDni !== 'S/D' ? byDni.get(cleanDni.toLowerCase()) : undefined) ||
          byName.get(cleanName.toLowerCase());

        if (existingMatch) {
          if (duplicateMode === 'skip' || existingMatch.pk <= 0) {
            skippedCount++;
            continue;
          }
          updatedCount++;
          await tx
            .update(customers)
            .set({
              phone: cleanPhone !== '-' ? cleanPhone : existingMatch.phone,
              email: cleanEmail || existingMatch.email,
              address: cleanAddress || existingMatch.address,
              notes: cleanNotes || existingMatch.notes,
              creditLimit: raw.creditLimit !== undefined ? creditLimit : existingMatch.creditLimit,
            })
            .where(and(eq(customers.userUid, userUid), eq(customers.pk, existingMatch.pk)));
          continue;
        }

        const id = `cust-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
        const cust: Customer = {
          id,
          name: cleanName,
          dni: cleanDni,
          phone: cleanPhone,
          email: cleanEmail,
          address: cleanAddress,
          notes: cleanNotes,
          creditLimit,
          currentAccountBalance: balance,
          createdAt: now,
        };

        const placeholderRow = {
          pk: -1,
          id,
          userUid,
          name: cleanName,
          dni: cleanDni,
          phone: cleanPhone,
          email: cleanEmail || null,
          address: cleanAddress || null,
          notes: cleanNotes || null,
          creditLimit,
          currentAccountBalance: balance,
          createdAt: now,
        };
        byName.set(cleanName.toLowerCase(), placeholderRow);
        if (cleanDni !== 'S/D') {
          byDni.set(cleanDni.toLowerCase(), placeholderRow);
        }

        toInsertCustomers.push({
          id,
          userUid,
          name: cleanName,
          dni: cleanDni,
          phone: cleanPhone,
          email: cleanEmail || null,
          address: cleanAddress || null,
          notes: cleanNotes || null,
          creditLimit,
          currentAccountBalance: balance,
          createdAt: now,
        });
        createdCustomers.push(cust);

        if (balance > 0) {
          const { p1, p2 } = computeSplit(balance);
          const ledgerEntry: CustomerLedgerEntry = {
            id: `ldg-imp-${Date.now()}-${idx}`,
            customerId: id,
            date: now,
            type: 'cargo',
            concept: 'Saldo inicial importado de base de datos local',
            amount: balance,
            partner1Allocated: p1,
            partner2Allocated: p2,
          };
          toInsertLedger.push({
            id: ledgerEntry.id,
            userUid,
            customerId: id,
            date: now,
            type: 'cargo',
            concept: ledgerEntry.concept,
            amount: balance,
            saleId: null,
            partner1Allocated: p1,
            partner2Allocated: p2,
            paymentMethod: null,
            notes: null,
          });
          createdLedgerEntries.push(ledgerEntry);
        }
        importedCount++;
      }

      if (toInsertCustomers.length > 0) {
        await tx.insert(customers).values(toInsertCustomers);
      }
      if (toInsertLedger.length > 0) {
        await tx.insert(customerLedger).values(toInsertLedger);
      }

      const allCustomerRows = await tx
        .select()
        .from(customers)
        .where(eq(customers.userUid, userUid))
        .orderBy(desc(customers.pk));

      return {
        importedCount,
        updatedCount,
        skippedCount,
        customers: allCustomerRows.map((c) => ({
          id: c.id,
          name: c.name,
          dni: c.dni,
          phone: c.phone,
          email: c.email || undefined,
          address: c.address || undefined,
          notes: c.notes || undefined,
          creditLimit: c.creditLimit,
          currentAccountBalance: c.currentAccountBalance,
          createdAt: c.createdAt,
        })),
        ledgerEntries: createdLedgerEntries,
      };
    });
  } catch (error) {
    console.error('Failed to bulk import customers:', error);
    throw new Error('Error al importar clientes a la base de datos.', { cause: error });
  }
}

export async function recordStockWriteOffRepo(
  userUid: string,
  writeOff: StockWriteOff
): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const [prodRow] = await tx
        .select()
        .from(products)
        .where(and(eq(products.userUid, userUid), eq(products.id, writeOff.productId)))
        .limit(1);

      if (prodRow) {
        await tx
          .update(products)
          .set({
            stock: Math.max(0, prodRow.stock - writeOff.quantity),
            updatedAt: writeOff.date,
          })
          .where(eq(products.pk, prodRow.pk));
      }

      await tx.insert(stockWriteOffs).values({
        id: writeOff.id,
        userUid,
        date: writeOff.date,
        productId: writeOff.productId,
        productName: writeOff.productName,
        sku: writeOff.sku,
        size: writeOff.size,
        color: writeOff.color,
        partnerId: writeOff.partnerId === 'partner2' ? 'partner2' : 'partner1',
        quantity: Math.max(1, Number(writeOff.quantity) || 1),
        unitCost: Number(writeOff.unitCost) || 0,
        totalCost: Number(writeOff.totalCost) || 0,
        reason: writeOff.reason,
        takenBy: writeOff.takenBy || null,
        notes: writeOff.notes || null,
      });
    });
  } catch (error) {
    console.error('Failed to record stock write-off:', error);
    throw new Error('Error al registrar la baja de stock.', { cause: error });
  }
}

export async function recordSaleRepo(params: {
  userUid: string;
  sale: Sale;
  ledgerEntries: CustomerLedgerEntry[];
}): Promise<void> {
  const { userUid, sale, ledgerEntries } = params;
  try {
    await db.transaction(async (tx) => {
      const [insertedSale] = await tx
        .insert(sales)
        .values({
          id: sale.id,
          userUid,
          receiptNumber: sale.receiptNumber,
          date: sale.date,
          customerId: sale.customerId || null,
          customerName: sale.customerName,
          totalAmount: sale.totalAmount,
          totalCost: sale.totalCost,
          paymentMethod: sale.paymentMethod,
          partialPaymentMethod: sale.partialPaymentMethod || null,
          status: sale.status,
          amountPaid: sale.amountPaid,
          amountToAccount: sale.amountToAccount,
          collectedPartner1: sale.collectedPartner1,
          collectedPartner2: sale.collectedPartner2,
          partner1Subtotal: sale.partner1Subtotal,
          partner2Subtotal: sale.partner2Subtotal,
          notes: sale.notes || null,
        })
        .returning({ pk: sales.pk });

      if (sale.items.length > 0) {
        await tx.insert(saleItems).values(
          sale.items.map((it) => ({
            salePk: insertedSale.pk,
            userUid,
            productId: it.productId,
            productName: it.productName,
            sku: it.sku,
            size: it.size,
            color: it.color,
            partnerId: it.partnerId,
            quantity: it.quantity,
            unitCost: it.unitCost,
            unitPrice: it.unitPrice,
            subtotal: it.subtotal,
          }))
        );
      }

      for (const item of sale.items) {
        const [prodRow] = await tx
          .select()
          .from(products)
          .where(and(eq(products.userUid, userUid), eq(products.id, item.productId)))
          .limit(1);

        if (prodRow) {
          await tx
            .update(products)
            .set({
              stock: Math.max(0, prodRow.stock - item.quantity),
              updatedAt: sale.date,
            })
            .where(eq(products.pk, prodRow.pk));
        }
      }

      if (ledgerEntries.length > 0) {
        await tx.insert(customerLedger).values(
          ledgerEntries.map((l) => ({
            id: l.id,
            userUid,
            customerId: l.customerId,
            date: l.date,
            type: l.type,
            concept: l.concept,
            amount: l.amount,
            saleId: l.saleId || null,
            partner1Allocated: l.partner1Allocated,
            partner2Allocated: l.partner2Allocated,
            paymentMethod: l.paymentMethod || null,
            notes: l.notes || null,
          }))
        );
      }

      if (sale.customerId && sale.amountToAccount !== 0) {
        const [custRow] = await tx
          .select()
          .from(customers)
          .where(and(eq(customers.userUid, userUid), eq(customers.id, sale.customerId)))
          .limit(1);
        if (custRow) {
          await tx
            .update(customers)
            .set({
              currentAccountBalance: custRow.currentAccountBalance + sale.amountToAccount,
            })
            .where(eq(customers.pk, custRow.pk));
        }
      }
    });
  } catch (error) {
    console.error('Failed to record sale transaction:', error);
    throw new Error('Error al guardar la venta en la base de datos.', { cause: error });
  }
}

export async function recordCustomerPaymentRepo(params: {
  userUid: string;
  entry: CustomerLedgerEntry;
}): Promise<void> {
  const { userUid, entry } = params;
  try {
    await db.transaction(async (tx) => {
      await tx.insert(customerLedger).values({
        id: entry.id,
        userUid,
        customerId: entry.customerId,
        date: entry.date,
        type: entry.type,
        concept: entry.concept,
        amount: entry.amount,
        saleId: entry.saleId || null,
        partner1Allocated: entry.partner1Allocated,
        partner2Allocated: entry.partner2Allocated,
        paymentMethod: entry.paymentMethod || null,
        notes: entry.notes || null,
      });

      const [custRow] = await tx
        .select()
        .from(customers)
        .where(and(eq(customers.userUid, userUid), eq(customers.id, entry.customerId)))
        .limit(1);

      if (custRow) {
        await tx
          .update(customers)
          .set({
            currentAccountBalance: Math.max(0, custRow.currentAccountBalance - entry.amount),
          })
          .where(eq(customers.pk, custRow.pk));
      }
    });
  } catch (error) {
    console.error('Failed to record customer payment:', error);
    throw new Error('Error al registrar el cobro en la cuenta corriente.', { cause: error });
  }
}

export async function insertSupplierRepo(userUid: string, supplier: Supplier): Promise<void> {
  try {
    await db.insert(suppliers).values({
      id: supplier.id,
      userUid,
      name: supplier.name,
      cuit: supplier.cuit || null,
      phone: supplier.phone,
      email: supplier.email || null,
      address: supplier.address || null,
      category: supplier.category,
      partnerId: supplier.partnerId,
      balanceOwed: supplier.balanceOwed,
      notes: supplier.notes || null,
      createdAt: supplier.createdAt,
    });
  } catch (error) {
    console.error('Failed to insert supplier:', error);
    throw new Error('Error al registrar el proveedor.', { cause: error });
  }
}

export async function updateSupplierRepo(
  userUid: string,
  id: string,
  updates: Partial<Supplier>
): Promise<void> {
  try {
    await db
      .update(suppliers)
      .set({
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.cuit !== undefined ? { cuit: updates.cuit || null } : {}),
        ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
        ...(updates.email !== undefined ? { email: updates.email || null } : {}),
        ...(updates.address !== undefined ? { address: updates.address || null } : {}),
        ...(updates.category !== undefined ? { category: updates.category } : {}),
        ...(updates.partnerId !== undefined ? { partnerId: updates.partnerId } : {}),
        ...(updates.balanceOwed !== undefined ? { balanceOwed: Number(updates.balanceOwed) } : {}),
        ...(updates.notes !== undefined ? { notes: updates.notes || null } : {}),
      })
      .where(and(eq(suppliers.userUid, userUid), eq(suppliers.id, id)));
  } catch (error) {
    console.error('Failed to update supplier:', error);
    throw new Error('Error al actualizar el proveedor.', { cause: error });
  }
}

export async function deleteSupplierRepo(userUid: string, id: string): Promise<void> {
  try {
    await db.delete(suppliers).where(and(eq(suppliers.userUid, userUid), eq(suppliers.id, id)));
  } catch (error) {
    console.error('Failed to delete supplier:', error);
    throw new Error('Error al eliminar el proveedor.', { cause: error });
  }
}

export async function recordSupplierMovesRepo(params: {
  userUid: string;
  supplierId: string;
  movements: SupplierMovement[];
  balanceDelta: number;
}): Promise<void> {
  const { userUid, supplierId, movements, balanceDelta } = params;
  try {
    await db.transaction(async (tx) => {
      if (movements.length > 0) {
        await tx.insert(supplierMovements).values(
          movements.map((m) => ({
            id: m.id,
            userUid,
            supplierId: m.supplierId,
            date: m.date,
            type: m.type,
            invoiceNumber: m.invoiceNumber || null,
            concept: m.concept,
            amount: m.amount,
            partnerId: m.partnerId,
            paymentMethod: m.paymentMethod || null,
            notes: m.notes || null,
          }))
        );
      }

      const [supRow] = await tx
        .select()
        .from(suppliers)
        .where(and(eq(suppliers.userUid, userUid), eq(suppliers.id, supplierId)))
        .limit(1);

      if (supRow) {
        await tx
          .update(suppliers)
          .set({
            balanceOwed: Math.max(0, supRow.balanceOwed + balanceDelta),
          })
          .where(eq(suppliers.pk, supRow.pk));
      }
    });
  } catch (error) {
    console.error('Failed to record supplier movements:', error);
    throw new Error('Error al registrar el movimiento del proveedor.', { cause: error });
  }
}

export async function openCashShiftRepo(userUid: string, shift: CashShift): Promise<void> {
  try {
    await db.insert(cashShifts).values({
      id: shift.id,
      userUid,
      openedAt: shift.openedAt,
      closedAt: shift.closedAt || null,
      status: shift.status,
      openedBy: shift.openedBy,
      openingCash: shift.openingCash,
      notes: shift.notes || null,
    });
  } catch (error) {
    console.error('Failed to open cash shift:', error);
    throw new Error('Error al abrir el turno de caja.', { cause: error });
  }
}

export async function addCashMovementRepo(
  userUid: string,
  shiftId: string,
  movement: CashMovement
): Promise<void> {
  try {
    const [shiftRow] = await db
      .select()
      .from(cashShifts)
      .where(and(eq(cashShifts.userUid, userUid), eq(cashShifts.id, shiftId)))
      .limit(1);

    if (!shiftRow) {
      throw new Error('Turno de caja no encontrado.');
    }

    await db.insert(cashMovements).values({
      id: movement.id,
      shiftPk: shiftRow.pk,
      userUid,
      date: movement.date,
      type: movement.type,
      concept: movement.concept,
      amount: movement.amount,
      partnerId: movement.partnerId,
      notes: movement.notes || null,
    });
  } catch (error) {
    console.error('Failed to add cash movement:', error);
    throw new Error('Error al registrar movimiento de caja.', { cause: error });
  }
}

export async function closeCashShiftRepo(userUid: string, closedShift: CashShift): Promise<void> {
  try {
    await db
      .update(cashShifts)
      .set({
        closedAt: closedShift.closedAt || new Date().toISOString(),
        status: 'cerrada',
        expectedCash: closedShift.expectedCash ?? null,
        countedCash: closedShift.countedCash ?? null,
        difference: closedShift.difference ?? null,
        totalCashSales: closedShift.totalCashSales ?? null,
        totalAccountCashPayments: closedShift.totalAccountCashPayments ?? null,
        totalTransfer: closedShift.totalTransfer ?? null,
        totalCard: closedShift.totalCard ?? null,
        partner1CashNet: closedShift.partner1CashNet ?? null,
        partner2CashNet: closedShift.partner2CashNet ?? null,
        notes: closedShift.notes || null,
      })
      .where(and(eq(cashShifts.userUid, userUid), eq(cashShifts.id, closedShift.id)));
  } catch (error) {
    console.error('Failed to close cash shift:', error);
    throw new Error('Error al cerrar el turno de caja.', { cause: error });
  }
}

// --- CLOUD BACKUPS (Snapshots persisted in Cloud SQL) ---

export interface CloudBackupSummary {
  id: string;
  label: string;
  createdAt: string;
  summary: {
    productsCount: number;
    customersCount: number;
    salesCount: number;
    suppliersCount: number;
    totalSalesAmount: number;
  };
}

export async function listCloudBackupsRepo(userUid: string): Promise<CloudBackupSummary[]> {
  try {
    const rows = await db
      .select({
        id: cloudBackups.id,
        label: cloudBackups.label,
        createdAt: cloudBackups.createdAt,
        summaryJson: cloudBackups.summaryJson,
      })
      .from(cloudBackups)
      .where(eq(cloudBackups.userUid, userUid))
      .orderBy(desc(cloudBackups.pk))
      .limit(25);

    return rows.map((r) => ({
      id: r.id,
      label: r.label,
      createdAt: r.createdAt,
      summary: JSON.parse(r.summaryJson),
    }));
  } catch (error) {
    console.error('Failed to list cloud backups:', error);
    throw new Error('Error al listar respaldos en la nube.', { cause: error });
  }
}

export async function createCloudBackupRepo(
  userUid: string,
  label?: string
): Promise<CloudBackupSummary> {
  try {
    const bundle = await loadOrInitializeStoreBundle(userUid);
    const createdAt = new Date().toISOString();
    const id = 'bkp-' + Date.now();
    const summary = {
      productsCount: bundle.products.length,
      customersCount: bundle.customers.length,
      salesCount: bundle.sales.length,
      suppliersCount: bundle.suppliers.length,
      totalSalesAmount: bundle.sales.reduce((acc, s) => acc + s.totalAmount, 0),
    };
    const finalLabel =
      label?.trim() || `Respaldo Nube ${new Date().toLocaleDateString('es-AR')} ${new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`;

    await db.insert(cloudBackups).values({
      id,
      userUid,
      label: finalLabel,
      createdAt,
      summaryJson: JSON.stringify(summary),
      snapshotJson: JSON.stringify(bundle),
    });

    return { id, label: finalLabel, createdAt, summary };
  } catch (error) {
    console.error('Failed to create cloud backup:', error);
    throw new Error('Error al guardar el respaldo en la nube.', { cause: error });
  }
}

export async function restoreCloudBackupRepo(
  userUid: string,
  backupId: string
): Promise<StoreBundle> {
  try {
    const [row] = await db
      .select()
      .from(cloudBackups)
      .where(and(eq(cloudBackups.userUid, userUid), eq(cloudBackups.id, backupId)))
      .limit(1);

    if (!row) {
      throw new Error('Respaldo no encontrado.');
    }

    const bundle = JSON.parse(row.snapshotJson) as StoreBundle;
    await replaceStoreBundle(userUid, bundle);
    return bundle;
  } catch (error) {
    console.error('Failed to restore cloud backup:', error);
    throw new Error('Error al restaurar el respaldo desde la nube.', { cause: error });
  }
}

export async function deleteCloudBackupRepo(userUid: string, backupId: string): Promise<void> {
  try {
    await db
      .delete(cloudBackups)
      .where(and(eq(cloudBackups.userUid, userUid), eq(cloudBackups.id, backupId)));
  } catch (error) {
    console.error('Failed to delete cloud backup:', error);
    throw new Error('Error al eliminar respaldo.', { cause: error });
  }
}

// --- API TOKENS FOR MOBILE APP & ACCOUNTING INTEGRATIONS ---

export interface ApiTokenInfo {
  id: string;
  name: string;
  scope: 'read' | 'read_write';
  tokenPrefix: string;
  createdAt: string;
  lastUsedAt?: string;
}

export async function listApiTokensRepo(userUid: string): Promise<ApiTokenInfo[]> {
  try {
    const rows = await db
      .select({
        id: apiTokens.id,
        name: apiTokens.name,
        scope: apiTokens.scope,
        tokenPrefix: apiTokens.tokenPrefix,
        createdAt: apiTokens.createdAt,
        lastUsedAt: apiTokens.lastUsedAt,
      })
      .from(apiTokens)
      .where(eq(apiTokens.userUid, userUid))
      .orderBy(desc(apiTokens.pk));

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      scope: r.scope === 'read' ? 'read' : 'read_write',
      tokenPrefix: r.tokenPrefix,
      createdAt: r.createdAt,
      lastUsedAt: r.lastUsedAt || undefined,
    }));
  } catch (error) {
    console.error('Failed to list API tokens:', error);
    throw new Error('Error al listar llaves API.', { cause: error });
  }
}

export async function createApiTokenRepo(params: {
  userUid: string;
  name: string;
  scope: 'read' | 'read_write';
}): Promise<{ tokenInfo: ApiTokenInfo; rawToken: string }> {
  try {
    const rawToken = `bc_live_${crypto.randomBytes(24).toString('hex')}`;
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const tokenPrefix = `${rawToken.slice(0, 15)}...`;
    const id = 'tok-' + Date.now();
    const createdAt = new Date().toISOString();

    await db.insert(apiTokens).values({
      id,
      userUid: params.userUid,
      name: params.name.trim() || 'App Externa',
      scope: params.scope,
      tokenPrefix,
      tokenHash,
      createdAt,
    });

    return {
      rawToken,
      tokenInfo: {
        id,
        name: params.name.trim() || 'App Externa',
        scope: params.scope,
        tokenPrefix,
        createdAt,
      },
    };
  } catch (error) {
    console.error('Failed to create API token:', error);
    throw new Error('Error al crear la llave API.', { cause: error });
  }
}

export async function revokeApiTokenRepo(userUid: string, id: string): Promise<void> {
  try {
    await db.delete(apiTokens).where(and(eq(apiTokens.userUid, userUid), eq(apiTokens.id, id)));
  } catch (error) {
    console.error('Failed to revoke API token:', error);
    throw new Error('Error al revocar la llave API.', { cause: error });
  }
}

// --- ACCOUNTING EXPORT HELPERS ---

export interface AccountingEntry {
  fecha: string;
  comprobante: string;
  origen: 'venta' | 'cobro_cta_cte' | 'proveedor_compra' | 'proveedor_pago' | 'baja_stock';
  tercero: string;
  socio: string;
  cuentaContable: string;
  debe: number;
  haber: number;
  medioPago: string;
  detalle: string;
}

export async function buildAccountingJournalRepo(
  userUid: string,
  month?: string
): Promise<{
  month: string;
  currency: string;
  entries: AccountingEntry[];
  totals: { totalDebe: number; totalHaber: number; totalVentas: number; totalCosto: number };
}> {
  const bundle = await loadOrInitializeStoreBundle(userUid);
  const filterMonth = month || '';

  const customerMap = new Map(bundle.customers.map((c) => [c.id, c.name]));
  const supplierMap = new Map(bundle.suppliers.map((s) => [s.id, s.name]));

  const entries: AccountingEntry[] = [];
  let totalVentas = 0;
  let totalCosto = 0;

  for (const s of bundle.sales) {
    if (filterMonth && !s.date.startsWith(filterMonth)) continue;
    totalVentas += s.totalAmount;
    totalCosto += s.totalCost;

    if (s.partner1Subtotal > 0) {
      entries.push({
        fecha: s.date.slice(0, 10),
        comprobante: s.receiptNumber,
        origen: 'venta',
        tercero: s.customerName,
        socio: bundle.config.partner1.name,
        cuentaContable: '4.1.01 Ventas Mercadería Socio 1',
        debe: 0,
        haber: s.partner1Subtotal,
        medioPago: s.paymentMethod,
        detalle: `Venta ${s.receiptNumber}`,
      });
    }
    if (s.partner2Subtotal > 0) {
      entries.push({
        fecha: s.date.slice(0, 10),
        comprobante: s.receiptNumber,
        origen: 'venta',
        tercero: s.customerName,
        socio: bundle.config.partner2.name,
        cuentaContable: '4.1.02 Ventas Mercadería Socio 2',
        debe: 0,
        haber: s.partner2Subtotal,
        medioPago: s.paymentMethod,
        detalle: `Venta ${s.receiptNumber}`,
      });
    }
    if (s.amountPaid > 0) {
      const effectivePayMethod =
        s.paymentMethod === 'mixto' || s.paymentMethod === 'cuenta_corriente'
          ? s.partialPaymentMethod || 'efectivo'
          : s.paymentMethod;
      entries.push({
        fecha: s.date.slice(0, 10),
        comprobante: s.receiptNumber,
        origen: 'venta',
        tercero: s.customerName,
        socio: 'Caja / Banco',
        cuentaContable:
          effectivePayMethod === 'efectivo' ? '1.1.01 Caja Mostrador' : '1.1.02 Bancos y Tarjetas',
        debe: s.amountPaid,
        haber: 0,
        medioPago: effectivePayMethod,
        detalle: `Cobro en venta ${s.receiptNumber}`,
      });
    }
    if (s.amountToAccount > 0) {
      entries.push({
        fecha: s.date.slice(0, 10),
        comprobante: s.receiptNumber,
        origen: 'venta',
        tercero: s.customerName,
        socio: 'Unificado',
        cuentaContable: '1.1.03 Deudores por Ventas (Cta. Cte.)',
        debe: s.amountToAccount,
        haber: 0,
        medioPago: 'cuenta_corriente',
        detalle: `Saldo financiado ${s.receiptNumber}`,
      });
    }
  }

  for (const l of bundle.customerLedger) {
    if (l.type !== 'pago' || l.saleId) continue;
    if (filterMonth && !l.date.startsWith(filterMonth)) continue;
    const custName = customerMap.get(l.customerId) || 'Cliente';

    entries.push({
      fecha: l.date.slice(0, 10),
      comprobante: `REC-${l.id.slice(-6).toUpperCase()}`,
      origen: 'cobro_cta_cte',
      tercero: custName,
      socio: `${bundle.config.partner1.name}: ${l.partner1Allocated} / ${bundle.config.partner2.name}: ${l.partner2Allocated}`,
      cuentaContable: '1.1.01 Caja / Cobranzas Cta. Cte.',
      debe: l.amount,
      haber: 0,
      medioPago: l.paymentMethod || 'Efectivo',
      detalle: l.concept,
    });
    entries.push({
      fecha: l.date.slice(0, 10),
      comprobante: `REC-${l.id.slice(-6).toUpperCase()}`,
      origen: 'cobro_cta_cte',
      tercero: custName,
      socio: 'Unificado',
      cuentaContable: '1.1.03 Deudores por Ventas (Cta. Cte.)',
      debe: 0,
      haber: l.amount,
      medioPago: l.paymentMethod || 'Efectivo',
      detalle: l.concept,
    });
  }

  for (const m of bundle.supplierMovements) {
    if (filterMonth && !m.date.startsWith(filterMonth)) continue;
    const supName = supplierMap.get(m.supplierId) || 'Proveedor';
    const partnerLabel =
      m.partnerId === 'partner1' ? bundle.config.partner1.name : bundle.config.partner2.name;

    if (m.type === 'compra') {
      entries.push({
        fecha: m.date.slice(0, 10),
        comprobante: m.invoiceNumber || m.id.slice(-6).toUpperCase(),
        origen: 'proveedor_compra',
        tercero: supName,
        socio: partnerLabel,
        cuentaContable: '1.1.05 Mercadería de Reventa',
        debe: m.amount,
        haber: 0,
        medioPago: 'cuenta_corriente',
        detalle: m.concept,
      });
      entries.push({
        fecha: m.date.slice(0, 10),
        comprobante: m.invoiceNumber || m.id.slice(-6).toUpperCase(),
        origen: 'proveedor_compra',
        tercero: supName,
        socio: partnerLabel,
        cuentaContable: '2.1.01 Proveedores a Pagar',
        debe: 0,
        haber: m.amount,
        medioPago: 'cuenta_corriente',
        detalle: m.concept,
      });
    } else {
      entries.push({
        fecha: m.date.slice(0, 10),
        comprobante: m.id.slice(-6).toUpperCase(),
        origen: 'proveedor_pago',
        tercero: supName,
        socio: partnerLabel,
        cuentaContable: '2.1.01 Proveedores a Pagar',
        debe: m.amount,
        haber: 0,
        medioPago: m.paymentMethod || 'Efectivo',
        detalle: m.concept,
      });
      entries.push({
        fecha: m.date.slice(0, 10),
        comprobante: m.id.slice(-6).toUpperCase(),
        origen: 'proveedor_pago',
        tercero: supName,
        socio: partnerLabel,
        cuentaContable: '1.1.01 Caja / Bancos',
        debe: 0,
        haber: m.amount,
        medioPago: m.paymentMethod || 'Efectivo',
        detalle: m.concept,
      });
    }
  }

  for (const w of bundle.stockWriteOffs || []) {
    if (filterMonth && !w.date.startsWith(filterMonth)) continue;
    const partnerLabel =
      w.partnerId === 'partner1' ? bundle.config.partner1.name : bundle.config.partner2.name;
    const reasonLabel =
      w.reason === 'falla'
        ? 'Falla / Prenda dañada'
        : w.reason === 'uso_propio'
        ? `Uso propio${w.takenBy ? ` (${w.takenBy})` : ''}`
        : w.reason === 'perdida_robo'
        ? 'Pérdida / Extravío'
        : 'Otro ajuste';
    const debitAccount =
      w.reason === 'uso_propio'
        ? '3.1.01 Retiro de Mercadería Uso Propio'
        : '5.1.01 Pérdidas por Mercadería Fallada / Bajas';

    entries.push({
      fecha: w.date.slice(0, 10),
      comprobante: `BAJ-${w.id.slice(-6).toUpperCase()}`,
      origen: 'baja_stock',
      tercero: w.takenBy || partnerLabel,
      socio: partnerLabel,
      cuentaContable: debitAccount,
      debe: w.totalCost,
      haber: 0,
      medioPago: 'baja_inventario',
      detalle: `${reasonLabel}: ${w.productName} x${w.quantity}`,
    });
    entries.push({
      fecha: w.date.slice(0, 10),
      comprobante: `BAJ-${w.id.slice(-6).toUpperCase()}`,
      origen: 'baja_stock',
      tercero: w.takenBy || partnerLabel,
      socio: partnerLabel,
      cuentaContable: '1.1.05 Mercadería de Reventa',
      debe: 0,
      haber: w.totalCost,
      medioPago: 'baja_inventario',
      detalle: `${reasonLabel}: ${w.productName} x${w.quantity}`,
    });
  }

  entries.sort((a, b) => a.fecha.localeCompare(b.fecha));

  const totalDebe = entries.reduce((sum, e) => sum + e.debe, 0);
  const totalHaber = entries.reduce((sum, e) => sum + e.haber, 0);

  return {
    month: filterMonth || 'todos',
    currency: bundle.config.currency,
    entries,
    totals: { totalDebe, totalHaber, totalVentas, totalCosto },
  };
}

export async function buildAccountingCsvRepo(userUid: string, month?: string): Promise<string> {
  const { entries } = await buildAccountingJournalRepo(userUid, month);
  const header = [
    'Fecha',
    'Comprobante',
    'Origen',
    'Cliente / Proveedor',
    'Socio / Imputacion',
    'Cuenta Contable',
    'Debe',
    'Haber',
    'Medio de Pago',
    'Detalle',
  ].join(';');

  const lines = entries.map((e) =>
    [
      sanitizeCsvCell(e.fecha),
      sanitizeCsvCell(e.comprobante),
      sanitizeCsvCell(e.origen),
      sanitizeCsvCell(e.tercero),
      sanitizeCsvCell(e.socio),
      sanitizeCsvCell(e.cuentaContable),
      e.debe.toFixed(2),
      e.haber.toFixed(2),
      sanitizeCsvCell(e.medioPago),
      sanitizeCsvCell(e.detalle),
    ].join(';')
  );

  return '\uFEFF' + [header, ...lines].join('\n');
}
