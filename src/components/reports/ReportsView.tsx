import React, { useState, useMemo } from 'react';
import {
  Calendar,
  DollarSign,
  TrendingUp,
  Percent,
  Wallet,
  Clock,
  Printer,
  FileSpreadsheet,
  Download,
  Users,
  CheckCircle2,
  Package,
  FileDown,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatCurrency, formatDate, formatDateShort, getMonthName } from '../../utils/formatters';
import { generateMonthlyReportPDF } from '../../utils/pdfGenerator';
import { ReportsAnalyticsCharts } from './ReportsAnalyticsCharts';

export const ReportsView: React.FC = () => {
  const { config, sales, customerLedger, products, customers, stockWriteOffs } = useStore();

  // Extract available months from sales and ledger
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    // Add current month
    const now = new Date();
    set.add(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);

    sales.forEach((s) => {
      if (s.date) {
        set.add(s.date.slice(0, 7));
      }
    });

    customerLedger.forEach((l) => {
      if (l.date) {
        set.add(l.date.slice(0, 7));
      }
    });

    return Array.from(set).sort().reverse();
  }, [sales, customerLedger]);

  const [selectedMonth, setSelectedMonth] = useState<string>(
    availableMonths[0] || '2026-10'
  );

  // Filter sales for the selected month
  const monthlySales = useMemo(() => {
    return sales.filter((s) => s.date.startsWith(selectedMonth));
  }, [sales, selectedMonth]);

  // Filter ledger payments for the selected month
  const monthlyPayments = useMemo(() => {
    return customerLedger.filter(
      (l) => l.type === 'pago' && l.date.startsWith(selectedMonth)
    );
  }, [customerLedger, selectedMonth]);

  // Overall financial calculations for the month
  const overall = useMemo(() => {
    let totalSales = 0;
    let totalCost = 0;
    let directCashInSales = 0;

    monthlySales.forEach((s) => {
      totalSales += s.totalAmount;
      totalCost += s.totalCost;
      directCashInSales += s.amountPaid;
    });

    const totalGrossProfit = totalSales - totalCost;
    const marginPct = totalSales > 0 ? Math.round((totalGrossProfit / totalSales) * 100) : 0;

    // Payments received in this month (from customer current account payments)
    let totalAccountPayments = 0;
    monthlyPayments.forEach((p) => {
      totalAccountPayments += p.amount;
    });

    // Total actual money collected this month
    const totalCashCollected = directCashInSales + totalAccountPayments;

    return {
      totalSales,
      totalCost,
      totalGrossProfit,
      marginPct,
      directCashInSales,
      totalAccountPayments,
      totalCashCollected,
      salesCount: monthlySales.length,
    };
  }, [monthlySales, monthlyPayments]);

  // PARTNER 1 & PARTNER 2 SEPARATED ACCOUNTING (Key Requirement)
  const partnerAccounting = useMemo(() => {
    // Partner 1 metrics
    let p1Sales = 0;
    let p1Cost = 0;
    let p1CashFromSales = 0;

    // Partner 2 metrics
    let p2Sales = 0;
    let p2Cost = 0;
    let p2CashFromSales = 0;

    monthlySales.forEach((s) => {
      p1Sales += s.partner1Subtotal;
      p2Sales += s.partner2Subtotal;
      p1CashFromSales += s.collectedPartner1 || 0;
      p2CashFromSales += s.collectedPartner2 || 0;

      // Cost of goods sold for each partner
      s.items.forEach((it) => {
        const itemCost = it.unitCost * it.quantity;
        if (it.partnerId === 'partner1') {
          p1Cost += itemCost;
        } else {
          p2Cost += itemCost;
        }
      });
    });

    const p1Profit = p1Sales - p1Cost;
    const p2Profit = p2Sales - p2Cost;

    const p1Margin = p1Sales > 0 ? Math.round((p1Profit / p1Sales) * 100) : 0;
    const p2Margin = p2Sales > 0 ? Math.round((p2Profit / p2Sales) * 100) : 0;

    // Account payments allocated to each partner in this month
    let p1PaymentsFromLedger = 0;
    let p2PaymentsFromLedger = 0;

    monthlyPayments.forEach((p) => {
      p1PaymentsFromLedger += p.partner1Allocated || 0;
      p2PaymentsFromLedger += p.partner2Allocated || 0;
    });

    const p1TotalCollectedCash = p1CashFromSales + p1PaymentsFromLedger;
    const p2TotalCollectedCash = p2CashFromSales + p2PaymentsFromLedger;

    // Inventory value in store per partner
    let p1InventoryCost = 0;
    let p1InventorySale = 0;
    let p2InventoryCost = 0;
    let p2InventorySale = 0;

    products.forEach((p) => {
      const c = p.costPrice * p.stock;
      const s = p.salePrice * p.stock;
      if (p.partnerId === 'partner1') {
        p1InventoryCost += c;
        p1InventorySale += s;
      } else {
        p2InventoryCost += c;
        p2InventorySale += s;
      }
    });

    // Total outstanding debt from all customers per partner
    let p1TotalOwedByClients = 0;
    let p2TotalOwedByClients = 0;

    customers.forEach((cust) => {
      // Calculate from customer ledger
      const entries = customerLedger.filter((e) => e.customerId === cust.id);
      let charged1 = 0;
      let charged2 = 0;
      let paid1 = 0;
      let paid2 = 0;

      entries.forEach((e) => {
        if (e.type === 'cargo') {
          charged1 += e.partner1Allocated || 0;
          charged2 += e.partner2Allocated || 0;
        } else if (e.type === 'pago') {
          paid1 += e.partner1Allocated || 0;
          paid2 += e.partner2Allocated || 0;
        }
      });

      p1TotalOwedByClients += Math.max(0, charged1 - paid1);
      p2TotalOwedByClients += Math.max(0, charged2 - paid2);
    });

    let p1WriteOffCost = 0;
    let p2WriteOffCost = 0;
    stockWriteOffs.forEach((w) => {
      if (!w.date.startsWith(selectedMonth)) return;
      if (w.partnerId === 'partner1') p1WriteOffCost += w.totalCost;
      else p2WriteOffCost += w.totalCost;
    });

    return {
      partner1: {
        name: config.partner1.name,
        sales: p1Sales,
        cost: p1Cost,
        profit: p1Profit,
        margin: p1Margin,
        cashFromSales: p1CashFromSales,
        cashFromLedger: p1PaymentsFromLedger,
        totalCollectedCash: p1TotalCollectedCash,
        inventoryCost: p1InventoryCost,
        inventorySale: p1InventorySale,
        owedByClients: p1TotalOwedByClients,
        writeOffCost: p1WriteOffCost,
      },
      partner2: {
        name: config.partner2.name,
        sales: p2Sales,
        cost: p2Cost,
        profit: p2Profit,
        margin: p2Margin,
        cashFromSales: p2CashFromSales,
        cashFromLedger: p2PaymentsFromLedger,
        totalCollectedCash: p2TotalCollectedCash,
        inventoryCost: p2InventoryCost,
        inventorySale: p2InventorySale,
        owedByClients: p2TotalOwedByClients,
        writeOffCost: p2WriteOffCost,
      },
    };
  }, [monthlySales, monthlyPayments, products, customers, customerLedger, stockWriteOffs, selectedMonth, config]);

  // Export to CSV
  const handleExportCSV = () => {
    const headers = [
      'Ticket',
      'Fecha',
      'Cliente',
      'Total Venta',
      `Ventas ${config.partner1.name}`,
      `Ventas ${config.partner2.name}`,
      `Cobrado ${config.partner1.name}`,
      `Cobrado ${config.partner2.name}`,
      'Medio de Pago',
      'Saldo a Cta Cte',
    ];

    const rows = monthlySales.map((s) => [
      s.receiptNumber,
      formatDate(s.date),
      `"${s.customerName}"`,
      s.totalAmount,
      s.partner1Subtotal,
      s.partner2Subtotal,
      s.collectedPartner1,
      s.collectedPartner2,
      s.paymentMethod,
      s.amountToAccount,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `balance_ventas_${selectedMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintReport = () => {
    generateMonthlyReportPDF({
      config,
      selectedMonth,
      overall,
      partnerAccounting,
      monthlySales,
    });
  };

  return (
    <div className="space-y-6">
      {/* Month Selector & Report Actions Header */}
      <div className="bg-white p-4 rounded-xl border border-neutral-200/90 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-neutral-100 rounded-lg text-neutral-700">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-neutral-900">
              Reporte Mensual y Contabilidad Separada
            </h3>
            <p className="text-xs text-neutral-500">
              Período seleccionado: <span className="font-semibold text-neutral-900">{getMonthName(selectedMonth)}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-stretch sm:self-auto">
          {/* Month Dropdown */}
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
          >
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {getMonthName(m)}
              </option>
            ))}
          </select>

          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors whitespace-nowrap"
            title="Descargar tabla en CSV"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">CSV</span>
          </button>

          <button
            onClick={handlePrintReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors shadow-xs whitespace-nowrap"
            title="Descargar resumen mensual en PDF"
          >
            <FileDown className="w-3.5 h-3.5 text-emerald-400" />
            <span>Imprimir Resumen PDF</span>
          </button>
        </div>
      </div>

      {/* General Business Overview (Top 4 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs">
          <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
            <span>Ventas Facturadas ({getMonthName(selectedMonth)})</span>
            <DollarSign className="w-4 h-4 text-neutral-400" />
          </div>
          <div className="text-2xl font-bold text-neutral-900 tabular-nums">
            {formatCurrency(overall.totalSales, config.currency)}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">
            {overall.salesCount} tickets emitidos en el mes
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs">
          <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
            <span>Costo Mercadería Vendida (CMV)</span>
            <Package className="w-4 h-4 text-neutral-400" />
          </div>
          <div className="text-2xl font-bold text-neutral-800 tabular-nums">
            {formatCurrency(overall.totalCost, config.currency)}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">
            Costo de adquisición de las prendas vendidas
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs">
          <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
            <span>Ganancia Bruta del Local</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 tabular-nums">
            {formatCurrency(overall.totalGrossProfit, config.currency)}
          </div>
          <div className="text-[11px] text-emerald-800 mt-1 font-medium">
            Margen comercial: {overall.marginPct}%
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-neutral-200/80 shadow-xs">
          <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
            <span>Dinero Total Cobrado en Mano</span>
            <Wallet className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-indigo-950 tabular-nums">
            {formatCurrency(overall.totalCashCollected, config.currency)}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">
            Mostrador + Cobros de Cuentas Corrientes
          </div>
        </div>
      </div>

      {/* SEPARATED PARTNER ACCOUNTING (CORE USER REQUIREMENT) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-neutral-700" />
            Contabilidad y Liquidación Individual por Socio ({getMonthName(selectedMonth)})
          </h4>
          <span className="text-xs text-neutral-500 font-mono">Contabilidad 100% discriminada</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* PARTNER 1 COLUMN */}
          <div className="bg-white rounded-xl border-2 border-indigo-100 shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-indigo-50">
              <div className="flex items-center gap-2.5">
                <span className="w-3.5 h-3.5 rounded-full bg-indigo-600 ring-4 ring-indigo-50" />
                <div>
                  <h4 className="text-base font-bold text-indigo-950">
                    {partnerAccounting.partner1.name}
                  </h4>
                  <span className="text-[11px] text-indigo-700/80">Socio Titular / Cuenta A</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-neutral-500">Ganancia Neta</div>
                <div className="text-lg font-bold text-indigo-950 tabular-nums font-mono">
                  {formatCurrency(partnerAccounting.partner1.profit, config.currency)}
                </div>
              </div>
            </div>

            {/* Metric Rows */}
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1.5 border-b border-neutral-100">
                <span className="text-neutral-600">Ventas de sus prendas (Facturación):</span>
                <span className="font-semibold font-mono tabular-nums text-neutral-900">
                  {formatCurrency(partnerAccounting.partner1.sales, config.currency)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-neutral-100">
                <span className="text-neutral-600">Costo de sus prendas vendidas:</span>
                <span className="font-mono tabular-nums text-neutral-500">
                  - {formatCurrency(partnerAccounting.partner1.cost, config.currency)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-neutral-100 bg-indigo-50/50 px-2 rounded">
                <span className="text-indigo-950 font-semibold">Ganancia Neta del Mes:</span>
                <span className="font-mono font-bold tabular-nums text-indigo-950">
                  {formatCurrency(partnerAccounting.partner1.profit, config.currency)} ({partnerAccounting.partner1.margin}%)
                </span>
              </div>
              {partnerAccounting.partner1.writeOffCost > 0 && (
                <div className="flex justify-between py-1.5 border-b border-neutral-100 text-amber-800">
                  <span>Bajas del mes (fallas / uso propio al costo):</span>
                  <span className="font-mono tabular-nums font-medium">
                    - {formatCurrency(partnerAccounting.partner1.writeOffCost, config.currency)}
                  </span>
                </div>
              )}

              {/* Cash Collections */}
              <div className="pt-2">
                <span className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider block mb-1">
                  Flujo de Fondos Cobrado Efectivamente
                </span>
                <div className="p-2.5 bg-neutral-50 rounded-lg space-y-1 text-[11px]">
                  <div className="flex justify-between text-neutral-600">
                    <span>Cobrado directo en ventas de mostrador:</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(partnerAccounting.partner1.cashFromSales, config.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-neutral-600">
                    <span>Cobrado por pagos a cuenta corriente:</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(partnerAccounting.partner1.cashFromLedger, config.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-neutral-200 font-bold text-neutral-900">
                    <span>Total dinero ingresado a su cuenta/caja:</span>
                    <span className="font-mono tabular-nums text-emerald-800">
                      {formatCurrency(partnerAccounting.partner1.totalCollectedCash, config.currency)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Outstanding Debt & Stock Capital */}
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <div className="p-2 bg-amber-50/70 border border-amber-200/70 rounded-lg">
                  <span className="text-amber-900 font-medium block">Deuda que le deben los clientes:</span>
                  <span className="text-xs font-bold font-mono text-amber-950 tabular-nums">
                    {formatCurrency(partnerAccounting.partner1.owedByClients, config.currency)}
                  </span>
                </div>
                <div className="p-2 bg-neutral-50 border border-neutral-200 rounded-lg">
                  <span className="text-neutral-600 font-medium block">Stock actual en local:</span>
                  <span className="text-xs font-bold font-mono text-neutral-800 tabular-nums">
                    {formatCurrency(partnerAccounting.partner1.inventorySale, config.currency)}
                  </span>
                  <span className="text-[10px] text-neutral-400 block">
                    (Costo: {formatCurrency(partnerAccounting.partner1.inventoryCost, config.currency)})
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* PARTNER 2 COLUMN */}
          <div className="bg-white rounded-xl border-2 border-emerald-100 shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-emerald-50">
              <div className="flex items-center gap-2.5">
                <span className="w-3.5 h-3.5 rounded-full bg-emerald-600 ring-4 ring-emerald-50" />
                <div>
                  <h4 className="text-base font-bold text-emerald-950">
                    {partnerAccounting.partner2.name}
                  </h4>
                  <span className="text-[11px] text-emerald-700/80">Socio / Cuenta B</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-neutral-500">Ganancia Neta</div>
                <div className="text-lg font-bold text-emerald-950 tabular-nums font-mono">
                  {formatCurrency(partnerAccounting.partner2.profit, config.currency)}
                </div>
              </div>
            </div>

            {/* Metric Rows */}
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1.5 border-b border-neutral-100">
                <span className="text-neutral-600">Ventas de sus prendas (Facturación):</span>
                <span className="font-semibold font-mono tabular-nums text-neutral-900">
                  {formatCurrency(partnerAccounting.partner2.sales, config.currency)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-neutral-100">
                <span className="text-neutral-600">Costo de sus prendas vendidas:</span>
                <span className="font-mono tabular-nums text-neutral-500">
                  - {formatCurrency(partnerAccounting.partner2.cost, config.currency)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-neutral-100 bg-emerald-50/50 px-2 rounded">
                <span className="text-emerald-950 font-semibold">Ganancia Neta del Mes:</span>
                <span className="font-mono font-bold tabular-nums text-emerald-950">
                  {formatCurrency(partnerAccounting.partner2.profit, config.currency)} ({partnerAccounting.partner2.margin}%)
                </span>
              </div>
              {partnerAccounting.partner2.writeOffCost > 0 && (
                <div className="flex justify-between py-1.5 border-b border-neutral-100 text-amber-800">
                  <span>Bajas del mes (fallas / uso propio al costo):</span>
                  <span className="font-mono tabular-nums font-medium">
                    - {formatCurrency(partnerAccounting.partner2.writeOffCost, config.currency)}
                  </span>
                </div>
              )}

              {/* Cash Collections */}
              <div className="pt-2">
                <span className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider block mb-1">
                  Flujo de Fondos Cobrado Efectivamente
                </span>
                <div className="p-2.5 bg-neutral-50 rounded-lg space-y-1 text-[11px]">
                  <div className="flex justify-between text-neutral-600">
                    <span>Cobrado directo en ventas de mostrador:</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(partnerAccounting.partner2.cashFromSales, config.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-neutral-600">
                    <span>Cobrado por pagos a cuenta corriente:</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(partnerAccounting.partner2.cashFromLedger, config.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-neutral-200 font-bold text-neutral-900">
                    <span>Total dinero ingresado a su cuenta/caja:</span>
                    <span className="font-mono tabular-nums text-emerald-800">
                      {formatCurrency(partnerAccounting.partner2.totalCollectedCash, config.currency)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Outstanding Debt & Stock Capital */}
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <div className="p-2 bg-amber-50/70 border border-amber-200/70 rounded-lg">
                  <span className="text-amber-900 font-medium block">Deuda que le deben los clientes:</span>
                  <span className="text-xs font-bold font-mono text-amber-950 tabular-nums">
                    {formatCurrency(partnerAccounting.partner2.owedByClients, config.currency)}
                  </span>
                </div>
                <div className="p-2 bg-neutral-50 border border-neutral-200 rounded-lg">
                  <span className="text-neutral-600 font-medium block">Stock actual en local:</span>
                  <span className="text-xs font-bold font-mono text-neutral-800 tabular-nums">
                    {formatCurrency(partnerAccounting.partner2.inventorySale, config.currency)}
                  </span>
                  <span className="text-[10px] text-neutral-400 block">
                    (Costo: {formatCurrency(partnerAccounting.partner2.inventoryCost, config.currency)})
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Sales Charts (Top Products, Top Customers, MoM & YoY Comparisons) */}
      <ReportsAnalyticsCharts
        config={config}
        sales={sales}
        selectedMonth={selectedMonth}
        availableMonths={availableMonths}
      />

      {/* Monthly Sales Breakdown Table */}
      <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-neutral-100 flex items-center justify-between">
          <div>
            <h4 className="text-xs font-bold text-neutral-900">
              Detalle de Tickets y Ventas de {getMonthName(selectedMonth)}
            </h4>
            <p className="text-[11px] text-neutral-500">
              Asignación por socio y distribución de cobros
            </p>
          </div>
          <span className="text-xs font-mono text-neutral-500">
            {monthlySales.length} ventas
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 text-neutral-500 border-b border-neutral-200/70 uppercase text-[10px] tracking-wider font-semibold">
              <tr>
                <th className="py-2.5 px-4">Ticket</th>
                <th className="py-2.5 px-3">Fecha</th>
                <th className="py-2.5 px-3">Cliente</th>
                <th className="py-2.5 px-3 text-right">Total Venta</th>
                <th className="py-2.5 px-3 text-right font-medium text-indigo-900">
                  Prendas {config.partner1.name}
                </th>
                <th className="py-2.5 px-3 text-right font-medium text-emerald-900">
                  Prendas {config.partner2.name}
                </th>
                <th className="py-2.5 px-3 text-right">Cobrado al Contado</th>
                <th className="py-2.5 px-4 text-right">A Cta. Cte.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {monthlySales.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-neutral-400">
                    No se registraron ventas en {getMonthName(selectedMonth)}.
                  </td>
                </tr>
              ) : (
                monthlySales.map((s) => (
                  <tr key={s.id} className="hover:bg-neutral-50/60">
                    <td className="py-3 px-4 font-mono font-medium text-neutral-900">
                      {s.receiptNumber}
                    </td>
                    <td className="py-3 px-3 text-neutral-500 text-[11px] font-mono whitespace-nowrap">
                      {formatDateShort(s.date)}
                    </td>
                    <td className="py-3 px-3 font-medium text-neutral-800">{s.customerName}</td>
                    <td className="py-3 px-3 text-right font-bold font-mono tabular-nums text-neutral-900">
                      {formatCurrency(s.totalAmount, config.currency)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-indigo-950 font-medium">
                      {formatCurrency(s.partner1Subtotal, config.currency)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-950 font-medium">
                      {formatCurrency(s.partner2Subtotal, config.currency)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-neutral-700">
                      {formatCurrency(s.amountPaid, config.currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {s.amountToAccount > 0 ? (
                        <span className="text-amber-800 font-bold bg-amber-50 px-1.5 py-0.5 rounded">
                          {formatCurrency(s.amountToAccount, config.currency)}
                        </span>
                      ) : (
                        <span className="text-neutral-400">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
