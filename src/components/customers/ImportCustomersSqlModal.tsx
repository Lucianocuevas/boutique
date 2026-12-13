import React, { useState, useMemo } from 'react';
import {
  Database,
  Upload,
  X,
  CheckCircle2,
  AlertCircle,
  FileCode2,
  Users,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatCurrency } from '../../utils/formatters';
import {
  autoMapCustomerColumns,
  CustomerTargetField,
  ParsedTableDataset,
  parseNumericFlexible,
  parseSqlOrCsvCustomers,
  pickBestCustomerDatasetIndex,
  TARGET_FIELD_LABELS,
} from '../../utils/sqlCustomerParser';

interface ImportCustomersSqlModalProps {
  onClose: () => void;
}

const SAMPLE_SQL = `INSERT INTO clientes (nombre, apellido, dni, telefono, email, direccion, saldo) VALUES
('María', 'González', '34567890', '1155551234', 'maria@ejemplo.com', 'Av. Cabildo 1450', 18500),
('Carlos', 'Rodríguez', '28901234', '1144449876', 'carlos@ejemplo.com', 'Rivadavia 3210', 0);`;

export const ImportCustomersSqlModal: React.FC<ImportCustomersSqlModalProps> = ({ onClose }) => {
  const { config, importCustomersBulk } = useStore();

  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [datasets, setDatasets] = useState<ParsedTableDataset[]>([]);
  const [selectedTableIdx, setSelectedTableIdx] = useState<number>(0);
  const [columnMapping, setColumnMapping] = useState<CustomerTargetField[]>([]);
  const [duplicateMode, setDuplicateMode] = useState<'skip' | 'update'>('skip');
  const [balanceAllocation, setBalanceAllocation] = useState<'split' | 'partner1' | 'partner2'>('split');

  const [parseError, setParseError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    importedCount: number;
    updatedCount: number;
    skippedCount: number;
  } | null>(null);

  const activeDataset = datasets[selectedTableIdx] || null;

  const analyzeText = (content: string) => {
    setParseError(null);
    setImportResult(null);
    const parsed = parseSqlOrCsvCustomers(content);
    if (parsed.length === 0) {
      setDatasets([]);
      setColumnMapping([]);
      setParseError(
        'No se detectaron sentencias SQL (INSERT INTO / COPY) ni filas CSV válidas. Revisá el contenido del archivo.'
      );
      return;
    }

    const bestIdx = pickBestCustomerDatasetIndex(parsed);
    setDatasets(parsed);
    setSelectedTableIdx(bestIdx);
    const chosen = parsed[bestIdx];
    setColumnMapping(autoMapCustomerColumns(chosen.columns, chosen.rows));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      setRawText(content.length > 300000 ? content.slice(0, 300000) : content);
      analyzeText(content);
    };
    reader.onerror = () => {
      setParseError('No se pudo leer el archivo seleccionado.');
    };
    reader.readAsText(file);
  };

  const handleSelectTable = (idx: number) => {
    setSelectedTableIdx(idx);
    const ds = datasets[idx];
    if (ds) {
      setColumnMapping(autoMapCustomerColumns(ds.columns, ds.rows));
    }
  };

  const handleMappingChange = (colIdx: number, target: CustomerTargetField) => {
    setColumnMapping((prev) => prev.map((v, i) => (i === colIdx ? target : v)));
  };

  const mappedCustomers = useMemo(() => {
    if (!activeDataset) return [];
    return activeDataset.rows
      .map((row) => {
        let firstName = '';
        let lastName = '';
        let dni = '';
        let phone = '';
        let email = '';
        let address = '';
        let notes = '';
        let creditLimit: number | undefined = undefined;
        let currentAccountBalance = 0;

        columnMapping.forEach((field, idx) => {
          const val = (row[idx] || '').trim();
          if (!val || field === 'ignore') return;
          if (field === 'name') firstName = firstName ? `${firstName} ${val}` : val;
          else if (field === 'lastName') lastName = lastName ? `${lastName} ${val}` : val;
          else if (field === 'dni') dni = val;
          else if (field === 'phone') phone = val;
          else if (field === 'email') email = val;
          else if (field === 'address') address = val;
          else if (field === 'notes') notes = val;
          else if (field === 'creditLimit') creditLimit = parseNumericFlexible(val);
          else if (field === 'currentAccountBalance')
            currentAccountBalance = Math.max(0, parseNumericFlexible(val));
        });

        const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();
        return {
          name: fullName,
          dni: dni || 'S/D',
          phone: phone || '-',
          email: email || undefined,
          address: address || undefined,
          notes: notes || undefined,
          creditLimit: creditLimit ?? 150000,
          currentAccountBalance,
        };
      })
      .filter((c) => c.name.length > 0);
  }, [activeDataset, columnMapping]);

  const hasNameColumn = columnMapping.includes('name') || columnMapping.includes('lastName');
  const totalImportedDebt = useMemo(
    () => mappedCustomers.reduce((sum, c) => sum + (c.currentAccountBalance || 0), 0),
    [mappedCustomers]
  );

  const handleConfirmImport = async () => {
    if (mappedCustomers.length === 0) return;
    setIsImporting(true);
    setParseError(null);
    try {
      const result = await importCustomersBulk({
        customers: mappedCustomers,
        duplicateMode,
        balancePartnerAllocation: balanceAllocation,
      });
      setImportResult(result);
    } catch (err: unknown) {
      setParseError(err instanceof Error ? err.message : 'Error al importar clientes.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden my-6 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100 bg-neutral-50/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-neutral-900 text-white rounded-lg">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-neutral-900">
                Importar Base de Datos de Clientes (SQL / CSV)
              </h3>
              <p className="text-[11px] text-neutral-500">
                Subí tu archivo <code className="font-mono">.sql</code> (MySQL, MariaDB, PostgreSQL, SQLite) o pegá tus sentencias <code className="font-mono">INSERT INTO</code> de forma segura.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {importResult ? (
            <div className="py-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-base font-bold text-neutral-900">
                  ¡Base de clientes cargada con éxito!
                </h4>
                <p className="text-xs text-neutral-500 mt-1">
                  Los clientes ya están guardados en tu cuenta y disponibles en el Punto de Venta.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <div className="text-lg font-bold font-mono text-emerald-900">
                    {importResult.importedCount}
                  </div>
                  <div className="text-[11px] text-emerald-700">Nuevos cargados</div>
                </div>
                <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl">
                  <div className="text-lg font-bold font-mono text-indigo-900">
                    {importResult.updatedCount}
                  </div>
                  <div className="text-[11px] text-indigo-700">Actualizados</div>
                </div>
                <div className="p-3 bg-neutral-50 border border-neutral-200 rounded-xl">
                  <div className="text-lg font-bold font-mono text-neutral-700">
                    {importResult.skippedCount}
                  </div>
                  <div className="text-[11px] text-neutral-500">Omitidos</div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors"
              >
                Volver a Clientes
              </button>
            </div>
          ) : (
            <>
              {/* Step 1: Upload or Paste SQL */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <div className="md:col-span-5 space-y-2.5">
                  <label className="block border-2 border-dashed border-neutral-300 hover:border-neutral-500 rounded-xl p-5 text-center cursor-pointer bg-neutral-50/70 transition-colors">
                    <Upload className="w-6 h-6 mx-auto text-neutral-500 mb-2" />
                    <div className="text-xs font-bold text-neutral-900">
                      {fileName ? fileName : 'Seleccionar archivo .SQL o .CSV'}
                    </div>
                    <p className="text-[11px] text-neutral-500 mt-1">
                      Exportado desde phpMyAdmin, MySQL Workbench, HeidiSQL, pgAdmin o Excel
                    </p>
                    <input
                      type="file"
                      accept=".sql,.csv,.txt,.tsv"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setFileName('ejemplo_clientes.sql');
                      setRawText(SAMPLE_SQL);
                      analyzeText(SAMPLE_SQL);
                    }}
                    className="w-full py-1.5 px-3 text-[11px] font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors flex items-center justify-center gap-1.5"
                  >
                    <FileCode2 className="w-3.5 h-3.5" />
                    Probar con ejemplo SQL
                  </button>
                </div>

                <div className="md:col-span-7 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-neutral-800">
                      O pegá el contenido SQL / CSV directamente:
                    </label>
                    <button
                      type="button"
                      onClick={() => analyzeText(rawText)}
                      disabled={!rawText.trim()}
                      className="px-3 py-1 text-[11px] font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg disabled:opacity-40"
                    >
                      Analizar Contenido
                    </button>
                  </div>
                  <textarea
                    rows={5}
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    placeholder="INSERT INTO clientes (nombre, dni, telefono, direccion, saldo) VALUES ('Ana López', '35123456', '1155550000', 'Av. Santa Fe 1200', 0);"
                    className="w-full text-[11px] font-mono p-3 bg-neutral-50 border border-neutral-200 rounded-xl text-neutral-800 focus:outline-hidden focus:ring-2 focus:ring-neutral-900"
                  />
                </div>
              </div>

              {parseError && (
                <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{parseError}</span>
                </div>
              )}

              {/* Step 2: Table Selection & Column Mapping */}
              {activeDataset && (
                <div className="space-y-4 border-t border-neutral-200 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-indigo-700" />
                      <span className="text-xs font-bold text-neutral-900">
                        Mapeo de Columnas — Tabla: <code className="font-mono bg-neutral-100 px-1.5 py-0.5 rounded">{activeDataset.tableName}</code>
                      </span>
                      <span className="text-[11px] text-neutral-500 font-mono">
                        ({activeDataset.rows.length} filas detectadas)
                      </span>
                    </div>

                    {datasets.length > 1 && (
                      <select
                        value={selectedTableIdx}
                        onChange={(e) => handleSelectTable(Number(e.target.value))}
                        className="text-xs py-1.5 px-2.5 bg-neutral-50 border border-neutral-200 rounded-lg font-medium text-neutral-800"
                      >
                        {datasets.map((ds, idx) => (
                          <option key={ds.tableName + idx} value={idx}>
                            Tabla: {ds.tableName} ({ds.rows.length} filas)
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Column Mapping Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 bg-neutral-50 p-3.5 rounded-xl border border-neutral-200/80">
                    {activeDataset.columns.map((col, idx) => (
                      <div key={idx} className="bg-white p-2.5 rounded-lg border border-neutral-200 space-y-1">
                        <div className="flex items-center justify-between gap-1 text-[11px]">
                          <span className="font-mono font-bold text-neutral-800 truncate" title={col}>
                            {col}
                          </span>
                          <ArrowRight className="w-3 h-3 text-neutral-400 shrink-0" />
                        </div>
                        <select
                          value={columnMapping[idx] || 'ignore'}
                          onChange={(e) =>
                            handleMappingChange(idx, e.target.value as CustomerTargetField)
                          }
                          className={`w-full text-[11px] py-1 px-2 rounded border ${
                            columnMapping[idx] && columnMapping[idx] !== 'ignore'
                              ? 'bg-indigo-50/70 border-indigo-300 text-indigo-950 font-semibold'
                              : 'bg-neutral-50 border-neutral-200 text-neutral-500'
                          }`}
                        >
                          {Object.entries(TARGET_FIELD_LABELS).map(([fieldKey, label]) => (
                            <option key={fieldKey} value={fieldKey}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <div className="text-[10px] text-neutral-400 truncate font-mono">
                          Ej: {activeDataset.rows[0]?.[idx] || '(vacío)'}
                        </div>
                      </div>
                    ))}
                  </div>

                  {!hasNameColumn && (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                      Seleccioná qué columna corresponde al <strong>Nombre</strong> del cliente para poder importar.
                    </div>
                  )}

                  {/* Options: Duplicate handling & Balance attribution */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 space-y-1.5">
                      <label className="text-[11px] font-bold text-neutral-800 block">
                        Si un cliente ya existe (mismo DNI o Nombre)
                      </label>
                      <select
                        value={duplicateMode}
                        onChange={(e) =>
                          setDuplicateMode(e.target.value === 'update' ? 'update' : 'skip')
                        }
                        className="w-full text-xs py-1.5 px-2.5 bg-white border border-neutral-200 rounded-lg text-neutral-800"
                      >
                        <option value="skip">Omitir duplicado (mantener datos actuales)</option>
                        <option value="update">Actualizar teléfono, dirección y notas</option>
                      </select>
                    </div>

                    <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 space-y-1.5">
                      <label className="text-[11px] font-bold text-neutral-800 block">
                        Si hay saldos de deuda importados ({formatCurrency(totalImportedDebt, config.currency)})
                      </label>
                      <select
                        value={balanceAllocation}
                        onChange={(e) =>
                          setBalanceAllocation(
                            e.target.value === 'partner1' || e.target.value === 'partner2'
                              ? e.target.value
                              : 'split'
                          )
                        }
                        className="w-full text-xs py-1.5 px-2.5 bg-white border border-neutral-200 rounded-lg text-neutral-800"
                      >
                        <option value="split">
                          Dividir 50% / 50% ({config.partner1.name} y {config.partner2.name})
                        </option>
                        <option value="partner1">Asignar deuda inicial a {config.partner1.name}</option>
                        <option value="partner2">Asignar deuda inicial a {config.partner2.name}</option>
                      </select>
                    </div>
                  </div>

                  {/* Preview Table */}
                  {mappedCustomers.length > 0 && (
                    <div className="border border-neutral-200 rounded-xl overflow-hidden">
                      <div className="px-3.5 py-2 bg-neutral-50 border-b border-neutral-200 text-[11px] font-bold text-neutral-700 flex items-center justify-between">
                        <span>Vista Previa (primeros {Math.min(6, mappedCustomers.length)} de {mappedCustomers.length} clientes válidos)</span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-[11px]">
                          <thead className="bg-white text-neutral-500 border-b border-neutral-100 uppercase text-[10px]">
                            <tr>
                              <th className="py-2 px-3">Nombre</th>
                              <th className="py-2 px-3">DNI / CUIT</th>
                              <th className="py-2 px-3">Teléfono</th>
                              <th className="py-2 px-3">Dirección</th>
                              <th className="py-2 px-3 text-right">Saldo Deudor</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-100">
                            {mappedCustomers.slice(0, 6).map((c, i) => (
                              <tr key={i} className="hover:bg-neutral-50">
                                <td className="py-2 px-3 font-semibold text-neutral-900">{c.name}</td>
                                <td className="py-2 px-3 font-mono text-neutral-600">{c.dni}</td>
                                <td className="py-2 px-3 font-mono text-neutral-600">{c.phone}</td>
                                <td className="py-2 px-3 text-neutral-500 truncate max-w-[160px]">
                                  {c.address || '-'}
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-bold text-neutral-900">
                                  {formatCurrency(c.currentAccountBalance, config.currency)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {!importResult && (
          <div className="px-6 py-4 border-t border-neutral-100 bg-neutral-50/70 flex items-center justify-between gap-3 shrink-0">
            <span className="text-[11px] text-neutral-500">
              {mappedCustomers.length > 0
                ? `Listo para importar ${mappedCustomers.length} cliente(s) a la nube.`
                : 'Cargá o pegá un archivo SQL para comenzar.'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isImporting || !hasNameColumn || mappedCustomers.length === 0}
                onClick={() => void handleConfirmImport()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg shadow-xs disabled:opacity-40"
              >
                {isImporting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Importando...
                  </>
                ) : (
                  <>
                    <Database className="w-3.5 h-3.5 text-emerald-400" />
                    Importar {mappedCustomers.length > 0 ? `${mappedCustomers.length} Clientes` : ''}
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
