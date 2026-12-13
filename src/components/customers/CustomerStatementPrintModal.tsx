import React, { useState } from 'react';
import { X, Printer, Copy, Check, FileText, FileDown } from 'lucide-react';
import { Customer, CustomerLedgerEntry } from '../../types';
import { useStore } from '../../context/StoreContext';
import { formatCurrency, formatDate, formatDateShort } from '../../utils/formatters';
import { generateCustomerStatementPDF } from '../../utils/pdfGenerator';

interface CustomerStatementPrintModalProps {
  customer: Customer;
  ledgerEntries: CustomerLedgerEntry[];
  onClose: () => void;
}

export const CustomerStatementPrintModal: React.FC<CustomerStatementPrintModalProps> = ({
  customer,
  ledgerEntries,
  onClose,
}) => {
  const { config, getCustomerDebtBreakdown } = useStore();
  const [copied, setCopied] = useState(false);

  const debtInfo = getCustomerDebtBreakdown(customer.id);

  // Compute chronologically
  const sortedAsc = [...ledgerEntries].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  let runBal = 0;
  const historyWithBal = sortedAsc.map((entry) => {
    if (entry.type === 'cargo') {
      runBal += entry.amount;
    } else if (entry.type === 'pago') {
      runBal = Math.max(0, runBal - entry.amount);
    }
    return { ...entry, balance: runBal };
  });

  const handleDownloadPdf = () => {
    generateCustomerStatementPDF({
      config,
      customer,
      ledgerEntries,
      partner1Debt: debtInfo.partner1Debt,
      partner2Debt: debtInfo.partner2Debt,
    });
  };

  const handleWhatsAppCopy = () => {
    const text = [
      `*${config.storeName}*`,
      `*Resumen de Cuenta Corriente*`,
      `Cliente: ${customer.name} (DNI ${customer.dni})`,
      `Fecha de emisión: ${formatDate(new Date().toISOString())}`,
      `--------------------------------`,
      `*Saldo Actual Deudor: ${formatCurrency(customer.currentAccountBalance, config.currency)}*`,
      `Límite de Crédito: ${formatCurrency(customer.creditLimit, config.currency)}`,
      `--------------------------------`,
      `*Últimos movimientos:*`,
      ...historyWithBal
        .slice(-5)
        .map(
          (m) =>
            `• ${formatDateShort(m.date)}: ${m.concept} [${m.type === 'cargo' ? '+' : '-'}${formatCurrency(m.amount, config.currency)}] => Saldo: ${formatCurrency(m.balance, config.currency)}`
        ),
      `--------------------------------`,
      `Para coordinar pagos o consultas, comunicarse al ${config.storePhone}. ¡Muchas gracias!`,
    ].join('\n');

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto no-print">
      <div className="relative w-full max-w-2xl bg-neutral-100 rounded-2xl shadow-2xl border border-neutral-300 overflow-hidden my-8 flex flex-col">
        {/* Top Control Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-neutral-900 text-white shrink-0">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-amber-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider">
              Resumen de Cuenta Corriente · Vista Previa de Impresión
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Statement Preview */}
        <div className="p-6 bg-neutral-200/80 overflow-y-auto max-h-[75vh] flex justify-center">
          <div
            id="printable-receipt"
            className="w-full bg-white text-neutral-900 p-8 shadow-md border border-neutral-300 font-sans text-xs space-y-5"
            style={{ maxWidth: '680px' }}
          >
            {/* Header Document */}
            <div className="flex justify-between items-start border-b-2 border-neutral-900 pb-4">
              <div className="flex items-center gap-3">
                {config.storeLogo && (
                  <img
                    src={config.storeLogo}
                    alt={config.storeName}
                    className="h-12 w-auto max-w-[90px] object-contain shrink-0"
                  />
                )}
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-neutral-900 font-sans">
                    {config.storeName}
                  </h1>
                  <p className="text-neutral-500 text-[11px] mt-0.5">{config.storeAddress}</p>
                  <p className="text-neutral-500 text-[11px]">Tel: {config.storePhone}</p>
                </div>
              </div>

              <div className="text-right">
                <div className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  ESTADO DE CUENTA
                </div>
                <div className="text-[11px] font-mono text-neutral-600 mt-1">
                  Fecha: {formatDate(new Date().toISOString())}
                </div>
                <div className="text-[10px] text-neutral-400 font-mono">
                  REF: CTA-{customer.id.toUpperCase().slice(-6)}
                </div>
              </div>
            </div>

            {/* Customer Information Block */}
            <div className="grid grid-cols-2 gap-4 p-3 bg-neutral-50 rounded-lg border border-neutral-200 text-xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                  Titular de Cuenta
                </span>
                <span className="font-bold text-neutral-900 text-sm">{customer.name}</span>
                <div className="text-[11px] text-neutral-600 font-mono mt-0.5">
                  DNI / CUIT: {customer.dni}
                </div>
                {customer.address && (
                  <div className="text-[11px] text-neutral-500">{customer.address}</div>
                )}
              </div>

              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                  Teléfono de Contacto
                </span>
                <span className="font-mono font-medium text-neutral-800">{customer.phone}</span>
                <div className="mt-1 text-[11px]">
                  <span className="text-neutral-500">Límite Aprobado: </span>
                  <span className="font-mono font-semibold">
                    {formatCurrency(customer.creditLimit, config.currency)}
                  </span>
                </div>
              </div>
            </div>

            {/* Prominent Balance Banner */}
            <div className="p-4 bg-neutral-900 text-white rounded-lg flex items-center justify-between">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-neutral-400 font-bold block">
                  Saldo Deudor Actual
                </span>
                <span className="text-2xl font-bold font-mono tabular-nums text-white">
                  {formatCurrency(customer.currentAccountBalance, config.currency)}
                </span>
              </div>

              <div className="text-right text-[11px] text-neutral-300 border-l border-neutral-700 pl-4 space-y-0.5">
                <div>
                  Prendas de {config.partner1.name}:{' '}
                  <span className="font-mono font-bold text-white">
                    {formatCurrency(debtInfo.partner1Debt, config.currency)}
                  </span>
                </div>
                <div>
                  Prendas de {config.partner2.name}:{' '}
                  <span className="font-mono font-bold text-white">
                    {formatCurrency(debtInfo.partner2Debt, config.currency)}
                  </span>
                </div>
              </div>
            </div>

            {/* Table of Movements */}
            <div>
              <div className="text-xs font-bold text-neutral-900 mb-2 uppercase tracking-wider">
                Detalle de Movimientos en Cuenta
              </div>

              <div className="border border-neutral-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-100/80 text-neutral-600 border-b border-neutral-200 uppercase text-[10px] tracking-wider font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">Fecha</th>
                      <th className="py-2.5 px-3">Concepto / Comprobante</th>
                      <th className="py-2.5 px-3 text-right">Cargo (+)</th>
                      <th className="py-2.5 px-3 text-right">Pago (-)</th>
                      <th className="py-2.5 px-3 text-right">Saldo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 text-neutral-800">
                    {historyWithBal.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-neutral-400">
                          Sin movimientos registrados.
                        </td>
                      </tr>
                    ) : (
                      historyWithBal.map((m) => (
                        <tr key={m.id} className="hover:bg-neutral-50/50">
                          <td className="py-2 px-3 font-mono text-[11px] text-neutral-500 whitespace-nowrap">
                            {formatDateShort(m.date)}
                          </td>
                          <td className="py-2 px-3 font-medium text-neutral-900">
                            {m.concept}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">
                            {m.type === 'cargo' ? formatCurrency(m.amount, config.currency) : '-'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-800 font-semibold">
                            {m.type === 'pago' ? formatCurrency(m.amount, config.currency) : '-'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-neutral-900">
                            {formatCurrency(m.balance, config.currency)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Signatures & Footer Note */}
            <div className="pt-8 border-t border-neutral-200 flex justify-between items-end text-neutral-500 text-[11px]">
              <div>
                <div className="w-44 border-b border-neutral-400 mb-1" />
                <span>Firma / Aclaración Comercio</span>
              </div>
              <div className="text-right">
                <div className="w-44 border-b border-neutral-400 mb-1 ml-auto" />
                <span>Conforme Cliente</span>
              </div>
            </div>

            <div className="text-center text-[10px] text-neutral-400 pt-2">
              Documento emitido por {config.storeName} · Validez administrativa interna
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-white border-t border-neutral-200 shrink-0">
          <button
            onClick={handleWhatsAppCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-emerald-600" />}
            {copied ? 'Copiado' : 'Copiar Resumen p/ WhatsApp'}
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg transition-colors"
            >
              Cerrar
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 rounded-lg transition-colors"
              title="Enviar directamente a impresora física"
            >
              <Printer className="w-3.5 h-3.5" />
              Impresora
            </button>
            <button
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors shadow-sm"
            >
              <FileDown className="w-4 h-4 text-emerald-400" />
              Descargar Resumen en PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
