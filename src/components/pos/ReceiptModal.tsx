import React, { useState } from 'react';
import { Check, Copy, Printer, X, Eye, FileDown } from 'lucide-react';
import { Sale } from '../../types';
import { useStore } from '../../context/StoreContext';
import { formatCurrency, formatDate, formatSalePaymentSummary, getPaymentMethodLabel } from '../../utils/formatters';
import { generateSaleTicketPDF } from '../../utils/pdfGenerator';

interface ReceiptModalProps {
  sale: Sale;
  onClose: () => void;
  isPreviewOnly?: boolean;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  sale,
  onClose,
  isPreviewOnly = false,
}) => {
  const { config } = useStore();
  const [copied, setCopied] = useState(false);
  const [paperWidth, setPaperWidth] = useState<'80mm' | '58mm' | 'full'>('80mm');

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = () => {
    generateSaleTicketPDF({ config, sale, paperWidth });
  };

  const handleWhatsAppCopy = () => {
    const lines = [
      `*${config.storeName}*`,
      `${config.storeAddress} - Tel: ${config.storePhone}`,
      `--------------------------------`,
      `*Comprobante de Venta #${sale.receiptNumber}*`,
      `Fecha: ${formatDate(sale.date)}`,
      `Cliente: ${sale.customerName}`,
      `--------------------------------`,
      ...sale.items.map(
        (it) =>
          `• ${it.productName} (${it.size}/${it.color}) x${it.quantity}: ${formatCurrency(it.subtotal, config.currency)}`
      ),
      `--------------------------------`,
      `*Total: ${formatCurrency(sale.totalAmount, config.currency)}*`,
      `Medio de pago: ${formatSalePaymentSummary(sale)}`,
      `Monto Abonado: ${formatCurrency(sale.amountPaid, config.currency)}`,
      sale.amountToAccount > 0
        ? `*Saldo a Cuenta Corriente: ${formatCurrency(sale.amountToAccount, config.currency)}*`
        : `Estado: Pagado en su totalidad`,
      `--------------------------------`,
      `¡Muchas gracias por su compra!`,
    ];

    navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto no-print">
      <div className="relative w-full max-w-xl bg-neutral-100 rounded-2xl shadow-2xl border border-neutral-300 overflow-hidden my-8 flex flex-col">
        {/* Top Control Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-neutral-900 text-white shrink-0">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-emerald-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider">
              {isPreviewOnly ? 'Vista Previa de Ticket' : 'Ticket Emitido'}
            </h3>
            <span className="text-[11px] font-mono text-neutral-400 bg-neutral-800 px-2 py-0.5 rounded">
              {sale.receiptNumber}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Paper Size Selector */}
            <div className="flex items-center gap-1 p-0.5 bg-neutral-800 rounded-lg text-[10px]">
              <button
                type="button"
                onClick={() => setPaperWidth('80mm')}
                className={`px-2 py-1 rounded transition-colors ${
                  paperWidth === '80mm' ? 'bg-neutral-600 text-white font-bold' : 'text-neutral-300 hover:text-white'
                }`}
              >
                80 mm
              </button>
              <button
                type="button"
                onClick={() => setPaperWidth('58mm')}
                className={`px-2 py-1 rounded transition-colors ${
                  paperWidth === '58mm' ? 'bg-neutral-600 text-white font-bold' : 'text-neutral-300 hover:text-white'
                }`}
              >
                58 mm
              </button>
              <button
                type="button"
                onClick={() => setPaperWidth('full')}
                className={`px-2 py-1 rounded transition-colors ${
                  paperWidth === 'full' ? 'bg-neutral-600 text-white font-bold' : 'text-neutral-300 hover:text-white'
                }`}
              >
                A4
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors ml-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Paper Simulation Frame */}
        <div className="p-6 bg-neutral-200/80 overflow-y-auto max-h-[75vh] flex justify-center">
          {/* Real printable container targeted by CSS #printable-receipt */}
          <div
            id="printable-receipt"
            style={{
              maxWidth: paperWidth === '80mm' ? '340px' : paperWidth === '58mm' ? '260px' : '480px',
            }}
            className="w-full bg-white text-neutral-900 font-mono text-xs shadow-md p-5 border border-neutral-300 transition-all duration-150"
          >
            {/* Store Header */}
            <div className="text-center space-y-1 pb-3 border-b border-dashed border-neutral-300">
              {config.storeLogo && (
                <div className="flex justify-center pb-1.5">
                  <img
                    src={config.storeLogo}
                    alt={config.storeName}
                    className="max-h-14 max-w-[140px] object-contain"
                  />
                </div>
              )}
              <h2 className="text-sm font-bold tracking-tight text-neutral-900 font-sans">
                {config.storeName}
              </h2>
              <p className="text-neutral-600 text-[10px] leading-tight">{config.storeAddress}</p>
              <p className="text-neutral-600 text-[10px]">Tel: {config.storePhone}</p>
              <div className="pt-2 text-neutral-800 font-bold text-[11px] tracking-wider">
                COMPROBANTE #{sale.receiptNumber}
              </div>
              <div className="text-neutral-500 text-[10px]">{formatDate(sale.date)}</div>
            </div>

            {/* Customer & Condition */}
            <div className="space-y-1 py-2.5 border-b border-dashed border-neutral-300 text-[11px]">
              <div className="flex justify-between">
                <span className="text-neutral-500">Cliente:</span>
                <span className="font-semibold text-neutral-900">{sale.customerName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-neutral-500 shrink-0">Pago:</span>
                <span className="font-semibold text-neutral-900 uppercase text-right">
                  {formatSalePaymentSummary(sale)}
                </span>
              </div>
              {sale.amountToAccount > 0 && sale.amountPaid > 0 && (
                <div className="flex justify-between gap-2">
                  <span className="text-neutral-500 shrink-0">Entrega parcial en:</span>
                  <span className="font-semibold text-neutral-900">
                    {getPaymentMethodLabel(
                      sale.paymentMethod === 'mixto' || sale.paymentMethod === 'cuenta_corriente'
                        ? sale.partialPaymentMethod || 'efectivo'
                        : sale.paymentMethod
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* Items Table */}
            <div className="space-y-2 py-3 border-b border-dashed border-neutral-300">
              <div className="flex justify-between text-neutral-400 text-[9px] uppercase font-bold tracking-wider">
                <span>Prenda / Talle</span>
                <span>Subtotal</span>
              </div>
              {sale.items.map((item, idx) => (
                <div key={idx} className="flex justify-between items-start text-neutral-800 text-[11px]">
                  <div className="max-w-[70%] leading-tight">
                    <div className="font-medium text-neutral-900">{item.productName}</div>
                    <div className="text-neutral-500 text-[10px]">
                      {item.size} / {item.color} · {item.quantity} x{' '}
                      {formatCurrency(item.unitPrice, config.currency)}
                    </div>
                  </div>
                  <div className="font-semibold text-neutral-900 tabular-nums">
                    {formatCurrency(item.subtotal, config.currency)}
                  </div>
                </div>
              ))}
            </div>

            {/* Totals */}
            <div className="space-y-1.5 py-3 border-b border-dashed border-neutral-300 text-xs">
              <div className="flex justify-between text-sm font-bold text-neutral-900 pt-0.5">
                <span>TOTAL</span>
                <span className="tabular-nums font-mono">
                  {formatCurrency(sale.totalAmount, config.currency)}
                </span>
              </div>
              <div className="flex justify-between text-neutral-600 text-[11px]">
                <span>Abonado</span>
                <span className="tabular-nums font-medium">
                  {formatCurrency(sale.amountPaid, config.currency)}
                </span>
              </div>
              {sale.amountToAccount > 0 && (
                <div className="flex justify-between text-amber-900 bg-amber-50 p-1.5 rounded text-[11px] font-bold">
                  <span>A Cuenta Corriente:</span>
                  <span className="tabular-nums">
                    {formatCurrency(sale.amountToAccount, config.currency)}
                  </span>
                </div>
              )}
            </div>

            {/* Internal Partner Transparency Breakdown */}
            <div className="pt-2 text-[9px] text-neutral-400 border-t border-neutral-100 flex justify-between leading-tight">
              <span>{config.partner1.name}: {formatCurrency(sale.partner1Subtotal, config.currency)}</span>
              <span>{config.partner2.name}: {formatCurrency(sale.partner2Subtotal, config.currency)}</span>
            </div>

            <div className="text-center pt-3 text-neutral-500 text-[10px] font-sans">
              ¡Gracias por elegirnos!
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
            {copied ? 'Copiado' : 'Copiar p/ WhatsApp'}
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
              Descargar Ticket PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
