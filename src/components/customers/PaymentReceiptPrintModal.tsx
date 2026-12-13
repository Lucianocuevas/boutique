import React, { useState } from 'react';
import { X, Printer, Copy, Check, FileCheck, FileDown } from 'lucide-react';
import { Customer, CustomerLedgerEntry } from '../../types';
import { useStore } from '../../context/StoreContext';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { generatePaymentReceiptPDF } from '../../utils/pdfGenerator';

interface PaymentReceiptPrintModalProps {
  customer: Customer;
  paymentEntry: CustomerLedgerEntry;
  onClose: () => void;
}

export const PaymentReceiptPrintModal: React.FC<PaymentReceiptPrintModalProps> = ({
  customer,
  paymentEntry,
  onClose,
}) => {
  const { config } = useStore();
  const [copied, setCopied] = useState(false);
  const [paperWidth, setPaperWidth] = useState<'a4' | '80mm'>('a4');

  const receiptNumber = `REC-${paymentEntry.id.replace('ldg-', '').toUpperCase().slice(-6)}`;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = () => {
    generatePaymentReceiptPDF({
      config,
      customer,
      paymentEntry,
      paperWidth,
    });
  };

  const handleWhatsAppCopy = () => {
    const text = [
      `*${config.storeName}*`,
      `*Recibo de Pago / Entrega #${receiptNumber}*`,
      `Fecha: ${formatDate(paymentEntry.date)}`,
      `Recibimos de: ${customer.name} (DNI ${customer.dni})`,
      `La suma de: *${formatCurrency(paymentEntry.amount, config.currency)}*`,
      `Medio de pago: ${paymentEntry.paymentMethod || 'Efectivo'}`,
      `Concepto: ${paymentEntry.concept}`,
      paymentEntry.notes ? `Observaciones: ${paymentEntry.notes}` : '',
      `--------------------------------`,
      `*Saldo Actual en Cuenta: ${formatCurrency(customer.currentAccountBalance, config.currency)}*`,
      `--------------------------------`,
      `¡Muchas gracias por su pago!`,
    ]
      .filter(Boolean)
      .join('\n');

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto no-print">
      <div className="relative w-full max-w-xl bg-neutral-100 rounded-2xl shadow-2xl border border-neutral-300 overflow-hidden my-8 flex flex-col">
        {/* Top Control Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-neutral-900 text-white shrink-0">
          <div className="flex items-center gap-2">
            <FileCheck className="w-4 h-4 text-emerald-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider">
              Recibo de Pago / Entrega
            </h3>
            <span className="text-[11px] font-mono text-neutral-400 bg-neutral-800 px-2 py-0.5 rounded">
              {receiptNumber}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-0.5 bg-neutral-800 rounded-lg text-[10px]">
              <button
                type="button"
                onClick={() => setPaperWidth('a4')}
                className={`px-2 py-1 rounded transition-colors ${
                  paperWidth === 'a4' ? 'bg-neutral-600 text-white font-bold' : 'text-neutral-300 hover:text-white'
                }`}
              >
                A4
              </button>
              <button
                type="button"
                onClick={() => setPaperWidth('80mm')}
                className={`px-2 py-1 rounded transition-colors ${
                  paperWidth === '80mm' ? 'bg-neutral-600 text-white font-bold' : 'text-neutral-300 hover:text-white'
                }`}
              >
                80 mm
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Receipt Document Simulation */}
        <div className="p-6 bg-neutral-200/80 overflow-y-auto max-h-[75vh] flex justify-center">
          <div
            id="printable-receipt"
            className="w-full bg-white text-neutral-900 p-6 shadow-md border border-neutral-300 font-sans text-xs space-y-4 transition-all duration-150"
            style={{ maxWidth: paperWidth === '80mm' ? '340px' : '460px' }}
          >
            {/* Header */}
            <div className="text-center pb-3 border-b border-neutral-300 space-y-1">
              {config.storeLogo && (
                <div className="flex justify-center pb-1.5">
                  <img
                    src={config.storeLogo}
                    alt={config.storeName}
                    className="max-h-14 max-w-[150px] object-contain"
                  />
                </div>
              )}
              <h2 className="text-base font-bold tracking-tight text-neutral-900 font-sans">
                {config.storeName}
              </h2>
              <p className="text-neutral-500 text-[10px]">{config.storeAddress}</p>
              <p className="text-neutral-500 text-[10px]">Tel: {config.storePhone}</p>
              <div className="pt-2 text-neutral-800 font-bold text-xs uppercase tracking-wider">
                RECIBO DE PAGO / ENTREGA #{receiptNumber}
              </div>
              <div className="text-neutral-500 text-[10px] font-mono">{formatDate(paymentEntry.date)}</div>
            </div>

            {/* Receipt Content */}
            <div className="space-y-2 text-xs text-neutral-800 py-2 border-b border-neutral-200">
              <div className="flex justify-between gap-2">
                <span className="text-neutral-500 shrink-0">Recibimos de:</span>
                <span className="font-bold text-neutral-900 text-right">{customer.name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-neutral-500 shrink-0">Documento:</span>
                <span className="font-mono text-neutral-700">{customer.dni}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-neutral-500 shrink-0">Medio de Pago:</span>
                <span className="font-semibold text-neutral-900 text-right">
                  {paymentEntry.paymentMethod || 'Efectivo'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-neutral-500 shrink-0">Concepto:</span>
                <span className="font-medium text-neutral-900 text-right">{paymentEntry.concept}</span>
              </div>
              {paymentEntry.notes && (
                <div className="flex justify-between gap-2 text-[11px]">
                  <span className="text-neutral-500 shrink-0">Observaciones:</span>
                  <span className="text-neutral-700 text-right">{paymentEntry.notes}</span>
                </div>
              )}
            </div>

            {/* Amount Box */}
            <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200 flex justify-between items-center">
              <div>
                <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                  Monto Recibido
                </span>
                <span className="text-xl font-bold font-mono tabular-nums text-emerald-800">
                  {formatCurrency(paymentEntry.amount, config.currency)}
                </span>
              </div>
              <div className="text-right text-[11px]">
                <span className="text-neutral-500 block">Saldo Restante:</span>
                <span className="font-mono font-bold text-neutral-800">
                  {formatCurrency(customer.currentAccountBalance, config.currency)}
                </span>
              </div>
            </div>

            {/* Partner Split Transparency (Internal Note) */}
            <div className="p-2 bg-neutral-50/60 rounded border border-neutral-100 text-[10px] text-neutral-500 flex justify-between font-mono">
              <span>Asignado {config.partner1.name}: {formatCurrency(paymentEntry.partner1Allocated, config.currency)}</span>
              <span>Asignado {config.partner2.name}: {formatCurrency(paymentEntry.partner2Allocated, config.currency)}</span>
            </div>

            {/* Signature Area */}
            <div className="pt-6 pb-2 flex justify-between items-end text-[10px] text-neutral-500">
              <div>
                <div className="w-28 border-b border-neutral-400 mb-1" />
                <span>Firma Cajero</span>
              </div>
              <div className="text-right">
                <div className="w-28 border-b border-neutral-400 mb-1 ml-auto" />
                <span>Firma Cliente</span>
              </div>
            </div>

            <div className="text-center pt-2 text-[10px] text-neutral-400">
              Comprobante válido de pago a cuenta corriente · {config.storeName}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-white border-t border-neutral-200 shrink-0">
          <button
            onClick={handleWhatsAppCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-emerald-600" />}
            {copied ? 'Copiado' : 'WhatsApp'}
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg transition-colors"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 rounded-lg transition-colors"
              title="Enviar directamente a impresora"
            >
              <Printer className="w-3.5 h-3.5" />
              Impresora
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors shadow-sm"
            >
              <FileDown className="w-4 h-4 text-emerald-400" />
              Descargar Recibo PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
