import React from 'react';
import { AlertTriangle, Plus, PackageCheck, CheckCircle2 } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatCurrency } from '../../utils/formatters';

interface LowStockAlertsViewProps {
  onBackToInventory?: () => void;
}

export const LowStockAlertsView: React.FC<LowStockAlertsViewProps> = ({ onBackToInventory }) => {
  const { config, lowStockProducts, adjustStock } = useStore();

  const partner1Alerts = lowStockProducts.filter((p) => p.partnerId === 'partner1');
  const partner2Alerts = lowStockProducts.filter((p) => p.partnerId === 'partner2');

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="p-5 bg-amber-50/80 rounded-xl border border-amber-200/90 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-amber-100 rounded-lg text-amber-700">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-amber-950">
              Control de Reposición y Stock Crítico
            </h3>
            <p className="text-xs text-amber-800 mt-0.5">
              Se detectaron {lowStockProducts.length} prendas con existencias por debajo o iguales a su umbral de seguridad.
            </p>
          </div>
        </div>

        {onBackToInventory && (
          <button
            onClick={onBackToInventory}
            className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white hover:bg-amber-100 border border-amber-300 rounded-lg transition-colors shrink-0"
          >
            Ver Todo el Inventario
          </button>
        )}
      </div>

      {lowStockProducts.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-xl border border-neutral-200 shadow-xs space-y-3">
          <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-neutral-900">¡Inventario Saludable!</h4>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            Todas las prendas de {config.partner1.name} y {config.partner2.name} cuentan con stock por encima de sus umbrales de alerta.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Partner 1 Low Stock Box */}
          <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" />
                <h4 className="text-sm font-bold text-neutral-900">
                  Prendas de {config.partner1.name}
                </h4>
              </div>
              <span className="text-xs font-medium text-neutral-500 font-mono">
                {partner1Alerts.length} alertas
              </span>
            </div>

            {partner1Alerts.length === 0 ? (
              <p className="text-xs text-neutral-400 py-4 text-center">
                Sin faltantes para {config.partner1.name}.
              </p>
            ) : (
              <div className="space-y-3">
                {partner1Alerts.map((prod) => (
                  <div
                    key={prod.id}
                    className="p-3 bg-neutral-50 rounded-lg border border-neutral-100 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-neutral-900">{prod.name}</div>
                      <div className="text-[11px] text-neutral-500 font-mono">
                        {prod.sku} · Talle {prod.size} · {prod.color}
                      </div>
                      <div className="text-[11px] text-amber-700 font-medium mt-1">
                        Stock: {prod.stock} / Mínimo: {prod.minStockAlert}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => adjustStock(prod.id, 5)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-lg text-xs font-semibold shadow-2xs transition-colors"
                        title="Reabastecer 5 unidades"
                      >
                        <Plus className="w-3 h-3" />
                        +5 Reponer
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Partner 2 Low Stock Box */}
          <div className="bg-white rounded-xl border border-neutral-200/90 shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                <h4 className="text-sm font-bold text-neutral-900">
                  Prendas de {config.partner2.name}
                </h4>
              </div>
              <span className="text-xs font-medium text-neutral-500 font-mono">
                {partner2Alerts.length} alertas
              </span>
            </div>

            {partner2Alerts.length === 0 ? (
              <p className="text-xs text-neutral-400 py-4 text-center">
                Sin faltantes para {config.partner2.name}.
              </p>
            ) : (
              <div className="space-y-3">
                {partner2Alerts.map((prod) => (
                  <div
                    key={prod.id}
                    className="p-3 bg-neutral-50 rounded-lg border border-neutral-100 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-neutral-900">{prod.name}</div>
                      <div className="text-[11px] text-neutral-500 font-mono">
                        {prod.sku} · Talle {prod.size} · {prod.color}
                      </div>
                      <div className="text-[11px] text-amber-700 font-medium mt-1">
                        Stock: {prod.stock} / Mínimo: {prod.minStockAlert}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => adjustStock(prod.id, 5)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-lg text-xs font-semibold shadow-2xs transition-colors"
                        title="Reabastecer 5 unidades"
                      >
                        <Plus className="w-3 h-3" />
                        +5 Reponer
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
