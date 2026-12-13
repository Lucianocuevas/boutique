import React, { useState } from 'react';
import { X, Printer, Barcode, CheckSquare, Square, Layers } from 'lucide-react';
import { Product } from '../../types';
import { useStore } from '../../context/StoreContext';
import { formatCurrency } from '../../utils/formatters';
import { BarcodeSvg } from '../common/BarcodeSvg';

interface BarcodeLabelsPrintModalProps {
  products: Product[];
  initialSelectedProductId?: string;
  onClose: () => void;
}

export const BarcodeLabelsPrintModal: React.FC<BarcodeLabelsPrintModalProps> = ({
  products,
  initialSelectedProductId,
  onClose,
}) => {
  const { config } = useStore();

  // State: selected product IDs and quantity of labels for each
  const [selectedItems, setSelectedItems] = useState<{ [productId: string]: number }>(() => {
    const map: { [productId: string]: number } = {};
    if (initialSelectedProductId) {
      const prod = products.find((p) => p.id === initialSelectedProductId);
      map[initialSelectedProductId] = prod ? Math.max(1, Math.min(prod.stock, 10)) : 1;
    } else {
      // Default select all with 2 labels each
      products.slice(0, 8).forEach((p) => {
        map[p.id] = Math.max(1, Math.min(p.stock, 4));
      });
    }
    return map;
  });

  const [labelFormat, setLabelFormat] = useState<'thermal' | 'sheet'>('sheet');

  const toggleProduct = (productId: string) => {
    setSelectedItems((prev) => {
      const next = { ...prev };
      if (next[productId]) {
        delete next[productId];
      } else {
        const prod = products.find((p) => p.id === productId);
        next[productId] = prod ? Math.max(1, Math.min(prod.stock, 4)) : 1;
      }
      return next;
    });
  };

  const updateQuantity = (productId: string, qty: number) => {
    setSelectedItems((prev) => ({
      ...prev,
      [productId]: Math.max(1, qty),
    }));
  };

  const selectAll = () => {
    const map: { [id: string]: number } = {};
    products.forEach((p) => {
      map[p.id] = Math.max(1, Math.min(p.stock, 4));
    });
    setSelectedItems(map);
  };

  const deselectAll = () => {
    setSelectedItems({});
  };

  // Generate flat array of labels to render
  const labelList: { product: Product; index: number }[] = [];
  products.forEach((p) => {
    const count = selectedItems[p.id] || 0;
    for (let i = 0; i < count; i++) {
      labelList.push({ product: p, index: i });
    }
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto no-print">
      <div className="relative w-full max-w-4xl bg-neutral-100 rounded-2xl shadow-2xl border border-neutral-300 overflow-hidden my-8 flex flex-col">
        {/* Top Control Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-neutral-900 text-white shrink-0">
          <div className="flex items-center gap-2">
            <Barcode className="w-4 h-4 text-emerald-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider">
              Impresión de Etiquetas con Código de Barras
            </h3>
            <span className="text-[11px] font-mono text-neutral-400 bg-neutral-800 px-2 py-0.5 rounded">
              {labelList.length} etiquetas
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Format toggle */}
            <div className="flex items-center gap-1 p-0.5 bg-neutral-800 rounded-lg text-[10px]">
              <button
                type="button"
                onClick={() => setLabelFormat('sheet')}
                className={`px-2 py-1 rounded transition-colors ${
                  labelFormat === 'sheet'
                    ? 'bg-neutral-600 text-white font-bold'
                    : 'text-neutral-300 hover:text-white'
                }`}
              >
                Plancha A4 (3 col)
              </button>
              <button
                type="button"
                onClick={() => setLabelFormat('thermal')}
                className={`px-2 py-1 rounded transition-colors ${
                  labelFormat === 'thermal'
                    ? 'bg-neutral-600 text-white font-bold'
                    : 'text-neutral-300 hover:text-white'
                }`}
              >
                Rollo Térmico (1 col)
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

        {/* Content Area: Sidebar to select products + Preview Panel */}
        <div className="grid grid-cols-1 md:grid-cols-12 min-h-[500px] max-h-[75vh]">
          {/* Left: Product Selector */}
          <div className="md:col-span-4 bg-white border-r border-neutral-200 p-4 overflow-y-auto space-y-3">
            <div className="flex items-center justify-between text-xs pb-2 border-b border-neutral-100">
              <span className="font-semibold text-neutral-900">Prendas a Imprimir</span>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={selectAll}
                  className="text-neutral-500 hover:text-neutral-900 underline"
                >
                  Todas
                </button>
                <button
                  type="button"
                  onClick={deselectAll}
                  className="text-neutral-500 hover:text-neutral-900 underline"
                >
                  Ninguna
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {products.map((p) => {
                const isSelected = !!selectedItems[p.id];
                const qty = selectedItems[p.id] || 1;

                return (
                  <div
                    key={p.id}
                    className={`p-2.5 rounded-lg border text-xs transition-colors flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'border-neutral-900 bg-neutral-50/80'
                        : 'border-neutral-200 hover:border-neutral-300'
                    }`}
                  >
                    <div
                      onClick={() => toggleProduct(p.id)}
                      className="flex items-center gap-2 cursor-pointer flex-1 min-w-0"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4 text-neutral-900 shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-neutral-300 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-neutral-900 truncate">{p.name}</div>
                        <div className="text-[10px] text-neutral-500 font-mono">
                          {p.sku} · {p.size} · {p.color}
                        </div>
                      </div>
                    </div>

                    {isSelected && (
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[10px] text-neutral-400">Cant:</span>
                        <input
                          type="number"
                          min="1"
                          max="99"
                          value={qty}
                          onChange={(e) => updateQuantity(p.id, parseInt(e.target.value, 10) || 1)}
                          className="w-11 py-0.5 px-1 text-center font-mono font-bold text-xs bg-white border border-neutral-300 rounded"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Printable Labels Preview Area */}
          <div className="md:col-span-8 bg-neutral-200/80 p-6 overflow-y-auto flex justify-center">
            {/* Real printable container targeted by CSS #printable-receipt */}
            <div
              id="printable-receipt"
              className="w-full bg-white shadow-md p-6 border border-neutral-300 transition-all"
              style={{
                maxWidth: labelFormat === 'thermal' ? '280px' : '720px',
              }}
            >
              {labelList.length === 0 ? (
                <div className="py-20 text-center text-xs text-neutral-400">
                  Seleccione al menos una prenda en el panel izquierdo para generar sus etiquetas con código de barras.
                </div>
              ) : (
                <div
                  className={`grid gap-3 ${
                    labelFormat === 'thermal'
                      ? 'grid-cols-1'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                  }`}
                >
                  {labelList.map((item, idx) => (
                    <div
                      key={idx}
                      className="border border-neutral-300 rounded-lg p-2.5 bg-white text-center flex flex-col justify-between avoid-break shadow-2xs"
                      style={{ minHeight: '135px' }}
                    >
                      {/* Top Bar: Store & Partner Badge */}
                      <div className="flex justify-between items-center text-[9px] text-neutral-500 pb-1 border-b border-neutral-100">
                        <span className="font-bold tracking-tight text-neutral-900 font-sans">
                          {config.storeName}
                        </span>
                        <span
                          className={`font-mono font-medium ${
                            item.product.partnerId === 'partner1'
                              ? 'text-indigo-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {item.product.partnerId === 'partner1'
                            ? config.partner1.name
                            : config.partner2.name}
                        </span>
                      </div>

                      {/* Product Name & Attributes */}
                      <div className="py-1">
                        <div className="font-bold text-[11px] text-neutral-900 truncate leading-tight">
                          {item.product.name}
                        </div>
                        <div className="text-[10px] text-neutral-600 flex items-center justify-center gap-1 mt-0.5">
                          <span className="font-semibold text-neutral-900">
                            Talle: {item.product.size}
                          </span>
                          <span>·</span>
                          <span className="truncate">{item.product.color}</span>
                        </div>
                      </div>

                      {/* Barcode SVG */}
                      <div className="py-1 flex justify-center">
                        <div className="w-full max-w-[170px]">
                          <BarcodeSvg
                            value={item.product.sku}
                            height={28}
                            className="text-neutral-900"
                          />
                        </div>
                      </div>

                      {/* Price Footer */}
                      <div className="pt-1 border-t border-neutral-200 flex justify-between items-center text-[10px]">
                        <span className="text-neutral-400 font-mono text-[9px]">P.V.P.</span>
                        <span className="font-bold font-mono text-xs tabular-nums text-neutral-900">
                          {formatCurrency(item.product.salePrice, config.currency)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-white border-t border-neutral-200 shrink-0">
          <div className="text-xs text-neutral-500">
            Total a imprimir:{' '}
            <span className="font-bold text-neutral-900 font-mono">{labelList.length}</span> etiquetas
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg transition-colors"
            >
              Cerrar
            </button>
            <button
              type="button"
              disabled={labelList.length === 0}
              onClick={handlePrint}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition-colors shadow-sm ${
                labelList.length === 0
                  ? 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
                  : 'bg-neutral-900 text-white hover:bg-neutral-800'
              }`}
            >
              <Printer className="w-4 h-4 text-emerald-400" />
              Imprimir Etiquetas con Código de Barras
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
