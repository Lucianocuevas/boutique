import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AppConfig,
  CashShift,
  Customer,
  CustomerLedgerEntry,
  Sale,
  Supplier,
  SupplierMovement,
} from '../types';
import {
  formatCurrency,
  formatDate,
  formatDateShort,
  formatSalePaymentSummary,
  getMonthName,
} from './formatters';

const drawLogoSafe = (
  doc: jsPDF,
  logoDataUrl: string | undefined,
  x: number,
  y: number,
  maxW: number,
  maxH: number,
  centerHorizontally = false
): { width: number; height: number } | null => {
  if (!logoDataUrl) return null;
  try {
    const props = doc.getImageProperties(logoDataUrl);
    if (!props.width || !props.height) return null;
    const scale = Math.min(maxW / props.width, maxH / props.height);
    const drawW = props.width * scale;
    const drawH = props.height * scale;
    const drawX = centerHorizontally ? x + (maxW - drawW) / 2 : x;
    const drawY = y + (maxH - drawH) / 2;
    doc.addImage(logoDataUrl, props.fileType || 'PNG', drawX, drawY, drawW, drawH);
    return { width: drawW, height: drawH };
  } catch {
    return null;
  }
};

const applyStoreHeader = (doc: jsPDF, config: AppConfig, title: string, refCode: string) => {
  const pageWidth = doc.internal.pageSize.getWidth();
  const logoDim = drawLogoSafe(doc, config.storeLogo, 14, 11, 20, 17, false);
  const textX = logoDim ? 14 + logoDim.width + 4 : 14;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(23, 23, 23);
  doc.text(config.storeName, textX, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 100, 100);
  doc.text(`${config.storeAddress} · Tel: ${config.storePhone}`, textX, 24);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(23, 23, 23);
  doc.text(title.toUpperCase(), pageWidth - 14, 18, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(110, 110, 110);
  doc.text(`Emisión: ${formatDate(new Date().toISOString())}`, pageWidth - 14, 23, { align: 'right' });
  doc.text(refCode, pageWidth - 14, 27.5, { align: 'right' });

  doc.setDrawColor(23, 23, 23);
  doc.setLineWidth(0.5);
  doc.line(14, 31, pageWidth - 14, 31);
};

export const generateCustomerStatementPDF = (params: {
  config: AppConfig;
  customer: Customer;
  ledgerEntries: CustomerLedgerEntry[];
  partner1Debt: number;
  partner2Debt: number;
}) => {
  const { config, customer, ledgerEntries, partner1Debt, partner2Debt } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  applyStoreHeader(
    doc,
    config,
    'Resumen de Cuenta Corriente',
    `REF: CTA-${customer.id.toUpperCase().slice(-6)}`
  );

  // Customer Details Box
  doc.setFillColor(248, 248, 248);
  doc.setDrawColor(225, 225, 225);
  doc.roundedRect(14, 36, pageWidth - 28, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(23, 23, 23);
  doc.text(customer.name, 18, 43);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(80, 80, 80);
  doc.text(`DNI / CUIT: ${customer.dni}  ·  Tel: ${customer.phone}`, 18, 49);
  if (customer.address) {
    doc.text(`Dirección: ${customer.address}`, 18, 54);
  }

  doc.text(
    `Límite de Crédito: ${formatCurrency(customer.creditLimit, config.currency)}`,
    pageWidth - 18,
    43,
    { align: 'right' }
  );

  // Dark Balance Summary Banner
  doc.setFillColor(23, 23, 23);
  doc.roundedRect(14, 62, pageWidth - 28, 20, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(180, 180, 180);
  doc.text('SALDO DEUDOR ACTUAL UNIFICADO', 18, 69);

  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text(formatCurrency(customer.currentAccountBalance, config.currency), 18, 77);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(220, 220, 220);
  doc.text(
    `Prendas ${config.partner1.name}: ${formatCurrency(partner1Debt, config.currency)}`,
    pageWidth - 18,
    70,
    { align: 'right' }
  );
  doc.text(
    `Prendas ${config.partner2.name}: ${formatCurrency(partner2Debt, config.currency)}`,
    pageWidth - 18,
    76,
    { align: 'right' }
  );

  // Chronological Ledger Calculation
  const sortedAsc = [...ledgerEntries].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  let runBal = 0;
  const rows = sortedAsc.map((entry) => {
    if (entry.type === 'cargo') {
      runBal += entry.amount;
    } else if (entry.type === 'pago') {
      runBal = Math.max(0, runBal - entry.amount);
    }
    return [
      formatDateShort(entry.date),
      entry.concept,
      entry.type === 'cargo' ? formatCurrency(entry.amount, config.currency) : '-',
      entry.type === 'pago' ? formatCurrency(entry.amount, config.currency) : '-',
      formatCurrency(runBal, config.currency),
    ];
  });

  autoTable(doc, {
    startY: 88,
    head: [['Fecha', 'Concepto / Comprobante', 'Cargo (+)', 'Pago (-)', 'Saldo']],
    body: rows.length > 0 ? rows : [['-', 'Sin movimientos registrados', '-', '-', '$ 0']],
    theme: 'grid',
    headStyles: {
      fillColor: [243, 244, 246],
      textColor: [40, 40, 40],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [30, 30, 30],
    },
    columnStyles: {
      0: { cellWidth: 30 },
      1: { cellWidth: 'auto' },
      2: { halign: 'right', cellWidth: 26 },
      3: { halign: 'right', cellWidth: 26 },
      4: { halign: 'right', cellWidth: 28, fontStyle: 'bold' },
    },
  });

  // Signature Footer
  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 140;
  const sigY = Math.min(finalY + 24, 265);

  doc.setDrawColor(140, 140, 140);
  doc.line(18, sigY, 75, sigY);
  doc.line(pageWidth - 75, sigY, pageWidth - 18, sigY);

  doc.setFontSize(8);
  doc.setTextColor(100, 100, 100);
  doc.text('Firma / Aclaración Comercio', 18, sigY + 5);
  doc.text('Conforme Cliente', pageWidth - 18, sigY + 5, { align: 'right' });

  const safeName = customer.name.replace(/[^a-zA-Z0-9]/g, '_');
  const dateStr = new Date().toISOString().slice(0, 10);
  doc.save(`Resumen_Cuenta_${safeName}_${dateStr}.pdf`);
};

export const generateMonthlyReportPDF = (params: {
  config: AppConfig;
  selectedMonth: string;
  overall: {
    totalSales: number;
    totalCost: number;
    totalGrossProfit: number;
    marginPct: number;
    totalCashCollected: number;
    salesCount: number;
  };
  partnerAccounting: {
    partner1: {
      name: string;
      sales: number;
      cost: number;
      profit: number;
      margin: number;
      cashFromSales: number;
      cashFromLedger: number;
      totalCollectedCash: number;
      owedByClients: number;
    };
    partner2: {
      name: string;
      sales: number;
      cost: number;
      profit: number;
      margin: number;
      cashFromSales: number;
      cashFromLedger: number;
      totalCollectedCash: number;
      owedByClients: number;
    };
  };
  monthlySales: Sale[];
}) => {
  const { config, selectedMonth, overall, partnerAccounting, monthlySales } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const monthLabel = getMonthName(selectedMonth);

  applyStoreHeader(doc, config, `Resumen Mensual · ${monthLabel}`, `PERÍODO: ${selectedMonth}`);

  // General Overview Table
  autoTable(doc, {
    startY: 36,
    head: [['Indicador General del Local', 'Valor', 'Detalle']],
    body: [
      [
        'Ventas Facturadas',
        formatCurrency(overall.totalSales, config.currency),
        `${overall.salesCount} tickets emitidos`,
      ],
      ['Costo de Mercadería Vendida', formatCurrency(overall.totalCost, config.currency), 'CMV del período'],
      [
        'Ganancia Bruta del Local',
        formatCurrency(overall.totalGrossProfit, config.currency),
        `Margen promedio: ${overall.marginPct}%`,
      ],
      [
        'Dinero Total Cobrado en Mano',
        formatCurrency(overall.totalCashCollected, config.currency),
        'Mostrador + Cobros de Ctas. Ctes.',
      ],
    ],
    theme: 'striped',
    headStyles: { fillColor: [23, 23, 23], textColor: [255, 255, 255], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  const y1 = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 80;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(23, 23, 23);
  doc.text('Contabilidad Separada por Socio', 14, y1 + 8);

  const p1 = partnerAccounting.partner1;
  const p2 = partnerAccounting.partner2;

  autoTable(doc, {
    startY: y1 + 11,
    head: [['Concepto', p1.name, p2.name]],
    body: [
      ['Facturación de Prendas', formatCurrency(p1.sales, config.currency), formatCurrency(p2.sales, config.currency)],
      ['Costo de Prendas Vendidas', formatCurrency(p1.cost, config.currency), formatCurrency(p2.cost, config.currency)],
      [
        'Ganancia Neta del Mes',
        `${formatCurrency(p1.profit, config.currency)} (${p1.margin}%)`,
        `${formatCurrency(p2.profit, config.currency)} (${p2.margin}%)`,
      ],
      [
        'Cobrado en Mostrador',
        formatCurrency(p1.cashFromSales, config.currency),
        formatCurrency(p2.cashFromSales, config.currency),
      ],
      [
        'Cobrado por Cuentas Corrientes',
        formatCurrency(p1.cashFromLedger, config.currency),
        formatCurrency(p2.cashFromLedger, config.currency),
      ],
      [
        'Total Dinero Ingresado',
        formatCurrency(p1.totalCollectedCash, config.currency),
        formatCurrency(p2.totalCollectedCash, config.currency),
      ],
      [
        'Saldo Pendiente en Clientes',
        formatCurrency(p1.owedByClients, config.currency),
        formatCurrency(p2.owedByClients, config.currency),
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [55, 65, 81], textColor: [255, 255, 255], fontSize: 8.5 },
    styles: { fontSize: 8, cellPadding: 2.3 },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
    },
  });

  const y2 = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 160;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Detalle de Ventas (${monthlySales.length})`, 14, y2 + 9);

  autoTable(doc, {
    startY: y2 + 12,
    head: [['Ticket', 'Fecha', 'Cliente', 'Total', p1.name, p2.name, 'Abonado']],
    body:
      monthlySales.length > 0
        ? monthlySales.map((s) => [
            s.receiptNumber,
            formatDateShort(s.date),
            s.customerName,
            formatCurrency(s.totalAmount, config.currency),
            formatCurrency(s.partner1Subtotal, config.currency),
            formatCurrency(s.partner2Subtotal, config.currency),
            formatCurrency(s.amountPaid, config.currency),
          ])
        : [['-', '-', 'Sin ventas en este período', '-', '-', '-', '-']],
    theme: 'grid',
    headStyles: { fillColor: [243, 244, 246], textColor: [40, 40, 40], fontSize: 8 },
    styles: { fontSize: 7.5, cellPadding: 2 },
    columnStyles: {
      3: { halign: 'right', fontStyle: 'bold' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
    },
  });

  doc.save(`Resumen_Mensual_${selectedMonth}.pdf`);
};

export const generateCashAuditPDF = (params: {
  config: AppConfig;
  shift: CashShift;
  summary: {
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
  countedCashOverride?: number;
}) => {
  const { config, shift, summary, countedCashOverride } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const counted =
    shift.countedCash !== undefined
      ? shift.countedCash
      : countedCashOverride !== undefined
      ? countedCashOverride
      : summary.expectedCash;
  const diff = counted - summary.expectedCash;

  applyStoreHeader(
    doc,
    config,
    'Resumen de Arqueo de Caja',
    `TURNO: ${shift.id.slice(-8).toUpperCase()}`
  );

  autoTable(doc, {
    startY: 36,
    head: [['Información del Turno', 'Detalle']],
    body: [
      ['Estado de Caja', shift.status === 'abierta' ? 'ABIERTA (Arqueo parcial)' : 'CERRADA'],
      ['Responsable de Apertura', shift.openedBy],
      ['Fecha / Hora Apertura', formatDate(shift.openedAt)],
      ['Fecha / Hora Cierre', shift.closedAt ? formatDate(shift.closedAt) : 'En curso'],
      ['Ventas registradas en turno', `${summary.shiftSalesCount} operaciones`],
    ],
    theme: 'grid',
    headStyles: { fillColor: [243, 244, 246], textColor: [30, 30, 30], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 2.3 },
  });

  const y1 = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 80;

  autoTable(doc, {
    startY: y1 + 6,
    head: [['Concepto de Caja Física (Efectivo)', 'Importe']],
    body: [
      ['(+) Fondo Inicial de Caja', formatCurrency(shift.openingCash, config.currency)],
      ['(+) Ventas cobradas en Efectivo', formatCurrency(summary.cashSalesTotal, config.currency)],
      [
        '(+) Cobros Ctas. Ctes. en Efectivo',
        formatCurrency(summary.accountCashPaymentsTotal, config.currency),
      ],
      ['(+) Ingresos Manuales de Caja', formatCurrency(summary.manualInflows, config.currency)],
      ['(-) Retiros y Gastos en Efectivo', `- ${formatCurrency(summary.manualOutflows, config.currency)}`],
      ['(=) EFECTIVO ESPERADO EN CAJA', formatCurrency(summary.expectedCash, config.currency)],
      ['EFECTIVO CONTADO FÍSICO', formatCurrency(counted, config.currency)],
      [
        'DIFERENCIA DE ARQUEO',
        `${diff > 0 ? '+' : ''}${formatCurrency(diff, config.currency)} (${
          diff === 0 ? 'EXACTO' : diff > 0 ? 'SOBRANTE' : 'FALTANTE'
        })`,
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [23, 23, 23], textColor: [255, 255, 255], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  const y2 = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 150;

  autoTable(doc, {
    startY: y2 + 6,
    head: [['Otros Medios de Pago y División por Socio', 'Importe']],
    body: [
      ['Transferencias Bancarias del Turno', formatCurrency(summary.transferTotal, config.currency)],
      ['Tarjetas Débito / Crédito del Turno', formatCurrency(summary.cardTotal, config.currency)],
      [
        `Efectivo Neto Asignado a ${config.partner1.name}`,
        formatCurrency(summary.partner1CashNet, config.currency),
      ],
      [
        `Efectivo Neto Asignado a ${config.partner2.name}`,
        formatCurrency(summary.partner2CashNet, config.currency),
      ],
    ],
    theme: 'striped',
    headStyles: { fillColor: [55, 65, 81], textColor: [255, 255, 255], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 2.3 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  if (shift.movements.length > 0) {
    const y3 = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 200;
    autoTable(doc, {
      startY: y3 + 6,
      head: [['Fecha', 'Tipo', 'Concepto', 'Socio', 'Monto']],
      body: shift.movements.map((m) => [
        formatDateShort(m.date),
        m.type === 'ingreso' ? 'Ingreso' : 'Egreso',
        m.concept,
        m.partnerId === 'partner1'
          ? config.partner1.name
          : m.partnerId === 'partner2'
          ? config.partner2.name
          : 'Compartido',
        formatCurrency(m.amount, config.currency),
      ]),
      theme: 'grid',
      headStyles: { fillColor: [243, 244, 246], textColor: [30, 30, 30], fontSize: 8 },
      styles: { fontSize: 7.5, cellPadding: 2 },
      columnStyles: { 4: { halign: 'right', fontStyle: 'bold' } },
    });
  }

  const dateStr = new Date(shift.openedAt).toISOString().slice(0, 10);
  doc.save(`Arqueo_Caja_${dateStr}.pdf`);
};

export const generateSupplierStatementPDF = (params: {
  config: AppConfig;
  supplier: Supplier;
  movements: SupplierMovement[];
}) => {
  const { config, supplier, movements } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  applyStoreHeader(
    doc,
    config,
    'Resumen de Cuenta Proveedor',
    `PROV: ${supplier.id.toUpperCase().slice(-6)}`
  );

  doc.setFillColor(248, 248, 248);
  doc.setDrawColor(225, 225, 225);
  doc.roundedRect(14, 36, pageWidth - 28, 20, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(23, 23, 23);
  doc.text(supplier.name, 18, 43);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(80, 80, 80);
  doc.text(
    `CUIT: ${supplier.cuit || '-'}  ·  Tel: ${supplier.phone}  ·  Rubro: ${supplier.category}`,
    18,
    49
  );

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(23, 23, 23);
  doc.text(
    `Saldo Adeudado: ${formatCurrency(supplier.balanceOwed, config.currency)}`,
    pageWidth - 18,
    43,
    { align: 'right' }
  );

  const sortedAsc = [...movements].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  let runBal = 0;
  const rows = sortedAsc.map((m) => {
    if (m.type === 'compra') runBal += m.amount;
    else runBal = Math.max(0, runBal - m.amount);

    const partnerLabel =
      m.partnerId === 'partner1' ? config.partner1.name : config.partner2.name;

    return [
      formatDateShort(m.date),
      m.invoiceNumber ? `${m.concept} (${m.invoiceNumber})` : m.concept,
      partnerLabel,
      m.type === 'compra' ? formatCurrency(m.amount, config.currency) : '-',
      m.type === 'pago' ? formatCurrency(m.amount, config.currency) : '-',
      formatCurrency(runBal, config.currency),
    ];
  });

  autoTable(doc, {
    startY: 62,
    head: [['Fecha', 'Detalle / Factura', 'Socio', 'Compra (+)', 'Pago (-)', 'Saldo']],
    body: rows.length > 0 ? rows : [['-', 'Sin movimientos', '-', '-', '-', '$ 0']],
    theme: 'grid',
    headStyles: { fillColor: [23, 23, 23], textColor: [255, 255, 255], fontSize: 8 },
    styles: { fontSize: 7.5, cellPadding: 2.2 },
    columnStyles: {
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right', fontStyle: 'bold' },
    },
  });

  const safeName = supplier.name.replace(/[^a-zA-Z0-9]/g, '_');
  doc.save(`Resumen_Proveedor_${safeName}_${new Date().toISOString().slice(0, 10)}.pdf`);
};

export const generateSaleTicketPDF = (params: {
  config: AppConfig;
  sale: Sale;
  paperWidth?: '80mm' | '58mm' | 'full';
}) => {
  const { config, sale, paperWidth = '80mm' } = params;

  if (paperWidth === 'full') {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();

    applyStoreHeader(doc, config, 'Ticket de Venta', `#${sale.receiptNumber}`);

    // Sale Metadata Box
    doc.setFillColor(248, 248, 248);
    doc.setDrawColor(225, 225, 225);
    doc.roundedRect(14, 36, pageWidth - 28, 22, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(23, 23, 23);
    doc.text(`Cliente: ${sale.customerName}`, 18, 43);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(80, 80, 80);
    doc.text(`Fecha de Operación: ${formatDate(sale.date)}`, 18, 49);
    doc.text(
      `Medio de Pago: ${formatSalePaymentSummary(sale).toUpperCase()}`,
      18,
      54
    );

    const statusLabel =
      sale.amountToAccount > 0
        ? sale.amountPaid === 0
          ? 'A CUENTA CORRIENTE'
          : 'PAGO PARCIAL'
        : 'CANCELADO';
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(23, 23, 23);
    doc.text(`Estado: ${statusLabel}`, pageWidth - 18, 43, { align: 'right' });

    autoTable(doc, {
      startY: 63,
      head: [['Prenda', 'Talle / Color', 'Cant.', 'Precio Unit.', 'Subtotal']],
      body: sale.items.map((item) => [
        item.productName,
        `${item.size} / ${item.color}`,
        String(item.quantity),
        formatCurrency(item.unitPrice, config.currency),
        formatCurrency(item.subtotal, config.currency),
      ]),
      theme: 'grid',
      headStyles: { fillColor: [23, 23, 23], textColor: [255, 255, 255], fontSize: 8.5 },
      styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [30, 30, 30] },
      columnStyles: {
        2: { halign: 'center', cellWidth: 16 },
        3: { halign: 'right', cellWidth: 30 },
        4: { halign: 'right', cellWidth: 32, fontStyle: 'bold' },
      },
    });

    const yAfterTable =
      (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 120;
    const summaryY = yAfterTable + 6;

    doc.setFillColor(23, 23, 23);
    doc.roundedRect(14, summaryY, pageWidth - 28, sale.amountToAccount > 0 ? 24 : 18, 2, 2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(190, 190, 190);
    doc.text('TOTAL COMPROBANTE', 18, summaryY + 6.5);

    doc.setFontSize(14);
    doc.setTextColor(255, 255, 255);
    doc.text(formatCurrency(sale.totalAmount, config.currency), 18, summaryY + 13.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(230, 230, 230);
    doc.text(
      `Monto Abonado: ${formatCurrency(sale.amountPaid, config.currency)}`,
      pageWidth - 18,
      summaryY + 7.5,
      { align: 'right' }
    );

    if (sale.amountToAccount > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(252, 211, 77);
      doc.text(
        `Saldo a Cuenta Corriente: ${formatCurrency(sale.amountToAccount, config.currency)}`,
        pageWidth - 18,
        summaryY + 14.5,
        { align: 'right' }
      );
    }

    const footerY = summaryY + (sale.amountToAccount > 0 ? 31 : 25);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(110, 110, 110);
    doc.text(
      `Detalle interno socios — ${config.partner1.name}: ${formatCurrency(
        sale.partner1Subtotal,
        config.currency
      )}  |  ${config.partner2.name}: ${formatCurrency(sale.partner2Subtotal, config.currency)}`,
      14,
      footerY
    );

    if (sale.notes) {
      doc.text(`Observaciones: ${sale.notes}`, 14, footerY + 5);
    }

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(90, 90, 90);
    doc.text('¡Muchas gracias por su compra!', pageWidth / 2, footerY + 14, { align: 'center' });

    doc.save(`Ticket_${sale.receiptNumber}_A4.pdf`);
    return;
  }

  // Thermal roll format (80mm or 58mm)
  const widthMm = paperWidth === '58mm' ? 58 : 80;
  const margin = paperWidth === '58mm' ? 3.5 : 5;
  const contentW = widthMm - margin * 2;
  const is58 = paperWidth === '58mm';

  const renderThermalContent = (doc: jsPDF, draw: boolean): number => {
    let y = 5;

    // Optional store logo centered
    if (config.storeLogo) {
      if (draw) {
        drawLogoSafe(doc, config.storeLogo, margin, y, contentW, is58 ? 12 : 15, true);
      }
      y += is58 ? 14 : 17;
    }

    // Store Name
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(is58 ? 10 : 12);
    doc.setTextColor(20, 20, 20);
    const nameLines = doc.splitTextToSize(config.storeName, contentW) as string[];
    nameLines.forEach((line) => {
      if (draw) doc.text(line, widthMm / 2, y, { align: 'center' });
      y += is58 ? 4.2 : 4.8;
    });

    // Address & Phone
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(is58 ? 7 : 7.8);
    doc.setTextColor(90, 90, 90);
    if (config.storeAddress) {
      const addrLines = doc.splitTextToSize(config.storeAddress, contentW) as string[];
      addrLines.forEach((line) => {
        if (draw) doc.text(line, widthMm / 2, y, { align: 'center' });
        y += 3.3;
      });
    }
    if (config.storePhone) {
      if (draw) doc.text(`Tel: ${config.storePhone}`, widthMm / 2, y, { align: 'center' });
      y += 3.8;
    }

    // Receipt Number & Date
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(is58 ? 8 : 9);
    doc.setTextColor(20, 20, 20);
    if (draw) doc.text(`COMPROBANTE #${sale.receiptNumber}`, widthMm / 2, y + 1, { align: 'center' });
    y += 4.8;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(is58 ? 6.8 : 7.5);
    doc.setTextColor(100, 100, 100);
    if (draw) doc.text(formatDate(sale.date), widthMm / 2, y, { align: 'center' });
    y += 3.5;

    // Divider
    if (draw) {
      doc.setDrawColor(180, 180, 180);
      doc.setLineWidth(0.2);
      doc.line(margin, y, widthMm - margin, y);
    }
    y += 4;

    // Customer & Payment Info
    doc.setFontSize(is58 ? 7.2 : 8);
    doc.setTextColor(40, 40, 40);
    const custLines = doc.splitTextToSize(`Cliente: ${sale.customerName}`, contentW) as string[];
    custLines.forEach((line) => {
      if (draw) doc.text(line, margin, y);
      y += 3.6;
    });
    const payLines = doc.splitTextToSize(
      `Pago: ${formatSalePaymentSummary(sale).toUpperCase()}`,
      contentW
    ) as string[];
    payLines.forEach((line) => {
      if (draw) doc.text(line, margin, y);
      y += 3.6;
    });

    // Divider
    if (draw) {
      doc.setDrawColor(180, 180, 180);
      doc.line(margin, y, widthMm - margin, y);
    }
    y += 4;

    // Items header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(is58 ? 6.5 : 7);
    doc.setTextColor(110, 110, 110);
    if (draw) {
      doc.text('PRENDA / TALLE', margin, y);
      doc.text('SUBTOTAL', widthMm - margin, y, { align: 'right' });
    }
    y += 3.8;

    // Items loop
    sale.items.forEach((item) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(is58 ? 7.2 : 8);
      doc.setTextColor(20, 20, 20);
      const itemMaxW = contentW * 0.68;
      const itemNameLines = doc.splitTextToSize(item.productName, itemMaxW) as string[];

      itemNameLines.forEach((line, idx) => {
        if (draw) {
          doc.text(line, margin, y);
          if (idx === 0) {
            doc.text(formatCurrency(item.subtotal, config.currency), widthMm - margin, y, {
              align: 'right',
            });
          }
        }
        y += 3.5;
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(is58 ? 6.5 : 7.2);
      doc.setTextColor(100, 100, 100);
      if (draw) {
        doc.text(
          `${item.size}/${item.color} · ${item.quantity} x ${formatCurrency(item.unitPrice, config.currency)}`,
          margin,
          y
        );
      }
      y += 4;
    });

    // Divider
    if (draw) {
      doc.setDrawColor(180, 180, 180);
      doc.line(margin, y, widthMm - margin, y);
    }
    y += 4.5;

    // Totals
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(is58 ? 9.5 : 11);
    doc.setTextColor(15, 15, 15);
    if (draw) {
      doc.text('TOTAL', margin, y);
      doc.text(formatCurrency(sale.totalAmount, config.currency), widthMm - margin, y, {
        align: 'right',
      });
    }
    y += 5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(is58 ? 7.5 : 8.2);
    doc.setTextColor(60, 60, 60);
    if (draw) {
      doc.text('Abonado', margin, y);
      doc.text(formatCurrency(sale.amountPaid, config.currency), widthMm - margin, y, {
        align: 'right',
      });
    }
    y += 4.2;

    if (sale.amountToAccount > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(is58 ? 7.3 : 8);
      doc.setTextColor(146, 64, 14);
      if (draw) {
        doc.setFillColor(254, 243, 199);
        doc.rect(margin, y - 3.2, contentW, 5.2, 'F');
        doc.text('A Cta. Corriente:', margin + 1, y);
        doc.text(formatCurrency(sale.amountToAccount, config.currency), widthMm - margin - 1, y, {
          align: 'right',
        });
      }
      y += 5.5;
    }

    // Divider & partner breakdown
    if (draw) {
      doc.setDrawColor(215, 215, 215);
      doc.line(margin, y, widthMm - margin, y);
    }
    y += 3.8;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(is58 ? 6 : 6.8);
    doc.setTextColor(120, 120, 120);
    if (draw) {
      doc.text(
        `${config.partner1.name}: ${formatCurrency(sale.partner1Subtotal, config.currency)}`,
        margin,
        y
      );
      doc.text(
        `${config.partner2.name}: ${formatCurrency(sale.partner2Subtotal, config.currency)}`,
        widthMm - margin,
        y,
        { align: 'right' }
      );
    }
    y += 5.5;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(is58 ? 7.2 : 8);
    doc.setTextColor(70, 70, 70);
    if (draw) doc.text('¡Gracias por elegirnos!', widthMm / 2, y, { align: 'center' });
    y += 6;

    return y;
  };

  // Pass 1: measure dynamic height
  const measureDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [widthMm, 200] });
  const computedHeight = Math.max(85, Math.ceil(renderThermalContent(measureDoc, false)));

  // Pass 2: render onto exact roll size
  const finalDoc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [widthMm, computedHeight],
  });
  renderThermalContent(finalDoc, true);
  finalDoc.save(`Ticket_${sale.receiptNumber}_${paperWidth}.pdf`);
};

export const generatePaymentReceiptPDF = (params: {
  config: AppConfig;
  customer: Customer;
  paymentEntry: CustomerLedgerEntry;
  paperWidth?: 'a4' | '80mm';
}) => {
  const { config, customer, paymentEntry, paperWidth = 'a4' } = params;
  const receiptNumber = `REC-${paymentEntry.id.replace('ldg-', '').toUpperCase().slice(-6)}`;
  const safeName = customer.name.replace(/[^a-zA-Z0-9]/g, '_');

  if (paperWidth === '80mm') {
    const widthMm = 80;
    const margin = 5;
    const contentW = widthMm - margin * 2;

    const renderThermalReceipt = (doc: jsPDF, draw: boolean): number => {
      let y = 5;

      if (config.storeLogo) {
        if (draw) {
          drawLogoSafe(doc, config.storeLogo, margin, y, contentW, 15, true);
        }
        y += 17;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(20, 20, 20);
      const nameLines = doc.splitTextToSize(config.storeName, contentW) as string[];
      nameLines.forEach((line) => {
        if (draw) doc.text(line, widthMm / 2, y, { align: 'center' });
        y += 4.6;
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(95, 95, 95);
      if (config.storeAddress) {
        if (draw) doc.text(config.storeAddress, widthMm / 2, y, { align: 'center' });
        y += 3.5;
      }
      if (config.storePhone) {
        if (draw) doc.text(`Tel: ${config.storePhone}`, widthMm / 2, y, { align: 'center' });
        y += 4;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(20, 20, 20);
      if (draw) {
        doc.text(`RECIBO DE PAGO / ENTREGA`, widthMm / 2, y, { align: 'center' });
        y += 4;
        doc.text(`#${receiptNumber}`, widthMm / 2, y, { align: 'center' });
      } else {
        y += 4;
      }
      y += 4;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 100, 100);
      if (draw) doc.text(formatDate(paymentEntry.date), widthMm / 2, y, { align: 'center' });
      y += 4;

      if (draw) {
        doc.setDrawColor(180, 180, 180);
        doc.setLineWidth(0.2);
        doc.line(margin, y, widthMm - margin, y);
      }
      y += 4.5;

      // Customer & payment rows
      const addDetailRow = (label: string, val: string) => {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(90, 90, 90);
        if (draw) doc.text(label, margin, y);
        y += 3.5;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(20, 20, 20);
        const lines = doc.splitTextToSize(val, contentW) as string[];
        lines.forEach((line) => {
          if (draw) doc.text(line, margin, y);
          y += 3.8;
        });
        y += 1;
      };

      addDetailRow('Recibimos de:', `${customer.name} (DNI ${customer.dni})`);
      addDetailRow('Medio de Pago:', paymentEntry.paymentMethod || 'Efectivo');
      addDetailRow('Concepto:', paymentEntry.concept);
      if (paymentEntry.notes) {
        addDetailRow('Observaciones:', paymentEntry.notes);
      }

      y += 1;
      if (draw) {
        doc.setFillColor(240, 253, 244);
        doc.setDrawColor(167, 243, 208);
        doc.roundedRect(margin, y, contentW, 18, 1.5, 1.5, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(6, 95, 70);
        doc.text('MONTO RECIBIDO / ENTREGA', widthMm / 2, y + 4.5, { align: 'center' });
        doc.setFontSize(13);
        doc.text(formatCurrency(paymentEntry.amount, config.currency), widthMm / 2, y + 10.5, {
          align: 'center',
        });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(50, 50, 50);
        doc.text(
          `Saldo restante: ${formatCurrency(customer.currentAccountBalance, config.currency)}`,
          widthMm / 2,
          y + 15.5,
          { align: 'center' }
        );
      }
      y += 22;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(120, 120, 120);
      if (draw) {
        doc.text(
          `${config.partner1.name}: ${formatCurrency(paymentEntry.partner1Allocated, config.currency)}`,
          margin,
          y
        );
        doc.text(
          `${config.partner2.name}: ${formatCurrency(paymentEntry.partner2Allocated, config.currency)}`,
          widthMm - margin,
          y,
          { align: 'right' }
        );
      }
      y += 11;

      if (draw) {
        doc.setDrawColor(150, 150, 150);
        doc.line(margin, y, margin + 26, y);
        doc.line(widthMm - margin - 26, y, widthMm - margin, y);
        doc.setFontSize(6.8);
        doc.setTextColor(100, 100, 100);
        doc.text('Firma Cajero', margin + 13, y + 3.5, { align: 'center' });
        doc.text('Firma Cliente', widthMm - margin - 13, y + 3.5, { align: 'center' });
      }
      y += 8;

      return y;
    };

    const measureDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [widthMm, 220] });
    const computedH = Math.max(105, Math.ceil(renderThermalReceipt(measureDoc, false)));
    const finalDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [widthMm, computedH] });
    renderThermalReceipt(finalDoc, true);
    finalDoc.save(`Recibo_${receiptNumber}_${safeName}_80mm.pdf`);
    return;
  }

  // A4 Payment / Installment Receipt
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  applyStoreHeader(doc, config, 'Recibo de Pago / Entrega', `#${receiptNumber}`);

  // Receipt Metadata Card
  doc.setFillColor(248, 248, 248);
  doc.setDrawColor(225, 225, 225);
  doc.roundedRect(14, 36, pageWidth - 28, 34, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(110, 110, 110);
  doc.text('RECIBIMOS DE', 18, 42);

  doc.setFontSize(12);
  doc.setTextColor(23, 23, 23);
  doc.text(customer.name, 18, 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(80, 80, 80);
  doc.text(`DNI / CUIT: ${customer.dni}  ·  Tel: ${customer.phone}`, 18, 54);
  doc.text(`Fecha de Cobro: ${formatDate(paymentEntry.date)}`, 18, 59.5);
  doc.text(`Medio de Pago: ${paymentEntry.paymentMethod || 'Efectivo'}`, 18, 65);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(110, 110, 110);
  doc.text('CONCEPTO', pageWidth - 18, 42, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(23, 23, 23);
  const conceptLines = doc.splitTextToSize(paymentEntry.concept, 85) as string[];
  doc.text(conceptLines, pageWidth - 18, 48, { align: 'right' });

  if (paymentEntry.notes) {
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text(`Obs.: ${paymentEntry.notes}`, pageWidth - 18, 65, { align: 'right' });
  }

  // Highlighted Amount Banner
  doc.setFillColor(23, 23, 23);
  doc.roundedRect(14, 75, pageWidth - 28, 24, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(167, 243, 208);
  doc.text('MONTO RECIBIDO (ENTREGA A CUENTA)', 18, 82);

  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text(formatCurrency(paymentEntry.amount, config.currency), 18, 92);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(200, 200, 200);
  doc.text('SALDO RESTANTE EN CUENTA CORRIENTE', pageWidth - 18, 82, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text(formatCurrency(customer.currentAccountBalance, config.currency), pageWidth - 18, 91, {
    align: 'right',
  });

  // Partner Split Transparency Box
  doc.setFillColor(245, 247, 250);
  doc.setDrawColor(225, 228, 232);
  doc.roundedRect(14, 104, pageWidth - 28, 12, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(75, 85, 99);
  doc.text(
    `Imputación interna — ${config.partner1.name}: ${formatCurrency(
      paymentEntry.partner1Allocated,
      config.currency
    )}`,
    18,
    111.5
  );
  doc.text(
    `${config.partner2.name}: ${formatCurrency(paymentEntry.partner2Allocated, config.currency)}`,
    pageWidth - 18,
    111.5,
    { align: 'right' }
  );

  // Signatures
  const sigY = 142;
  doc.setDrawColor(140, 140, 140);
  doc.line(18, sigY, 78, sigY);
  doc.line(pageWidth - 78, sigY, pageWidth - 18, sigY);

  doc.setFontSize(8.5);
  doc.setTextColor(90, 90, 90);
  doc.text('Firma / Aclaración Cajero', 18, sigY + 5);
  doc.text('Firma Conforme Cliente', pageWidth - 18, sigY + 5, { align: 'right' });

  doc.setFontSize(8);
  doc.setTextColor(140, 140, 140);
  doc.text(
    `Comprobante válido de pago a cuenta corriente · ${config.storeName}`,
    pageWidth / 2,
    158,
    { align: 'center' }
  );

  doc.save(`Recibo_${receiptNumber}_${safeName}.pdf`);
};
