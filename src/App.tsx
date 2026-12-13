import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { StoreProvider, useStore } from './context/StoreContext';
import { POSView } from './components/pos/POSView';
import { InventoryView } from './components/inventory/InventoryView';
import { LowStockAlertsView } from './components/inventory/LowStockAlertsView';
import { CustomersView } from './components/customers/CustomersView';
import { ReportsView } from './components/reports/ReportsView';
import { SettingsView } from './components/settings/SettingsView';
import { CashAuditView } from './components/cash/CashAuditView';
import { SuppliersView } from './components/suppliers/SuppliersView';
import {
  ShoppingCart,
  Shirt,
  AlertTriangle,
  Users,
  BarChart3,
  Settings,
  Plus,
  Vault,
  Truck,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Loader2,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';

type NavTab =
  | 'pos'
  | 'cash_audit'
  | 'inventory'
  | 'alerts'
  | 'customers'
  | 'suppliers'
  | 'reports'
  | 'settings';

const TAB_LABELS: Record<NavTab, string> = {
  pos: 'Punto de Venta',
  cash_audit: 'Arqueo de Caja',
  inventory: 'Inventario',
  alerts: 'Alertas de Stock',
  customers: 'Clientes y Cuentas Corrientes',
  suppliers: 'Proveedores',
  reports: 'Reportes y Socios',
  settings: 'Ajustes del Sistema',
};

const AppContent: React.FC = () => {
  const { user, logout } = useAuth();
  const {
    config,
    lowStockProducts,
    activeShift,
    products,
    customers,
    isLoadingCloud,
    syncError,
    clearSyncError,
    reloadFromCloud,
  } = useStore();
  const [activeTab, setActiveTab] = useState<NavTab>('pos');

  // Desktop left sidebar open/collapsed state & mobile drawer state
  const [isDesktopMenuOpen, setIsDesktopMenuOpen] = useState(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Collapsible menu sections inside the left drawer
  const [openGroups, setOpenGroups] = useState<{
    operacion: boolean;
    gestion: boolean;
    administracion: boolean;
  }>({
    operacion: true,
    gestion: true,
    administracion: true,
  });

  const toggleGroup = (key: 'operacion' | 'gestion' | 'administracion') => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    setIsMobileMenuOpen(false);
  };

  const renderSidebarLinks = () => (
    <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
      {/* Group 1: Operación Diaria */}
      <div>
        <button
          type="button"
          onClick={() => toggleGroup('operacion')}
          className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-neutral-400 hover:text-neutral-700 transition-colors"
        >
          <span>Operación Diaria</span>
          {openGroups.operacion ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
        </button>

        {openGroups.operacion && (
          <div className="mt-1 space-y-1">
            <button
              type="button"
              onClick={() => handleSelectTab('pos')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'pos'
                  ? 'bg-neutral-900 text-white font-semibold shadow-2xs'
                  : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <ShoppingCart className="w-4 h-4 shrink-0" />
              <span>Punto de Venta</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab('cash_audit')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'cash_audit'
                  ? 'bg-neutral-900 text-white font-semibold shadow-2xs'
                  : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Vault className="w-4 h-4 shrink-0" />
                <span>Arqueo de Caja</span>
              </span>
              <span
                className={`text-[10px] font-mono ${
                  activeTab === 'cash_audit'
                    ? 'text-emerald-300'
                    : activeShift
                    ? 'text-emerald-700'
                    : 'text-neutral-400'
                }`}
              >
                {activeShift ? 'Abierta' : 'Cerrada'}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Group 2: Gestión Comercial */}
      <div>
        <button
          type="button"
          onClick={() => toggleGroup('gestion')}
          className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-neutral-400 hover:text-neutral-700 transition-colors"
        >
          <span>Catálogo y Cuentas</span>
          {openGroups.gestion ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
        </button>

        {openGroups.gestion && (
          <div className="mt-1 space-y-1">
            <button
              type="button"
              onClick={() => handleSelectTab('inventory')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'inventory'
                  ? 'bg-neutral-900 text-white font-semibold shadow-2xs'
                  : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <Shirt className="w-4 h-4 shrink-0" />
              <span>Inventario</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab('alerts')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'alerts'
                  ? 'bg-neutral-900 text-white font-semibold shadow-2xs'
                  : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 ${
                    lowStockProducts.length > 0 && activeTab !== 'alerts'
                      ? 'text-amber-600'
                      : ''
                  }`}
                />
                <span>Alertas de Stock</span>
              </span>
              {lowStockProducts.length > 0 && (
                <span
                  className={`font-mono text-[11px] font-bold tabular-nums ${
                    activeTab === 'alerts' ? 'text-amber-300' : 'text-amber-700'
                  }`}
                >
                  {lowStockProducts.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab('customers')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'customers'
                  ? 'bg-neutral-900 text-white font-semibold shadow-2xs'
                  : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Clientes</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab('suppliers')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'suppliers'
                  ? 'bg-neutral-900 text-white font-semibold shadow-2xs'
                  : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <Truck className="w-4 h-4 shrink-0" />
              <span>Proveedores</span>
            </button>
          </div>
        )}
      </div>

      {/* Group 3: Administración */}
      <div>
        <button
          type="button"
          onClick={() => toggleGroup('administracion')}
          className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-neutral-400 hover:text-neutral-700 transition-colors"
        >
          <span>Administración</span>
          {openGroups.administracion ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
        </button>

        {openGroups.administracion && (
          <div className="mt-1 space-y-1">
            <button
              type="button"
              onClick={() => handleSelectTab('reports')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'reports'
                  ? 'bg-neutral-900 text-white font-semibold shadow-2xs'
                  : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <BarChart3 className="w-4 h-4 shrink-0" />
              <span>Reportes</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTab('settings')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'settings'
                  ? 'bg-neutral-900 text-white font-semibold shadow-2xs'
                  : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span>Ajustes</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-neutral-100/60 text-neutral-900 flex font-sans">
      {/* DESKTOP LEFT COLLAPSIBLE SIDEBAR */}
      <aside
        className={`hidden lg:flex flex-col bg-white border-r border-neutral-200/80 shrink-0 sticky top-0 h-screen transition-all duration-200 no-print overflow-hidden ${
          isDesktopMenuOpen ? 'w-64' : 'w-0 border-r-0'
        }`}
      >
        <div className="w-64 h-full flex flex-col">
          {/* Sidebar Header */}
          <div className="px-4 py-3.5 border-b border-neutral-100 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleSelectTab('pos')}
              className="flex items-center gap-2 min-w-0 text-left"
            >
              {config.storeLogo && (
                <img
                  src={config.storeLogo}
                  alt={config.storeName}
                  className="w-7 h-7 object-contain rounded shrink-0"
                />
              )}
              <span className="text-sm font-bold tracking-tight text-neutral-900 truncate">
                {config.storeName}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setIsDesktopMenuOpen(false)}
              className="p-1.5 text-neutral-400 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors"
              title="Ocultar menú lateral"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>

          {renderSidebarLinks()}

          {/* Sidebar Footer */}
          <div className="p-4 border-t border-neutral-100 text-[11px] text-neutral-500 space-y-2.5">
            <div>
              <div className="font-medium text-neutral-700">Contabilidad de Socios</div>
              <div className="flex items-center gap-1.5 text-neutral-500 truncate mt-0.5">
                <span className="text-indigo-700 font-medium">{config.partner1.name}</span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 font-medium">{config.partner2.name}</span>
              </div>
            </div>
            {user && (
              <div className="pt-2 border-t border-neutral-100 flex items-center justify-between gap-2">
                <span className="text-[11px] text-neutral-600 truncate" title={user.email || ''}>
                  {user.email || user.displayName || 'Cuenta activa'}
                </span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-neutral-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors shrink-0"
                  title="Cerrar sesión"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Salir
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* MOBILE / TABLET SLIDE-OVER LEFT DRAWER */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full shadow-2xl border-r border-neutral-200 flex flex-col z-10">
            <div className="px-4 py-3.5 border-b border-neutral-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {config.storeLogo && (
                  <img
                    src={config.storeLogo}
                    alt={config.storeName}
                    className="w-6 h-6 object-contain rounded shrink-0"
                  />
                )}
                <span className="text-sm font-bold tracking-tight text-neutral-900 truncate">
                  {config.storeName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1.5 text-neutral-400 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {renderSidebarLinks()}

            <div className="p-4 border-t border-neutral-100 text-[11px] text-neutral-500 space-y-2.5">
              <div className="flex items-center gap-1.5 truncate">
                <span className="text-indigo-700 font-medium">{config.partner1.name}</span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 font-medium">{config.partner2.name}</span>
              </div>
              {user && (
                <div className="pt-2 border-t border-neutral-100 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-neutral-600 truncate">
                    {user.email || user.displayName || 'Cuenta activa'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-neutral-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Salir
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* RIGHT CONTENT SHELL */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-neutral-200/80 px-4 sm:px-6 py-3 no-print">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            {/* ZONE 1: Menu Toggle & Breadcrumb */}
            <div className="flex items-center gap-3 min-w-0">
              {/* Mobile menu toggle */}
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-1 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors"
                title="Abrir menú lateral"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Desktop sidebar toggle */}
              <button
                type="button"
                onClick={() => setIsDesktopMenuOpen((prev) => !prev)}
                className="hidden lg:inline-flex p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors"
                title={isDesktopMenuOpen ? 'Contraer menú izquierdo' : 'Desplegar menú izquierdo'}
              >
                {isDesktopMenuOpen ? (
                  <PanelLeftClose className="w-4 h-4" />
                ) : (
                  <PanelLeftOpen className="w-4 h-4" />
                )}
              </button>

              {!isDesktopMenuOpen && (
                <button
                  type="button"
                  onClick={() => setActiveTab('pos')}
                  className="hidden lg:inline-flex items-center gap-2 text-sm font-bold tracking-tight text-neutral-900 whitespace-nowrap"
                >
                  {config.storeLogo && (
                    <img
                      src={config.storeLogo}
                      alt={config.storeName}
                      className="w-6 h-6 object-contain rounded shrink-0"
                    />
                  )}
                  <span>{config.storeName}</span>
                </button>
              )}

              <div className="flex items-center gap-2 text-xs text-neutral-500 truncate">
                <span className="hidden sm:inline text-neutral-300">/</span>
                <span className="font-semibold text-neutral-900 truncate">
                  {TAB_LABELS[activeTab]}
                </span>
              </div>
            </div>

            {/* ZONE 3: Primary Action */}
            <div className="flex items-center gap-2 shrink-0">
              {activeTab !== 'cash_audit' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('cash_audit')}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Vault className="w-3.5 h-3.5" />
                  Arqueo de Caja
                </button>
              )}

              <button
                type="button"
                onClick={() => setActiveTab('pos')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors shadow-xs whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Nueva Venta
              </button>
            </div>
          </div>
        </header>

        {syncError && (
          <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 no-print">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="truncate">{syncError}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void reloadFromCloud()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-amber-300 hover:bg-amber-100 rounded-lg font-medium text-amber-900 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reintentar
                </button>
                <button
                  type="button"
                  onClick={clearSyncError}
                  className="p-1 text-amber-700 hover:text-amber-950 rounded-md"
                  aria-label="Cerrar aviso"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
          {isLoadingCloud && products.length === 0 && customers.length === 0 ? (
            <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 text-neutral-500">
              <Loader2 className="w-6 h-6 animate-spin text-neutral-700" />
              <p className="text-xs font-medium">Cargando datos del comercio...</p>
            </div>
          ) : (
            <>
              {activeTab === 'pos' && <POSView />}
              {activeTab === 'cash_audit' && <CashAuditView />}
              {activeTab === 'inventory' && <InventoryView />}
              {activeTab === 'alerts' && (
                <LowStockAlertsView onBackToInventory={() => setActiveTab('inventory')} />
              )}
              {activeTab === 'customers' && <CustomersView />}
              {activeTab === 'suppliers' && <SuppliersView />}
              {activeTab === 'reports' && <ReportsView />}
              {activeTab === 'settings' && <SettingsView />}
            </>
          )}
        </main>

        {/* Quiet Clean Footer */}
        <footer className="bg-white border-t border-neutral-200/80 px-6 py-4 text-xs text-neutral-500 no-print">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <div>
              <span className="font-semibold text-neutral-700">{config.storeName}</span> · Gestión de Indumentaria
            </div>
            <div className="text-[11px] text-neutral-400 font-mono">
              Socios: {config.partner1.name} y {config.partner2.name}
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

const AuthGate: React.FC = () => {
  const { user, loading, authError, signInWithGoogle } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-100/70 flex flex-col items-center justify-center gap-3 text-neutral-600 font-sans">
        <Loader2 className="w-6 h-6 animate-spin text-neutral-800" />
        <p className="text-xs font-medium">Verificando sesión...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-neutral-100/70 flex items-center justify-center p-4 font-sans">
        <div className="w-full max-w-md bg-white border border-neutral-200/90 rounded-2xl shadow-sm p-7 space-y-6">
          <div className="space-y-2 text-center">
            <div className="w-11 h-11 rounded-xl bg-neutral-900 text-white flex items-center justify-center mx-auto shadow-xs">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-bold tracking-tight text-neutral-900">
              Atelier & Co. — Punto de Venta
            </h1>
            <p className="text-xs text-neutral-500 leading-relaxed">
              Iniciá sesión con tu cuenta de Google para acceder a tu inventario, cuentas corrientes de clientes, respaldos en la nube e integraciones externas.
            </p>
          </div>

          {authError && (
            <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-xl transition-colors shadow-xs"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
              />
            </svg>
            Continuar con Google
          </button>

          <p className="text-[11px] text-center text-neutral-400">
            Cada cuenta mantiene sus registros comerciales, arqueos y llaves de acceso aislados de forma segura.
          </p>
        </div>
      </div>
    );
  }

  return (
    <StoreProvider>
      <AppContent />
    </StoreProvider>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
}
