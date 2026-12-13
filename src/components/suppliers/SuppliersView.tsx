import React, { useState, useMemo } from 'react';
import {
  Truck,
  Search,
  Plus,
  Phone,
  MapPin,
  DollarSign,
  FileDown,
  MessageCircle,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { Supplier } from '../../types';
import { formatCurrency, formatDateShort } from '../../utils/formatters';
import { generateSupplierStatementPDF } from '../../utils/pdfGenerator';

export const SuppliersView: React.FC = () => {
  const {
    config,
    suppliers,
    supplierMovements,
    addSupplier,
    updateSupplier,
    recordSupplierPurchase,
    recordSupplierPayment,
  } = useStore();

  const [search, setSearch] = useState('');
  const [partnerFilter, setPartnerFilter] = useState<'all' | 'partner1' | 'partner2' | 'shared'>('all');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(
    suppliers.length > 0 ? suppliers[0].id : null
  );

  // Modals
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);

  // Supplier form
  const [supForm, setSupForm] = useState({
    name: '',
    cuit: '',
    phone: '',
    email: '',
    address: '',
    category: 'Indumentaria General',
    partnerId: 'partner1' as 'partner1' | 'partner2' | 'shared',
    notes: '',
  });

  // Purchase form
  const [purForm, setPurForm] = useState({
    invoiceNumber: '',
    concept: '',
    amount: '',
    amountPaid: '0',
    partnerId: 'partner1' as 'partner1' | 'partner2',
    paymentMethod: 'Transferencia',
    notes: '',
  });

  // Payment form
  const [payForm, setPayForm] = useState({
    amount: '',
    partnerId: 'partner1' as 'partner1' | 'partner2',
    paymentMethod: 'Transferencia',
    notes: '',
  });

  const filteredSuppliers = useMemo(() => {
    return suppliers.filter((s) => {
      const q = search.toLowerCase();
      const matchesSearch =
        s.name.toLowerCase().includes(q) ||
        (s.cuit || '').toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q);
      const matchesPartner = partnerFilter === 'all' || s.partnerId === partnerFilter;
      return matchesSearch && matchesPartner;
    });
  }, [suppliers, search, partnerFilter]);

  const selectedSupplier = useMemo(() => {
    return suppliers.find((s) => s.id === selectedSupplierId) || null;
  }, [suppliers, selectedSupplierId]);

  // Overall debt metrics
  const overallMetrics = useMemo(() => {
    let totalOwed = 0;
    let suppliersWithDebt = 0;
    let p1Owed = 0;
    let p2Owed = 0;

    suppliers.forEach((s) => {
      if (s.balanceOwed > 0) {
        totalOwed += s.balanceOwed;
        suppliersWithDebt++;
        if (s.partnerId === 'partner1') p1Owed += s.balanceOwed;
        else if (s.partnerId === 'partner2') p2Owed += s.balanceOwed;
      }
    });

    return {
      totalSuppliers: suppliers.length,
      totalOwed,
      suppliersWithDebt,
      p1Owed,
      p2Owed,
    };
  }, [suppliers]);

  // Selected supplier ledger with running balance
  const supplierLedgerWithBalance = useMemo(() => {
    if (!selectedSupplierId) return [];
    const sortedAsc = [...supplierMovements]
      .filter((m) => m.supplierId === selectedSupplierId)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    let bal = 0;
    const withBal = sortedAsc.map((m) => {
      if (m.type === 'compra') bal += m.amount;
      else bal = Math.max(0, bal - m.amount);
      return { ...m, runningBalance: bal };
    });

    return withBal.reverse();
  }, [supplierMovements, selectedSupplierId]);

  const handleOpenAddSupplier = () => {
    setEditingSupplier(null);
    setSupForm({
      name: '',
      cuit: '',
      phone: '',
      email: '',
      address: '',
      category: 'Indumentaria General',
      partnerId: 'partner1',
      notes: '',
    });
    setIsSupplierModalOpen(true);
  };

  const handleOpenEditSupplier = (s: Supplier) => {
    setEditingSupplier(s);
    setSupForm({
      name: s.name,
      cuit: s.cuit || '',
      phone: s.phone,
      email: s.email || '',
      address: s.address || '',
      category: s.category,
      partnerId: s.partnerId,
      notes: s.notes || '',
    });
    setIsSupplierModalOpen(true);
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supForm.name.trim()) return;

    if (editingSupplier) {
      updateSupplier(editingSupplier.id, {
        name: supForm.name.trim(),
        cuit: supForm.cuit.trim() || undefined,
        phone: supForm.phone.trim(),
        email: supForm.email.trim() || undefined,
        address: supForm.address.trim() || undefined,
        category: supForm.category.trim() || 'Varios',
        partnerId: supForm.partnerId,
        notes: supForm.notes.trim() || undefined,
      });
    } else {
      const newId = addSupplier({
        name: supForm.name.trim(),
        cuit: supForm.cuit.trim() || undefined,
        phone: supForm.phone.trim(),
        email: supForm.email.trim() || undefined,
        address: supForm.address.trim() || undefined,
        category: supForm.category.trim() || 'Varios',
        partnerId: supForm.partnerId,
        notes: supForm.notes.trim() || undefined,
      });
      setSelectedSupplierId(newId);
    }

    setIsSupplierModalOpen(false);
  };

  const handleOpenPurchaseModal = () => {
    if (!selectedSupplier) return;
    setPurForm({
      invoiceNumber: '',
      concept: '',
      amount: '',
      amountPaid: '0',
      partnerId: selectedSupplier.partnerId === 'partner2' ? 'partner2' : 'partner1',
      paymentMethod: 'Transferencia',
      notes: '',
    });
    setIsPurchaseModalOpen(true);
  };

  const handleSavePurchase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier) return;
    const amount = parseFloat(purForm.amount) || 0;
    const amountPaid = parseFloat(purForm.amountPaid) || 0;
    if (!purForm.concept.trim() || amount <= 0) return;

    recordSupplierPurchase({
      supplierId: selectedSupplier.id,
      invoiceNumber: purForm.invoiceNumber.trim() || undefined,
      concept: purForm.concept.trim(),
      amount,
      amountPaid,
      partnerId: purForm.partnerId,
      paymentMethod: purForm.paymentMethod,
      notes: purForm.notes.trim() || undefined,
    });

    setIsPurchaseModalOpen(false);
  };

  const handleOpenPaymentModal = () => {
    if (!selectedSupplier) return;
    setPayForm({
      amount: String(selectedSupplier.balanceOwed),
      partnerId: selectedSupplier.partnerId === 'partner2' ? 'partner2' : 'partner1',
      paymentMethod: 'Transferencia',
      notes: '',
    });
    setIsPaymentModalOpen(true);
  };

  const handleSavePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier) return;
    const amount = parseFloat(payForm.amount) || 0;
    if (amount <= 0) return;

    recordSupplierPayment({
      supplierId: selectedSupplier.id,
      amount,
      partnerId: payForm.partnerId,
      paymentMethod: payForm.paymentMethod,
      notes: payForm.notes.trim() || undefined,
    });

    setIsPaymentModalOpen(false);
  };

  const handleWhatsAppSupplier = (phone: string, name: string) => {
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    const msg = `Hola ${name}! Te escribimos desde ${config.storeName} por pedidos / reposición de mercadería.`;
    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const handleDownloadPdf = () => {
    if (!selectedSupplier) return;
    generateSupplierStatementPDF({
      config,
      supplier: selectedSupplier,
      movements: supplierMovements.filter((m) => m.supplierId === selectedSupplier.id),
    });
  };

  return (
    <div className="space-y-5">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs">
          <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
            <span>Proveedores Registrados</span>
            <Truck className="w-4 h-4 text-neutral-400" />
          </div>
          <div className="text-xl font-bold text-neutral-900 tabular-nums">
            {overallMetrics.totalSuppliers}{' '}
            <span className="text-xs font-normal text-neutral-500">mayoristas y talleres</span>
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">
            {overallMetrics.suppliersWithDebt} con saldo pendiente de pago
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs">
          <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
            <span>Deuda Total a Proveedores</span>
            <DollarSign className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-bold text-neutral-900 font-mono tabular-nums">
            {formatCurrency(overallMetrics.totalOwed, config.currency)}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1 flex items-center gap-2">
            <span className="text-indigo-700 font-medium">
              {config.partner1.name}: {formatCurrency(overallMetrics.p1Owed, config.currency)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-700 font-medium">
              {config.partner2.name}: {formatCurrency(overallMetrics.p2Owed, config.currency)}
            </span>
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-neutral-500">Compras y Reposición</div>
            <div className="text-sm font-bold text-neutral-900 mt-1">Cuentas por Socio</div>
            <div className="text-[11px] text-neutral-400 mt-0.5">
              Registra boletas de mercadería y pagos separados.
            </div>
          </div>
          <button
            onClick={handleOpenAddSupplier}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors shadow-xs shrink-0 flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Nuevo Proveedor
          </button>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Suppliers Directory (4 cols) */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-neutral-200/90 shadow-xs overflow-hidden">
          <div className="p-3.5 border-b border-neutral-100 bg-neutral-50/50 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-900">Directorio de Proveedores</span>
              <span className="text-[11px] text-neutral-400 font-mono">
                {filteredSuppliers.length} proveedores
              </span>
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar proveedor, rubro o CUIT..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-lg text-[11px]">
              <button
                type="button"
                onClick={() => setPartnerFilter('all')}
                className={`flex-1 py-1 rounded font-medium transition-colors ${
                  partnerFilter === 'all' ? 'bg-white text-neutral-900 shadow-2xs' : 'text-neutral-600'
                }`}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => setPartnerFilter('partner1')}
                className={`flex-1 py-1 rounded font-medium transition-colors truncate px-1 ${
                  partnerFilter === 'partner1' ? 'bg-white text-neutral-900 shadow-2xs' : 'text-neutral-600'
                }`}
              >
                {config.partner1.name}
              </button>
              <button
                type="button"
                onClick={() => setPartnerFilter('partner2')}
                className={`flex-1 py-1 rounded font-medium transition-colors truncate px-1 ${
                  partnerFilter === 'partner2' ? 'bg-white text-neutral-900 shadow-2xs' : 'text-neutral-600'
                }`}
              >
                {config.partner2.name}
              </button>
            </div>
          </div>

          <div className="divide-y divide-neutral-100 max-h-[600px] overflow-y-auto">
            {filteredSuppliers.length === 0 ? (
              <div className="py-10 text-center text-xs text-neutral-400 p-4">
                No se encontraron proveedores con ese filtro.
              </div>
            ) : (
              filteredSuppliers.map((sup) => {
                const isSelected = sup.id === selectedSupplierId;
                const hasDebt = sup.balanceOwed > 0;

                return (
                  <div
                    key={sup.id}
                    onClick={() => setSelectedSupplierId(sup.id)}
                    className={`p-3.5 cursor-pointer transition-all text-left ${
                      isSelected
                        ? 'bg-neutral-100/90 border-l-4 border-l-neutral-900 font-medium'
                        : 'hover:bg-neutral-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-neutral-900 truncate">{sup.name}</h4>
                        <div className="text-[11px] text-neutral-500 mt-0.5 truncate">
                          {sup.category}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-mono font-bold tabular-nums shrink-0 ${
                          hasDebt ? 'text-amber-800' : 'text-emerald-700'
                        }`}
                      >
                        {hasDebt
                          ? formatCurrency(sup.balanceOwed, config.currency)
                          : 'Al día'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-neutral-400 mt-2">
                      <span
                        className={`font-medium ${
                          sup.partnerId === 'partner1'
                            ? 'text-indigo-600'
                            : sup.partnerId === 'partner2'
                            ? 'text-emerald-700'
                            : 'text-neutral-600'
                        }`}
                      >
                        {sup.partnerId === 'partner1'
                          ? config.partner1.name
                          : sup.partnerId === 'partner2'
                          ? config.partner2.name
                          : 'Compartido'}
                      </span>
                      <span className="font-mono">{sup.phone}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT: Supplier Details & Ledger (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          {selectedSupplier ? (
            <>
              <div className="p-5 bg-white rounded-xl border border-neutral-200/90 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-neutral-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-neutral-900">{selectedSupplier.name}</h3>
                      <button
                        onClick={() => handleOpenEditSupplier(selectedSupplier)}
                        className="text-xs text-neutral-400 hover:text-neutral-800 underline"
                      >
                        Editar
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-500 mt-1">
                      <span>{selectedSupplier.category}</span>
                      {selectedSupplier.cuit && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">CUIT: {selectedSupplier.cuit}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="flex items-center gap-1 font-mono">
                        <Phone className="w-3 h-3 text-neutral-400" />
                        {selectedSupplier.phone}
                      </span>
                      {selectedSupplier.address && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-neutral-400" />
                            {selectedSupplier.address}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      onClick={handleDownloadPdf}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 rounded-lg transition-colors"
                      title="Descargar resumen de proveedor en PDF"
                    >
                      <FileDown className="w-3.5 h-3.5 text-neutral-700" />
                      Resumen PDF
                    </button>

                    <button
                      onClick={() => handleWhatsAppSupplier(selectedSupplier.phone, selectedSupplier.name)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                      WhatsApp
                    </button>
                  </div>
                </div>

                {/* Balance & Action Row */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                  <div className="p-3.5 bg-neutral-50 rounded-xl border border-neutral-200/80 flex-1 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-neutral-500 font-medium">
                        Saldo Adeudado al Proveedor
                      </div>
                      <div
                        className={`text-xl font-bold font-mono tabular-nums mt-0.5 ${
                          selectedSupplier.balanceOwed > 0 ? 'text-amber-800' : 'text-emerald-700'
                        }`}
                      >
                        {formatCurrency(selectedSupplier.balanceOwed, config.currency)}
                      </div>
                    </div>
                    <div className="text-right text-[11px] text-neutral-500">
                      Cuenta habitual:
                      <div className="font-semibold text-neutral-800">
                        {selectedSupplier.partnerId === 'partner1'
                          ? config.partner1.name
                          : selectedSupplier.partnerId === 'partner2'
                          ? config.partner2.name
                          : 'Compartida'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={handleOpenPurchaseModal}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-neutral-800 bg-white hover:bg-neutral-50 border border-neutral-300 rounded-xl transition-colors shadow-2xs"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-neutral-700" />
                      Registrar Compra / Boleta
                    </button>

                    {selectedSupplier.balanceOwed > 0 && (
                      <button
                        onClick={handleOpenPaymentModal}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-xl transition-colors shadow-xs"
                      >
                        <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                        Registrar Pago
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Supplier Ledger Table */}
              <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-neutral-100 flex items-center justify-between">
                  <h4 className="text-xs font-bold text-neutral-900">
                    Historial de Compras y Pagos al Proveedor
                  </h4>
                  <span className="text-xs font-mono text-neutral-400">
                    {supplierLedgerWithBalance.length} movimientos
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-neutral-50 text-neutral-500 border-b border-neutral-200/70 uppercase text-[10px] tracking-wider font-semibold">
                      <tr>
                        <th className="py-2.5 px-4">Fecha</th>
                        <th className="py-2.5 px-3">Concepto / Factura</th>
                        <th className="py-2.5 px-3">Socio</th>
                        <th className="py-2.5 px-3 text-right">Compra (+)</th>
                        <th className="py-2.5 px-3 text-right">Pago (-)</th>
                        <th className="py-2.5 px-4 text-right">Saldo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {supplierLedgerWithBalance.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-neutral-400">
                            Sin compras ni pagos registrados para este proveedor.
                          </td>
                        </tr>
                      ) : (
                        supplierLedgerWithBalance.map((m) => (
                          <tr key={m.id} className="hover:bg-neutral-50/60">
                            <td className="py-3 px-4 font-mono text-[11px] text-neutral-500 whitespace-nowrap">
                              {formatDateShort(m.date)}
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-medium text-neutral-900">{m.concept}</div>
                              {m.invoiceNumber && (
                                <div className="text-[11px] font-mono text-neutral-400">
                                  Comp: {m.invoiceNumber}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`font-medium ${
                                  m.partnerId === 'partner1' ? 'text-indigo-600' : 'text-emerald-700'
                                }`}
                              >
                                {m.partnerId === 'partner1'
                                  ? config.partner1.name
                                  : config.partner2.name}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-neutral-900">
                              {m.type === 'compra' ? formatCurrency(m.amount, config.currency) : '-'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                              {m.type === 'pago' ? formatCurrency(m.amount, config.currency) : '-'}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-neutral-800">
                              {formatCurrency(m.runningBalance, config.currency)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="p-12 text-center bg-white rounded-xl border border-neutral-200 text-neutral-400 text-xs">
              Seleccione un proveedor del listado para ver su cuenta y registrar compras o pagos.
            </div>
          )}
        </div>
      </div>

      {/* Modal: Add / Edit Supplier */}
      {isSupplierModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="relative w-full max-w-md bg-white rounded-xl shadow-2xl border border-neutral-200 overflow-hidden my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100 bg-neutral-50/70">
              <h3 className="text-sm font-semibold text-neutral-900">
                {editingSupplier ? 'Editar Proveedor' : 'Nuevo Proveedor'}
              </h3>
              <button
                onClick={() => setIsSupplierModalOpen(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier} className="p-6 space-y-3.5">
              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">
                  Razón Social / Nombre Mayorista
                </label>
                <input
                  type="text"
                  required
                  value={supForm.name}
                  onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
                  placeholder="Ej. Textil Avellaneda S.A."
                  className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">CUIT (opcional)</label>
                  <input
                    type="text"
                    value={supForm.cuit}
                    onChange={(e) => setSupForm({ ...supForm, cuit: e.target.value })}
                    placeholder="30-71234567-8"
                    className="w-full text-xs font-mono py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Teléfono / WhatsApp</label>
                  <input
                    type="text"
                    required
                    value={supForm.phone}
                    onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                    placeholder="+54 9 11 ..."
                    className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Rubro / Categoría</label>
                  <input
                    type="text"
                    required
                    value={supForm.category}
                    onChange={(e) => setSupForm({ ...supForm, category: e.target.value })}
                    placeholder="Ej. Denim, Camisas..."
                    className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Socio Habitual</label>
                  <select
                    value={supForm.partnerId}
                    onChange={(e) =>
                      setSupForm({
                        ...supForm,
                        partnerId: e.target.value as 'partner1' | 'partner2' | 'shared',
                      })
                    }
                    className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                  >
                    <option value="partner1">{config.partner1.name}</option>
                    <option value="partner2">{config.partner2.name}</option>
                    <option value="shared">Compartido</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">Dirección</label>
                <input
                  type="text"
                  value={supForm.address}
                  onChange={(e) => setSupForm({ ...supForm, address: e.target.value })}
                  placeholder="Dirección del local mayorista / depósito"
                  className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setIsSupplierModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg"
                >
                  {editingSupplier ? 'Guardar Cambios' : 'Registrar Proveedor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Register Purchase / Invoice */}
      {isPurchaseModalOpen && selectedSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="relative w-full max-w-md bg-white rounded-xl shadow-2xl border border-neutral-200 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100 bg-neutral-50/70">
              <div>
                <h3 className="text-sm font-semibold text-neutral-900">Registrar Compra a Proveedor</h3>
                <p className="text-xs text-neutral-500">{selectedSupplier.name}</p>
              </div>
              <button
                onClick={() => setIsPurchaseModalOpen(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePurchase} className="p-6 space-y-3.5">
              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">
                  Socio que Compra la Mercadería
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPurForm({ ...purForm, partnerId: 'partner1' })}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold ${
                      purForm.partnerId === 'partner1'
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-950'
                        : 'border-neutral-200 text-neutral-600'
                    }`}
                  >
                    {config.partner1.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPurForm({ ...purForm, partnerId: 'partner2' })}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold ${
                      purForm.partnerId === 'partner2'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                        : 'border-neutral-200 text-neutral-600'
                    }`}
                  >
                    {config.partner2.name}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">
                    N° Boleta / Factura
                  </label>
                  <input
                    type="text"
                    value={purForm.invoiceNumber}
                    onChange={(e) => setPurForm({ ...purForm, invoiceNumber: e.target.value })}
                    placeholder="FC-0001-0123"
                    className="w-full text-xs font-mono py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">
                    Total Boleta ({config.currency})
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={purForm.amount}
                    onChange={(e) => setPurForm({ ...purForm, amount: e.target.value })}
                    placeholder="0"
                    className="w-full text-xs font-mono font-bold py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">
                  Descripción de Mercadería
                </label>
                <input
                  type="text"
                  required
                  value={purForm.concept}
                  onChange={(e) => setPurForm({ ...purForm, concept: e.target.value })}
                  placeholder="Ej. Curva de 12 jeans surtidos"
                  className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">
                    Seña / Pago Inicial ({config.currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={purForm.amountPaid}
                    onChange={(e) => setPurForm({ ...purForm, amountPaid: e.target.value })}
                    className="w-full text-xs font-mono py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Medio de Pago</label>
                  <select
                    value={purForm.paymentMethod}
                    onChange={(e) => setPurForm({ ...purForm, paymentMethod: e.target.value })}
                    className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                  >
                    <option value="Transferencia">Transferencia</option>
                    <option value="Efectivo">Efectivo</option>
                    <option value="Cheque">Cheque / Echeq</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setIsPurchaseModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg"
                >
                  Registrar Compra
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Register Payment to Supplier */}
      {isPaymentModalOpen && selectedSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="relative w-full max-w-md bg-white rounded-xl shadow-2xl border border-neutral-200 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100 bg-neutral-50/70">
              <div>
                <h3 className="text-sm font-semibold text-neutral-900">Registrar Pago a Proveedor</h3>
                <p className="text-xs text-neutral-500">{selectedSupplier.name}</p>
              </div>
              <button
                onClick={() => setIsPaymentModalOpen(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePayment} className="p-6 space-y-3.5">
              <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 flex justify-between items-center text-xs">
                <span className="text-amber-900 font-medium">Saldo actual adeudado:</span>
                <span className="font-mono font-bold text-amber-950">
                  {formatCurrency(selectedSupplier.balanceOwed, config.currency)}
                </span>
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">
                  Socio que Efectúa el Pago
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPayForm({ ...payForm, partnerId: 'partner1' })}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold ${
                      payForm.partnerId === 'partner1'
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-950'
                        : 'border-neutral-200 text-neutral-600'
                    }`}
                  >
                    {config.partner1.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayForm({ ...payForm, partnerId: 'partner2' })}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold ${
                      payForm.partnerId === 'partner2'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                        : 'border-neutral-200 text-neutral-600'
                    }`}
                  >
                    {config.partner2.name}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">
                    Importe Pagado ({config.currency})
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={payForm.amount}
                    onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                    className="w-full text-xs font-mono font-bold py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Medio de Pago</label>
                  <select
                    value={payForm.paymentMethod}
                    onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}
                    className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                  >
                    <option value="Transferencia">Transferencia</option>
                    <option value="Efectivo">Efectivo</option>
                    <option value="Cheque">Cheque / Echeq</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">Notas / N° Transferencia</label>
                <input
                  type="text"
                  value={payForm.notes}
                  onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
                  placeholder="Comprobante #..."
                  className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setIsPaymentModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg"
                >
                  Confirmar Pago
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
