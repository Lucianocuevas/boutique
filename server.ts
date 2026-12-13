import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  addCashMovementRepo,
  buildAccountingCsvRepo,
  buildAccountingJournalRepo,
  closeCashShiftRepo,
  createApiTokenRepo,
  createCloudBackupRepo,
  deleteCloudBackupRepo,
  deleteCustomerRepo,
  deleteProductRepo,
  deleteSupplierRepo,
  importCustomersBulkRepo,
  insertCustomerRepo,
  insertProductRepo,
  insertSupplierRepo,
  listApiTokensRepo,
  listCloudBackupsRepo,
  loadOrInitializeStoreBundle,
  openCashShiftRepo,
  recordCustomerPaymentRepo,
  recordSaleRepo,
  recordStockWriteOffRepo,
  recordSupplierMovesRepo,
  replaceStoreBundle,
  restoreCloudBackupRepo,
  revokeApiTokenRepo,
  updateCustomerRepo,
  updateProductRepo,
  updateSupplierRepo,
  upsertStoreConfig,
  type StoreBundle,
} from './src/db/storeRepo.ts';
import {
  initialCashShifts,
  initialConfig,
  initialCustomerLedger,
  initialCustomers,
  initialProducts,
  initialSales,
  initialSupplierMovements,
  initialSuppliers,
} from './src/data/initialData.ts';
import {
  requireApiOrFirebaseAuth,
  requireAuth,
  type AuthRequest,
} from './src/middleware/auth.ts';
import type {
  CashShift,
  CustomerLedgerEntry,
  Sale,
  SaleItem,
  StockWriteOff,
  SupplierMovement,
} from './src/types/index.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.set('trust proxy', 1);
app.use(express.json({ limit: '6mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'boutique-pos-api', timestamp: new Date().toISOString() });
});

// ==========================================
// 1. AUTHENTICATED STORE PERSISTENCE ROUTES
// ==========================================

app.get('/api/store/bootstrap', requireAuth, async (req: AuthRequest, res) => {
  try {
    const bundle = await loadOrInitializeStoreBundle(req.user!.uid);
    res.json(bundle);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al cargar datos.';
    res.status(500).json({ error: msg });
  }
});

app.put('/api/store/config', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body || typeof body.storeName !== 'string') {
      return res.status(400).json({ error: 'Datos de configuración inválidos.' });
    }
    await upsertStoreConfig(req.user!.uid, {
      storeName: body.storeName.trim() || 'Boutique',
      storeAddress: String(body.storeAddress || ''),
      storePhone: String(body.storePhone || ''),
      storeLogo: typeof body.storeLogo === 'string' ? body.storeLogo : undefined,
      currency: String(body.currency || '$'),
      partner1: {
        id: 'partner1',
        name: String(body.partner1?.name || 'Socio 1'),
      },
      partner2: {
        id: 'partner2',
        name: String(body.partner2?.name || 'Socio 2'),
      },
    });
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al actualizar configuración.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/store/import', requireAuth, async (req: AuthRequest, res) => {
  try {
    const data = req.body as Partial<StoreBundle>;
    if (!data || !Array.isArray(data.products) || !Array.isArray(data.customers)) {
      return res.status(400).json({ error: 'Formato de respaldo JSON inválido.' });
    }
    const bundle: StoreBundle = {
      config: data.config || initialConfig,
      products: data.products || [],
      customers: data.customers || [],
      sales: Array.isArray(data.sales) ? data.sales : [],
      customerLedger: Array.isArray(data.customerLedger) ? data.customerLedger : [],
      suppliers: Array.isArray(data.suppliers) ? data.suppliers : [],
      supplierMovements: Array.isArray(data.supplierMovements) ? data.supplierMovements : [],
      cashShifts: Array.isArray(data.cashShifts) ? data.cashShifts : [],
      stockWriteOffs: Array.isArray(data.stockWriteOffs) ? data.stockWriteOffs : [],
    };
    await replaceStoreBundle(req.user!.uid, bundle);
    res.json(bundle);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al importar datos.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/store/reset-demo', requireAuth, async (req: AuthRequest, res) => {
  try {
    const demoBundle: StoreBundle = {
      config: initialConfig,
      products: initialProducts,
      customers: initialCustomers,
      sales: initialSales,
      customerLedger: initialCustomerLedger,
      suppliers: initialSuppliers,
      supplierMovements: initialSupplierMovements,
      cashShifts: initialCashShifts,
    };
    await replaceStoreBundle(req.user!.uid, demoBundle);
    res.json(demoBundle);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al restablecer datos.';
    res.status(500).json({ error: msg });
  }
});

// Products
app.post('/api/store/products', requireAuth, async (req: AuthRequest, res) => {
  try {
    const p = req.body;
    if (!p || typeof p.id !== 'string' || typeof p.name !== 'string') {
      return res.status(400).json({ error: 'Datos de prenda inválidos.' });
    }
    await insertProductRepo(req.user!.uid, p);
    res.status(201).json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al crear prenda.';
    res.status(500).json({ error: msg });
  }
});

app.patch('/api/store/products/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await updateProductRepo(req.user!.uid, req.params.id, req.body || {});
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al actualizar prenda.';
    res.status(500).json({ error: msg });
  }
});

app.delete('/api/store/products/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await deleteProductRepo(req.user!.uid, req.params.id);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al eliminar prenda.';
    res.status(500).json({ error: msg });
  }
});

// Stock Write-offs (defective items / personal use)
app.post('/api/store/write-offs', requireAuth, async (req: AuthRequest, res) => {
  try {
    const w = req.body as StockWriteOff;
    const allowedReasons = new Set(['falla', 'uso_propio', 'perdida_robo', 'otro']);
    if (
      !w ||
      typeof w.id !== 'string' ||
      typeof w.productId !== 'string' ||
      typeof w.quantity !== 'number' ||
      w.quantity <= 0 ||
      !allowedReasons.has(w.reason)
    ) {
      return res.status(400).json({ error: 'Datos de baja de stock inválidos.' });
    }
    await recordStockWriteOffRepo(req.user!.uid, w);
    res.status(201).json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al registrar baja de stock.';
    res.status(500).json({ error: msg });
  }
});

// Customers & Ledger
app.post('/api/store/customers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const c = req.body;
    if (!c || typeof c.id !== 'string' || typeof c.name !== 'string') {
      return res.status(400).json({ error: 'Datos de cliente inválidos.' });
    }
    await insertCustomerRepo(req.user!.uid, c);
    res.status(201).json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al registrar cliente.';
    res.status(500).json({ error: msg });
  }
});

app.patch('/api/store/customers/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await updateCustomerRepo(req.user!.uid, req.params.id, req.body || {});
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al actualizar cliente.';
    res.status(500).json({ error: msg });
  }
});

app.delete('/api/store/customers/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await deleteCustomerRepo(req.user!.uid, req.params.id);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al eliminar cliente.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/store/customers/:id/payments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const entry = req.body as CustomerLedgerEntry;
    if (!entry || typeof entry.id !== 'string' || typeof entry.amount !== 'number' || entry.amount <= 0) {
      return res.status(400).json({ error: 'Datos de cobro inválidos.' });
    }
    await recordCustomerPaymentRepo({
      userUid: req.user!.uid,
      entry: { ...entry, customerId: req.params.id },
    });
    res.status(201).json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al registrar cobro.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/store/customers/import-bulk', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body || !Array.isArray(body.customers) || body.customers.length === 0) {
      return res.status(400).json({ error: 'Debe enviar un listado válido de clientes para importar.' });
    }
    if (body.customers.length > 5000) {
      return res.status(400).json({ error: 'El lote supera el límite de 5000 clientes por operación.' });
    }
    const duplicateMode = body.duplicateMode === 'update' ? 'update' : 'skip';
    const balancePartnerAllocation =
      body.balancePartnerAllocation === 'partner1' || body.balancePartnerAllocation === 'partner2'
        ? body.balancePartnerAllocation
        : 'split';

    const result = await importCustomersBulkRepo({
      userUid: req.user!.uid,
      customersList: body.customers,
      duplicateMode,
      balancePartnerAllocation,
    });
    res.status(201).json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al importar clientes.';
    res.status(500).json({ error: msg });
  }
});

// Sales
app.post('/api/store/sales', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { sale, ledgerEntries } = req.body as {
      sale: Sale;
      ledgerEntries?: CustomerLedgerEntry[];
    };
    if (!sale || typeof sale.id !== 'string' || !Array.isArray(sale.items)) {
      return res.status(400).json({ error: 'Datos de venta inválidos.' });
    }
    await recordSaleRepo({
      userUid: req.user!.uid,
      sale,
      ledgerEntries: Array.isArray(ledgerEntries) ? ledgerEntries : [],
    });
    res.status(201).json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al registrar venta.';
    res.status(500).json({ error: msg });
  }
});

// Suppliers
app.post('/api/store/suppliers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sup = req.body;
    if (!sup || typeof sup.id !== 'string' || typeof sup.name !== 'string') {
      return res.status(400).json({ error: 'Datos de proveedor inválidos.' });
    }
    await insertSupplierRepo(req.user!.uid, sup);
    res.status(201).json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al registrar proveedor.';
    res.status(500).json({ error: msg });
  }
});

app.patch('/api/store/suppliers/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await updateSupplierRepo(req.user!.uid, req.params.id, req.body || {});
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al actualizar proveedor.';
    res.status(500).json({ error: msg });
  }
});

app.delete('/api/store/suppliers/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await deleteSupplierRepo(req.user!.uid, req.params.id);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al eliminar proveedor.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/store/suppliers/:id/movements', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { movements, balanceDelta } = req.body as {
      movements: SupplierMovement[];
      balanceDelta: number;
    };
    if (!Array.isArray(movements) || typeof balanceDelta !== 'number') {
      return res.status(400).json({ error: 'Movimientos de proveedor inválidos.' });
    }
    await recordSupplierMovesRepo({
      userUid: req.user!.uid,
      supplierId: req.params.id,
      movements,
      balanceDelta,
    });
    res.status(201).json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al registrar movimiento.';
    res.status(500).json({ error: msg });
  }
});

// Cash Shifts
app.post('/api/store/cash-shifts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const shift = req.body as CashShift;
    if (!shift || typeof shift.id !== 'string') {
      return res.status(400).json({ error: 'Turno de caja inválido.' });
    }
    await openCashShiftRepo(req.user!.uid, shift);
    res.status(201).json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al abrir caja.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/store/cash-shifts/:id/movements', requireAuth, async (req: AuthRequest, res) => {
  try {
    const movement = req.body;
    if (!movement || typeof movement.id !== 'string' || typeof movement.amount !== 'number') {
      return res.status(400).json({ error: 'Movimiento de caja inválido.' });
    }
    await addCashMovementRepo(req.user!.uid, req.params.id, movement);
    res.status(201).json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al registrar movimiento.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/store/cash-shifts/:id/close', requireAuth, async (req: AuthRequest, res) => {
  try {
    const closedShift = req.body as CashShift;
    if (!closedShift || closedShift.id !== req.params.id) {
      return res.status(400).json({ error: 'Datos de cierre de caja inválidos.' });
    }
    await closeCashShiftRepo(req.user!.uid, closedShift);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al cerrar caja.';
    res.status(500).json({ error: msg });
  }
});

// ==========================================
// 2. CLOUD BACKUP SNAPSHOTS
// ==========================================

app.get('/api/backups', requireAuth, async (req: AuthRequest, res) => {
  try {
    const list = await listCloudBackupsRepo(req.user!.uid);
    res.json({ backups: list });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al listar respaldos.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/backups', requireAuth, async (req: AuthRequest, res) => {
  try {
    const label = typeof req.body?.label === 'string' ? req.body.label : undefined;
    const backup = await createCloudBackupRepo(req.user!.uid, label);
    res.status(201).json({ backup });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al crear respaldo.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/backups/:id/restore', requireAuth, async (req: AuthRequest, res) => {
  try {
    const bundle = await restoreCloudBackupRepo(req.user!.uid, req.params.id);
    res.json(bundle);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al restaurar respaldo.';
    res.status(500).json({ error: msg });
  }
});

app.delete('/api/backups/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await deleteCloudBackupRepo(req.user!.uid, req.params.id);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al eliminar respaldo.';
    res.status(500).json({ error: msg });
  }
});

// ==========================================
// 3. API KEYS MANAGEMENT (MOBILE & ACCOUNTING)
// ==========================================

app.get('/api/tokens', requireAuth, async (req: AuthRequest, res) => {
  try {
    const tokens = await listApiTokensRepo(req.user!.uid);
    res.json({ tokens });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al listar llaves API.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/tokens', requireAuth, async (req: AuthRequest, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name : 'App Móvil / Externa';
    const scope = req.body?.scope === 'read' ? 'read' : 'read_write';
    const result = await createApiTokenRepo({ userUid: req.user!.uid, name, scope });
    res.status(201).json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al generar llave API.';
    res.status(500).json({ error: msg });
  }
});

app.delete('/api/tokens/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await revokeApiTokenRepo(req.user!.uid, req.params.id);
    res.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al revocar llave API.';
    res.status(500).json({ error: msg });
  }
});

// ==========================================
// 4. PUBLIC / EXTERNAL INTEGRATION API v1
//    (Mobile App & Accounting Systems)
// ==========================================

app.get('/api/v1/openapi.json', (req, res) => {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  res.json({
    openapi: '3.0.3',
    info: {
      title: 'Boutique POS & Contabilidad API v1',
      version: '1.0.0',
      description:
        'API REST para conectar aplicaciones móviles (Android/iOS/Flutter/React Native) y sistemas contables externos.',
    },
    servers: [{ url: baseUrl }],
    components: {
      securitySchemes: {
        ApiKeyAuth: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
        BearerAuth: { type: 'http', scheme: 'bearer' },
      },
    },
    security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
    paths: {
      '/api/v1/summary': { get: { summary: 'Resumen ejecutivo, alertas de stock y saldos por socio' } },
      '/api/v1/products': {
        get: { summary: 'Listar catálogo de prendas' },
        post: { summary: 'Crear nueva prenda' },
      },
      '/api/v1/customers': { get: { summary: 'Listar clientes y saldos de cuenta corriente' } },
      '/api/v1/customers/{id}/ledger': { get: { summary: 'Movimientos detallados de cuenta corriente' } },
      '/api/v1/sales': {
        get: { summary: 'Listar historial de ventas' },
        post: { summary: 'Registrar nueva venta desde app móvil' },
      },
      '/api/v1/write-offs': {
        get: { summary: 'Listar bajas de stock por falla o uso propio' },
      },
      '/api/v1/accounting/journal': {
        get: { summary: 'Asientos contables estructurados (Debe/Haber por socio)' },
      },
      '/api/v1/accounting/export': {
        get: { summary: 'Exportar libro diario en CSV (Excel/Tango/Colppy) o JSON' },
      },
    },
  });
});

app.get('/api/v1/summary', requireApiOrFirebaseAuth, async (req: AuthRequest, res) => {
  try {
    const bundle = await loadOrInitializeStoreBundle(req.user!.uid);
    const lowStock = bundle.products.filter((p) => p.stock <= p.minStockAlert);
    const totalReceivables = bundle.customers.reduce(
      (sum, c) => sum + Math.max(0, c.currentAccountBalance),
      0
    );
    const totalPayables = bundle.suppliers.reduce((sum, s) => sum + Math.max(0, s.balanceOwed), 0);

    res.json({
      store: {
        name: bundle.config.storeName,
        currency: bundle.config.currency,
        partners: [bundle.config.partner1.name, bundle.config.partner2.name],
      },
      metrics: {
        productsCount: bundle.products.length,
        lowStockCount: lowStock.length,
        customersCount: bundle.customers.length,
        totalReceivables,
        suppliersCount: bundle.suppliers.length,
        totalPayables,
        salesCount: bundle.sales.length,
        totalRevenue: bundle.sales.reduce((sum, s) => sum + s.totalAmount, 0),
      },
      lowStockProducts: lowStock,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al obtener resumen.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/v1/products', requireApiOrFirebaseAuth, async (req: AuthRequest, res) => {
  try {
    const bundle = await loadOrInitializeStoreBundle(req.user!.uid);
    res.json({ count: bundle.products.length, products: bundle.products });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al obtener productos.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/v1/products', requireApiOrFirebaseAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body || typeof body.name !== 'string' || typeof body.sku !== 'string') {
      return res.status(400).json({ error: 'Se requiere name y sku.' });
    }
    const now = new Date().toISOString();
    const product = {
      id: 'prod-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      sku: body.sku.trim(),
      name: body.name.trim(),
      category: String(body.category || 'General'),
      size: String(body.size || 'Único'),
      color: String(body.color || 'Varios'),
      costPrice: Number(body.costPrice) || 0,
      salePrice: Number(body.salePrice) || 0,
      stock: Math.max(0, Number(body.stock) || 0),
      minStockAlert: Math.max(0, Number(body.minStockAlert) || 3),
      partnerId: body.partnerId === 'partner2' ? ('partner2' as const) : ('partner1' as const),
      createdAt: now,
      updatedAt: now,
    };
    await insertProductRepo(req.user!.uid, product);
    res.status(201).json({ product });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al crear producto.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/v1/customers', requireApiOrFirebaseAuth, async (req: AuthRequest, res) => {
  try {
    const bundle = await loadOrInitializeStoreBundle(req.user!.uid);
    res.json({ count: bundle.customers.length, customers: bundle.customers });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al obtener clientes.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/v1/customers/:id/ledger', requireApiOrFirebaseAuth, async (req: AuthRequest, res) => {
  try {
    const bundle = await loadOrInitializeStoreBundle(req.user!.uid);
    const customer = bundle.customers.find((c) => c.id === req.params.id);
    if (!customer) {
      return res.status(404).json({ error: 'Cliente no encontrado.' });
    }
    const entries = bundle.customerLedger.filter((l) => l.customerId === customer.id);
    res.json({ customer, entries });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al obtener movimientos.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/v1/sales', requireApiOrFirebaseAuth, async (req: AuthRequest, res) => {
  try {
    const bundle = await loadOrInitializeStoreBundle(req.user!.uid);
    const month = typeof req.query.month === 'string' ? req.query.month : '';
    const filtered = month ? bundle.sales.filter((s) => s.date.startsWith(month)) : bundle.sales;
    res.json({ count: filtered.length, sales: filtered });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al obtener ventas.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/v1/write-offs', requireApiOrFirebaseAuth, async (req: AuthRequest, res) => {
  try {
    const bundle = await loadOrInitializeStoreBundle(req.user!.uid);
    const list = bundle.stockWriteOffs || [];
    res.json({ count: list.length, writeOffs: list });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al obtener bajas de stock.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/v1/sales', requireApiOrFirebaseAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body || !Array.isArray(body.items) || body.items.length === 0) {
      return res.status(400).json({ error: 'Se requiere al menos un ítem en items.' });
    }
    const bundle = await loadOrInitializeStoreBundle(req.user!.uid);
    const now = new Date().toISOString();
    const receiptNumber = `TKT-${String(bundle.sales.length + 101).padStart(5, '0')}`;

    const items: SaleItem[] = body.items.map((it: SaleItem) => ({
      productId: String(it.productId),
      productName: String(it.productName),
      sku: String(it.sku || ''),
      size: String(it.size || ''),
      color: String(it.color || ''),
      partnerId: it.partnerId === 'partner2' ? 'partner2' : 'partner1',
      quantity: Math.max(1, Number(it.quantity) || 1),
      unitCost: Number(it.unitCost) || 0,
      unitPrice: Number(it.unitPrice) || 0,
      subtotal: Number(it.subtotal) || (Number(it.unitPrice) || 0) * (Number(it.quantity) || 1),
    }));

    const totalAmount = items.reduce((a, b) => a + b.subtotal, 0);
    const totalCost = items.reduce((a, b) => a + b.unitCost * b.quantity, 0);
    const partner1Subtotal = items
      .filter((i) => i.partnerId === 'partner1')
      .reduce((a, b) => a + b.subtotal, 0);
    const partner2Subtotal = items
      .filter((i) => i.partnerId === 'partner2')
      .reduce((a, b) => a + b.subtotal, 0);

    const amountPaid = Math.min(totalAmount, Math.max(0, Number(body.amountPaid ?? totalAmount)));
    const amountToAccount = Math.max(0, totalAmount - amountPaid);
    const allowedDeliveryMethods = new Set([
      'efectivo',
      'transferencia',
      'tarjeta_debito',
      'tarjeta_credito',
    ]);
    const partialPaymentMethod =
      amountToAccount > 0 &&
      amountPaid > 0 &&
      typeof body.partialPaymentMethod === 'string' &&
      allowedDeliveryMethods.has(body.partialPaymentMethod)
        ? (body.partialPaymentMethod as Sale['partialPaymentMethod'])
        : undefined;

    const sale: Sale = {
      id: 'sale-' + Date.now(),
      receiptNumber,
      date: now,
      customerId: typeof body.customerId === 'string' ? body.customerId : undefined,
      customerName: String(body.customerName || 'Consumidor Final'),
      items,
      totalAmount,
      totalCost,
      paymentMethod: body.paymentMethod || 'efectivo',
      ...(partialPaymentMethod ? { partialPaymentMethod } : {}),
      status: amountToAccount > 0 ? (amountPaid === 0 ? 'a_cuenta' : 'parcial') : 'completada',
      amountPaid,
      amountToAccount,
      collectedPartner1: Number(body.collectedPartner1 ?? (amountPaid > 0 ? partner1Subtotal : 0)),
      collectedPartner2: Number(body.collectedPartner2 ?? (amountPaid > 0 ? partner2Subtotal : 0)),
      partner1Subtotal,
      partner2Subtotal,
      notes: typeof body.notes === 'string' ? body.notes : undefined,
    };

    const ledgerEntries: CustomerLedgerEntry[] = [];
    if (sale.customerId) {
      ledgerEntries.push({
        id: 'ldg-' + Date.now() + '-chg',
        customerId: sale.customerId,
        date: now,
        type: 'cargo',
        concept: `Compra ${receiptNumber}`,
        amount: totalAmount,
        saleId: sale.id,
        partner1Allocated: partner1Subtotal,
        partner2Allocated: partner2Subtotal,
      });
      if (amountPaid > 0) {
        const effectivePayMethod =
          sale.paymentMethod === 'mixto' || sale.paymentMethod === 'cuenta_corriente'
            ? sale.partialPaymentMethod || 'efectivo'
            : sale.paymentMethod;
        ledgerEntries.push({
          id: 'ldg-' + Date.now() + '-pay',
          customerId: sale.customerId,
          date: now,
          type: 'pago',
          concept: `Pago en mostrador (${receiptNumber})`,
          amount: amountPaid,
          saleId: sale.id,
          partner1Allocated: sale.collectedPartner1,
          partner2Allocated: sale.collectedPartner2,
          paymentMethod: effectivePayMethod,
        });
      }
    }

    await recordSaleRepo({ userUid: req.user!.uid, sale, ledgerEntries });
    res.status(201).json({ sale });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al crear venta.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/v1/accounting/journal', requireApiOrFirebaseAuth, async (req: AuthRequest, res) => {
  try {
    const month = typeof req.query.month === 'string' ? req.query.month : undefined;
    const journal = await buildAccountingJournalRepo(req.user!.uid, month);
    res.json(journal);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al generar libro diario.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/v1/accounting/export', requireApiOrFirebaseAuth, async (req: AuthRequest, res) => {
  try {
    const month = typeof req.query.month === 'string' ? req.query.month : undefined;
    const format = req.query.format === 'json' ? 'json' : 'csv';
    if (format === 'json') {
      const journal = await buildAccountingJournalRepo(req.user!.uid, month);
      return res.json(journal);
    }

    const csv = await buildAccountingCsvRepo(req.user!.uid, month);
    const filename = `Libro_Contable_${month || 'completo'}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Error al exportar contabilidad.';
    res.status(500).json({ error: msg });
  }
});

// ==========================================
// 5. VITE DEV MIDDLEWARE / PRODUCTION STATIC
// ==========================================

async function startServer() {
  const port = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
