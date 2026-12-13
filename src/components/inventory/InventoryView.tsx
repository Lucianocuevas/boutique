import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  AlertTriangle,
  Minus,
  Edit2,
  Trash2,
  Package,
  Layers,
  TrendingUp,
  X,
  Check,
  Barcode,
  ArchiveX,
  UserCheck,
  ShieldAlert,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { Product, WriteOffReason } from '../../types';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { BarcodeLabelsPrintModal } from './BarcodeLabelsPrintModal';

const REASON_LABELS: Record<WriteOffReason, string> = {
  falla: 'Falla / Dañada',
  uso_propio: 'Uso Propio / Retiro',
  perdida_robo: 'Pérdida / Extravío',
  otro: 'Otro Motivo',
};

export const InventoryView: React.FC = () => {
  const {
    config,
    products,
    stockWriteOffs,
    addProduct,
    updateProduct,
    deleteProduct,
    adjustStock,
    recordStockWriteOff,
  } = useStore();

  const [search, setSearch] = useState('');
  const [partnerFilter, setPartnerFilter] = useState<'all' | 'partner1' | 'partner2'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [onlyLowStock, setOnlyLowStock] = useState<boolean>(false);

  // View tab & modals
  const [activeSubTab, setActiveSubTab] = useState<'stock' | 'bajas'>('stock');
  const [reasonFilter, setReasonFilter] = useState<'all' | WriteOffReason>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isBarcodeModalOpen, setIsBarcodeModalOpen] = useState(false);
  const [selectedProductForBarcode, setSelectedProductForBarcode] = useState<string | undefined>(undefined);

  // Write-off modal state
  const [writeOffProduct, setWriteOffProduct] = useState<Product | null>(null);
  const [writeOffReason, setWriteOffReason] = useState<WriteOffReason>('falla');
  const [writeOffQty, setWriteOffQty] = useState<string>('1');
  const [writeOffTakenBy, setWriteOffTakenBy] = useState<string>('');
  const [writeOffNotes, setWriteOffNotes] = useState<string>('');
  const [writeOffStatus, setWriteOffStatus] = useState<string | null>(null);

  // Form state
  const [formData, setFormData] = useState({
    sku: '',
    name: '',
    category: 'Remeras',
    size: 'M',
    color: '',
    costPrice: '',
    salePrice: '',
    stock: '',
    minStockAlert: '3',
    partnerId: 'partner1' as 'partner1' | 'partner2',
  });

  const categories = useMemo(() => {
    const set = new Set<string>(['Remeras', 'Pantalones', 'Camisas', 'Buzos', 'Abrigos', 'Vestidos', 'Accesorios']);
    products.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [products]);

  // Filtered inventory
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchSearch =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.sku.toLowerCase().includes(search.toLowerCase()) ||
        p.color.toLowerCase().includes(search.toLowerCase());
      const matchPartner = partnerFilter === 'all' || p.partnerId === partnerFilter;
      const matchCategory = categoryFilter === 'all' || p.category === categoryFilter;
      const matchLowStock = onlyLowStock ? p.stock <= p.minStockAlert : true;
      return matchSearch && matchPartner && matchCategory && matchLowStock;
    });
  }, [products, search, partnerFilter, categoryFilter, onlyLowStock]);

  // Inventory financial metrics
  const metrics = useMemo(() => {
    let totalItems = 0;
    let totalCostVal = 0;
    let totalSaleVal = 0;
    let lowStockCount = 0;

    let p1Cost = 0;
    let p1Sale = 0;
    let p2Cost = 0;
    let p2Sale = 0;

    products.forEach((p) => {
      totalItems += p.stock;
      const costSub = p.costPrice * p.stock;
      const saleSub = p.salePrice * p.stock;
      totalCostVal += costSub;
      totalSaleVal += saleSub;
      if (p.stock <= p.minStockAlert) lowStockCount++;

      if (p.partnerId === 'partner1') {
        p1Cost += costSub;
        p1Sale += saleSub;
      } else {
        p2Cost += costSub;
        p2Sale += saleSub;
      }
    });

    return {
      totalSKUs: products.length,
      totalItems,
      totalCostVal,
      totalSaleVal,
      lowStockCount,
      p1Cost,
      p1Sale,
      p2Cost,
      p2Sale,
    };
  }, [products]);

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setFormData({
      sku: `ART-${Math.floor(100 + Math.random() * 900)}`,
      name: '',
      category: 'Remeras',
      size: 'M',
      color: '',
      costPrice: '',
      salePrice: '',
      stock: '10',
      minStockAlert: '3',
      partnerId: 'partner1',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (p: Product) => {
    setEditingProduct(p);
    setFormData({
      sku: p.sku,
      name: p.name,
      category: p.category,
      size: p.size,
      color: p.color,
      costPrice: String(p.costPrice),
      salePrice: String(p.salePrice),
      stock: String(p.stock),
      minStockAlert: String(p.minStockAlert),
      partnerId: p.partnerId,
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.sku.trim()) return;

    const costPrice = parseFloat(formData.costPrice) || 0;
    const salePrice = parseFloat(formData.salePrice) || 0;
    const stock = parseInt(formData.stock, 10) || 0;
    const minStockAlert = parseInt(formData.minStockAlert, 10) || 3;

    if (editingProduct) {
      updateProduct(editingProduct.id, {
        sku: formData.sku.trim(),
        name: formData.name.trim(),
        category: formData.category,
        size: formData.size.trim(),
        color: formData.color.trim(),
        costPrice,
        salePrice,
        stock,
        minStockAlert,
        partnerId: formData.partnerId,
      });
    } else {
      addProduct({
        sku: formData.sku.trim(),
        name: formData.name.trim(),
        category: formData.category,
        size: formData.size.trim(),
        color: formData.color.trim(),
        costPrice,
        salePrice,
        stock,
        minStockAlert,
        partnerId: formData.partnerId,
      });
    }

    setIsModalOpen(false);
  };

  const handleDelete = (p: Product) => {
    if (confirm(`¿Eliminar la prenda "${p.name}" (${p.sku}) del inventario?`)) {
      deleteProduct(p.id);
    }
  };

  const handleOpenWriteOff = (p: Product) => {
    setWriteOffProduct(p);
    setWriteOffReason('falla');
    setWriteOffQty('1');
    setWriteOffTakenBy(p.partnerId === 'partner1' ? config.partner1.name : config.partner2.name);
    setWriteOffNotes('');
  };

  const handleConfirmWriteOff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!writeOffProduct) return;
    const qty = Math.max(1, parseInt(writeOffQty, 10) || 1);
    if (writeOffProduct.stock <= 0 || qty > writeOffProduct.stock) return;

    recordStockWriteOff({
      productId: writeOffProduct.id,
      quantity: qty,
      reason: writeOffReason,
      takenBy: writeOffReason === 'uso_propio' ? writeOffTakenBy.trim() : undefined,
      notes: writeOffNotes.trim() || undefined,
    });

    setWriteOffProduct(null);
    setWriteOffStatus(
      `Se dio de baja ${qty} u. de "${writeOffProduct.name}" (${REASON_LABELS[writeOffReason]}).`
    );
    setTimeout(() => setWriteOffStatus(null), 4000);
  };

  const filteredWriteOffs = useMemo(() => {
    return stockWriteOffs.filter((w) => {
      const matchSearch =
        w.productName.toLowerCase().includes(search.toLowerCase()) ||
        w.sku.toLowerCase().includes(search.toLowerCase()) ||
        (w.takenBy || '').toLowerCase().includes(search.toLowerCase());
      const matchPartner = partnerFilter === 'all' || w.partnerId === partnerFilter;
      const matchReason = reasonFilter === 'all' || w.reason === reasonFilter;
      return matchSearch && matchPartner && matchReason;
    });
  }, [stockWriteOffs, search, partnerFilter, reasonFilter]);

  const writeOffMetrics = useMemo(() => {
    let totalUnits = 0;
    let defectsCost = 0;
    let personalCost = 0;
    stockWriteOffs.forEach((w) => {
      totalUnits += w.quantity;
      if (w.reason === 'uso_propio') personalCost += w.totalCost;
      else defectsCost += w.totalCost;
    });
    return { totalUnits, defectsCost, personalCost };
  }, [stockWriteOffs]);

  return (
    <div className="space-y-5">
      {/* Top Inventory Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs">
          <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
            <span>Prendas en Stock Físico</span>
            <Package className="w-4 h-4 text-neutral-400" />
          </div>
          <div className="text-xl font-bold text-neutral-900 tabular-nums">
            {metrics.totalItems} <span className="text-xs font-normal text-neutral-500">unidades ({metrics.totalSKUs} modelos)</span>
          </div>
          <div className="text-[11px] text-neutral-500 mt-1 flex items-center gap-2">
            <span className="text-indigo-600 font-medium">{config.partner1.name}</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-700 font-medium">{config.partner2.name}</span>
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs">
          <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
            <span>Valorización al Costo</span>
            <Layers className="w-4 h-4 text-neutral-400" />
          </div>
          <div className="text-xl font-bold text-neutral-900 tabular-nums">
            {formatCurrency(metrics.totalCostVal, config.currency)}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1 flex items-center justify-between">
            <span>{config.partner1.name}: {formatCurrency(metrics.p1Cost, config.currency)}</span>
            <span>{config.partner2.name}: {formatCurrency(metrics.p2Cost, config.currency)}</span>
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs">
          <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
            <span>Valorización a Precio Venta</span>
            <TrendingUp className="w-4 h-4 text-neutral-400" />
          </div>
          <div className="text-xl font-bold text-neutral-900 tabular-nums">
            {formatCurrency(metrics.totalSaleVal, config.currency)}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1 flex items-center justify-between">
            <span>{config.partner1.name}: {formatCurrency(metrics.p1Sale, config.currency)}</span>
            <span>{config.partner2.name}: {formatCurrency(metrics.p2Sale, config.currency)}</span>
          </div>
        </div>

        <div
          onClick={() => setOnlyLowStock(!onlyLowStock)}
          className={`p-4 rounded-xl border shadow-xs cursor-pointer transition-all ${
            metrics.lowStockCount > 0
              ? 'bg-amber-50/70 border-amber-200 hover:bg-amber-50'
              : 'bg-white border-neutral-200/80'
          }`}
        >
          <div className="flex items-center justify-between text-xs mb-1">
            <span className={metrics.lowStockCount > 0 ? 'text-amber-800 font-medium' : 'text-neutral-500'}>
              Alertas de Stock Bajo
            </span>
            <AlertTriangle className={`w-4 h-4 ${metrics.lowStockCount > 0 ? 'text-amber-600' : 'text-neutral-400'}`} />
          </div>
          <div className="text-xl font-bold text-neutral-900 tabular-nums">
            {metrics.lowStockCount} <span className="text-xs font-normal text-neutral-500">artículos críticos</span>
          </div>
          <div className="text-[11px] text-neutral-500 mt-1 underline">
            {onlyLowStock ? 'Mostrar todo el inventario' : 'Filtrar artículos con stock bajo'}
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs: Stock Actual vs Historial de Bajas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-white border border-neutral-200/90 rounded-xl shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveSubTab('stock')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              activeSubTab === 'stock'
                ? 'bg-neutral-900 text-white'
                : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
            }`}
          >
            Stock Actual ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('bajas')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              activeSubTab === 'bajas'
                ? 'bg-neutral-900 text-white'
                : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
            }`}
          >
            <ArchiveX className="w-3.5 h-3.5" />
            Bajas por Falla / Uso Propio ({stockWriteOffs.length})
          </button>
        </div>

        {writeOffStatus && (
          <div className="px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-800">
            {writeOffStatus}
          </div>
        )}
      </div>

      {/* Controls Bar */}
      <div className="bg-white p-4 rounded-xl border border-neutral-200/80 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-1 flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por prenda, código o color..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-neutral-50 hover:bg-neutral-100/60 focus:bg-white border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900 transition-all"
            />
          </div>

          {/* Partner Filter */}
          <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-lg text-xs shrink-0">
            <button
              onClick={() => setPartnerFilter('all')}
              className={`px-3 py-1 font-medium rounded-md transition-colors ${
                partnerFilter === 'all' ? 'bg-white text-neutral-900 shadow-xs' : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              Todos
            </button>
            <button
              onClick={() => setPartnerFilter('partner1')}
              className={`px-3 py-1 font-medium rounded-md transition-colors ${
                partnerFilter === 'partner1' ? 'bg-white text-neutral-900 shadow-xs' : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {config.partner1.name}
            </button>
            <button
              onClick={() => setPartnerFilter('partner2')}
              className={`px-3 py-1 font-medium rounded-md transition-colors ${
                partnerFilter === 'partner2' ? 'bg-white text-neutral-900 shadow-xs' : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {config.partner2.name}
            </button>
          </div>

          {/* Category Dropdown or Write-off Reason Dropdown */}
          {activeSubTab === 'stock' ? (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="text-xs py-1.5 px-3 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-700"
            >
              <option value="all">Todas las categorías</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={reasonFilter}
              onChange={(e) =>
                setReasonFilter(
                  e.target.value === 'all' ? 'all' : (e.target.value as WriteOffReason)
                )
              }
              className="text-xs py-1.5 px-3 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-700"
            >
              <option value="all">Todos los motivos</option>
              <option value="falla">Falla / Dañada</option>
              <option value="uso_propio">Uso Propio / Retiro</option>
              <option value="perdida_robo">Pérdida / Extravío</option>
              <option value="otro">Otro Motivo</option>
            </select>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => {
              setSelectedProductForBarcode(undefined);
              setIsBarcodeModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 rounded-lg transition-colors shadow-2xs"
            title="Imprimir etiquetas con código de barras"
          >
            <Barcode className="w-4 h-4 text-neutral-700" />
            Imprimir Etiquetas
          </button>

          <button
            onClick={handleOpenAdd}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Nueva Prenda
          </button>
        </div>
      </div>

      {activeSubTab === 'bajas' ? (
        <div className="space-y-4">
          {/* Summary Cards for Write-Offs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs">
              <div className="text-xs text-neutral-500">Total Unidades Dadas de Baja</div>
              <div className="text-xl font-bold text-neutral-900 font-mono mt-1">
                {writeOffMetrics.totalUnits} u.
              </div>
            </div>
            <div className="p-4 bg-red-50/50 rounded-xl border border-red-200/70 shadow-xs">
              <div className="text-xs text-red-900 font-medium">Costo por Fallas / Pérdidas</div>
              <div className="text-xl font-bold text-red-950 font-mono mt-1">
                {formatCurrency(writeOffMetrics.defectsCost, config.currency)}
              </div>
            </div>
            <div className="p-4 bg-indigo-50/50 rounded-xl border border-indigo-200/70 shadow-xs">
              <div className="text-xs text-indigo-900 font-medium">Costo Retiros Uso Propio</div>
              <div className="text-xl font-bold text-indigo-950 font-mono mt-1">
                {formatCurrency(writeOffMetrics.personalCost, config.currency)}
              </div>
            </div>
          </div>

          {/* Write-Offs Table */}
          <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 text-neutral-500 border-b border-neutral-200/70 uppercase text-[10px] tracking-wider font-semibold">
                  <tr>
                    <th className="py-3 px-4">Fecha</th>
                    <th className="py-3 px-3">Prenda / Código</th>
                    <th className="py-3 px-3">Motivo</th>
                    <th className="py-3 px-3">Socio</th>
                    <th className="py-3 px-3 text-center">Cant.</th>
                    <th className="py-3 px-3 text-right">Costo Total</th>
                    <th className="py-3 px-4">Responsable / Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filteredWriteOffs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-neutral-400">
                        No hay bajas registradas. Para dar de baja un artículo por falla o uso propio, usá el botón en la tabla de Stock Actual.
                      </td>
                    </tr>
                  ) : (
                    filteredWriteOffs.map((w) => (
                      <tr key={w.id} className="hover:bg-neutral-50/60">
                        <td className="py-3 px-4 font-mono text-[11px] text-neutral-500 whitespace-nowrap">
                          {formatDate(w.date)}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-neutral-900">{w.productName}</div>
                          <div className="font-mono text-[11px] text-neutral-400">
                            {w.sku} · {w.size} / {w.color}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                              w.reason === 'uso_propio'
                                ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                                : w.reason === 'falla'
                                ? 'bg-red-50 text-red-800 border border-red-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {REASON_LABELS[w.reason]}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`font-medium ${
                              w.partnerId === 'partner1' ? 'text-indigo-600' : 'text-emerald-700'
                            }`}
                          >
                            {w.partnerId === 'partner1' ? config.partner1.name : config.partner2.name}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-neutral-900">
                          -{w.quantity}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-neutral-900">
                          {formatCurrency(w.totalCost, config.currency)}
                        </td>
                        <td className="py-3 px-4 text-neutral-600">
                          {w.takenBy && (
                            <div className="font-medium text-neutral-800">Retira: {w.takenBy}</div>
                          )}
                          {w.notes && <div className="text-[11px] text-neutral-500">{w.notes}</div>}
                          {!w.takenBy && !w.notes && <span className="text-neutral-400">-</span>}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <>

      {/* Inventory Table */}
      <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 text-neutral-500 border-b border-neutral-200/70 uppercase text-[10px] tracking-wider font-semibold">
              <tr>
                <th className="py-3 px-4">Código / Prenda</th>
                <th className="py-3 px-3">Categoría</th>
                <th className="py-3 px-3">Talle / Color</th>
                <th className="py-3 px-3">Socio</th>
                <th className="py-3 px-3 text-right">Costo</th>
                <th className="py-3 px-3 text-right">Precio Venta</th>
                <th className="py-3 px-3 text-right">Margen</th>
                <th className="py-3 px-4 text-center">Stock Físico</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-neutral-400">
                    No hay prendas registradas con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p) => {
                  const isLow = p.stock <= p.minStockAlert;
                  const isZero = p.stock <= 0;
                  const marginPct =
                    p.salePrice > 0 ? Math.round(((p.salePrice - p.costPrice) / p.salePrice) * 100) : 0;

                  return (
                    <tr key={p.id} className="hover:bg-neutral-50/60 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-neutral-900">{p.name}</div>
                        <div className="font-mono text-[11px] text-neutral-400">{p.sku}</div>
                      </td>
                      <td className="py-3 px-3 text-neutral-600">{p.category}</td>
                      <td className="py-3 px-3 text-neutral-600">
                        <span className="font-medium text-neutral-800">{p.size}</span>
                        <span className="text-neutral-400 mx-1">/</span>
                        <span>{p.color}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`font-medium ${
                            p.partnerId === 'partner1' ? 'text-indigo-600' : 'text-emerald-700'
                          }`}
                        >
                          {p.partnerId === 'partner1' ? config.partner1.name : config.partner2.name}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-neutral-500 font-mono">
                        {formatCurrency(p.costPrice, config.currency)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-semibold text-neutral-900 font-mono">
                        {formatCurrency(p.salePrice, config.currency)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-mono text-neutral-600">
                        {marginPct}%
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => adjustStock(p.id, -1)}
                            className="p-1 rounded bg-neutral-100 hover:bg-neutral-200 text-neutral-700 transition-colors"
                            title="Descontar 1 unidad"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span
                            className={`min-w-8 py-0.5 px-2 rounded-md font-mono font-bold tabular-nums ${
                              isZero
                                ? 'bg-red-50 text-red-700 border border-red-200'
                                : isLow
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-neutral-100 text-neutral-800'
                            }`}
                          >
                            {p.stock}
                          </span>
                          <button
                            onClick={() => adjustStock(p.id, 1)}
                            className="p-1 rounded bg-neutral-100 hover:bg-neutral-200 text-neutral-700 transition-colors"
                            title="Sumar 1 unidad"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        {isLow && !isZero && (
                          <div className="text-[10px] text-amber-600 font-medium mt-0.5">
                            Mínimo: {p.minStockAlert}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => handleOpenWriteOff(p)}
                            disabled={p.stock <= 0}
                            className="p-1.5 text-neutral-400 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition-colors disabled:opacity-30 disabled:pointer-events-none"
                            title="Dar de baja por falla o uso propio"
                          >
                            <ArchiveX className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setSelectedProductForBarcode(p.id);
                              setIsBarcodeModalOpen(true);
                            }}
                            className="p-1.5 text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors"
                            title="Imprimir etiqueta de código de barras para esta prenda"
                          >
                            <Barcode className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleOpenEdit(p)}
                            className="p-1.5 text-neutral-400 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors"
                            title="Editar prenda"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(p)}
                            className="p-1.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Eliminar prenda"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}

      {/* Add / Edit Product Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="relative w-full max-w-lg bg-white rounded-xl shadow-2xl border border-neutral-200 overflow-hidden my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100 bg-neutral-50/70">
              <h3 className="text-sm font-semibold text-neutral-900">
                {editingProduct ? 'Editar Prenda' : 'Nueva Prenda en Inventario'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {/* Partner Owner Selection */}
              <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 space-y-1.5">
                <label className="text-xs font-semibold text-neutral-900 block">
                  Socio Propietario de la Mercadería
                </label>
                <p className="text-[11px] text-neutral-500">
                  Define a qué socio le corresponderá la contabilidad, el costo y las ganancias de esta prenda.
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, partnerId: 'partner1' })}
                    className={`p-2.5 rounded-lg border text-xs font-medium flex items-center justify-between transition-all ${
                      formData.partnerId === 'partner1'
                        ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950 font-bold'
                        : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100'
                    }`}
                  >
                    <span>{config.partner1.name}</span>
                    {formData.partnerId === 'partner1' && <Check className="w-4 h-4 text-indigo-600" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, partnerId: 'partner2' })}
                    className={`p-2.5 rounded-lg border text-xs font-medium flex items-center justify-between transition-all ${
                      formData.partnerId === 'partner2'
                        ? 'border-emerald-600 bg-emerald-50/70 text-emerald-950 font-bold'
                        : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100'
                    }`}
                  >
                    <span>{config.partner2.name}</span>
                    {formData.partnerId === 'partner2' && <Check className="w-4 h-4 text-emerald-600" />}
                  </button>
                </div>
              </div>

              {/* SKU & Name */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Código / SKU</label>
                  <input
                    type="text"
                    required
                    value={formData.sku}
                    onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                    className="w-full text-xs font-mono py-1.5 px-3 bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Nombre de la Prenda</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Ej. Jean Mom Fit Rotos"
                    className="w-full text-xs py-1.5 px-3 bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
              </div>

              {/* Category, Size, Color */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Categoría</label>
                  <input
                    type="text"
                    list="cat-options"
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full text-xs py-1.5 px-3 bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                  />
                  <datalist id="cat-options">
                    {categories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Talle</label>
                  <input
                    type="text"
                    required
                    value={formData.size}
                    onChange={(e) => setFormData({ ...formData, size: e.target.value })}
                    placeholder="Ej. S, M, 38, 42"
                    className="w-full text-xs py-1.5 px-3 bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Color</label>
                  <input
                    type="text"
                    required
                    value={formData.color}
                    onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                    placeholder="Ej. Negro, Beige"
                    className="w-full text-xs py-1.5 px-3 bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
              </div>

              {/* Cost Price & Sale Price */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">
                    Costo de Adquisición ({config.currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={formData.costPrice}
                    onChange={(e) => setFormData({ ...formData, costPrice: e.target.value })}
                    placeholder="0"
                    className="w-full text-xs font-mono py-1.5 px-3 bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">
                    Precio de Venta al Público ({config.currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={formData.salePrice}
                    onChange={(e) => setFormData({ ...formData, salePrice: e.target.value })}
                    placeholder="0"
                    className="w-full text-xs font-mono py-1.5 px-3 bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
              </div>

              {/* Stock and Min Stock Alert */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Stock Inicial</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formData.stock}
                    onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
                    className="w-full text-xs font-mono py-1.5 px-3 bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">
                    Umbral Alerta de Stock Bajo
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formData.minStockAlert}
                    onChange={(e) => setFormData({ ...formData, minStockAlert: e.target.value })}
                    className="w-full text-xs font-mono py-1.5 px-3 bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
              </div>

              {/* Submit buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors shadow-xs"
                >
                  {editingProduct ? 'Guardar Cambios' : 'Registrar Prenda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Write-Off Modal (Falla / Uso Propio) */}
      {writeOffProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="relative w-full max-w-md bg-white rounded-xl shadow-2xl border border-neutral-200 overflow-hidden my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100 bg-neutral-50/70">
              <div className="flex items-center gap-2">
                <ArchiveX className="w-4 h-4 text-amber-700" />
                <h3 className="text-sm font-semibold text-neutral-900">
                  Dar de Baja Artículo del Stock
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setWriteOffProduct(null)}
                className="p-1 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmWriteOff} className="p-6 space-y-4">
              <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 text-xs space-y-1">
                <div className="font-bold text-neutral-900">{writeOffProduct.name}</div>
                <div className="text-[11px] text-neutral-500 flex items-center justify-between">
                  <span className="font-mono">
                    {writeOffProduct.sku} · {writeOffProduct.size} / {writeOffProduct.color}
                  </span>
                  <span className="font-semibold text-neutral-800">
                    Stock: {writeOffProduct.stock} u.
                  </span>
                </div>
                <div className="text-[11px] text-neutral-500">
                  Socio propietario:{' '}
                  <span className="font-semibold text-neutral-800">
                    {writeOffProduct.partnerId === 'partner1'
                      ? config.partner1.name
                      : config.partner2.name}
                  </span>{' '}
                  · Costo unitario: {formatCurrency(writeOffProduct.costPrice, config.currency)}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-800 block">
                  Motivo de la Baja
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setWriteOffReason('falla')}
                    className={`p-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 transition-all ${
                      writeOffReason === 'falla'
                        ? 'border-red-600 bg-red-50 text-red-950 font-bold'
                        : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                    }`}
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-red-600 shrink-0" />
                    <span>Falla / Dañada</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWriteOffReason('uso_propio')}
                    className={`p-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 transition-all ${
                      writeOffReason === 'uso_propio'
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-950 font-bold'
                        : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                    }`}
                  >
                    <UserCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>Uso Propio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWriteOffReason('perdida_robo')}
                    className={`p-2 rounded-lg border text-xs font-medium transition-all ${
                      writeOffReason === 'perdida_robo'
                        ? 'border-amber-600 bg-amber-50 text-amber-950 font-bold'
                        : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                    }`}
                  >
                    Pérdida / Extravío
                  </button>
                  <button
                    type="button"
                    onClick={() => setWriteOffReason('otro')}
                    className={`p-2 rounded-lg border text-xs font-medium transition-all ${
                      writeOffReason === 'otro'
                        ? 'border-neutral-900 bg-neutral-100 text-neutral-900 font-bold'
                        : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                    }`}
                  >
                    Otro Motivo
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">
                    Cantidad a dar de baja
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={writeOffProduct.stock}
                    required
                    value={writeOffQty}
                    onChange={(e) => setWriteOffQty(e.target.value)}
                    className="w-full text-xs font-mono py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-900"
                  />
                </div>
                <div className="p-2.5 bg-neutral-50 border border-neutral-200 rounded-lg flex flex-col justify-center">
                  <span className="text-[10px] text-neutral-500">Costo total de baja</span>
                  <span className="text-xs font-bold font-mono text-neutral-900">
                    {formatCurrency(
                      writeOffProduct.costPrice * (Math.max(1, parseInt(writeOffQty, 10) || 1)),
                      config.currency
                    )}
                  </span>
                </div>
              </div>

              {writeOffReason === 'uso_propio' && (
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">
                    ¿Quién retira la prenda?
                  </label>
                  <input
                    type="text"
                    value={writeOffTakenBy}
                    onChange={(e) => setWriteOffTakenBy(e.target.value)}
                    placeholder={`Ej. ${config.partner1.name} o ${config.partner2.name}`}
                    className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-800"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">
                  Observaciones / Detalle (opcional)
                </label>
                <textarea
                  rows={2}
                  value={writeOffNotes}
                  onChange={(e) => setWriteOffNotes(e.target.value)}
                  placeholder="Ej. Costura descocida, cierre roto, retiro personal..."
                  className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setWriteOffProduct(null)}
                  className="px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg shadow-xs"
                >
                  Confirmar Baja de Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Barcode Labels Print Modal */}
      {isBarcodeModalOpen && (
        <BarcodeLabelsPrintModal
          products={products}
          initialSelectedProductId={selectedProductForBarcode}
          onClose={() => setIsBarcodeModalOpen(false)}
        />
      )}
    </div>
  );
};
