import React, { useState, useMemo } from 'react';
import {
  Vault,
  Plus,
  Minus,
  FileDown,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  Banknote,
  CreditCard,
  ArrowDownLeft,
  ArrowUpRight,
  X,
  History,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { CashShift } from '../../types';
import { formatCurrency, formatDate, formatDateShort } from '../../utils/formatters';
import { generateCashAuditPDF } from '../../utils/pdfGenerator';

const BILL_DENOMINATIONS = [20000, 10000, 2000, 1000, 500, 200, 100];

export const CashAuditView: React.FC = () => {
  const {
    config,
    cashShifts,
    activeShift,
    openCashShift,
    addCashMovement,
    closeCashShift,
    getShiftSummary,
  } = useStore();

  // Open shift form
  const [openingCashInput, setOpeningCashInput] = useState<string>('25000');
  const [openedByInput, setOpenedByInput] = useState<string>(config.partner1.name);

  // Manual movement modal
  const [isMoveModalOpen, setIsMoveModalOpen] = useState(false);
  const [moveType, setMoveType] = useState<'ingreso' | 'egreso'>('egreso');
  const [moveConcept, setMoveConcept] = useState('');
  const [moveAmount, setMoveAmount] = useState('');
  const [movePartner, setMovePartner] = useState<'partner1' | 'partner2' | 'shared'>('shared');
  const [moveNotes, setMoveNotes] = useState('');

  // Physical cash counting state
  const [countMode, setCountMode] = useState<'bills' | 'direct'>('bills');
  const [billCounts, setBillCounts] = useState<Record<number, number>>({
    20000: 0,
    10000: 0,
    2000: 0,
    1000: 0,
    500: 0,
    200: 0,
    100: 0,
  });
  const [coinsInput, setCoinsInput] = useState<string>('0');
  const [directCountInput, setDirectCountInput] = useState<string>('');
  const [closeNotes, setCloseNotes] = useState<string>('');

  const activeSummary = useMemo(() => {
    if (!activeShift) return null;
    return getShiftSummary(activeShift);
  }, [activeShift, getShiftSummary]);

  const billsTotal = useMemo(() => {
    const sumBills = BILL_DENOMINATIONS.reduce(
      (acc, denom) => acc + denom * (billCounts[denom] || 0),
      0
    );
    const coins = parseFloat(coinsInput) || 0;
    return sumBills + coins;
  }, [billCounts, coinsInput]);

  const countedCash = useMemo(() => {
    if (countMode === 'bills') return billsTotal;
    if (directCountInput === '') return activeSummary?.expectedCash || 0;
    return parseFloat(directCountInput) || 0;
  }, [countMode, billsTotal, directCountInput, activeSummary]);

  const difference = activeSummary ? countedCash - activeSummary.expectedCash : 0;

  const closedShifts = useMemo(() => {
    return cashShifts
      .filter((s) => s.status === 'cerrada')
      .sort((a, b) => new Date(b.closedAt || b.openedAt).getTime() - new Date(a.closedAt || a.openedAt).getTime());
  }, [cashShifts]);

  const handleOpenShift = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(openingCashInput) || 0;
    openCashShift(amount, openedByInput);
  };

  const handleAddMovement = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(moveAmount);
    if (!moveConcept.trim() || isNaN(amount) || amount <= 0) return;

    addCashMovement({
      type: moveType,
      concept: moveConcept.trim(),
      amount,
      partnerId: movePartner,
      notes: moveNotes.trim() || undefined,
    });

    setMoveConcept('');
    setMoveAmount('');
    setMoveNotes('');
    setIsMoveModalOpen(false);
  };

  const handleMatchExpected = () => {
    if (!activeSummary) return;
    setCountMode('direct');
    setDirectCountInput(String(activeSummary.expectedCash));
  };

  const handleCloseAndDownloadPdf = () => {
    if (!activeShift || !activeSummary) return;
    const closed = closeCashShift({
      countedCash,
      notes: closeNotes.trim() || undefined,
    });
    if (closed) {
      generateCashAuditPDF({
        config,
        shift: closed,
        summary: activeSummary,
        countedCashOverride: countedCash,
      });
      setCloseNotes('');
      setDirectCountInput('');
      setBillCounts({
        20000: 0,
        10000: 0,
        2000: 0,
        1000: 0,
        500: 0,
        200: 0,
        100: 0,
      });
      setCoinsInput('0');
    }
  };

  const handleDownloadPartialPdf = () => {
    if (!activeShift || !activeSummary) return;
    generateCashAuditPDF({
      config,
      shift: activeShift,
      summary: activeSummary,
      countedCashOverride: countedCash,
    });
  };

  const handleDownloadHistoricalPdf = (shift: CashShift) => {
    const summary = getShiftSummary(shift);
    generateCashAuditPDF({
      config,
      shift,
      summary,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white p-4 rounded-xl border border-neutral-200/90 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-neutral-100 rounded-lg text-neutral-800">
            <Vault className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-neutral-900">Arqueo y Control de Caja</h3>
            <p className="text-xs text-neutral-500">
              {activeShift
                ? `Caja abierta desde ${formatDate(activeShift.openedAt)} · Responsable: ${activeShift.openedBy}`
                : 'Actualmente la caja del turno se encuentra cerrada.'}
            </p>
          </div>
        </div>

        {activeShift && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsMoveModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 rounded-lg transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Ingreso / Retiro Manual
            </button>

            <button
              type="button"
              onClick={handleDownloadPartialPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors shadow-xs"
            >
              <FileDown className="w-3.5 h-3.5 text-emerald-400" />
              Imprimir Resumen PDF
            </button>
          </div>
        )}
      </div>

      {/* IF SHIFT IS CLOSED: Open Shift Panel */}
      {!activeShift && (
        <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs p-6 max-w-xl mx-auto space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-neutral-100">
            <Unlock className="w-5 h-5 text-emerald-600" />
            <div>
              <h4 className="text-sm font-bold text-neutral-900">Abrir Nuevo Turno de Caja</h4>
              <p className="text-xs text-neutral-500">
                Declare el efectivo inicial en caja chica para comenzar a registrar movimientos del turno.
              </p>
            </div>
          </div>

          <form onSubmit={handleOpenShift} className="space-y-4">
            <div>
              <label className="text-xs font-medium text-neutral-700 block mb-1">
                Fondo Inicial en Efectivo ({config.currency})
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={openingCashInput}
                onChange={(e) => setOpeningCashInput(e.target.value)}
                className="w-full text-sm font-mono font-bold py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-neutral-700 block mb-1">
                Responsable de Apertura
              </label>
              <div className="grid grid-cols-2 gap-2 mb-2">
                <button
                  type="button"
                  onClick={() => setOpenedByInput(config.partner1.name)}
                  className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                    openedByInput === config.partner1.name
                      ? 'border-neutral-900 bg-neutral-900 text-white'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  {config.partner1.name}
                </button>
                <button
                  type="button"
                  onClick={() => setOpenedByInput(config.partner2.name)}
                  className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                    openedByInput === config.partner2.name
                      ? 'border-neutral-900 bg-neutral-900 text-white'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  {config.partner2.name}
                </button>
              </div>
              <input
                type="text"
                required
                value={openedByInput}
                onChange={(e) => setOpenedByInput(e.target.value)}
                placeholder="Nombre de quien abre caja..."
                className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 text-xs font-bold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors shadow-xs"
            >
              Abrir Caja del Día
            </button>
          </form>
        </div>
      )}

      {/* IF SHIFT IS OPEN: Full Real-time Cash Audit Workspace */}
      {activeShift && activeSummary && (
        <>
          {/* Top 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs">
              <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
                <span>Efectivo Esperado en Caja</span>
                <Banknote className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-bold text-neutral-900 font-mono tabular-nums">
                {formatCurrency(activeSummary.expectedCash, config.currency)}
              </div>
              <div className="text-[11px] text-neutral-500 mt-1">
                Fondo {formatCurrency(activeShift.openingCash, config.currency)} + neto del turno
              </div>
            </div>

            <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs">
              <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
                <span>Transferencias y Tarjetas</span>
                <CreditCard className="w-4 h-4 text-neutral-400" />
              </div>
              <div className="text-2xl font-bold text-neutral-900 font-mono tabular-nums">
                {formatCurrency(activeSummary.transferTotal + activeSummary.cardTotal, config.currency)}
              </div>
              <div className="text-[11px] text-neutral-500 mt-1 flex justify-between">
                <span>Transf: {formatCurrency(activeSummary.transferTotal, config.currency)}</span>
                <span>Tarj: {formatCurrency(activeSummary.cardTotal, config.currency)}</span>
              </div>
            </div>

            <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs">
              <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
                <span>Efectivo Neto por Socio</span>
                <Vault className="w-4 h-4 text-neutral-400" />
              </div>
              <div className="space-y-1 mt-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-indigo-900 font-medium">{config.partner1.name}:</span>
                  <span className="font-mono font-bold text-indigo-950 tabular-nums">
                    {formatCurrency(activeSummary.partner1CashNet, config.currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-emerald-900 font-medium">{config.partner2.name}:</span>
                  <span className="font-mono font-bold text-emerald-950 tabular-nums">
                    {formatCurrency(activeSummary.partner2CashNet, config.currency)}
                  </span>
                </div>
              </div>
            </div>

            <div
              className={`p-4 rounded-xl border shadow-xs ${
                difference === 0
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : difference > 0
                  ? 'bg-indigo-50/70 border-indigo-200'
                  : 'bg-amber-50/70 border-amber-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium text-neutral-700">Diferencia Arqueo Físico</span>
                {difference === 0 ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                )}
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-neutral-900">
                {difference > 0 ? '+' : ''}
                {formatCurrency(difference, config.currency)}
              </div>
              <div className="text-[11px] font-semibold mt-1 text-neutral-700">
                {difference === 0
                  ? 'Caja cuadrada exacta'
                  : difference > 0
                  ? 'Sobrante en caja física'
                  : 'Faltante respecto al sistema'}
              </div>
            </div>
          </div>

          {/* 2-Column Audit Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT: Breakdown & Manual Movements (7 cols) */}
            <div className="lg:col-span-7 space-y-5">
              {/* System Cash Composition */}
              <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs p-5 space-y-3">
                <div className="flex items-center justify-between pb-2.5 border-b border-neutral-100">
                  <h4 className="text-sm font-bold text-neutral-900">
                    Resumen del Efectivo según Sistema
                  </h4>
                  <span className="text-xs font-mono text-neutral-500">
                    {activeSummary.shiftSalesCount} ventas en el turno
                  </span>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1.5 border-b border-neutral-100">
                    <span className="text-neutral-600">(+) Fondo inicial de apertura</span>
                    <span className="font-mono font-semibold tabular-nums text-neutral-900">
                      {formatCurrency(activeShift.openingCash, config.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-neutral-100">
                    <span className="text-neutral-600">(+) Ventas cobradas en efectivo en mostrador</span>
                    <span className="font-mono font-semibold tabular-nums text-emerald-700">
                      + {formatCurrency(activeSummary.cashSalesTotal, config.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-neutral-100">
                    <span className="text-neutral-600">(+) Cobros de Cuentas Corrientes en efectivo</span>
                    <span className="font-mono font-semibold tabular-nums text-emerald-700">
                      + {formatCurrency(activeSummary.accountCashPaymentsTotal, config.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-neutral-100">
                    <span className="text-neutral-600">(+) Ingresos manuales de caja</span>
                    <span className="font-mono font-semibold tabular-nums text-emerald-700">
                      + {formatCurrency(activeSummary.manualInflows, config.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-neutral-100">
                    <span className="text-neutral-600">(-) Retiros, gastos y egresos en efectivo</span>
                    <span className="font-mono font-semibold tabular-nums text-red-700">
                      - {formatCurrency(activeSummary.manualOutflows, config.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 text-sm font-bold text-neutral-900">
                    <span>Total Efectivo Esperado</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(activeSummary.expectedCash, config.currency)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Manual Movements List */}
              <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-neutral-100 flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-neutral-900">
                      Movimientos Manuales de Caja (Ingresos / Gastos)
                    </h4>
                    <p className="text-[11px] text-neutral-500">
                      Retiros de efectivo, compras de insumos, cambio o aportes
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMoveModalOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Agregar
                  </button>
                </div>

                <div className="divide-y divide-neutral-100">
                  {activeShift.movements.length === 0 ? (
                    <div className="py-8 text-center text-xs text-neutral-400">
                      No se registraron ingresos ni egresos manuales en este turno.
                    </div>
                  ) : (
                    activeShift.movements.map((m) => (
                      <div key={m.id} className="p-3.5 flex items-center justify-between text-xs gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className={`p-1.5 rounded-lg shrink-0 ${
                              m.type === 'ingreso'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {m.type === 'ingreso' ? (
                              <ArrowDownLeft className="w-3.5 h-3.5" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-neutral-900 truncate">{m.concept}</div>
                            <div className="text-[11px] text-neutral-500 flex items-center gap-1.5 mt-0.5">
                              <span className="font-mono">{formatDateShort(m.date)}</span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {m.partnerId === 'partner1'
                                  ? config.partner1.name
                                  : m.partnerId === 'partner2'
                                  ? config.partner2.name
                                  : 'Caja Compartida'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div
                          className={`font-mono font-bold tabular-nums shrink-0 ${
                            m.type === 'ingreso' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {m.type === 'ingreso' ? '+' : '-'}
                          {formatCurrency(m.amount, config.currency)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT: Physical Cash Counter & Close Shift (5 cols) */}
            <div className="lg:col-span-5 bg-white rounded-xl border border-neutral-200/90 shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
                <h4 className="text-sm font-bold text-neutral-900">Conteo Físico y Cierre</h4>
                <div className="flex items-center gap-1 p-0.5 bg-neutral-100 rounded-lg text-[11px]">
                  <button
                    type="button"
                    onClick={() => setCountMode('bills')}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                      countMode === 'bills' ? 'bg-white text-neutral-900 shadow-2xs' : 'text-neutral-600'
                    }`}
                  >
                    Por Billetes
                  </button>
                  <button
                    type="button"
                    onClick={() => setCountMode('direct')}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                      countMode === 'direct' ? 'bg-white text-neutral-900 shadow-2xs' : 'text-neutral-600'
                    }`}
                  >
                    Monto Directo
                  </button>
                </div>
              </div>

              {countMode === 'bills' ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    {BILL_DENOMINATIONS.map((denom) => (
                      <div
                        key={denom}
                        className="flex items-center justify-between p-2 bg-neutral-50 rounded-lg border border-neutral-200/80 text-xs"
                      >
                        <span className="font-mono font-semibold text-neutral-800">
                          {formatCurrency(denom, config.currency)}
                        </span>
                        <input
                          type="number"
                          min="0"
                          value={billCounts[denom] || ''}
                          placeholder="0"
                          onChange={(e) => {
                            const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                            setBillCounts((prev) => ({ ...prev, [denom]: val }));
                          }}
                          className="w-14 py-1 px-1.5 text-center font-mono font-bold bg-white border border-neutral-300 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-neutral-900"
                        />
                      </div>
                    ))}

                    <div className="flex items-center justify-between p-2 bg-neutral-50 rounded-lg border border-neutral-200/80 text-xs">
                      <span className="font-medium text-neutral-700">Monedas / Otros</span>
                      <input
                        type="number"
                        min="0"
                        value={coinsInput}
                        onChange={(e) => setCoinsInput(e.target.value)}
                        className="w-16 py-1 px-1.5 text-right font-mono font-bold bg-white border border-neutral-300 rounded text-xs"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <label className="font-medium text-neutral-700">Total Efectivo Contado</label>
                    <button
                      type="button"
                      onClick={handleMatchExpected}
                      className="text-[11px] text-indigo-700 hover:underline font-medium"
                    >
                      Igualar al esperado ({formatCurrency(activeSummary.expectedCash, config.currency)})
                    </button>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-sm">
                      {config.currency}
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={directCountInput}
                      onChange={(e) => setDirectCountInput(e.target.value)}
                      placeholder={String(activeSummary.expectedCash)}
                      className="w-full pl-9 pr-3 py-2.5 text-base font-mono font-bold bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                    />
                  </div>
                </div>
              )}

              {/* Counted vs Expected Summary Box */}
              <div className="p-3.5 bg-neutral-900 text-white rounded-xl space-y-1.5 text-xs">
                <div className="flex justify-between text-neutral-400">
                  <span>Efectivo contado físico:</span>
                  <span className="font-mono font-bold text-white tabular-nums">
                    {formatCurrency(countedCash, config.currency)}
                  </span>
                </div>
                <div className="flex justify-between text-neutral-400">
                  <span>Esperado según sistema:</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(activeSummary.expectedCash, config.currency)}
                  </span>
                </div>
                <div className="pt-1.5 border-t border-neutral-700 flex justify-between font-bold text-sm">
                  <span>Resultado del Arqueo:</span>
                  <span
                    className={`font-mono tabular-nums ${
                      difference === 0
                        ? 'text-emerald-400'
                        : difference > 0
                        ? 'text-indigo-300'
                        : 'text-amber-400'
                    }`}
                  >
                    {difference > 0 ? '+' : ''}
                    {formatCurrency(difference, config.currency)}
                  </span>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">
                  Observaciones de Cierre (opcional)
                </label>
                <textarea
                  rows={2}
                  value={closeNotes}
                  onChange={(e) => setCloseNotes(e.target.value)}
                  placeholder="Ej. Se dejó cambio en caja para el turno mañana..."
                  className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg resize-none"
                />
              </div>

              <button
                type="button"
                onClick={handleCloseAndDownloadPdf}
                className="w-full py-3 px-4 rounded-xl text-xs font-bold text-white bg-neutral-900 hover:bg-neutral-800 transition-colors shadow-sm flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4 text-emerald-400" />
                Cerrar Caja y Descargar Arqueo PDF
              </button>
            </div>
          </div>
        </>
      )}

      {/* Historical Closings Table */}
      <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-neutral-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-neutral-500" />
            <h4 className="text-xs font-bold text-neutral-900">Historial de Arqueos Cerrados</h4>
          </div>
          <span className="text-xs font-mono text-neutral-400">{closedShifts.length} cierres</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 text-neutral-500 border-b border-neutral-200/70 uppercase text-[10px] tracking-wider font-semibold">
              <tr>
                <th className="py-2.5 px-4">Apertura / Cierre</th>
                <th className="py-2.5 px-3">Responsable</th>
                <th className="py-2.5 px-3 text-right">Esperado</th>
                <th className="py-2.5 px-3 text-right">Contado</th>
                <th className="py-2.5 px-3 text-right">Diferencia</th>
                <th className="py-2.5 px-3 text-right">Neto Socios</th>
                <th className="py-2.5 px-4 text-right">Resumen PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {closedShifts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-neutral-400">
                    Aún no hay arqueos de caja cerrados.
                  </td>
                </tr>
              ) : (
                closedShifts.map((s) => {
                  const diff = s.difference ?? 0;
                  return (
                    <tr key={s.id} className="hover:bg-neutral-50/60">
                      <td className="py-3 px-4 font-mono text-[11px] text-neutral-600">
                        <div>{formatDateShort(s.openedAt)}</div>
                        <div className="text-neutral-400">
                          Cierre: {s.closedAt ? formatDateShort(s.closedAt) : '-'}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-medium text-neutral-900">{s.openedBy}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-neutral-700">
                        {formatCurrency(s.expectedCash || 0, config.currency)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-neutral-900">
                        {formatCurrency(s.countedCash || 0, config.currency)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold">
                        <span
                          className={
                            diff === 0
                              ? 'text-emerald-700'
                              : diff > 0
                              ? 'text-indigo-700'
                              : 'text-red-700'
                          }
                        >
                          {diff > 0 ? '+' : ''}
                          {formatCurrency(diff, config.currency)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[11px] text-neutral-500">
                        {config.partner1.name}: {formatCurrency(s.partner1CashNet || 0, config.currency)} ·{' '}
                        {config.partner2.name}: {formatCurrency(s.partner2CashNet || 0, config.currency)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDownloadHistoricalPdf(s)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 rounded-md transition-colors"
                        >
                          <FileDown className="w-3 h-3" />
                          PDF
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Manual Cash Movement */}
      {isMoveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="relative w-full max-w-md bg-white rounded-xl shadow-2xl border border-neutral-200 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100 bg-neutral-50/70">
              <h3 className="text-sm font-semibold text-neutral-900">
                Movimiento Manual de Caja
              </h3>
              <button
                onClick={() => setIsMoveModalOpen(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddMovement} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMoveType('egreso')}
                  className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    moveType === 'egreso'
                      ? 'border-red-700 bg-red-700 text-white'
                      : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  <Minus className="w-3.5 h-3.5" />
                  Egreso / Retiro
                </button>
                <button
                  type="button"
                  onClick={() => setMoveType('ingreso')}
                  className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    moveType === 'ingreso'
                      ? 'border-emerald-700 bg-emerald-700 text-white'
                      : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ingreso de Efectivo
                </button>
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">Concepto</label>
                <input
                  type="text"
                  required
                  value={moveConcept}
                  onChange={(e) => setMoveConcept(e.target.value)}
                  placeholder="Ej. Pago de flete / Retiro de efectivo"
                  className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">
                    Monto ({config.currency})
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={moveAmount}
                    onChange={(e) => setMoveAmount(e.target.value)}
                    placeholder="0"
                    className="w-full text-xs font-mono font-bold py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">Imputar a Socio</label>
                  <select
                    value={movePartner}
                    onChange={(e) => setMovePartner(e.target.value as 'partner1' | 'partner2' | 'shared')}
                    className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                  >
                    <option value="shared">Compartido (Local)</option>
                    <option value="partner1">{config.partner1.name}</option>
                    <option value="partner2">{config.partner2.name}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">Notas (opcional)</label>
                <input
                  type="text"
                  value={moveNotes}
                  onChange={(e) => setMoveNotes(e.target.value)}
                  placeholder="Detalle adicional..."
                  className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setIsMoveModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg"
                >
                  Registrar en Caja
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
