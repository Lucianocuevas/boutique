import React, { useState, useMemo } from 'react';
import {
  Users,
  Search,
  Plus,
  Phone,
  Mail,
  MapPin,
  DollarSign,
  Receipt,
  FileText,
  AlertCircle,
  CheckCircle2,
  X,
  CreditCard,
  Calendar,
  Sparkles,
  ArrowDownLeft,
  ArrowUpRight,
  MessageCircle,
  FileDown,
  Database,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { Customer, CustomerLedgerEntry, Sale } from '../../types';
import {
  formatCurrency,
  formatDate,
  formatDateShort,
  formatSalePaymentSummary,
} from '../../utils/formatters';
import {
  generateCustomerStatementPDF,
  generatePaymentReceiptPDF,
  generateSaleTicketPDF,
} from '../../utils/pdfGenerator';
import { ReceiptModal } from '../pos/ReceiptModal';
import { CustomerStatementPrintModal } from './CustomerStatementPrintModal';
import { PaymentReceiptPrintModal } from './PaymentReceiptPrintModal';
import { ImportCustomersSqlModal } from './ImportCustomersSqlModal';

export const CustomersView: React.FC = () => {
  const {
    config,
    customers,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    customerLedger,
    sales,
    recordCustomerPayment,
    getCustomerDebtBreakdown,
  } = useStore();

  const [search, setSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    customers.length > 0 ? customers[0].id : null
  );

  // Modals
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'cuenta_corriente' | 'historial_compras'>('cuenta_corriente');
  const [viewingSale, setViewingSale] = useState<Sale | null>(null);
  const [isStatementModalOpen, setIsStatementModalOpen] = useState(false);
  const [printingPaymentEntry, setPrintingPaymentEntry] = useState<CustomerLedgerEntry | null>(null);
  const [isSqlImportModalOpen, setIsSqlImportModalOpen] = useState(false);

  // New/Edit Customer form
  const [custForm, setCustForm] = useState({
    name: '',
    dni: '',
    phone: '',
    email: '',
    address: '',
    notes: '',
    creditLimit: '150000',
  });

  // Payment division modal state
  const [paymentAmount, setPaymentAmount] = useState<string>('');
  const [p1Alloc, setP1Alloc] = useState<number>(0);
  const [p2Alloc, setP2Alloc] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<string>('Efectivo');
  const [paymentNotes, setPaymentNotes] = useState<string>('');

  // Filtered customer list
  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      const q = search.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.dni.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
      );
    });
  }, [customers, search]);

  const selectedCustomer = useMemo(() => {
    return customers.find((c) => c.id === selectedCustomerId) || null;
  }, [customers, selectedCustomerId]);

  // Overall customer debt totals
  const overallMetrics = useMemo(() => {
    let totalDebt = 0;
    let debtCustomersCount = 0;

    customers.forEach((c) => {
      if (c.currentAccountBalance > 0) {
        totalDebt += c.currentAccountBalance;
        debtCustomersCount++;
      }
    });

    return {
      totalCustomers: customers.length,
      totalDebt,
      debtCustomersCount,
    };
  }, [customers]);

  // Customer debt breakdown by partner
  const customerDebtInfo = useMemo(() => {
    if (!selectedCustomerId) return { totalDebt: 0, partner1Debt: 0, partner2Debt: 0 };
    return getCustomerDebtBreakdown(selectedCustomerId);
  }, [selectedCustomerId, customerLedger, getCustomerDebtBreakdown]);

  // Customer ledger with running balance
  const customerLedgerWithBalance = useMemo(() => {
    if (!selectedCustomerId) return [];

    // Sort entries chronologically ascending to compute running balance
    const sortedAsc = [...customerLedger]
      .filter((e) => e.customerId === selectedCustomerId)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    let balance = 0;
    const withBal = sortedAsc.map((entry) => {
      if (entry.type === 'cargo') {
        balance += entry.amount;
      } else if (entry.type === 'pago') {
        balance = Math.max(0, balance - entry.amount);
      }
      return {
        ...entry,
        runningBalance: balance,
      };
    });

    // Return descending for UI presentation (latest first)
    return withBal.reverse();
  }, [customerLedger, selectedCustomerId]);

  // Customer purchase history
  const customerPurchases = useMemo(() => {
    if (!selectedCustomerId) return [];
    return sales
      .filter((s) => s.customerId === selectedCustomerId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [sales, selectedCustomerId]);

  // Handle open add customer
  const handleOpenAddCustomer = () => {
    setEditingCustomer(null);
    setCustForm({
      name: '',
      dni: '',
      phone: '',
      email: '',
      address: '',
      notes: '',
      creditLimit: '150000',
    });
    setIsCustomerModalOpen(true);
  };

  const handleOpenEditCustomer = (c: Customer) => {
    setEditingCustomer(c);
    setCustForm({
      name: c.name,
      dni: c.dni,
      phone: c.phone,
      email: c.email || '',
      address: c.address || '',
      notes: c.notes || '',
      creditLimit: String(c.creditLimit),
    });
    setIsCustomerModalOpen(true);
  };

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!custForm.name.trim()) return;

    if (editingCustomer) {
      updateCustomer(editingCustomer.id, {
        name: custForm.name.trim(),
        dni: custForm.dni.trim(),
        phone: custForm.phone.trim(),
        email: custForm.email.trim() || undefined,
        address: custForm.address.trim() || undefined,
        notes: custForm.notes.trim() || undefined,
        creditLimit: parseFloat(custForm.creditLimit) || 100000,
      });
    } else {
      const newId = addCustomer({
        name: custForm.name.trim(),
        dni: custForm.dni.trim(),
        phone: custForm.phone.trim(),
        email: custForm.email.trim() || undefined,
        address: custForm.address.trim() || undefined,
        notes: custForm.notes.trim() || undefined,
        creditLimit: parseFloat(custForm.creditLimit) || 100000,
      });
      setSelectedCustomerId(newId);
    }

    setIsCustomerModalOpen(false);
  };

  // Open payment division modal
  const handleOpenPaymentModal = () => {
    if (!selectedCustomer) return;
    const debt = selectedCustomer.currentAccountBalance;
    setPaymentAmount(String(debt));
    setPaymentNotes('');
    setPaymentMethod('Efectivo');

    // Auto-split suggestion according to debt ratio
    splitPaymentByRatio(debt);
    setIsPaymentModalOpen(true);
  };

  const splitPaymentByRatio = (amount: number) => {
    const totalDebt = customerDebtInfo.partner1Debt + customerDebtInfo.partner2Debt;
    if (totalDebt <= 0 || amount <= 0) {
      const half = Math.round(amount / 2);
      setP1Alloc(half);
      setP2Alloc(amount - half);
      return;
    }

    // Ratio
    const p1Ratio = customerDebtInfo.partner1Debt / totalDebt;
    const p1 = Math.round(amount * p1Ratio);
    const p2 = amount - p1;
    setP1Alloc(p1);
    setP2Alloc(p2);
  };

  const handlePaymentAmountChange = (val: string) => {
    setPaymentAmount(val);
    const parsed = parseFloat(val) || 0;
    splitPaymentByRatio(parsed);
  };

  const totalAssignedInPayment = p1Alloc + p2Alloc;
  const paymentAmountNum = parseFloat(paymentAmount) || 0;
  const isPaymentSplitValid =
    paymentAmountNum > 0 && Math.abs(totalAssignedInPayment - paymentAmountNum) < 1;

  const handleConfirmPayment = () => {
    if (!selectedCustomer) return;
    if (paymentAmountNum <= 0) {
      alert('Ingrese un monto válido a cobrar.');
      return;
    }
    if (!isPaymentSplitValid) {
      alert('La división asignada entre los socios debe sumar exactamente el monto total cobrado.');
      return;
    }

    recordCustomerPayment({
      customerId: selectedCustomer.id,
      amount: paymentAmountNum,
      partner1Allocated: p1Alloc,
      partner2Allocated: p2Alloc,
      paymentMethod,
      notes: paymentNotes.trim() || undefined,
    });

    // Create provisional entry to immediately preview and print payment receipt
    const newPaymentEntry: CustomerLedgerEntry = {
      id: 'ldg-' + Date.now(),
      customerId: selectedCustomer.id,
      date: new Date().toISOString(),
      type: 'pago',
      concept: `Pago a cuenta (${paymentMethod})${paymentNotes ? ` - ${paymentNotes}` : ''}`,
      amount: paymentAmountNum,
      partner1Allocated: p1Alloc,
      partner2Allocated: p2Alloc,
      paymentMethod,
      notes: paymentNotes.trim() || undefined,
    };

    setIsPaymentModalOpen(false);
    setPrintingPaymentEntry(newPaymentEntry);
  };

  const handleWhatsAppDirect = (phone: string, customerName: string, balance: number) => {
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    const msg =
      balance > 0
        ? `Hola ${customerName}! Te escribimos desde ${config.storeName}. Te compartimos el saldo actual de tu cuenta corriente: ${formatCurrency(balance, config.currency)}. ¡Cualquier duda nos avisas!`
        : `Hola ${customerName}! Te escribimos desde ${config.storeName}. ¡Esperamos que estés muy bien!`;
    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  return (
    <div className="space-y-5">
      {/* Top Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs">
          <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
            <span>Cartera Total de Clientes</span>
            <Users className="w-4 h-4 text-neutral-400" />
          </div>
          <div className="text-xl font-bold text-neutral-900 tabular-nums">
            {overallMetrics.totalCustomers} <span className="text-xs font-normal text-neutral-500">registrados</span>
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">
            {overallMetrics.debtCustomersCount} con saldo pendiente a cuenta
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs">
          <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
            <span>Deuda Total en Cuentas Corrientes</span>
            <DollarSign className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-bold text-amber-900 tabular-nums">
            {formatCurrency(overallMetrics.totalDebt, config.currency)}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">
            Capital en la calle por compras a cuenta corriente
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs flex flex-col justify-between gap-3 min-w-0">
          <div>
            <div className="text-xs font-medium text-neutral-500">Gestión de Cuentas</div>
            <div className="text-sm font-bold text-neutral-900 mt-1">Cuentas Corrientes Unificadas</div>
            <div className="text-[11px] text-neutral-400 mt-0.5 leading-snug">
              El cliente ve su cuenta total; el cobro se divide entre socios.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsSqlImportModalOpen(true)}
              className="flex-1 min-w-[120px] px-3 py-2 text-xs font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              title="Importar base de datos de clientes desde archivo SQL o CSV"
            >
              <Database className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
              Importar SQL
            </button>
            <button
              type="button"
              onClick={handleOpenAddCustomer}
              className="flex-1 min-w-[120px] px-3 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors shadow-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              Nuevo Cliente
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-Column Split: Customer Directory (Left) & Customer Account/History (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Customer Directory (4 cols on lg) */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-neutral-200/90 shadow-xs overflow-hidden">
          <div className="p-3.5 border-b border-neutral-100 bg-neutral-50/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-900">Listado de Clientes</span>
              <span className="text-[11px] text-neutral-400 font-mono">
                {filteredCustomers.length} clientes
              </span>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, DNI o teléfono..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
              />
            </div>
          </div>

          {/* Customer rows */}
          <div className="divide-y divide-neutral-100 max-h-[640px] overflow-y-auto">
            {filteredCustomers.length === 0 ? (
              <div className="py-8 text-center text-xs text-neutral-400 p-4">
                No se encontraron clientes registrados.
              </div>
            ) : (
              filteredCustomers.map((cust) => {
                const isSelected = cust.id === selectedCustomerId;
                const hasDebt = cust.currentAccountBalance > 0;

                return (
                  <div
                    key={cust.id}
                    onClick={() => setSelectedCustomerId(cust.id)}
                    className={`p-3.5 cursor-pointer transition-all text-left ${
                      isSelected
                        ? 'bg-neutral-100/90 border-l-4 border-l-neutral-900 font-medium'
                        : 'hover:bg-neutral-50'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="min-w-0 pr-2">
                        <h4 className="text-xs font-bold text-neutral-900 truncate">{cust.name}</h4>
                        <div className="text-[11px] text-neutral-500 font-mono mt-0.5">
                          DNI {cust.dni}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-mono font-bold tabular-nums shrink-0 ${
                          hasDebt ? 'text-amber-800' : 'text-emerald-700'
                        }`}
                      >
                        {hasDebt
                          ? `Debe ${formatCurrency(cust.currentAccountBalance, config.currency)}`
                          : 'Al día'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-neutral-400 mt-2">
                      <span className="truncate">{cust.phone}</span>
                      {hasDebt && (
                        <span className="text-[10px] text-amber-700 font-medium bg-amber-50 px-1.5 py-0.5 rounded">
                          Cta. Corriente
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Customer Details, Unified Account Statement & Purchase History (8 cols on lg) */}
        <div className="lg:col-span-8 space-y-4">
          {selectedCustomer ? (
            <>
              {/* Customer Profile Banner */}
              <div className="p-5 bg-white rounded-xl border border-neutral-200/90 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-neutral-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-neutral-900">{selectedCustomer.name}</h3>
                      <button
                        onClick={() => handleOpenEditCustomer(selectedCustomer)}
                        className="text-xs text-neutral-400 hover:text-neutral-800 underline"
                      >
                        Editar
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-500 mt-1">
                      <span>DNI: {selectedCustomer.dni}</span>
                      <span aria-hidden="true">·</span>
                      <span className="flex items-center gap-1 font-mono">
                        <Phone className="w-3 h-3 text-neutral-400" />
                        {selectedCustomer.phone}
                      </span>
                      {selectedCustomer.address && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-neutral-400" />
                            {selectedCustomer.address}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Actions & WhatsApp button */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      onClick={() => {
                        generateCustomerStatementPDF({
                          config,
                          customer: selectedCustomer,
                          ledgerEntries: customerLedger.filter((e) => e.customerId === selectedCustomer.id),
                          partner1Debt: customerDebtInfo.partner1Debt,
                          partner2Debt: customerDebtInfo.partner2Debt,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 rounded-lg transition-colors shadow-2xs"
                      title="Descargar resumen de cuenta corriente en PDF"
                    >
                      <FileDown className="w-3.5 h-3.5 text-neutral-700" />
                      Resumen PDF
                    </button>

                    <button
                      onClick={() => setIsStatementModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 bg-white hover:bg-neutral-50 border border-neutral-200 rounded-lg transition-colors"
                      title="Ver vista previa e imprimir resumen"
                    >
                      <FileText className="w-3.5 h-3.5 text-neutral-500" />
                      Vista Previa
                    </button>

                    <button
                      onClick={() =>
                        handleWhatsAppDirect(
                          selectedCustomer.phone,
                          selectedCustomer.name,
                          selectedCustomer.currentAccountBalance
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                      title="Enviar mensaje de WhatsApp al cliente"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                      WhatsApp
                    </button>

                    {selectedCustomer.currentAccountBalance > 0 && (
                      <button
                        onClick={handleOpenPaymentModal}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors shadow-xs"
                      >
                        <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                        Registrar Cobro
                      </button>
                    )}
                  </div>
                </div>

                {/* Account Balance Card with Partner Attribution */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-100">
                    <div className="text-[11px] text-neutral-500 font-medium">Deuda Total Unificada</div>
                    <div
                      className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${
                        selectedCustomer.currentAccountBalance > 0
                          ? 'text-amber-800'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatCurrency(selectedCustomer.currentAccountBalance, config.currency)}
                    </div>
                    <div className="text-[10px] text-neutral-400 mt-1">
                      Límite de crédito: {formatCurrency(selectedCustomer.creditLimit, config.currency)}
                    </div>
                  </div>

                  <div className="p-3 bg-indigo-50/50 rounded-xl border border-indigo-100">
                    <div className="text-[11px] text-indigo-900 font-medium">
                      Adeudado a {config.partner1.name}
                    </div>
                    <div className="text-lg font-bold font-mono tabular-nums text-indigo-950 mt-0.5">
                      {formatCurrency(customerDebtInfo.partner1Debt, config.currency)}
                    </div>
                    <div className="text-[10px] text-indigo-700/70 mt-1">
                      Por prendas de su propiedad
                    </div>
                  </div>

                  <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-100">
                    <div className="text-[11px] text-emerald-900 font-medium">
                      Adeudado a {config.partner2.name}
                    </div>
                    <div className="text-lg font-bold font-mono tabular-nums text-emerald-950 mt-0.5">
                      {formatCurrency(customerDebtInfo.partner2Debt, config.currency)}
                    </div>
                    <div className="text-[10px] text-emerald-700/70 mt-1">
                      Por prendas de su propiedad
                    </div>
                  </div>
                </div>
              </div>

              {/* Tabs: Cuenta Corriente Unificada vs Historial de Compras */}
              <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs overflow-hidden">
                <div className="flex items-center justify-between border-b border-neutral-200 px-4 pt-2">
                  <div className="flex items-center gap-4 text-xs font-semibold">
                    <button
                      onClick={() => setActiveTab('cuenta_corriente')}
                      className={`pb-2.5 transition-all border-b-2 ${
                        activeTab === 'cuenta_corriente'
                          ? 'border-neutral-900 text-neutral-900'
                          : 'border-transparent text-neutral-500 hover:text-neutral-800'
                      }`}
                    >
                      Estado de Cuenta Corriente (Unificado)
                    </button>
                    <button
                      onClick={() => setActiveTab('historial_compras')}
                      className={`pb-2.5 transition-all border-b-2 ${
                        activeTab === 'historial_compras'
                          ? 'border-neutral-900 text-neutral-900'
                          : 'border-transparent text-neutral-500 hover:text-neutral-800'
                      }`}
                    >
                      Historial Detallado de Compras ({customerPurchases.length})
                    </button>
                  </div>
                </div>

                {/* Tab 1: Unified Cuenta Corriente Ledger */}
                {activeTab === 'cuenta_corriente' && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-neutral-50 text-neutral-500 border-b border-neutral-200/70 uppercase text-[10px] tracking-wider font-semibold">
                        <tr>
                          <th className="py-2.5 px-4">Fecha</th>
                          <th className="py-2.5 px-3">Concepto</th>
                          <th className="py-2.5 px-3 text-right">Cargo (+)</th>
                          <th className="py-2.5 px-3 text-right">Pago (-)</th>
                          <th className="py-2.5 px-3 text-right">Saldo Deudor</th>
                          <th className="py-2.5 px-4 text-right">División Socios</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        {customerLedgerWithBalance.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-10 text-center text-neutral-400">
                              Sin movimientos en la cuenta corriente de este cliente.
                            </td>
                          </tr>
                        ) : (
                          customerLedgerWithBalance.map((entry) => {
                            const isCharge = entry.type === 'cargo';
                            return (
                              <tr key={entry.id} className="hover:bg-neutral-50/60">
                                <td className="py-3 px-4 text-neutral-500 font-mono whitespace-nowrap text-[11px]">
                                  {formatDateShort(entry.date)}
                                </td>
                                <td className="py-3 px-3">
                                  <div className="font-medium text-neutral-900">{entry.concept}</div>
                                  {entry.notes && (
                                    <div className="text-[11px] text-neutral-400">{entry.notes}</div>
                                  )}
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums text-neutral-900 font-semibold">
                                  {isCharge ? formatCurrency(entry.amount, config.currency) : '-'}
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                                  {!isCharge ? formatCurrency(entry.amount, config.currency) : '-'}
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-neutral-800">
                                  {formatCurrency(entry.runningBalance, config.currency)}
                                </td>
                                <td className="py-3 px-4 text-right text-[11px] font-mono text-neutral-500 whitespace-nowrap">
                                  <span>
                                    {config.partner1.name}: {formatCurrency(entry.partner1Allocated, config.currency)}
                                  </span>
                                  <span className="mx-1 text-neutral-300">/</span>
                                  <span>
                                    {config.partner2.name}: {formatCurrency(entry.partner2Allocated, config.currency)}
                                  </span>
                                  {!isCharge && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setPrintingPaymentEntry(entry)}
                                        className="ml-2 inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 rounded transition-colors"
                                        title="Ver vista previa de recibo de pago / entrega"
                                      >
                                        <Receipt className="w-2.5 h-2.5 text-neutral-600" />
                                        Recibo
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          selectedCustomer &&
                                          generatePaymentReceiptPDF({
                                            config,
                                            customer: selectedCustomer,
                                            paymentEntry: entry,
                                            paperWidth: 'a4',
                                          })
                                        }
                                        className="ml-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-800 bg-white hover:bg-neutral-100 border border-neutral-300 rounded transition-colors"
                                        title="Descargar recibo de pago / entrega en PDF"
                                      >
                                        <FileDown className="w-2.5 h-2.5 text-neutral-700" />
                                        PDF
                                      </button>
                                    </>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Tab 2: Purchase History */}
                {activeTab === 'historial_compras' && (
                  <div className="divide-y divide-neutral-100">
                    {customerPurchases.length === 0 ? (
                      <div className="py-10 text-center text-neutral-400 text-xs">
                        Este cliente aún no tiene ventas registradas.
                      </div>
                    ) : (
                      customerPurchases.map((sale) => (
                        <div key={sale.id} className="p-4 hover:bg-neutral-50/60 transition-colors">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Receipt className="w-4 h-4 text-neutral-400" />
                              <span className="font-mono text-xs font-bold text-neutral-900">
                                {sale.receiptNumber}
                              </span>
                              <span className="text-[11px] text-neutral-400">·</span>
                              <span className="text-[11px] text-neutral-500 font-mono">
                                {formatDate(sale.date)}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold font-mono tabular-nums text-neutral-900 mr-1">
                                {formatCurrency(sale.totalAmount, config.currency)}
                              </span>
                              <button
                                onClick={() => setViewingSale(sale)}
                                className="px-2.5 py-1 text-[11px] font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-md transition-colors"
                              >
                                Ver Ticket
                              </button>
                              <button
                                onClick={() =>
                                  generateSaleTicketPDF({ config, sale, paperWidth: '80mm' })
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-neutral-800 bg-white hover:bg-neutral-100 border border-neutral-300 rounded-md transition-colors"
                                title="Descargar ticket de venta en PDF"
                              >
                                <FileDown className="w-3 h-3" />
                                PDF
                              </button>
                            </div>
                          </div>

                          {/* Items Breakdown list */}
                          <div className="mt-2.5 pl-6 space-y-1 text-xs text-neutral-600">
                            {sale.items.map((item, idx) => (
                              <div key={idx} className="flex justify-between items-center text-[11px]">
                                <span>
                                  • {item.productName} ({item.size} / {item.color}) x{item.quantity}
                                  <span
                                    className={`ml-2 font-medium ${
                                      item.partnerId === 'partner1' ? 'text-indigo-600' : 'text-emerald-700'
                                    }`}
                                  >
                                    [{item.partnerId === 'partner1' ? config.partner1.name : config.partner2.name}]
                                  </span>
                                </span>
                                <span className="font-mono tabular-nums">
                                  {formatCurrency(item.subtotal, config.currency)}
                                </span>
                              </div>
                            ))}
                          </div>

                          <div className="mt-2 pt-2 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500 pl-6">
                            <span>
                              Abonado al momento: {formatCurrency(sale.amountPaid, config.currency)} (
                              {formatSalePaymentSummary(sale)})
                            </span>
                            {sale.amountToAccount > 0 ? (
                              <span className="font-semibold text-amber-700">
                                Saldo dejado a cuenta: {formatCurrency(sale.amountToAccount, config.currency)}
                              </span>
                            ) : (
                              <span className="text-emerald-700 font-medium">Totalmente cancelado</span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="p-12 text-center bg-white rounded-xl border border-neutral-200 text-neutral-400 text-xs">
              Seleccione un cliente del listado para ver su cuenta corriente e historial.
            </div>
          )}
        </div>
      </div>

      {/* MODAL: MANUAL PARTNER PAYMENT DIVISION (Key User Requirement) */}
      {isPaymentModalOpen && selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="relative w-full max-w-lg bg-white rounded-xl shadow-2xl border border-neutral-200 overflow-hidden my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100 bg-neutral-50/70">
              <div>
                <h3 className="text-sm font-semibold text-neutral-900">Registrar Cobro a Cuenta Corriente</h3>
                <p className="text-xs text-neutral-500">{selectedCustomer.name}</p>
              </div>
              <button
                onClick={() => setIsPaymentModalOpen(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* Debt Overview Box */}
              <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200/80 text-xs space-y-2">
                <div className="flex justify-between items-center text-amber-950 font-bold">
                  <span>Deuda Actual Total del Cliente:</span>
                  <span className="text-sm font-mono tabular-nums">
                    {formatCurrency(selectedCustomer.currentAccountBalance, config.currency)}
                  </span>
                </div>
                <div className="pt-1 border-t border-amber-200/60 flex justify-between text-[11px] text-amber-900">
                  <span>Prendas de {config.partner1.name}: {formatCurrency(customerDebtInfo.partner1Debt, config.currency)}</span>
                  <span>Prendas de {config.partner2.name}: {formatCurrency(customerDebtInfo.partner2Debt, config.currency)}</span>
                </div>
              </div>

              {/* Payment Amount Input */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label className="font-semibold text-neutral-800">
                    Monto Total Recibido del Cliente
                  </label>
                  <button
                    type="button"
                    onClick={() => handlePaymentAmountChange(String(selectedCustomer.currentAccountBalance))}
                    className="text-[11px] text-neutral-600 hover:underline"
                  >
                    Cobrar totalidad ({formatCurrency(selectedCustomer.currentAccountBalance, config.currency)})
                  </button>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-sm">
                    {config.currency}
                  </span>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={paymentAmount}
                    onChange={(e) => handlePaymentAmountChange(e.target.value)}
                    placeholder="0"
                    className="w-full pl-9 pr-3 py-2 text-sm font-mono font-bold bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
              </div>

              {/* Payment Method & Notes */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Medio de Pago</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-800"
                  >
                    <option value="Efectivo">Efectivo en Caja</option>
                    <option value="Transferencia">Transferencia Bancaria</option>
                    <option value="Tarjeta Débito">Tarjeta Débito</option>
                    <option value="Tarjeta Crédito">Tarjeta Crédito</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Nota / N° Recibo</label>
                  <input
                    type="text"
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    placeholder="Ej. Comprobante bancario #492"
                    className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-800"
                  />
                </div>
              </div>

              {/* MANUAL / ASSISTED PARTNER DIVISION INTERFACE */}
              <div className="p-4 bg-neutral-50 rounded-xl border border-neutral-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    <span className="text-xs font-bold text-neutral-900">
                      Asignación Manual a cada Socio
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => splitPaymentByRatio(paymentAmountNum)}
                    className="text-[11px] font-semibold text-indigo-700 hover:underline"
                  >
                    Sugerir según prendas
                  </button>
                </div>
                <p className="text-[11px] text-neutral-500 leading-tight">
                  Defina con exactitud cuánto dinero se transfiere o ingresa a cada socio por este cobro:
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-2.5 bg-white rounded-lg border border-neutral-200">
                    <label className="text-[11px] font-semibold text-indigo-950 block truncate">
                      Monto a {config.partner1.name}
                    </label>
                    <div className="relative mt-1">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">
                        {config.currency}
                      </span>
                      <input
                        type="number"
                        min="0"
                        value={p1Alloc}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value) || 0;
                          setP1Alloc(v);
                        }}
                        className="w-full pl-7 pr-2 py-1 text-xs font-mono font-bold text-indigo-950 bg-neutral-50 border border-neutral-200 rounded-md focus:outline-hidden focus:ring-1 focus:ring-indigo-600"
                      />
                    </div>
                  </div>

                  <div className="p-2.5 bg-white rounded-lg border border-neutral-200">
                    <label className="text-[11px] font-semibold text-emerald-950 block truncate">
                      Monto a {config.partner2.name}
                    </label>
                    <div className="relative mt-1">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">
                        {config.currency}
                      </span>
                      <input
                        type="number"
                        min="0"
                        value={p2Alloc}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value) || 0;
                          setP2Alloc(v);
                        }}
                        className="w-full pl-7 pr-2 py-1 text-xs font-mono font-bold text-emerald-950 bg-neutral-50 border border-neutral-200 rounded-md focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
                      />
                    </div>
                  </div>
                </div>

                {/* Validation and Balance Check */}
                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-neutral-200">
                  <span className="text-neutral-600">
                    Total distribuido: {formatCurrency(totalAssignedInPayment, config.currency)} /{' '}
                    {formatCurrency(paymentAmountNum, config.currency)}
                  </span>
                  {isPaymentSplitValid ? (
                    <span className="text-emerald-700 font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Cuadrado
                    </span>
                  ) : (
                    <span className="text-red-600 font-bold">
                      Diferencia:{' '}
                      {formatCurrency(paymentAmountNum - totalAssignedInPayment, config.currency)}
                    </span>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setIsPaymentModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!isPaymentSplitValid}
                  onClick={handleConfirmPayment}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg shadow-xs transition-colors ${
                    isPaymentSplitValid
                      ? 'bg-neutral-900 text-white hover:bg-neutral-800'
                      : 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
                  }`}
                >
                  Confirmar Cobro y Asignación
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Customer Form Modal (Add / Edit) */}
      {isCustomerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="relative w-full max-w-md bg-white rounded-xl shadow-2xl border border-neutral-200 overflow-hidden my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100 bg-neutral-50/70">
              <h3 className="text-sm font-semibold text-neutral-900">
                {editingCustomer ? 'Editar Ficha de Cliente' : 'Nuevo Cliente'}
              </h3>
              <button
                onClick={() => setIsCustomerModalOpen(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomer} className="p-6 space-y-3.5">
              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">Nombre y Apellido</label>
                <input
                  type="text"
                  required
                  value={custForm.name}
                  onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
                  placeholder="Ej. Sofía Martínez"
                  className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">DNI / CUIT</label>
                  <input
                    type="text"
                    required
                    value={custForm.dni}
                    onChange={(e) => setCustForm({ ...custForm, dni: e.target.value })}
                    placeholder="35.123.456"
                    className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Teléfono / WhatsApp</label>
                  <input
                    type="text"
                    required
                    value={custForm.phone}
                    onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
                    placeholder="+54 9 11 ..."
                    className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Email (opcional)</label>
                  <input
                    type="email"
                    value={custForm.email}
                    onChange={(e) => setCustForm({ ...custForm, email: e.target.value })}
                    placeholder="cliente@email.com"
                    className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Límite de Crédito</label>
                  <input
                    type="number"
                    value={custForm.creditLimit}
                    onChange={(e) => setCustForm({ ...custForm, creditLimit: e.target.value })}
                    placeholder="150000"
                    className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">Dirección</label>
                <input
                  type="text"
                  value={custForm.address}
                  onChange={(e) => setCustForm({ ...custForm, address: e.target.value })}
                  placeholder="Calle, Número, Localidad"
                  className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">Notas / Observaciones</label>
                <textarea
                  rows={2}
                  value={custForm.notes}
                  onChange={(e) => setCustForm({ ...custForm, notes: e.target.value })}
                  placeholder="Prendas preferidas, horarios de contacto..."
                  className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setIsCustomerModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors shadow-xs"
                >
                  {editingCustomer ? 'Guardar Cambios' : 'Registrar Cliente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Ticket Viewer Modal */}
      {viewingSale && (
        <ReceiptModal sale={viewingSale} onClose={() => setViewingSale(null)} />
      )}

      {/* Customer Account Statement Print Modal */}
      {isStatementModalOpen && selectedCustomer && (
        <CustomerStatementPrintModal
          customer={selectedCustomer}
          ledgerEntries={customerLedger.filter((e) => e.customerId === selectedCustomer.id)}
          onClose={() => setIsStatementModalOpen(false)}
        />
      )}

      {/* Payment Receipt Print Modal */}
      {printingPaymentEntry && selectedCustomer && (
        <PaymentReceiptPrintModal
          customer={selectedCustomer}
          paymentEntry={printingPaymentEntry}
          onClose={() => setPrintingPaymentEntry(null)}
        />
      )}

      {/* SQL / CSV Customer Bulk Import Modal */}
      {isSqlImportModalOpen && (
        <ImportCustomersSqlModal onClose={() => setIsSqlImportModalOpen(false)} />
      )}
    </div>
  );
};
