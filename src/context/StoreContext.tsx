import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  AppConfig,
  CashMovement,
  CashShift,
  Customer,
  CustomerLedgerEntry,
  DeliveryPaymentMethod,
  Product,
  Sale,
  SaleItem,
  PaymentMethod,
  StockWriteOff,
  Supplier,
  SupplierMovement,
  WriteOffReason,
} from '../types';
import { initialConfig } from '../data/initialData';
import { getPaymentMethodLabel } from '../utils/formatters';
import { useAuth } from './AuthContext';

interface StoreContextType {
  config: AppConfig;
  updateConfig: (newConfig: Partial<AppConfig>) => void;
  updatePartnerName: (partnerKey: 'partner1' | 'partner2', name: string) => void;
  products: Product[];
  addProduct: (product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateProduct: (id: string, updates: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  adjustStock: (id: string, delta: number) => void;
  lowStockProducts: Product[];
  stockWriteOffs: StockWriteOff[];
  recordStockWriteOff: (params: {
    productId: string;
    quantity: number;
    reason: WriteOffReason;
    takenBy?: string;
    notes?: string;
  }) => StockWriteOff | null;
  customers: Customer[];
  addCustomer: (customer: Omit<Customer, 'id' | 'currentAccountBalance' | 'createdAt'>) => string;
  updateCustomer: (id: string, updates: Partial<Customer>) => void;
  deleteCustomer: (id: string) => void;
  importCustomersBulk: (params: {
    customers: Array<{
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
  }) => Promise<{ importedCount: number; updatedCount: number; skippedCount: number }>;
  sales: Sale[];
  createSale: (saleData: {
    customerId?: string;
    customerName: string;
    items: SaleItem[];
    paymentMethod: PaymentMethod;
    partialPaymentMethod?: DeliveryPaymentMethod;
    amountPaid: number;
    amountToAccount: number;
    collectedPartner1: number;
    collectedPartner2: number;
    notes?: string;
  }) => Sale;
  customerLedger: CustomerLedgerEntry[];
  recordCustomerPayment: (params: {
    customerId: string;
    amount: number;
    partner1Allocated: number;
    partner2Allocated: number;
    paymentMethod: string;
    notes?: string;
  }) => void;
  getCustomerPurchaseHistory: (customerId: string) => Sale[];
  getCustomerLedger: (customerId: string) => CustomerLedgerEntry[];
  getCustomerDebtBreakdown: (customerId: string) => {
    totalDebt: number;
    partner1Debt: number;
    partner2Debt: number;
  };
  suppliers: Supplier[];
  supplierMovements: SupplierMovement[];
  addSupplier: (supplier: Omit<Supplier, 'id' | 'balanceOwed' | 'createdAt'>) => string;
  updateSupplier: (id: string, updates: Partial<Supplier>) => void;
  deleteSupplier: (id: string) => void;
  recordSupplierPurchase: (params: {
    supplierId: string;
    invoiceNumber?: string;
    concept: string;
    amount: number;
    amountPaid?: number;
    partnerId: 'partner1' | 'partner2';
    paymentMethod?: string;
    notes?: string;
  }) => void;
  recordSupplierPayment: (params: {
    supplierId: string;
    amount: number;
    partnerId: 'partner1' | 'partner2';
    paymentMethod: string;
    notes?: string;
  }) => void;
  getSupplierMovements: (supplierId: string) => SupplierMovement[];
  cashShifts: CashShift[];
  activeShift: CashShift | null;
  openCashShift: (openingCash: number, openedBy: string) => void;
  addCashMovement: (movement: Omit<CashMovement, 'id' | 'date'>) => void;
  closeCashShift: (params: { countedCash: number; notes?: string }) => CashShift | null;
  getShiftSummary: (shift: CashShift) => {
    cashSalesTotal: number;
    accountCashPaymentsTotal: number;
    transferTotal: number;
    cardTotal: number;
    manualInflows: number;
    manualOutflows: number;
    expectedCash: number;
    partner1CashNet: number;
    partner2CashNet: number;
    shiftSalesCount: number;
  };
  resetToDemoData: () => void;
  exportDataJson: () => void;
  importDataJson: (jsonString: string) => boolean;
  // Cloud sync & API utilities
  isLoadingCloud: boolean;
  syncError: string | null;
  clearSyncError: () => void;
  reloadFromCloud: () => Promise<void>;
  applyCloudBundle: (bundle: {
    config: AppConfig;
    products: Product[];
    customers: Customer[];
    sales: Sale[];
    customerLedger: CustomerLedgerEntry[];
    suppliers: Supplier[];
    supplierMovements: SupplierMovement[];
    cashShifts: CashShift[];
    stockWriteOffs?: StockWriteOff[];
  }) => void;
  authFetch: (url: string, init?: RequestInit) => Promise<Response>;
  hasLegacyLocalData: boolean;
  migrateLegacyLocalData: () => Promise<boolean>;
}

const StoreContext = createContext<StoreContextType | null>(null);

const LEGACY_KEYS = {
  CONFIG: 'boutique_pos_config_v1',
  PRODUCTS: 'boutique_pos_products_v1',
  CUSTOMERS: 'boutique_pos_customers_v1',
  SALES: 'boutique_pos_sales_v1',
  LEDGER: 'boutique_pos_ledger_v1',
  SUPPLIERS: 'boutique_pos_suppliers_v1',
  SUPPLIER_MOVEMENTS: 'boutique_pos_supplier_movements_v1',
  CASH_SHIFTS: 'boutique_pos_cash_shifts_v1',
};

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, getIdToken } = useAuth();

  const [config, setConfig] = useState<AppConfig>(initialConfig);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [customerLedger, setCustomerLedger] = useState<CustomerLedgerEntry[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierMovements, setSupplierMovements] = useState<SupplierMovement[]>([]);
  const [cashShifts, setCashShifts] = useState<CashShift[]>([]);
  const [stockWriteOffs, setStockWriteOffs] = useState<StockWriteOff[]>([]);

  const [isLoadingCloud, setIsLoadingCloud] = useState<boolean>(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [hasLegacyLocalData, setHasLegacyLocalData] = useState<boolean>(() => {
    try {
      return !!(
        localStorage.getItem(LEGACY_KEYS.PRODUCTS) ||
        localStorage.getItem(LEGACY_KEYS.SALES) ||
        localStorage.getItem(LEGACY_KEYS.CUSTOMERS)
      );
    } catch {
      return false;
    }
  });

  const authFetch = useCallback(
    async (url: string, init?: RequestInit): Promise<Response> => {
      const token = await getIdToken();
      const headers = new Headers(init?.headers || {});
      headers.set('Authorization', `Bearer ${token}`);
      if (init?.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(url, { ...init, headers });
    },
    [getIdToken]
  );

  const applyCloudBundle = useCallback(
    (bundle: {
      config: AppConfig;
      products: Product[];
      customers: Customer[];
      sales: Sale[];
      customerLedger: CustomerLedgerEntry[];
      suppliers: Supplier[];
      supplierMovements: SupplierMovement[];
      cashShifts: CashShift[];
      stockWriteOffs?: StockWriteOff[];
    }) => {
      setConfig(bundle.config || initialConfig);
      setProducts(bundle.products || []);
      setCustomers(bundle.customers || []);
      setSales(bundle.sales || []);
      setCustomerLedger(bundle.customerLedger || []);
      setSuppliers(bundle.suppliers || []);
      setSupplierMovements(bundle.supplierMovements || []);
      setCashShifts(bundle.cashShifts || []);
      setStockWriteOffs(bundle.stockWriteOffs || []);
    },
    []
  );

  const reloadFromCloud = useCallback(async () => {
    if (!user) return;
    setIsLoadingCloud(true);
    setSyncError(null);
    try {
      const res = await authFetch('/api/store/bootstrap');
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'No se pudieron cargar los datos de la nube.');
      }
      const bundle = await res.json();
      applyCloudBundle(bundle);
    } catch (error: unknown) {
      setSyncError(
        error instanceof Error ? error.message : 'Error de conexión al cargar los datos.'
      );
    } finally {
      setIsLoadingCloud(false);
    }
  }, [user, authFetch, applyCloudBundle]);

  useEffect(() => {
    if (user) {
      reloadFromCloud();
    }
  }, [user, reloadFromCloud]);

  const syncInBackground = useCallback(
    (url: string, method: string, body?: unknown, fallbackMessage = 'Error al guardar cambios en la nube.') => {
      authFetch(url, {
        method,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      })
        .then(async (res) => {
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            setSyncError(errData.error || fallbackMessage);
          }
        })
        .catch(() => {
          setSyncError(fallbackMessage);
        });
    },
    [authFetch]
  );

  const updateConfig = (newConfig: Partial<AppConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...newConfig };
      syncInBackground('/api/store/config', 'PUT', next, 'No se pudo guardar la configuración.');
      return next;
    });
  };

  const updatePartnerName = (partnerKey: 'partner1' | 'partner2', name: string) => {
    setConfig((prev) => {
      const next = {
        ...prev,
        [partnerKey]: {
          ...prev[partnerKey],
          name: name.trim() || (partnerKey === 'partner1' ? 'Socio 1' : 'Socio 2'),
        },
      };
      syncInBackground('/api/store/config', 'PUT', next, 'No se pudo actualizar el nombre del socio.');
      return next;
    });
  };

  // Products
  const addProduct = (product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = new Date().toISOString();
    const newProduct: Product = {
      ...product,
      id: 'prod-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      createdAt: now,
      updatedAt: now,
    };
    setProducts((prev) => [newProduct, ...prev]);
    syncInBackground('/api/store/products', 'POST', newProduct, 'No se pudo guardar la prenda.');
  };

  const updateProduct = (id: string, updates: Partial<Product>) => {
    const updatedAt = new Date().toISOString();
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...updates, updatedAt } : p)));
    syncInBackground(
      `/api/store/products/${encodeURIComponent(id)}`,
      'PATCH',
      { ...updates, updatedAt },
      'No se pudo actualizar la prenda.'
    );
  };

  const deleteProduct = (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    syncInBackground(
      `/api/store/products/${encodeURIComponent(id)}`,
      'DELETE',
      undefined,
      'No se pudo eliminar la prenda.'
    );
  };

  const adjustStock = (id: string, delta: number) => {
    const updatedAt = new Date().toISOString();
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          const newStock = Math.max(0, p.stock + delta);
          syncInBackground(
            `/api/store/products/${encodeURIComponent(id)}`,
            'PATCH',
            { stock: newStock, updatedAt },
            'No se pudo actualizar el stock.'
          );
          return { ...p, stock: newStock, updatedAt };
        }
        return p;
      })
    );
  };

  const lowStockProducts = products.filter((p) => p.stock <= p.minStockAlert);

  const recordStockWriteOff = (params: {
    productId: string;
    quantity: number;
    reason: WriteOffReason;
    takenBy?: string;
    notes?: string;
  }): StockWriteOff | null => {
    const product = products.find((p) => p.id === params.productId);
    if (!product) return null;

    const qty = Math.max(1, Math.min(product.stock > 0 ? product.stock : params.quantity, Math.floor(params.quantity)));
    const now = new Date().toISOString();
    const writeOff: StockWriteOff = {
      id: 'wo-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      date: now,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      size: product.size,
      color: product.color,
      partnerId: product.partnerId,
      quantity: qty,
      unitCost: product.costPrice,
      totalCost: product.costPrice * qty,
      reason: params.reason,
      takenBy: params.takenBy?.trim() || undefined,
      notes: params.notes?.trim() || undefined,
    };

    setProducts((prev) =>
      prev.map((p) =>
        p.id === product.id ? { ...p, stock: Math.max(0, p.stock - qty), updatedAt: now } : p
      )
    );
    setStockWriteOffs((prev) => [writeOff, ...prev]);

    syncInBackground(
      '/api/store/write-offs',
      'POST',
      writeOff,
      'No se pudo registrar la baja de stock en la nube.'
    );
    return writeOff;
  };

  // Customers
  const addCustomer = (customer: Omit<Customer, 'id' | 'currentAccountBalance' | 'createdAt'>) => {
    const id = 'cust-' + Date.now();
    const newCustomer: Customer = {
      ...customer,
      id,
      currentAccountBalance: 0,
      createdAt: new Date().toISOString(),
    };
    setCustomers((prev) => [newCustomer, ...prev]);
    syncInBackground('/api/store/customers', 'POST', newCustomer, 'No se pudo guardar el cliente.');
    return id;
  };

  const updateCustomer = (id: string, updates: Partial<Customer>) => {
    setCustomers((prev) => prev.map((c) => (c.id === id ? { ...c, ...updates } : c)));
    syncInBackground(
      `/api/store/customers/${encodeURIComponent(id)}`,
      'PATCH',
      updates,
      'No se pudo actualizar el cliente.'
    );
  };

  const deleteCustomer = (id: string) => {
    setCustomers((prev) => prev.filter((c) => c.id !== id));
    syncInBackground(
      `/api/store/customers/${encodeURIComponent(id)}`,
      'DELETE',
      undefined,
      'No se pudo eliminar el cliente.'
    );
  };

  const importCustomersBulk = async (params: {
    customers: Array<{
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
  }): Promise<{ importedCount: number; updatedCount: number; skippedCount: number }> => {
    const res = await authFetch('/api/store/customers/import-bulk', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'No se pudieron importar los clientes.');
    }
    const data = await res.json();
    if (Array.isArray(data.customers)) {
      setCustomers(data.customers);
    }
    if (Array.isArray(data.ledgerEntries) && data.ledgerEntries.length > 0) {
      setCustomerLedger((prev) => [...data.ledgerEntries, ...prev]);
    }
    return {
      importedCount: Number(data.importedCount) || 0,
      updatedCount: Number(data.updatedCount) || 0,
      skippedCount: Number(data.skippedCount) || 0,
    };
  };

  const getCustomerDebtBreakdown = (customerId: string) => {
    const entries = customerLedger.filter((e) => e.customerId === customerId);
    let partner1TotalCharged = 0;
    let partner2TotalCharged = 0;
    let partner1TotalPaid = 0;
    let partner2TotalPaid = 0;

    entries.forEach((e) => {
      if (e.type === 'cargo') {
        partner1TotalCharged += e.partner1Allocated || 0;
        partner2TotalCharged += e.partner2Allocated || 0;
      } else if (e.type === 'pago') {
        partner1TotalPaid += e.partner1Allocated || 0;
        partner2TotalPaid += e.partner2Allocated || 0;
      }
    });

    const partner1Debt = Math.max(0, partner1TotalCharged - partner1TotalPaid);
    const partner2Debt = Math.max(0, partner2TotalCharged - partner2TotalPaid);
    const totalDebt = partner1Debt + partner2Debt;

    return { totalDebt, partner1Debt, partner2Debt };
  };

  const recordCustomerPayment = (params: {
    customerId: string;
    amount: number;
    partner1Allocated: number;
    partner2Allocated: number;
    paymentMethod: string;
    notes?: string;
  }) => {
    const now = new Date().toISOString();
    const newEntry: CustomerLedgerEntry = {
      id: 'ldg-' + Date.now(),
      customerId: params.customerId,
      date: now,
      type: 'pago',
      concept: `Pago a cuenta (${params.paymentMethod})${params.notes ? ` - ${params.notes}` : ''}`,
      amount: params.amount,
      partner1Allocated: params.partner1Allocated,
      partner2Allocated: params.partner2Allocated,
      paymentMethod: params.paymentMethod,
      notes: params.notes,
    };

    setCustomerLedger((prev) => [newEntry, ...prev]);
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id === params.customerId) {
          return {
            ...c,
            currentAccountBalance: Math.max(0, c.currentAccountBalance - params.amount),
          };
        }
        return c;
      })
    );

    syncInBackground(
      `/api/store/customers/${encodeURIComponent(params.customerId)}/payments`,
      'POST',
      newEntry,
      'No se pudo guardar el cobro en la nube.'
    );
  };

  const createSale = (saleData: {
    customerId?: string;
    customerName: string;
    items: SaleItem[];
    paymentMethod: PaymentMethod;
    partialPaymentMethod?: DeliveryPaymentMethod;
    amountPaid: number;
    amountToAccount: number;
    collectedPartner1: number;
    collectedPartner2: number;
    notes?: string;
  }): Sale => {
    const now = new Date().toISOString();
    const receiptNum = `TKT-${String(sales.length + 101).padStart(5, '0')}`;
    const totalAmount = saleData.items.reduce((acc, it) => acc + it.subtotal, 0);
    const totalCost = saleData.items.reduce((acc, it) => acc + it.unitCost * it.quantity, 0);

    const partner1Subtotal = saleData.items
      .filter((it) => it.partnerId === 'partner1')
      .reduce((acc, it) => acc + it.subtotal, 0);

    const partner2Subtotal = saleData.items
      .filter((it) => it.partnerId === 'partner2')
      .reduce((acc, it) => acc + it.subtotal, 0);

    let status: 'completada' | 'a_cuenta' | 'parcial' = 'completada';
    if (saleData.amountToAccount > 0) {
      status = saleData.amountPaid === 0 ? 'a_cuenta' : 'parcial';
    }

    const effectiveDeliveryMethod: DeliveryPaymentMethod | undefined =
      saleData.amountPaid > 0 && saleData.amountToAccount > 0
        ? saleData.paymentMethod === 'mixto' || saleData.paymentMethod === 'cuenta_corriente'
          ? saleData.partialPaymentMethod || 'efectivo'
          : (saleData.paymentMethod as DeliveryPaymentMethod)
        : undefined;

    const sale: Sale = {
      id: 'sale-' + Date.now(),
      receiptNumber: receiptNum,
      date: now,
      customerId: saleData.customerId,
      customerName: saleData.customerName,
      items: saleData.items,
      totalAmount,
      totalCost,
      paymentMethod: saleData.paymentMethod,
      ...(effectiveDeliveryMethod ? { partialPaymentMethod: effectiveDeliveryMethod } : {}),
      status,
      amountPaid: saleData.amountPaid,
      amountToAccount: saleData.amountToAccount,
      collectedPartner1: saleData.collectedPartner1,
      collectedPartner2: saleData.collectedPartner2,
      partner1Subtotal,
      partner2Subtotal,
      notes: saleData.notes,
    };

    setProducts((prev) =>
      prev.map((prod) => {
        const itemSold = saleData.items.find((it) => it.productId === prod.id);
        if (itemSold) {
          return {
            ...prod,
            stock: Math.max(0, prod.stock - itemSold.quantity),
            updatedAt: now,
          };
        }
        return prod;
      })
    );

    setSales((prev) => [sale, ...prev]);

    const newEntries: CustomerLedgerEntry[] = [];
    if (saleData.customerId) {
      const itemsSummary = saleData.items
        .map((it) => `${it.productName} (x${it.quantity})`)
        .join(', ');

      newEntries.push({
        id: 'ldg-' + Date.now() + '-chg',
        customerId: saleData.customerId,
        date: now,
        type: 'cargo',
        concept: `Compra ${receiptNum}: ${itemsSummary.substring(0, 70)}${itemsSummary.length > 70 ? '...' : ''}`,
        amount: totalAmount,
        saleId: sale.id,
        partner1Allocated: partner1Subtotal,
        partner2Allocated: partner2Subtotal,
        notes: saleData.notes,
      });

      if (saleData.amountPaid > 0) {
        const payMethodForLedger = effectiveDeliveryMethod
          ? getPaymentMethodLabel(effectiveDeliveryMethod)
          : getPaymentMethodLabel(saleData.paymentMethod);
        newEntries.push({
          id: 'ldg-' + Date.now() + '-pay',
          customerId: saleData.customerId,
          date: now,
          type: 'pago',
          concept:
            saleData.amountToAccount > 0
              ? `Entrega parcial en mostrador (${receiptNum}) · ${payMethodForLedger}`
              : `Pago en mostrador (${receiptNum})`,
          amount: saleData.amountPaid,
          saleId: sale.id,
          partner1Allocated: saleData.collectedPartner1,
          partner2Allocated: saleData.collectedPartner2,
          paymentMethod: payMethodForLedger,
        });
      }

      setCustomerLedger((prev) => [...newEntries, ...prev]);
      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id === saleData.customerId) {
            return {
              ...c,
              currentAccountBalance: c.currentAccountBalance + saleData.amountToAccount,
            };
          }
          return c;
        })
      );
    }

    syncInBackground(
      '/api/store/sales',
      'POST',
      { sale, ledgerEntries: newEntries },
      'No se pudo guardar la venta en la nube.'
    );

    return sale;
  };

  const getCustomerPurchaseHistory = (customerId: string) => {
    return sales.filter((s) => s.customerId === customerId);
  };

  const getCustomerLedger = (customerId: string) => {
    return customerLedger
      .filter((l) => l.customerId === customerId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  };

  // Suppliers
  const addSupplier = (supplier: Omit<Supplier, 'id' | 'balanceOwed' | 'createdAt'>) => {
    const id = 'sup-' + Date.now();
    const newSupplier: Supplier = {
      ...supplier,
      id,
      balanceOwed: 0,
      createdAt: new Date().toISOString(),
    };
    setSuppliers((prev) => [newSupplier, ...prev]);
    syncInBackground('/api/store/suppliers', 'POST', newSupplier, 'No se pudo guardar el proveedor.');
    return id;
  };

  const updateSupplier = (id: string, updates: Partial<Supplier>) => {
    setSuppliers((prev) => prev.map((s) => (s.id === id ? { ...s, ...updates } : s)));
    syncInBackground(
      `/api/store/suppliers/${encodeURIComponent(id)}`,
      'PATCH',
      updates,
      'No se pudo actualizar el proveedor.'
    );
  };

  const deleteSupplier = (id: string) => {
    setSuppliers((prev) => prev.filter((s) => s.id !== id));
    syncInBackground(
      `/api/store/suppliers/${encodeURIComponent(id)}`,
      'DELETE',
      undefined,
      'No se pudo eliminar el proveedor.'
    );
  };

  const recordSupplierPurchase = (params: {
    supplierId: string;
    invoiceNumber?: string;
    concept: string;
    amount: number;
    amountPaid?: number;
    partnerId: 'partner1' | 'partner2';
    paymentMethod?: string;
    notes?: string;
  }) => {
    const now = new Date().toISOString();
    const paid = Math.min(Math.max(0, params.amountPaid || 0), params.amount);
    const netDebtIncrease = params.amount - paid;

    const newMoves: SupplierMovement[] = [
      {
        id: 'supm-' + Date.now() + '-c',
        supplierId: params.supplierId,
        date: now,
        type: 'compra',
        invoiceNumber: params.invoiceNumber,
        concept: params.concept,
        amount: params.amount,
        partnerId: params.partnerId,
        notes: params.notes,
      },
    ];

    if (paid > 0) {
      newMoves.unshift({
        id: 'supm-' + Date.now() + '-p',
        supplierId: params.supplierId,
        date: now,
        type: 'pago',
        concept: `Pago en el momento (${params.paymentMethod || 'Efectivo'})`,
        amount: paid,
        partnerId: params.partnerId,
        paymentMethod: params.paymentMethod || 'Efectivo',
      });
    }

    setSupplierMovements((prev) => [...newMoves, ...prev]);
    setSuppliers((prev) =>
      prev.map((s) =>
        s.id === params.supplierId
          ? { ...s, balanceOwed: Math.max(0, s.balanceOwed + netDebtIncrease) }
          : s
      )
    );

    syncInBackground(
      `/api/store/suppliers/${encodeURIComponent(params.supplierId)}/movements`,
      'POST',
      { movements: newMoves, balanceDelta: netDebtIncrease },
      'No se pudo registrar la compra al proveedor.'
    );
  };

  const recordSupplierPayment = (params: {
    supplierId: string;
    amount: number;
    partnerId: 'partner1' | 'partner2';
    paymentMethod: string;
    notes?: string;
  }) => {
    const now = new Date().toISOString();
    const newMove: SupplierMovement = {
      id: 'supm-' + Date.now(),
      supplierId: params.supplierId,
      date: now,
      type: 'pago',
      concept: `Pago a proveedor (${params.paymentMethod})${params.notes ? ` - ${params.notes}` : ''}`,
      amount: params.amount,
      partnerId: params.partnerId,
      paymentMethod: params.paymentMethod,
      notes: params.notes,
    };

    setSupplierMovements((prev) => [newMove, ...prev]);
    setSuppliers((prev) =>
      prev.map((s) =>
        s.id === params.supplierId
          ? { ...s, balanceOwed: Math.max(0, s.balanceOwed - params.amount) }
          : s
      )
    );

    syncInBackground(
      `/api/store/suppliers/${encodeURIComponent(params.supplierId)}/movements`,
      'POST',
      { movements: [newMove], balanceDelta: -params.amount },
      'No se pudo registrar el pago al proveedor.'
    );
  };

  const getSupplierMovements = (supplierId: string) => {
    return supplierMovements
      .filter((m) => m.supplierId === supplierId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  };

  // Cash Shifts
  const activeShift = cashShifts.find((s) => s.status === 'abierta') || null;

  const getShiftSummary = (shift: CashShift) => {
    const startMs = new Date(shift.openedAt).getTime();
    const endMs = shift.closedAt ? new Date(shift.closedAt).getTime() : Date.now();

    const shiftSales = sales.filter((s) => {
      const t = new Date(s.date).getTime();
      return t >= startMs && t <= endMs;
    });

    let cashSalesTotal = 0;
    let transferTotal = 0;
    let cardTotal = 0;
    let partner1CashSales = 0;
    let partner2CashSales = 0;

    shiftSales.forEach((s) => {
      if (s.amountPaid <= 0) return;
      const effectiveMethod =
        s.paymentMethod === 'mixto' || s.paymentMethod === 'cuenta_corriente'
          ? s.partialPaymentMethod || 'efectivo'
          : s.paymentMethod;

      if (effectiveMethod === 'efectivo') {
        cashSalesTotal += s.amountPaid;
        partner1CashSales += s.collectedPartner1 || 0;
        partner2CashSales += s.collectedPartner2 || 0;
      } else if (effectiveMethod === 'transferencia') {
        transferTotal += s.amountPaid;
      } else if (effectiveMethod === 'tarjeta_debito' || effectiveMethod === 'tarjeta_credito') {
        cardTotal += s.amountPaid;
      }
    });

    const standalonePayments = customerLedger.filter((l) => {
      if (l.type !== 'pago' || l.saleId) return false;
      const t = new Date(l.date).getTime();
      return t >= startMs && t <= endMs;
    });

    let accountCashPaymentsTotal = 0;
    let partner1LedgerCash = 0;
    let partner2LedgerCash = 0;

    standalonePayments.forEach((p) => {
      const method = (p.paymentMethod || '').toLowerCase();
      if (method.includes('efectivo') || method === '') {
        accountCashPaymentsTotal += p.amount;
        partner1LedgerCash += p.partner1Allocated || 0;
        partner2LedgerCash += p.partner2Allocated || 0;
      } else if (method.includes('transferencia')) {
        transferTotal += p.amount;
      } else if (method.includes('tarjeta')) {
        cardTotal += p.amount;
      }
    });

    let manualInflows = 0;
    let manualOutflows = 0;
    let partner1ManualNet = 0;
    let partner2ManualNet = 0;

    shift.movements.forEach((m) => {
      if (m.type === 'ingreso') {
        manualInflows += m.amount;
        if (m.partnerId === 'partner1') partner1ManualNet += m.amount;
        else if (m.partnerId === 'partner2') partner2ManualNet += m.amount;
      } else {
        manualOutflows += m.amount;
        if (m.partnerId === 'partner1') partner1ManualNet -= m.amount;
        else if (m.partnerId === 'partner2') partner2ManualNet -= m.amount;
      }
    });

    const expectedCash =
      shift.openingCash +
      cashSalesTotal +
      accountCashPaymentsTotal +
      manualInflows -
      manualOutflows;

    return {
      cashSalesTotal,
      accountCashPaymentsTotal,
      transferTotal,
      cardTotal,
      manualInflows,
      manualOutflows,
      expectedCash,
      partner1CashNet: partner1CashSales + partner1LedgerCash + partner1ManualNet,
      partner2CashNet: partner2CashSales + partner2LedgerCash + partner2ManualNet,
      shiftSalesCount: shiftSales.length,
    };
  };

  const openCashShift = (openingCash: number, openedBy: string) => {
    if (activeShift) return;
    const newShift: CashShift = {
      id: 'shift-' + Date.now(),
      openedAt: new Date().toISOString(),
      status: 'abierta',
      openedBy: openedBy.trim() || config.partner1.name,
      openingCash: Math.max(0, openingCash),
      movements: [],
    };
    setCashShifts((prev) => [newShift, ...prev]);
    syncInBackground('/api/store/cash-shifts', 'POST', newShift, 'No se pudo abrir la caja en la nube.');
  };

  const addCashMovement = (movement: Omit<CashMovement, 'id' | 'date'>) => {
    if (!activeShift) return;
    const newMove: CashMovement = {
      ...movement,
      id: 'cm-' + Date.now(),
      date: new Date().toISOString(),
    };
    setCashShifts((prev) =>
      prev.map((s) =>
        s.id === activeShift.id ? { ...s, movements: [newMove, ...s.movements] } : s
      )
    );
    syncInBackground(
      `/api/store/cash-shifts/${encodeURIComponent(activeShift.id)}/movements`,
      'POST',
      newMove,
      'No se pudo guardar el movimiento de caja.'
    );
  };

  const closeCashShift = (params: { countedCash: number; notes?: string }): CashShift | null => {
    if (!activeShift) return null;
    const closedAt = new Date().toISOString();
    const shiftToClose = { ...activeShift, closedAt };
    const summary = getShiftSummary(shiftToClose);
    const difference = params.countedCash - summary.expectedCash;

    const closedShift: CashShift = {
      ...shiftToClose,
      status: 'cerrada',
      totalCashSales: summary.cashSalesTotal,
      totalAccountCashPayments: summary.accountCashPaymentsTotal,
      totalTransfer: summary.transferTotal,
      totalCard: summary.cardTotal,
      expectedCash: summary.expectedCash,
      countedCash: params.countedCash,
      difference,
      partner1CashNet: summary.partner1CashNet,
      partner2CashNet: summary.partner2CashNet,
      notes: params.notes,
    };

    setCashShifts((prev) => prev.map((s) => (s.id === activeShift.id ? closedShift : s)));
    syncInBackground(
      `/api/store/cash-shifts/${encodeURIComponent(activeShift.id)}/close`,
      'POST',
      closedShift,
      'No se pudo cerrar el turno de caja en la nube.'
    );
    return closedShift;
  };

  const resetToDemoData = () => {
    authFetch('/api/store/reset-demo', { method: 'POST' })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const bundle = await res.json();
        applyCloudBundle(bundle);
      })
      .catch(() => {
        setSyncError('No se pudo restablecer los datos de prueba.');
      });
  };

  const exportDataJson = () => {
    const data = {
      config,
      products,
      customers,
      sales,
      customerLedger,
      suppliers,
      supplierMovements,
      cashShifts,
      stockWriteOffs,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `boutique_backup_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const importDataJson = (jsonString: string): boolean => {
    try {
      const data = JSON.parse(jsonString);
      if (!data.products || !Array.isArray(data.products)) return false;
      const bundle = {
        config: data.config || config,
        products: data.products || [],
        customers: data.customers || [],
        sales: data.sales || [],
        customerLedger: data.customerLedger || [],
        suppliers: data.suppliers || [],
        supplierMovements: data.supplierMovements || [],
        cashShifts: data.cashShifts || [],
        stockWriteOffs: data.stockWriteOffs || [],
      };
      applyCloudBundle(bundle);
      syncInBackground(
        '/api/store/import',
        'POST',
        bundle,
        'No se pudo sincronizar el respaldo importado con la nube.'
      );
      return true;
    } catch {
      return false;
    }
  };

  const migrateLegacyLocalData = async (): Promise<boolean> => {
    try {
      const parseKey = <T,>(key: string, fallback: T): T => {
        const raw = localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : fallback;
      };
      const bundle = {
        config: parseKey(LEGACY_KEYS.CONFIG, config),
        products: parseKey(LEGACY_KEYS.PRODUCTS, products),
        customers: parseKey(LEGACY_KEYS.CUSTOMERS, customers),
        sales: parseKey(LEGACY_KEYS.SALES, sales),
        customerLedger: parseKey(LEGACY_KEYS.LEDGER, customerLedger),
        suppliers: parseKey(LEGACY_KEYS.SUPPLIERS, suppliers),
        supplierMovements: parseKey(LEGACY_KEYS.SUPPLIER_MOVEMENTS, supplierMovements),
        cashShifts: parseKey(LEGACY_KEYS.CASH_SHIFTS, cashShifts),
      };
      const res = await authFetch('/api/store/import', {
        method: 'POST',
        body: JSON.stringify(bundle),
      });
      if (!res.ok) return false;
      const saved = await res.json();
      applyCloudBundle(saved);
      Object.values(LEGACY_KEYS).forEach((k) => localStorage.removeItem(k));
      setHasLegacyLocalData(false);
      return true;
    } catch {
      return false;
    }
  };

  return (
    <StoreContext.Provider
      value={{
        config,
        updateConfig,
        updatePartnerName,
        products,
        addProduct,
        updateProduct,
        deleteProduct,
        adjustStock,
        lowStockProducts,
        stockWriteOffs,
        recordStockWriteOff,
        customers,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        importCustomersBulk,
        sales,
        createSale,
        customerLedger,
        recordCustomerPayment,
        getCustomerPurchaseHistory,
        getCustomerLedger,
        getCustomerDebtBreakdown,
        suppliers,
        supplierMovements,
        addSupplier,
        updateSupplier,
        deleteSupplier,
        recordSupplierPurchase,
        recordSupplierPayment,
        getSupplierMovements,
        cashShifts,
        activeShift,
        openCashShift,
        addCashMovement,
        closeCashShift,
        getShiftSummary,
        resetToDemoData,
        exportDataJson,
        importDataJson,
        isLoadingCloud,
        syncError,
        clearSyncError: () => setSyncError(null),
        reloadFromCloud,
        applyCloudBundle,
        authFetch,
        hasLegacyLocalData,
        migrateLegacyLocalData,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
};
