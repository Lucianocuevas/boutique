import React, { useState, useEffect, useRef } from 'react';
import {
  Store,
  Users,
  Database,
  Download,
  Upload,
  RotateCcw,
  Check,
  ImagePlus,
  Trash2,
  Cloud,
  Key,
  FileSpreadsheet,
  Copy,
  Plus,
  RefreshCw,
  AlertCircle,
  Smartphone,
  FileCode2,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';

interface CloudBackupSummary {
  id: string;
  label: string;
  createdAt: string;
  summary: {
    productsCount: number;
    customersCount: number;
    salesCount: number;
    suppliersCount: number;
    totalSalesAmount: number;
  };
}

interface ApiTokenInfo {
  id: string;
  name: string;
  scope: 'read' | 'read_write';
  tokenPrefix: string;
  createdAt: string;
  lastUsedAt?: string;
}

const resizeImageToPngDataUrl = (file: File, maxSize = 280): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen inválido.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          const ratio = Math.min(maxSize / width, maxSize / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
};

export const SettingsView: React.FC = () => {
  const {
    config,
    updateConfig,
    updatePartnerName,
    resetToDemoData,
    exportDataJson,
    importDataJson,
    authFetch,
    applyCloudBundle,
    hasLegacyLocalData,
    migrateLegacyLocalData,
  } = useStore();

  const [storeName, setStoreName] = useState(config.storeName);
  const [storeAddress, setStoreAddress] = useState(config.storeAddress);
  const [storePhone, setStorePhone] = useState(config.storePhone);
  const [currency, setCurrency] = useState(config.currency);
  const [storeLogo, setStoreLogo] = useState<string | undefined>(config.storeLogo);

  const [p1Name, setP1Name] = useState(config.partner1.name);
  const [p2Name, setP2Name] = useState(config.partner2.name);

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [logoStatus, setLogoStatus] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  // Cloud Backups state
  const [backups, setBackups] = useState<CloudBackupSummary[]>([]);
  const [backupLabel, setBackupLabel] = useState('');
  const [backupsLoading, setBackupsLoading] = useState(false);
  const [backupActionId, setBackupActionId] = useState<string | null>(null);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [migratingLegacy, setMigratingLegacy] = useState(false);

  // Mobile & Accounting API state
  const [apiTokens, setApiTokens] = useState<ApiTokenInfo[]>([]);
  const [newTokenName, setNewTokenName] = useState('');
  const [newTokenScope, setNewTokenScope] = useState<'read' | 'read_write'>('read_write');
  const [createdRawToken, setCreatedRawToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [apiMessage, setApiMessage] = useState<string | null>(null);
  const [exportMonth, setExportMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [exportingAccounting, setExportingAccounting] = useState(false);

  useEffect(() => {
    setStoreName(config.storeName);
    setStoreAddress(config.storeAddress);
    setStorePhone(config.storePhone);
    setCurrency(config.currency);
    setStoreLogo(config.storeLogo);
    setP1Name(config.partner1.name);
    setP2Name(config.partner2.name);
  }, [config]);

  const loadCloudIntegrations = async () => {
    setBackupsLoading(true);
    try {
      const [bkpRes, tokRes] = await Promise.all([
        authFetch('/api/backups'),
        authFetch('/api/tokens'),
      ]);
      if (bkpRes.ok) {
        const bData = await bkpRes.json();
        setBackups(Array.isArray(bData.backups) ? bData.backups : []);
      }
      if (tokRes.ok) {
        const tData = await tokRes.json();
        setApiTokens(Array.isArray(tData.tokens) ? tData.tokens : []);
      }
    } catch {
      // Errors surfaced inline when actions are triggered
    } finally {
      setBackupsLoading(false);
    }
  };

  useEffect(() => {
    void loadCloudIntegrations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    updateConfig({
      storeName: storeName.trim(),
      storeAddress: storeAddress.trim(),
      storePhone: storePhone.trim(),
      currency: currency.trim() || '$',
      storeLogo,
    });
    updatePartnerName('partner1', p1Name);
    updatePartnerName('partner2', p2Name);

    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setLogoStatus('Seleccione un archivo de imagen válido (PNG, JPG, WebP o SVG).');
      return;
    }

    try {
      const pngDataUrl = await resizeImageToPngDataUrl(file, 280);
      setStoreLogo(pngDataUrl);
      updateConfig({ storeLogo: pngDataUrl });
      setLogoStatus('Logo cargado y aplicado a tickets y PDFs.');
      setTimeout(() => setLogoStatus(null), 3000);
    } catch {
      setLogoStatus('No se pudo procesar la imagen seleccionada.');
    } finally {
      if (logoInputRef.current) {
        logoInputRef.current.value = '';
      }
    }
  };

  const handleRemoveLogo = () => {
    setStoreLogo(undefined);
    updateConfig({ storeLogo: undefined });
    setLogoStatus('Logo eliminado.');
    setTimeout(() => setLogoStatus(null), 2500);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const ok = importDataJson(content);
      if (ok) {
        setImportStatus('¡Datos restaurados con éxito!');
        setTimeout(() => setImportStatus(null), 3500);
      } else {
        setImportStatus('Error: El archivo no contiene un formato de respaldo válido.');
      }
    };
    reader.readAsText(file);
  };

  const handleResetData = () => {
    if (
      confirm(
        '¿Está seguro de restablecer los datos a los valores de prueba iniciales? Se repondrán las prendas y clientes de demostración.'
      )
    ) {
      resetToDemoData();
      setImportStatus('Datos de prueba cargados correctamente.');
      setTimeout(() => setImportStatus(null), 3000);
    }
  };

  const handleCreateCloudBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBackupActionId('creating');
    setBackupMessage(null);
    try {
      const res = await authFetch('/api/backups', {
        method: 'POST',
        body: JSON.stringify({ label: backupLabel.trim() || undefined }),
      });
      if (!res.ok) throw new Error('No se pudo crear el respaldo en la nube.');
      const data = await res.json();
      if (data.backup) {
        setBackups((prev) => [data.backup, ...prev]);
      }
      setBackupLabel('');
      setBackupMessage('Respaldo guardado en la nube correctamente.');
      setTimeout(() => setBackupMessage(null), 3500);
    } catch (err: unknown) {
      setBackupMessage(err instanceof Error ? err.message : 'Error al crear respaldo.');
    } finally {
      setBackupActionId(null);
    }
  };

  const handleRestoreCloudBackup = async (id: string) => {
    setBackupActionId(id);
    setBackupMessage(null);
    try {
      const res = await authFetch(`/api/backups/${encodeURIComponent(id)}/restore`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('No se pudo restaurar el respaldo.');
      const bundle = await res.json();
      applyCloudBundle(bundle);
      setConfirmRestoreId(null);
      setBackupMessage('¡Comercio restaurado desde el punto de respaldo en la nube!');
      setTimeout(() => setBackupMessage(null), 4000);
    } catch (err: unknown) {
      setBackupMessage(err instanceof Error ? err.message : 'Error al restaurar.');
    } finally {
      setBackupActionId(null);
    }
  };

  const handleDeleteCloudBackup = async (id: string) => {
    setBackupActionId(id);
    try {
      const res = await authFetch(`/api/backups/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setBackups((prev) => prev.filter((b) => b.id !== id));
      }
    } finally {
      setBackupActionId(null);
    }
  };

  const handleMigrateLegacy = async () => {
    setMigratingLegacy(true);
    const ok = await migrateLegacyLocalData();
    setMigratingLegacy(false);
    setImportStatus(
      ok
        ? '¡Datos locales previos migrados correctamente a la nube!'
        : 'No se pudieron migrar los datos locales.'
    );
    setTimeout(() => setImportStatus(null), 4000);
  };

  const handleCreateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setTokenBusy(true);
    setApiMessage(null);
    setCreatedRawToken(null);
    try {
      const res = await authFetch('/api/tokens', {
        method: 'POST',
        body: JSON.stringify({
          name: newTokenName.trim() || 'App Móvil / Contabilidad',
          scope: newTokenScope,
        }),
      });
      if (!res.ok) throw new Error('No se pudo generar la llave de acceso.');
      const data = await res.json();
      if (data.tokenInfo) {
        setApiTokens((prev) => [data.tokenInfo, ...prev]);
      }
      if (data.rawToken) {
        setCreatedRawToken(data.rawToken);
      }
      setNewTokenName('');
    } catch (err: unknown) {
      setApiMessage(err instanceof Error ? err.message : 'Error al generar llave.');
    } finally {
      setTokenBusy(false);
    }
  };

  const handleRevokeToken = async (id: string) => {
    setTokenBusy(true);
    try {
      const res = await authFetch(`/api/tokens/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setApiTokens((prev) => prev.filter((t) => t.id !== id));
      }
    } finally {
      setTokenBusy(false);
    }
  };

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadAccounting = async (format: 'csv' | 'json') => {
    setExportingAccounting(true);
    setApiMessage(null);
    try {
      const params = new URLSearchParams({ format });
      if (exportMonth) params.set('month', exportMonth);
      const res = await authFetch(`/api/v1/accounting/export?${params.toString()}`);
      if (!res.ok) throw new Error('No se pudo exportar el libro contable.');

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Libro_Contable_${exportMonth || 'completo'}.${format}`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setApiMessage(err instanceof Error ? err.message : 'Error al exportar contabilidad.');
    } finally {
      setExportingAccounting(false);
    }
  };

  const handleDownloadOpenApi = async () => {
    try {
      const res = await fetch('/api/v1/openapi.json');
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'boutique-api-v1-openapi.json';
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      // Ignore
    }
  };

  const apiBaseUrl = typeof window !== 'undefined' ? `${window.location.origin}/api/v1` : '/api/v1';

  return (
    <div className="max-w-4xl space-y-6">
      {/* Header */}
      <div>
        <h3 className="text-base font-bold text-neutral-900">Configuración del Local y Socios</h3>
        <p className="text-xs text-neutral-500 mt-0.5">
          Personalice los nombres de los socios, el logo del comercio, respaldos en la nube e integraciones externas.
        </p>
      </div>

      {hasLegacyLocalData && (
        <div className="bg-indigo-50/80 border border-indigo-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold text-indigo-950">
                Datos locales previos detectados en este navegador
              </div>
              <p className="text-[11px] text-indigo-800 mt-0.5">
                Podés migrar tus prendas, clientes y ventas anteriores a tu cuenta en la nube para mantener todo sincronizado.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleMigrateLegacy()}
            disabled={migratingLegacy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-lg transition-colors shrink-0 disabled:opacity-60"
          >
            <Cloud className="w-3.5 h-3.5" />
            {migratingLegacy ? 'Migrando...' : 'Migrar a la Nube'}
          </button>
        </div>
      )}

      <form onSubmit={handleSaveGeneral} className="space-y-6">
        {/* Partners Section */}
        <div className="bg-white p-5 rounded-xl border border-neutral-200/90 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-neutral-100">
            <Users className="w-4 h-4 text-neutral-700" />
            <h4 className="text-sm font-bold text-neutral-900">Identificación de Socios del Negocio</h4>
          </div>
          <p className="text-xs text-neutral-500 leading-relaxed">
            Los nombres aquí configurados se usarán en toda la app para etiquetar prendas, calcular ganancias individuales y dividir cobros de clientes.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3.5 bg-indigo-50/40 rounded-xl border border-indigo-100">
              <label className="text-xs font-bold text-indigo-950 block mb-1">
                Nombre de Socio 1 (Titular)
              </label>
              <input
                type="text"
                required
                value={p1Name}
                onChange={(e) => setP1Name(e.target.value)}
                placeholder="Ej. Luciano"
                className="w-full text-xs font-semibold py-2 px-3 bg-white border border-indigo-200 rounded-lg text-neutral-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-600"
              />
              <span className="text-[11px] text-indigo-700/80 block mt-1">
                Administra inventario y contabilidad Cuenta A
              </span>
            </div>

            <div className="p-3.5 bg-emerald-50/40 rounded-xl border border-emerald-100">
              <label className="text-xs font-bold text-emerald-950 block mb-1">
                Nombre de Socio 2
              </label>
              <input
                type="text"
                required
                value={p2Name}
                onChange={(e) => setP2Name(e.target.value)}
                placeholder="Ej. Martín (Socio 2)"
                className="w-full text-xs font-semibold py-2 px-3 bg-white border border-emerald-200 rounded-lg text-neutral-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-600"
              />
              <span className="text-[11px] text-emerald-700/80 block mt-1">
                Administra inventario y contabilidad Cuenta B
              </span>
            </div>
          </div>
        </div>

        {/* Store Data & Logo */}
        <div className="bg-white p-5 rounded-xl border border-neutral-200/90 shadow-xs space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-neutral-100">
            <Store className="w-4 h-4 text-neutral-700" />
            <h4 className="text-sm font-bold text-neutral-900">Datos y Logo del Local de Ropa</h4>
          </div>

          {/* Logo Upload Section */}
          <div className="p-4 bg-neutral-50 rounded-xl border border-neutral-200/80 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-24 h-24 rounded-xl bg-white border border-neutral-200 flex items-center justify-center overflow-hidden shrink-0 shadow-2xs p-2">
              {storeLogo ? (
                <img
                  src={storeLogo}
                  alt="Logo del negocio"
                  className="max-w-full max-h-full object-contain"
                />
              ) : (
                <div className="text-center text-neutral-400">
                  <ImagePlus className="w-6 h-6 mx-auto mb-1 text-neutral-300" />
                  <span className="text-[10px] block leading-tight">Sin logo</span>
                </div>
              )}
            </div>

            <div className="flex-1 space-y-2">
              <div>
                <div className="text-xs font-bold text-neutral-900">Logo del Negocio</div>
                <p className="text-[11px] text-neutral-500 mt-0.5 leading-relaxed">
                  Se mostrará en la barra del sistema, tickets de venta, recibos de entregas y todos los resúmenes en PDF. Formatos recomendados: PNG con fondo transparente o JPG.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer shadow-2xs">
                  <ImagePlus className="w-3.5 h-3.5 text-emerald-400" />
                  {storeLogo ? 'Cambiar Logo' : 'Cargar Logo'}
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>

                {storeLogo && (
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Quitar logo
                  </button>
                )}

                {logoStatus && (
                  <span className="text-[11px] font-medium text-emerald-700">{logoStatus}</span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-neutral-700 block mb-1">Nombre Comercial</label>
              <input
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Ej. Atelier & Co."
                className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-800"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-neutral-700 block mb-1">Símbolo de Moneda</label>
              <input
                type="text"
                required
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                placeholder="$"
                className="w-full text-xs font-mono py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-800"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-neutral-700 block mb-1">Dirección del Local</label>
              <input
                type="text"
                value={storeAddress}
                onChange={(e) => setStoreAddress(e.target.value)}
                placeholder="Av. Santa Fe 2480, CABA"
                className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-800"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-neutral-700 block mb-1">Teléfono / WhatsApp Local</label>
              <input
                type="text"
                value={storePhone}
                onChange={(e) => setStorePhone(e.target.value)}
                placeholder="+54 9 11 ..."
                className="w-full text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-800"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            {savedSuccess && (
              <span className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                <Check className="w-4 h-4" /> Cambios guardados correctamente
              </span>
            )}
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors shadow-xs"
            >
              Guardar Configuración
            </button>
          </div>
        </div>
      </form>

      {/* Backup and Restore */}
      <div className="bg-white p-5 rounded-xl border border-neutral-200/90 shadow-xs space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-neutral-100">
          <Database className="w-4 h-4 text-neutral-700" />
          <h4 className="text-sm font-bold text-neutral-900">Copia de Seguridad y Restauración</h4>
        </div>
        <p className="text-xs text-neutral-500">
          Descargue un archivo de respaldo con todo el inventario, catálogo, clientes, cuentas corrientes y ventas para proteger sus datos.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={exportDataJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-800 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors border border-neutral-200"
          >
            <Download className="w-4 h-4" />
            Descargar Respaldo JSON
          </button>

          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-800 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors border border-neutral-200 cursor-pointer">
            <Upload className="w-4 h-4" />
            Restaurar desde Respaldo JSON
            <input
              type="file"
              accept=".json"
              onChange={handleFileImport}
              className="hidden"
            />
          </label>

          <button
            onClick={handleResetData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-lg transition-colors border border-amber-200"
          >
            <RotateCcw className="w-4 h-4" />
            Restablecer a Datos de Prueba
          </button>
        </div>

        {importStatus && (
          <div className="p-3 bg-neutral-100 rounded-lg text-xs font-medium text-neutral-800">
            {importStatus}
          </div>
        )}
      </div>

      {/* Cloud Backups */}
      <div className="bg-white p-5 rounded-xl border border-neutral-200/90 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-neutral-100">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-indigo-700" />
            <h4 className="text-sm font-bold text-neutral-900">Respaldo en la Nube (Puntos de Restauración)</h4>
          </div>
          <button
            type="button"
            onClick={() => void loadCloudIntegrations()}
            disabled={backupsLoading}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-neutral-600 hover:text-neutral-900 bg-neutral-100 rounded-lg transition-colors"
          >
            <RefreshCw className={`w-3 h-3 ${backupsLoading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
        <p className="text-xs text-neutral-500">
          Guardá instantáneas completas de tu catálogo, ventas, cuentas corrientes y proveedores en la nube para restaurar ante cualquier eventualidad.
        </p>

        <form onSubmit={handleCreateCloudBackup} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={backupLabel}
            onChange={(e) => setBackupLabel(e.target.value)}
            placeholder="Etiqueta opcional (ej. Cierre de Mes Noviembre)"
            className="flex-1 text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-800"
          />
          <button
            type="submit"
            disabled={backupActionId === 'creating'}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors shrink-0 disabled:opacity-60"
          >
            <Cloud className="w-3.5 h-3.5 text-emerald-400" />
            {backupActionId === 'creating' ? 'Guardando...' : 'Crear Respaldo en la Nube'}
          </button>
        </form>

        {backupMessage && (
          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-800">
            {backupMessage}
          </div>
        )}

        {backups.length === 0 ? (
          <div className="p-4 bg-neutral-50 border border-dashed border-neutral-200 rounded-xl text-center text-xs text-neutral-500">
            Todavía no hay puntos de restauración guardados en la nube.
          </div>
        ) : (
          <div className="divide-y divide-neutral-100 border border-neutral-200/80 rounded-xl overflow-hidden">
            {backups.map((b) => (
              <div
                key={b.id}
                className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-neutral-900 truncate">{b.label}</div>
                  <div className="text-[11px] text-neutral-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                    <span>{new Date(b.createdAt).toLocaleString('es-AR')}</span>
                    <span aria-hidden="true">·</span>
                    <span>{b.summary.productsCount} prendas</span>
                    <span>·</span>
                    <span>{b.summary.customersCount} clientes</span>
                    <span>·</span>
                    <span>{b.summary.salesCount} ventas</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {confirmRestoreId === b.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleRestoreCloudBackup(b.id)}
                        disabled={backupActionId === b.id}
                        className="px-2.5 py-1 text-[11px] font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-lg"
                      >
                        {backupActionId === b.id ? 'Restaurando...' : 'Confirmar Restauración'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRestoreId(null)}
                        className="px-2.5 py-1 text-[11px] font-medium text-neutral-600 bg-neutral-100 hover:bg-neutral-200 rounded-lg"
                      >
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setConfirmRestoreId(b.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Restaurar
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCloudBackup(b.id)}
                        disabled={backupActionId === b.id}
                        className="p-1.5 text-neutral-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                        title="Eliminar respaldo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mobile App & External Accounting Integration */}
      <div className="bg-white p-5 rounded-xl border border-neutral-200/90 shadow-xs space-y-5">
        <div className="flex items-center gap-2 pb-3 border-b border-neutral-100">
          <Smartphone className="w-4 h-4 text-emerald-700" />
          <h4 className="text-sm font-bold text-neutral-900">
            Integración con App Móvil y Sistemas de Contabilidad
          </h4>
        </div>

        {/* Accounting Export */}
        <div className="p-4 bg-neutral-50 rounded-xl border border-neutral-200/80 space-y-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-neutral-700" />
            <div className="text-xs font-bold text-neutral-900">
              Exportación Contable (Libro Diario Debe / Haber por Socio)
            </div>
          </div>
          <p className="text-[11px] text-neutral-500">
            Descargá los asientos contables discriminados por socio, cobros de cuenta corriente y movimientos de proveedores para importar en Excel o sistemas contables.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="month"
              value={exportMonth}
              onChange={(e) => setExportMonth(e.target.value)}
              className="text-xs py-1.5 px-2.5 bg-white border border-neutral-200 rounded-lg text-neutral-800"
            />
            <button
              type="button"
              onClick={() => setExportMonth('')}
              className="text-[11px] font-medium text-neutral-600 hover:text-neutral-900 underline"
            >
              Todos los meses
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadAccounting('csv')}
              disabled={exportingAccounting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              Libro Diario CSV
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadAccounting('json')}
              disabled={exportingAccounting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-800 bg-white hover:bg-neutral-100 border border-neutral-200 rounded-lg transition-colors disabled:opacity-60"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              Asientos JSON
            </button>
          </div>
        </div>

        {/* API Tokens */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Key className="w-4 h-4 text-neutral-700" />
              <div className="text-xs font-bold text-neutral-900">
                Llaves de Acceso API (X-API-Key) para App Móvil y Conectores
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleDownloadOpenApi()}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors"
            >
              <FileCode2 className="w-3 h-3" />
              Descargar OpenAPI
            </button>
          </div>

          <form onSubmit={handleCreateToken} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={newTokenName}
              onChange={(e) => setNewTokenName(e.target.value)}
              placeholder="Nombre (ej. App Móvil Android / Estudio Contable)"
              className="sm:col-span-6 text-xs py-2 px-3 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-800"
            />
            <select
              value={newTokenScope}
              onChange={(e) => setNewTokenScope(e.target.value === 'read' ? 'read' : 'read_write')}
              className="sm:col-span-3 text-xs py-2 px-2.5 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-800"
            >
              <option value="read_write">Lectura y Escritura</option>
              <option value="read">Solo Lectura</option>
            </select>
            <button
              type="submit"
              disabled={tokenBusy}
              className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors disabled:opacity-60"
            >
              <Plus className="w-3.5 h-3.5" />
              Generar Llave
            </button>
          </form>

          {createdRawToken && (
            <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl space-y-2">
              <div className="text-xs font-bold text-amber-950">
                Copiá tu nueva llave ahora (solo se muestra una vez por seguridad):
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-[11px] font-mono bg-white px-2.5 py-1.5 rounded-lg border border-amber-200 text-neutral-900 break-all">
                  {createdRawToken}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyText(createdRawToken)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-amber-900 text-white hover:bg-amber-950 rounded-lg shrink-0"
                >
                  {copiedToken ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedToken ? 'Copiada' : 'Copiar'}
                </button>
              </div>
            </div>
          )}

          {apiMessage && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {apiMessage}
            </div>
          )}

          {apiTokens.length > 0 && (
            <div className="divide-y divide-neutral-100 border border-neutral-200/80 rounded-xl overflow-hidden">
              {apiTokens.map((tok) => (
                <div
                  key={tok.id}
                  className="p-3 bg-white flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-neutral-900 truncate">{tok.name}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 bg-neutral-100 text-neutral-700 rounded">
                        {tok.scope === 'read' ? 'Solo lectura' : 'Lectura/Escritura'}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
                      {tok.tokenPrefix} · Creada {new Date(tok.createdAt).toLocaleDateString('es-AR')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRevokeToken(tok.id)}
                    disabled={tokenBusy}
                    className="px-2.5 py-1 text-[11px] font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg shrink-0"
                  >
                    Revocar
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="p-3 bg-neutral-50 border border-neutral-200/80 rounded-xl text-[11px] text-neutral-600 space-y-1">
            <div>
              <span className="font-semibold text-neutral-800">URL Base API REST:</span>{' '}
              <code className="font-mono text-neutral-900">{apiBaseUrl}</code>
            </div>
            <div className="font-mono text-[10px] text-neutral-500">
              Endpoints: GET /summary · GET/POST /products · GET /customers · GET/POST /sales · GET /accounting/journal
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
