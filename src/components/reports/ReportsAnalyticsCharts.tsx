import React, { useMemo, useState, useEffect } from 'react';
import { BarChart3, Users, ShoppingBag, ArrowUpRight, ArrowDownRight, Minus, CalendarRange } from 'lucide-react';
import { AppConfig, Sale } from '../../types';
import { formatCurrency, getMonthName } from '../../utils/formatters';

interface ReportsAnalyticsChartsProps {
  config: AppConfig;
  sales: Sale[];
  selectedMonth: string;
  availableMonths: string[];
}

const SHORT_MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const formatCompactMoney = (val: number, currency: string): string => {
  if (val >= 1_000_000) {
    const m = val / 1_000_000;
    return `${currency}${m >= 10 ? Math.round(m) : m.toFixed(1)}M`;
  }
  if (val >= 1_000) {
    return `${currency}${Math.round(val / 1_000)}k`;
  }
  return `${currency}${Math.round(val)}`;
};

const getPrevMonth = (yearMonth: string): string => {
  const [yStr, mStr] = yearMonth.split('-');
  let y = parseInt(yStr, 10);
  let m = parseInt(mStr, 10) - 1;
  if (m <= 0) {
    m = 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
};

const computePctDelta = (current: number, previous: number): number | null => {
  if (previous === 0) {
    return current > 0 ? 100 : null;
  }
  return ((current - previous) / previous) * 100;
};

interface DeltaBadgeProps {
  current: number;
  previous: number;
}

const DeltaIndicator: React.FC<DeltaBadgeProps> = ({ current, previous }) => {
  const pct = computePctDelta(current, previous);
  if (pct === null) {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-mono text-neutral-400">
        <Minus className="w-3 h-3" />
        Sin base previa
      </span>
    );
  }
  const rounded = Math.round(pct * 10) / 10;
  if (rounded > 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-mono font-semibold text-emerald-700 tabular-nums">
        <ArrowUpRight className="w-3.5 h-3.5" />+{rounded}%
      </span>
    );
  }
  if (rounded < 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-mono font-semibold text-red-600 tabular-nums">
        <ArrowDownRight className="w-3.5 h-3.5" />
        {rounded}%
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 text-[11px] font-mono font-medium text-neutral-500 tabular-nums">
      0%
    </span>
  );
};

export const ReportsAnalyticsCharts: React.FC<ReportsAnalyticsChartsProps> = ({
  config,
  sales,
  selectedMonth,
  availableMonths,
}) => {
  const selectedYear = selectedMonth.slice(0, 4);

  // Ranking controls
  const [rankingScope, setRankingScope] = useState<'month' | 'year' | 'all'>('month');
  const [partnerFilter, setPartnerFilter] = useState<'all' | 'partner1' | 'partner2'>('all');
  const [productMetric, setProductMetric] = useState<'revenue' | 'units'>('revenue');
  const [customerMetric, setCustomerMetric] = useState<'revenue' | 'tickets'>('revenue');
  const [includeWalkIn, setIncludeWalkIn] = useState<boolean>(false);
  const [hoveredProductIdx, setHoveredProductIdx] = useState<number | null>(null);
  const [hoveredCustomerIdx, setHoveredCustomerIdx] = useState<number | null>(null);

  // Comparison mode controls
  const [compareTab, setCompareTab] = useState<'mom' | 'yoy'>('mom');

  // All month options for MoM (include prev month of selectedMonth even if 0 sales)
  const monthOptions = useMemo(() => {
    const set = new Set<string>(availableMonths);
    set.add(selectedMonth);
    set.add(getPrevMonth(selectedMonth));
    // Add all 12 months of selectedYear and previous year for complete comparison flexibility
    const y = parseInt(selectedYear, 10);
    for (let m = 1; m <= 12; m++) {
      set.add(`${y}-${String(m).padStart(2, '0')}`);
    }
    return Array.from(set).sort().reverse();
  }, [availableMonths, selectedMonth, selectedYear]);

  const [momMonthA, setMomMonthA] = useState<string>(selectedMonth);
  const [momMonthB, setMomMonthB] = useState<string>(getPrevMonth(selectedMonth));
  const [hoveredMomMetricIdx, setHoveredMomMetricIdx] = useState<number | null>(null);

  useEffect(() => {
    setMomMonthA(selectedMonth);
    setMomMonthB(getPrevMonth(selectedMonth));
  }, [selectedMonth]);

  // Available years for YoY
  const availableYears = useMemo(() => {
    const set = new Set<string>();
    const curYear = new Date().getFullYear();
    set.add(String(curYear));
    set.add(String(curYear - 1));
    set.add(selectedYear);
    set.add(String(parseInt(selectedYear, 10) - 1));
    sales.forEach((s) => {
      if (s.date && s.date.length >= 4) {
        set.add(s.date.slice(0, 4));
      }
    });
    return Array.from(set).sort().reverse();
  }, [sales, selectedYear]);

  const [yoyYearA, setYoyYearA] = useState<string>(selectedYear);
  const [yoyYearB, setYoyYearB] = useState<string>(String(parseInt(selectedYear, 10) - 1));
  const [activeYoyMonthIdx, setActiveYoyMonthIdx] = useState<number | null>(null);

  useEffect(() => {
    setYoyYearA(selectedYear);
    setYoyYearB(String(parseInt(selectedYear, 10) - 1));
  }, [selectedYear]);

  // Scoped sales for Rankings
  const scopedSales = useMemo(() => {
    if (rankingScope === 'month') {
      return sales.filter((s) => s.date.startsWith(selectedMonth));
    }
    if (rankingScope === 'year') {
      return sales.filter((s) => s.date.startsWith(selectedYear));
    }
    return sales;
  }, [sales, rankingScope, selectedMonth, selectedYear]);

  // 1. TOP PRODUCTS AGGREGATION
  const topProductsData = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        sku: string;
        sizeColor: string;
        partnerId: 'partner1' | 'partner2';
        units: number;
        revenue: number;
        cost: number;
      }
    >();

    scopedSales.forEach((s) => {
      s.items.forEach((item) => {
        if (partnerFilter !== 'all' && item.partnerId !== partnerFilter) return;
        const key = item.productId || `${item.sku}-${item.productName}`;
        const existing = map.get(key);
        if (existing) {
          existing.units += item.quantity;
          existing.revenue += item.subtotal;
          existing.cost += item.unitCost * item.quantity;
        } else {
          map.set(key, {
            key,
            name: item.productName,
            sku: item.sku,
            sizeColor: `${item.size}/${item.color}`,
            partnerId: item.partnerId,
            units: item.quantity,
            revenue: item.subtotal,
            cost: item.unitCost * item.quantity,
          });
        }
      });
    });

    const list = Array.from(map.values());
    list.sort((a, b) =>
      productMetric === 'revenue' ? b.revenue - a.revenue : b.units - a.units
    );

    const totalRevenue = list.reduce((acc, p) => acc + p.revenue, 0);
    const totalUnits = list.reduce((acc, p) => acc + p.units, 0);
    const top = list.slice(0, 8);
    const maxVal = top.reduce(
      (max, item) => Math.max(max, productMetric === 'revenue' ? item.revenue : item.units),
      0
    );

    return { items: top, maxVal, totalRevenue, totalUnits };
  }, [scopedSales, partnerFilter, productMetric]);

  // 2. TOP CUSTOMERS AGGREGATION
  const hasRegisteredSalesInScope = useMemo(
    () => scopedSales.some((s) => Boolean(s.customerId)),
    [scopedSales]
  );

  const effectiveIncludeWalkIn = includeWalkIn || !hasRegisteredSalesInScope;

  const topCustomersData = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        isWalkIn: boolean;
        revenue: number;
        tickets: number;
        itemsCount: number;
      }
    >();

    scopedSales.forEach((s) => {
      const isWalkIn = !s.customerId;
      if (!effectiveIncludeWalkIn && isWalkIn) return;

      const key = s.customerId || `walkin-${s.customerName}`;
      const itemsCount = s.items.reduce((acc, it) => acc + it.quantity, 0);
      const existing = map.get(key);
      if (existing) {
        existing.revenue += s.totalAmount;
        existing.tickets += 1;
        existing.itemsCount += itemsCount;
      } else {
        map.set(key, {
          key,
          name: s.customerName,
          isWalkIn,
          revenue: s.totalAmount,
          tickets: 1,
          itemsCount,
        });
      }
    });

    const list = Array.from(map.values());
    list.sort((a, b) =>
      customerMetric === 'revenue' ? b.revenue - a.revenue : b.tickets - a.tickets
    );

    const totalRevenue = list.reduce((acc, c) => acc + c.revenue, 0);
    const totalTickets = list.reduce((acc, c) => acc + c.tickets, 0);
    const top = list.slice(0, 8);
    const maxVal = top.reduce(
      (max, item) => Math.max(max, customerMetric === 'revenue' ? item.revenue : item.tickets),
      0
    );

    return { items: top, maxVal, totalRevenue, totalTickets };
  }, [scopedSales, effectiveIncludeWalkIn, customerMetric]);

  // 3. MONTH-OVER-MONTH (MoM) COMPUTATION
  const computeMonthStats = (monthStr: string) => {
    const list = sales.filter((s) => s.date.startsWith(monthStr));
    let revenue = 0;
    let cost = 0;
    let p1Sales = 0;
    let p2Sales = 0;
    let units = 0;
    list.forEach((s) => {
      revenue += s.totalAmount;
      cost += s.totalCost;
      p1Sales += s.partner1Subtotal;
      p2Sales += s.partner2Subtotal;
      s.items.forEach((it) => {
        units += it.quantity;
      });
    });
    const profit = revenue - cost;
    const tickets = list.length;
    const avgTicket = tickets > 0 ? revenue / tickets : 0;
    return { revenue, cost, profit, p1Sales, p2Sales, tickets, avgTicket, units };
  };

  const momStatsA = useMemo(() => computeMonthStats(momMonthA), [sales, momMonthA]);
  const momStatsB = useMemo(() => computeMonthStats(momMonthB), [sales, momMonthB]);

  const momChartMetrics = useMemo(
    () => [
      { label: 'Facturación', valA: momStatsA.revenue, valB: momStatsB.revenue },
      { label: 'Ganancia Bruta', valA: momStatsA.profit, valB: momStatsB.profit },
      { label: config.partner1.name, valA: momStatsA.p1Sales, valB: momStatsB.p1Sales },
      { label: config.partner2.name, valA: momStatsA.p2Sales, valB: momStatsB.p2Sales },
    ],
    [momStatsA, momStatsB, config.partner1.name, config.partner2.name]
  );

  const momChartMax = useMemo(() => {
    const rawMax = momChartMetrics.reduce(
      (max, m) => Math.max(max, m.valA, m.valB),
      0
    );
    return rawMax > 0 ? rawMax * 1.15 : 100000;
  }, [momChartMetrics]);

  // 4. YEAR-OVER-YEAR (YoY) COMPUTATION
  const yoyData = useMemo(() => {
    const months = SHORT_MONTHS.map((label, idx) => {
      const mCode = String(idx + 1).padStart(2, '0');
      const prefixA = `${yoyYearA}-${mCode}`;
      const prefixB = `${yoyYearB}-${mCode}`;

      let revA = 0;
      let profitA = 0;
      let ticketsA = 0;
      let p1A = 0;
      let p2A = 0;

      let revB = 0;
      let profitB = 0;
      let ticketsB = 0;
      let p1B = 0;
      let p2B = 0;

      sales.forEach((s) => {
        if (s.date.startsWith(prefixA)) {
          revA += s.totalAmount;
          profitA += s.totalAmount - s.totalCost;
          ticketsA += 1;
          p1A += s.partner1Subtotal;
          p2A += s.partner2Subtotal;
        } else if (s.date.startsWith(prefixB)) {
          revB += s.totalAmount;
          profitB += s.totalAmount - s.totalCost;
          ticketsB += 1;
          p1B += s.partner1Subtotal;
          p2B += s.partner2Subtotal;
        }
      });

      return { label, revA, profitA, ticketsA, p1A, p2A, revB, profitB, ticketsB, p1B, p2B };
    });

    const totals = months.reduce(
      (acc, m) => ({
        revA: acc.revA + m.revA,
        profitA: acc.profitA + m.profitA,
        ticketsA: acc.ticketsA + m.ticketsA,
        p1A: acc.p1A + m.p1A,
        p2A: acc.p2A + m.p2A,
        revB: acc.revB + m.revB,
        profitB: acc.profitB + m.profitB,
        ticketsB: acc.ticketsB + m.ticketsB,
        p1B: acc.p1B + m.p1B,
        p2B: acc.p2B + m.p2B,
      }),
      { revA: 0, profitA: 0, ticketsA: 0, p1A: 0, p2A: 0, revB: 0, profitB: 0, ticketsB: 0, p1B: 0, p2B: 0 }
    );

    const maxMonthRev = months.reduce((max, m) => Math.max(max, m.revA, m.revB), 0);
    return {
      months,
      totals,
      chartMax: maxMonthRev > 0 ? maxMonthRev * 1.15 : 100000,
    };
  }, [sales, yoyYearA, yoyYearB]);

  const activeYoyMonth =
    activeYoyMonthIdx !== null ? yoyData.months[activeYoyMonthIdx] : null;

  return (
    <div className="space-y-6">
      {/* SECTION 1: TOP PRODUCTS & TOP CUSTOMERS CHARTS */}
      <div className="bg-white rounded-xl border border-neutral-200/90 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-neutral-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-neutral-100 rounded-lg text-neutral-800">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-neutral-900">
                Gráficos de Ranking: Prendas y Clientes
              </h4>
              <p className="text-xs text-neutral-500">
                Productos más vendidos y clientes con mayor volumen de compra
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Scope Filter */}
            <div className="inline-flex items-center gap-1 p-0.5 bg-neutral-100 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setRankingScope('month')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                  rankingScope === 'month'
                    ? 'bg-white text-neutral-900 shadow-2xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {getMonthName(selectedMonth)}
              </button>
              <button
                type="button"
                onClick={() => setRankingScope('year')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                  rankingScope === 'year'
                    ? 'bg-white text-neutral-900 shadow-2xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                Año {selectedYear}
              </button>
              <button
                type="button"
                onClick={() => setRankingScope('all')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                  rankingScope === 'all'
                    ? 'bg-white text-neutral-900 shadow-2xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                Histórico
              </button>
            </div>

            {/* Partner Filter */}
            <div className="inline-flex items-center gap-1 p-0.5 bg-neutral-100 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setPartnerFilter('all')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                  partnerFilter === 'all'
                    ? 'bg-white text-neutral-900 shadow-2xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => setPartnerFilter('partner1')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                  partnerFilter === 'partner1'
                    ? 'bg-white text-indigo-900 shadow-2xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {config.partner1.name}
              </button>
              <button
                type="button"
                onClick={() => setPartnerFilter('partner2')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                  partnerFilter === 'partner2'
                    ? 'bg-white text-emerald-900 shadow-2xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {config.partner2.name}
              </button>
            </div>
          </div>
        </div>

        {/* 2-Column Ranking Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* LEFT: TOP PRODUCTS HORIZONTAL BAR CHART */}
          <div className="border border-neutral-200/80 rounded-xl p-4 space-y-3 bg-neutral-50/30">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-200/70">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-neutral-700" />
                <div>
                  <h5 className="text-xs font-bold text-neutral-900">Productos Más Vendidos</h5>
                  <span className="text-[11px] text-neutral-500 font-mono tabular-nums">
                    {topProductsData.totalUnits} prendas ·{' '}
                    {formatCurrency(topProductsData.totalRevenue, config.currency)}
                  </span>
                </div>
              </div>

              <div className="inline-flex items-center gap-1 p-0.5 bg-neutral-100 rounded-md text-[11px]">
                <button
                  type="button"
                  onClick={() => setProductMetric('revenue')}
                  className={`px-2 py-1 rounded font-medium whitespace-nowrap ${
                    productMetric === 'revenue'
                      ? 'bg-white text-neutral-900 shadow-2xs'
                      : 'text-neutral-600'
                  }`}
                >
                  Facturación ($)
                </button>
                <button
                  type="button"
                  onClick={() => setProductMetric('units')}
                  className={`px-2 py-1 rounded font-medium whitespace-nowrap ${
                    productMetric === 'units'
                      ? 'bg-white text-neutral-900 shadow-2xs'
                      : 'text-neutral-600'
                  }`}
                >
                  Unidades
                </button>
              </div>
            </div>

            {topProductsData.items.length === 0 ? (
              <div className="py-12 text-center text-xs text-neutral-400">
                No hay ventas de prendas registradas en el período seleccionado.
              </div>
            ) : (
              <div className="space-y-2.5">
                {topProductsData.items.map((prod, idx) => {
                  const val = productMetric === 'revenue' ? prod.revenue : prod.units;
                  const widthPct =
                    topProductsData.maxVal > 0 ? Math.max(4, (val / topProductsData.maxVal) * 100) : 0;
                  const sharePct =
                    topProductsData.totalRevenue > 0
                      ? Math.round((prod.revenue / topProductsData.totalRevenue) * 100)
                      : 0;
                  const profit = prod.revenue - prod.cost;
                  const isHovered = hoveredProductIdx === idx;

                  return (
                    <div
                      key={prod.key}
                      onMouseEnter={() => setHoveredProductIdx(idx)}
                      onMouseLeave={() => setHoveredProductIdx(null)}
                      className={`p-2 rounded-lg transition-colors ${
                        isHovered ? 'bg-white border border-neutral-200' : 'border border-transparent'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
                        <div className="flex items-baseline gap-2 min-w-0">
                          <span className="font-mono text-[10px] font-bold text-neutral-400 w-4 shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="font-semibold text-neutral-900 truncate">{prod.name}</span>
                          <span
                            className={`text-[10px] font-medium shrink-0 ${
                              prod.partnerId === 'partner1' ? 'text-indigo-700' : 'text-emerald-700'
                            }`}
                          >
                            {prod.partnerId === 'partner1' ? config.partner1.name : config.partner2.name}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] font-bold text-neutral-900 tabular-nums shrink-0 whitespace-nowrap">
                          {prod.units} u. · {formatCurrency(prod.revenue, config.currency)}
                        </div>
                      </div>

                      <div className="w-full h-2.5 bg-neutral-200/70 rounded-sm overflow-hidden">
                        <div
                          className={`h-full rounded-sm transition-all duration-300 ${
                            prod.partnerId === 'partner1' ? 'bg-indigo-600' : 'bg-emerald-600'
                          }`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-neutral-500 mt-1 font-mono tabular-nums">
                        <span>
                          {prod.sku} · {prod.sizeColor}
                        </span>
                        <span>
                          {sharePct}% del total · Ganancia: {formatCurrency(profit, config.currency)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT: TOP CUSTOMERS HORIZONTAL BAR CHART */}
          <div className="border border-neutral-200/80 rounded-xl p-4 space-y-3 bg-neutral-50/30">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-200/70">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-neutral-700" />
                <div>
                  <h5 className="text-xs font-bold text-neutral-900">Clientes con Más Ventas</h5>
                  <span className="text-[11px] text-neutral-500 font-mono tabular-nums">
                    {topCustomersData.totalTickets} compras ·{' '}
                    {formatCurrency(topCustomersData.totalRevenue, config.currency)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {hasRegisteredSalesInScope && (
                  <button
                    type="button"
                    onClick={() => setIncludeWalkIn((v) => !v)}
                    className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
                      includeWalkIn
                        ? 'bg-neutral-900 text-white border-neutral-900'
                        : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-100'
                    }`}
                    title="Incluir ventas sin cliente asignado (Consumidor Final)"
                  >
                    {includeWalkIn ? 'Inc. Mostrador' : 'Solo Registrados'}
                  </button>
                )}

                <div className="inline-flex items-center gap-1 p-0.5 bg-neutral-100 rounded-md text-[11px]">
                  <button
                    type="button"
                    onClick={() => setCustomerMetric('revenue')}
                    className={`px-2 py-1 rounded font-medium whitespace-nowrap ${
                      customerMetric === 'revenue'
                        ? 'bg-white text-neutral-900 shadow-2xs'
                        : 'text-neutral-600'
                    }`}
                  >
                    Monto ($)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomerMetric('tickets')}
                    className={`px-2 py-1 rounded font-medium whitespace-nowrap ${
                      customerMetric === 'tickets'
                        ? 'bg-white text-neutral-900 shadow-2xs'
                        : 'text-neutral-600'
                    }`}
                  >
                    Compras
                  </button>
                </div>
              </div>
            </div>

            {topCustomersData.items.length === 0 ? (
              <div className="py-12 text-center text-xs text-neutral-400">
                No hay compras de clientes registradas en este período.
              </div>
            ) : (
              <div className="space-y-2.5">
                {topCustomersData.items.map((cust, idx) => {
                  const val = customerMetric === 'revenue' ? cust.revenue : cust.tickets;
                  const widthPct =
                    topCustomersData.maxVal > 0 ? Math.max(4, (val / topCustomersData.maxVal) * 100) : 0;
                  const sharePct =
                    topCustomersData.totalRevenue > 0
                      ? Math.round((cust.revenue / topCustomersData.totalRevenue) * 100)
                      : 0;
                  const avgTicket = cust.tickets > 0 ? cust.revenue / cust.tickets : 0;
                  const isHovered = hoveredCustomerIdx === idx;

                  return (
                    <div
                      key={cust.key}
                      onMouseEnter={() => setHoveredCustomerIdx(idx)}
                      onMouseLeave={() => setHoveredCustomerIdx(null)}
                      className={`p-2 rounded-lg transition-colors ${
                        isHovered ? 'bg-white border border-neutral-200' : 'border border-transparent'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
                        <div className="flex items-baseline gap-2 min-w-0">
                          <span className="font-mono text-[10px] font-bold text-neutral-400 w-4 shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="font-semibold text-neutral-900 truncate">{cust.name}</span>
                        </div>
                        <div className="font-mono text-[11px] font-bold text-neutral-900 tabular-nums shrink-0 whitespace-nowrap">
                          {cust.tickets} {cust.tickets === 1 ? 'compra' : 'compras'} ·{' '}
                          {formatCurrency(cust.revenue, config.currency)}
                        </div>
                      </div>

                      <div className="w-full h-2.5 bg-neutral-200/70 rounded-sm overflow-hidden">
                        <div
                          className={`h-full rounded-sm transition-all duration-300 ${
                            cust.isWalkIn ? 'bg-neutral-500' : 'bg-slate-900'
                          }`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-neutral-500 mt-1 font-mono tabular-nums">
                        <span>{cust.itemsCount} prendas llevadas</span>
                        <span>
                          {sharePct}% · Ticket prom.: {formatCurrency(avgTicket, config.currency)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 2: MONTH-OVER-MONTH & YEAR-OVER-YEAR COMPARISONS */}
      <div className="bg-white rounded-xl border border-neutral-200/90 p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-neutral-100 rounded-lg text-neutral-800">
              <CalendarRange className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-neutral-900">
                Comparativa de Evolución: Mes a Mes y Año a Año
              </h4>
              <p className="text-xs text-neutral-500">
                Compare rendimiento comercial, ganancias y participación por socio entre períodos
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-neutral-100 rounded-lg text-xs self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setCompareTab('mom')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                compareTab === 'mom'
                  ? 'bg-white text-neutral-900 shadow-2xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              Mes a Mes
            </button>
            <button
              type="button"
              onClick={() => setCompareTab('yoy')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                compareTab === 'yoy'
                  ? 'bg-white text-neutral-900 shadow-2xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              Año a Año
            </button>
          </div>
        </div>

        {/* TAB A: MONTH OVER MONTH */}
        {compareTab === 'mom' && (
          <div className="space-y-5">
            {/* Period Pickers */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-neutral-50 p-3 rounded-lg border border-neutral-200/80">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="inline-block w-3 h-3 rounded-xs bg-slate-900 shrink-0" />
                  <label className="font-semibold text-neutral-700 whitespace-nowrap">
                    Mes Principal:
                  </label>
                  <select
                    value={momMonthA}
                    onChange={(e) => setMomMonthA(e.target.value)}
                    className="py-1.5 px-2.5 bg-white border border-neutral-200 rounded-md font-medium text-neutral-900 text-xs"
                  >
                    {monthOptions.map((m) => (
                      <option key={`a-${m}`} value={m}>
                        {getMonthName(m)}
                      </option>
                    ))}
                  </select>
                </div>

                <span className="text-neutral-400 font-semibold">vs</span>

                <div className="flex items-center gap-2">
                  <span className="inline-block w-3 h-3 rounded-xs bg-slate-400 shrink-0" />
                  <label className="font-semibold text-neutral-700 whitespace-nowrap">
                    Comparar con:
                  </label>
                  <select
                    value={momMonthB}
                    onChange={(e) => setMomMonthB(e.target.value)}
                    className="py-1.5 px-2.5 bg-white border border-neutral-200 rounded-md font-medium text-neutral-900 text-xs"
                  >
                    {monthOptions.map((m) => (
                      <option key={`b-${m}`} value={m}>
                        {getMonthName(m)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMomMonthB(getPrevMonth(momMonthA))}
                className="text-[11px] font-medium text-neutral-600 hover:text-neutral-900 underline whitespace-nowrap"
              >
                Usar mes inmediatamente anterior
              </button>
            </div>

            {/* 4 MoM Delta KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl border border-neutral-200 bg-white space-y-1">
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span>Facturación</span>
                  <DeltaIndicator current={momStatsA.revenue} previous={momStatsB.revenue} />
                </div>
                <div className="text-lg font-bold font-mono tabular-nums text-neutral-900">
                  {formatCurrency(momStatsA.revenue, config.currency)}
                </div>
                <div className="text-[11px] text-neutral-500 font-mono tabular-nums">
                  {getMonthName(momMonthB)}: {formatCurrency(momStatsB.revenue, config.currency)}
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-neutral-200 bg-white space-y-1">
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span>Ganancia Bruta</span>
                  <DeltaIndicator current={momStatsA.profit} previous={momStatsB.profit} />
                </div>
                <div className="text-lg font-bold font-mono tabular-nums text-emerald-700">
                  {formatCurrency(momStatsA.profit, config.currency)}
                </div>
                <div className="text-[11px] text-neutral-500 font-mono tabular-nums">
                  {getMonthName(momMonthB)}: {formatCurrency(momStatsB.profit, config.currency)}
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-neutral-200 bg-white space-y-1">
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span>Tickets y Prendas</span>
                  <DeltaIndicator current={momStatsA.tickets} previous={momStatsB.tickets} />
                </div>
                <div className="text-lg font-bold font-mono tabular-nums text-neutral-900">
                  {momStatsA.tickets} <span className="text-xs font-normal text-neutral-500">({momStatsA.units} u.)</span>
                </div>
                <div className="text-[11px] text-neutral-500 font-mono tabular-nums">
                  Previo: {momStatsB.tickets} tickets ({momStatsB.units} u.)
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-neutral-200 bg-white space-y-1">
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span>Ticket Promedio</span>
                  <DeltaIndicator current={momStatsA.avgTicket} previous={momStatsB.avgTicket} />
                </div>
                <div className="text-lg font-bold font-mono tabular-nums text-neutral-900">
                  {formatCurrency(momStatsA.avgTicket, config.currency)}
                </div>
                <div className="text-[11px] text-neutral-500 font-mono tabular-nums">
                  Previo: {formatCurrency(momStatsB.avgTicket, config.currency)}
                </div>
              </div>
            </div>

            {/* Grouped Bar SVG Chart for MoM */}
            <div className="border border-neutral-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-neutral-900">
                  Comparativo Directo: {getMonthName(momMonthA)} vs {getMonthName(momMonthB)}
                </span>
                <div className="flex items-center gap-4 text-[11px] text-neutral-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-slate-900" />
                    {getMonthName(momMonthA)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-slate-400" />
                    {getMonthName(momMonthB)}
                  </span>
                </div>
              </div>

              {hoveredMomMetricIdx !== null && (
                <div className="px-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-lg text-xs flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
                  <span className="font-sans font-semibold text-neutral-900">
                    {momChartMetrics[hoveredMomMetricIdx].label}
                  </span>
                  <div className="flex items-center gap-3">
                    <span>
                      {getMonthName(momMonthA)}:{' '}
                      <strong>
                        {formatCurrency(momChartMetrics[hoveredMomMetricIdx].valA, config.currency)}
                      </strong>
                    </span>
                    <span className="text-neutral-500">
                      {getMonthName(momMonthB)}:{' '}
                      {formatCurrency(momChartMetrics[hoveredMomMetricIdx].valB, config.currency)}
                    </span>
                    <DeltaIndicator
                      current={momChartMetrics[hoveredMomMetricIdx].valA}
                      previous={momChartMetrics[hoveredMomMetricIdx].valB}
                    />
                  </div>
                </div>
              )}

              <div className="w-full overflow-x-auto">
                <svg
                  viewBox="0 0 680 230"
                  className="w-full min-w-[460px] h-56 select-none"
                  role="img"
                  aria-label="Gráfico comparativo mes a mes"
                >
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                    const y = 185 - ratio * 155;
                    const val = momChartMax * ratio;
                    return (
                      <g key={idx}>
                        <line
                          x1={64}
                          y1={y}
                          x2={660}
                          y2={y}
                          stroke="#e5e7eb"
                          strokeDasharray={ratio === 0 ? undefined : '3 3'}
                        />
                        <text
                          x={56}
                          y={y + 4}
                          textAnchor="end"
                          className="fill-neutral-400 text-[10px] font-mono"
                        >
                          {formatCompactMoney(val, config.currency)}
                        </text>
                      </g>
                    );
                  })}

                  {momChartMetrics.map((m, idx) => {
                    const groupWidth = 140;
                    const groupX = 85 + idx * groupWidth;
                    const barW = 36;
                    const hA = Math.max(m.valA > 0 ? 3 : 0, (m.valA / momChartMax) * 155);
                    const hB = Math.max(m.valB > 0 ? 3 : 0, (m.valB / momChartMax) * 155);
                    const yA = 185 - hA;
                    const yB = 185 - hB;

                    return (
                      <g
                        key={m.label}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredMomMetricIdx(idx)}
                        onMouseLeave={() => setHoveredMomMetricIdx(null)}
                      >
                        <rect
                          x={groupX}
                          y={yA}
                          width={barW}
                          height={hA}
                          rx={3}
                          fill={hoveredMomMetricIdx === idx ? '#1e293b' : '#0f172a'}
                        />
                        <rect
                          x={groupX + barW + 8}
                          y={yB}
                          width={barW}
                          height={hB}
                          rx={3}
                          fill={hoveredMomMetricIdx === idx ? '#64748b' : '#94a3b8'}
                        />
                        <text
                          x={groupX + barW + 4}
                          y={206}
                          textAnchor="middle"
                          className="fill-neutral-700 text-[11px] font-sans font-medium"
                        >
                          {m.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          </div>
        )}

        {/* TAB B: YEAR OVER YEAR */}
        {compareTab === 'yoy' && (
          <div className="space-y-5">
            {/* Year Pickers */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-neutral-50 p-3 rounded-lg border border-neutral-200/80">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="inline-block w-3 h-3 rounded-xs bg-indigo-700 shrink-0" />
                  <label className="font-semibold text-neutral-700 whitespace-nowrap">
                    Año Principal:
                  </label>
                  <select
                    value={yoyYearA}
                    onChange={(e) => setYoyYearA(e.target.value)}
                    className="py-1.5 px-2.5 bg-white border border-neutral-200 rounded-md font-mono font-semibold text-neutral-900 text-xs"
                  >
                    {availableYears.map((y) => (
                      <option key={`ya-${y}`} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <span className="text-neutral-400 font-semibold">vs</span>

                <div className="flex items-center gap-2">
                  <span className="inline-block w-3 h-3 rounded-xs bg-slate-300 shrink-0" />
                  <label className="font-semibold text-neutral-700 whitespace-nowrap">
                    Año de Comparación:
                  </label>
                  <select
                    value={yoyYearB}
                    onChange={(e) => setYoyYearB(e.target.value)}
                    className="py-1.5 px-2.5 bg-white border border-neutral-200 rounded-md font-mono font-semibold text-neutral-900 text-xs"
                  >
                    {availableYears.map((y) => (
                      <option key={`yb-${y}`} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <span className="text-[11px] text-neutral-500">
                Pase el cursor o toque un mes en el gráfico para ver el detalle
              </span>
            </div>

            {/* 4 YoY Summary KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl border border-neutral-200 bg-white space-y-1">
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span>Facturación {yoyYearA}</span>
                  <DeltaIndicator current={yoyData.totals.revA} previous={yoyData.totals.revB} />
                </div>
                <div className="text-lg font-bold font-mono tabular-nums text-neutral-900">
                  {formatCurrency(yoyData.totals.revA, config.currency)}
                </div>
                <div className="text-[11px] text-neutral-500 font-mono tabular-nums">
                  {yoyYearB}: {formatCurrency(yoyData.totals.revB, config.currency)}
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-neutral-200 bg-white space-y-1">
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span>Ganancia Anual {yoyYearA}</span>
                  <DeltaIndicator current={yoyData.totals.profitA} previous={yoyData.totals.profitB} />
                </div>
                <div className="text-lg font-bold font-mono tabular-nums text-emerald-700">
                  {formatCurrency(yoyData.totals.profitA, config.currency)}
                </div>
                <div className="text-[11px] text-neutral-500 font-mono tabular-nums">
                  {yoyYearB}: {formatCurrency(yoyData.totals.profitB, config.currency)}
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-neutral-200 bg-white space-y-1">
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span>{config.partner1.name} (Anual)</span>
                  <DeltaIndicator current={yoyData.totals.p1A} previous={yoyData.totals.p1B} />
                </div>
                <div className="text-lg font-bold font-mono tabular-nums text-indigo-950">
                  {formatCurrency(yoyData.totals.p1A, config.currency)}
                </div>
                <div className="text-[11px] text-neutral-500 font-mono tabular-nums">
                  {yoyYearB}: {formatCurrency(yoyData.totals.p1B, config.currency)}
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-neutral-200 bg-white space-y-1">
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span>{config.partner2.name} (Anual)</span>
                  <DeltaIndicator current={yoyData.totals.p2A} previous={yoyData.totals.p2B} />
                </div>
                <div className="text-lg font-bold font-mono tabular-nums text-emerald-950">
                  {formatCurrency(yoyData.totals.p2A, config.currency)}
                </div>
                <div className="text-[11px] text-neutral-500 font-mono tabular-nums">
                  {yoyYearB}: {formatCurrency(yoyData.totals.p2B, config.currency)}
                </div>
              </div>
            </div>

            {/* 12-Month YoY Grouped Column Chart */}
            <div className="border border-neutral-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-neutral-900">
                  Comparación Mensual {yoyYearA} vs {yoyYearB} (Enero – Diciembre)
                </span>
                <div className="flex items-center gap-4 text-[11px] text-neutral-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-indigo-700" />
                    Año {yoyYearA}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-slate-300" />
                    Año {yoyYearB}
                  </span>
                </div>
              </div>

              {activeYoyMonth && (
                <div className="px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-lg text-xs flex flex-wrap items-center justify-between gap-3 font-mono tabular-nums">
                  <span className="font-sans font-bold text-neutral-900">
                    {activeYoyMonth.label} · {yoyYearA} vs {yoyYearB}
                  </span>
                  <div className="flex flex-wrap items-center gap-4">
                    <span>
                      {yoyYearA}:{' '}
                      <strong className="text-indigo-950">
                        {formatCurrency(activeYoyMonth.revA, config.currency)}
                      </strong>{' '}
                      ({activeYoyMonth.ticketsA} vtas)
                    </span>
                    <span className="text-neutral-600">
                      {yoyYearB}: {formatCurrency(activeYoyMonth.revB, config.currency)} (
                      {activeYoyMonth.ticketsB} vtas)
                    </span>
                    <DeltaIndicator
                      current={activeYoyMonth.revA}
                      previous={activeYoyMonth.revB}
                    />
                  </div>
                </div>
              )}

              <div className="w-full overflow-x-auto">
                <svg
                  viewBox="0 0 760 235"
                  className="w-full min-w-[580px] h-56 select-none"
                  role="img"
                  aria-label="Gráfico comparativo año a año de enero a diciembre"
                >
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                    const y = 190 - ratio * 160;
                    const val = yoyData.chartMax * ratio;
                    return (
                      <g key={idx}>
                        <line
                          x1={60}
                          y1={y}
                          x2={745}
                          y2={y}
                          stroke="#e5e7eb"
                          strokeDasharray={ratio === 0 ? undefined : '3 3'}
                        />
                        <text
                          x={52}
                          y={y + 4}
                          textAnchor="end"
                          className="fill-neutral-400 text-[10px] font-mono"
                        >
                          {formatCompactMoney(val, config.currency)}
                        </text>
                      </g>
                    );
                  })}

                  {yoyData.months.map((m, idx) => {
                    const slotW = 56;
                    const baseX = 72 + idx * slotW;
                    const barW = 18;
                    const hA = Math.max(m.revA > 0 ? 3 : 0, (m.revA / yoyData.chartMax) * 160);
                    const hB = Math.max(m.revB > 0 ? 3 : 0, (m.revB / yoyData.chartMax) * 160);
                    const yA = 190 - hA;
                    const yB = 190 - hB;
                    const isSelected = activeYoyMonthIdx === idx;

                    return (
                      <g
                        key={m.label}
                        className="cursor-pointer"
                        onMouseEnter={() => setActiveYoyMonthIdx(idx)}
                        onClick={() => setActiveYoyMonthIdx(idx)}
                      >
                        <rect
                          x={baseX - 4}
                          y={20}
                          width={slotW - 6}
                          height={175}
                          rx={4}
                          fill={isSelected ? '#f1f5f9' : 'transparent'}
                        />
                        <rect
                          x={baseX}
                          y={yA}
                          width={barW}
                          height={hA}
                          rx={2}
                          fill={isSelected ? '#3730a3' : '#4338ca'}
                        />
                        <rect
                          x={baseX + barW + 4}
                          y={yB}
                          width={barW}
                          height={hB}
                          rx={2}
                          fill={isSelected ? '#94a3b8' : '#cbd5e1'}
                        />
                        <text
                          x={baseX + barW + 2}
                          y={212}
                          textAnchor="middle"
                          className={`text-[10.5px] font-sans ${
                            isSelected
                              ? 'fill-neutral-900 font-bold'
                              : 'fill-neutral-600 font-medium'
                          }`}
                        >
                          {m.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
