import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  User,
  CreditCard,
  DollarSign,
  Smartphone,
  BookOpen,
  ArrowRightLeft,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Eye,
  Maximize,
  Minimize,
  FileDown,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { DeliveryPaymentMethod, PaymentMethod, Product, Sale, SaleItem } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import { generateSaleTicketPDF } from '../../utils/pdfGenerator';
import { ReceiptModal } from './ReceiptModal';

export const POSView: React.FC = () => {
  const { config, products, customers, createSale, sales } = useStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedPartnerFilter, setSelectedPartnerFilter] = useState<'all' | 'partner1' | 'partner2'>('all');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Full Screen API synchronization
  useEffect(() => {
    const handleFullscreenChange = () => {
      const doc = document as any;
      const isFull = !!(
        doc.fullscreenElement ||
        doc.webkitFullscreenElement ||
        doc.mozFullScreenElement ||
        doc.msFullscreenElement
      );
      setIsFullscreen(isFull);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);
    document.addEventListener('MSFullscreenChange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = async () => {
    const doc = document as any;
    const elem = document.documentElement as any;

    try {
      if (
        !doc.fullscreenElement &&
        !doc.webkitFullscreenElement &&
        !doc.mozFullScreenElement &&
        !doc.msFullscreenElement
      ) {
        if (elem.requestFullscreen) {
          await elem.requestFullscreen();
        } else if (elem.webkitRequestFullscreen) {
          await elem.webkitRequestFullscreen();
        } else if (elem.mozRequestFullScreen) {
          await elem.mozRequestFullScreen();
        } else if (elem.msRequestFullscreen) {
          await elem.msRequestFullscreen();
        }
      } else {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        } else if (doc.mozCancelFullScreen) {
          await doc.mozCancelFullScreen();
        } else if (doc.msExitFullscreen) {
          await doc.msExitFullscreen();
        }
      }
    } catch (err) {
      console.warn('Fullscreen mode not available or blocked by environment:', err);
    }
  };

  const [cart, setCart] = useState<SaleItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [partialPaymentMethod, setPartialPaymentMethod] =
    useState<DeliveryPaymentMethod>('efectivo');
  const [amountPaidInput, setAmountPaidInput] = useState<string>('');
  const [isManualSplitOpen, setIsManualSplitOpen] = useState(false);

  // Partner split of collected cash
  const [partner1Cash, setPartner1Cash] = useState<number>(0);
  const [partner2Cash, setPartner2Cash] = useState<number>(0);
  const [saleNotes, setSaleNotes] = useState('');

  // Completed sale for receipt modal
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [previewSale, setPreviewSale] = useState<Sale | null>(null);

  // Generate provisional preview sale from active cart
  const handleOpenPrintPreview = () => {
    if (cart.length === 0) return;
    const customerName = selectedCustomer ? selectedCustomer.name : 'Consumidor Final';
    const provisionalSale: Sale = {
      id: 'preview-' + Date.now(),
      receiptNumber: `TKT-${String(sales.length + 101).padStart(5, '0')}`,
      date: new Date().toISOString(),
      customerId: selectedCustomerId || undefined,
      customerName,
      items: cart,
      totalAmount: cartTotal,
      totalCost: cart.reduce((acc, it) => acc + it.unitCost * it.quantity, 0),
      paymentMethod,
      ...(amountToAccount > 0 && amountPaidNum > 0 ? { partialPaymentMethod } : {}),
      status: amountToAccount > 0 ? (amountPaidNum === 0 ? 'a_cuenta' : 'parcial') : 'completada',
      amountPaid: amountPaidNum,
      amountToAccount,
      collectedPartner1: partner1Cash,
      collectedPartner2: partner2Cash,
      partner1Subtotal: partner1CartValue,
      partner2Subtotal: partner2CartValue,
      notes: saleNotes.trim() || undefined,
    };
    setPreviewSale(provisionalSale);
  };

  // Categories list
  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [products]);

  // Filtered products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.color.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCat = selectedCategory === 'all' || p.category === selectedCategory;
      const matchesPartner =
        selectedPartnerFilter === 'all' || p.partnerId === selectedPartnerFilter;
      return matchesSearch && matchesCat && matchesPartner;
    });
  }, [products, searchQuery, selectedCategory, selectedPartnerFilter]);

  // Cart totals
  const cartTotal = useMemo(() => {
    return cart.reduce((acc, it) => acc + it.subtotal, 0);
  }, [cart]);

  const partner1CartValue = useMemo(() => {
    return cart.filter((it) => it.partnerId === 'partner1').reduce((acc, it) => acc + it.subtotal, 0);
  }, [cart]);

  const partner2CartValue = useMemo(() => {
    return cart.filter((it) => it.partnerId === 'partner2').reduce((acc, it) => acc + it.subtotal, 0);
  }, [cart]);

  // Selected customer object
  const selectedCustomer = useMemo(() => {
    return customers.find((c) => c.id === selectedCustomerId);
  }, [customers, selectedCustomerId]);

  // Amount paid number
  const amountPaidNum = useMemo(() => {
    if (amountPaidInput === '') {
      return paymentMethod === 'cuenta_corriente' ? 0 : cartTotal;
    }
    const parsed = parseFloat(amountPaidInput);
    return isNaN(parsed) ? 0 : Math.min(Math.max(0, parsed), cartTotal);
  }, [amountPaidInput, cartTotal, paymentMethod]);

  const amountToAccount = Math.max(0, cartTotal - amountPaidNum);

  // Auto-synchronize partner cash allocation when cart or amount paid changes
  const applyProportionalSplit = (totalPaid: number) => {
    if (cartTotal === 0 || totalPaid === 0) {
      setPartner1Cash(0);
      setPartner2Cash(0);
      return;
    }
    const ratio1 = partner1CartValue / cartTotal;
    const p1 = Math.round(totalPaid * ratio1);
    const p2 = totalPaid - p1;
    setPartner1Cash(p1);
    setPartner2Cash(p2);
  };

  // When cart changes or payment method changes, update split if not manually fine-tuned
  const handleAddToCart = (product: Product) => {
    if (product.stock <= 0) return;

    setCart((prev) => {
      const existing = prev.find((it) => it.productId === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) return prev; // Cannot exceed available stock
        const updated = prev.map((it) =>
          it.productId === product.id
            ? { ...it, quantity: it.quantity + 1, subtotal: (it.quantity + 1) * it.unitPrice }
            : it
        );
        return updated;
      }
      return [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          size: product.size,
          color: product.color,
          partnerId: product.partnerId,
          quantity: 1,
          unitCost: product.costPrice,
          unitPrice: product.salePrice,
          subtotal: product.salePrice,
        },
      ];
    });
  };

  // Recompute split when cart changes and input is at full total
  React.useEffect(() => {
    if (amountPaidInput === '' && paymentMethod !== 'cuenta_corriente') {
      applyProportionalSplit(cartTotal);
    } else {
      applyProportionalSplit(amountPaidNum);
    }
  }, [cart, paymentMethod, cartTotal, amountPaidNum]);

  const handleUpdateQuantity = (productId: string, delta: number) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;

    setCart((prev) => {
      return prev
        .map((it) => {
          if (it.productId === productId) {
            const newQty = it.quantity + delta;
            if (newQty <= 0) return null;
            if (newQty > product.stock) return it;
            return {
              ...it,
              quantity: newQty,
              subtotal: newQty * it.unitPrice,
            };
          }
          return it;
        })
        .filter((it): it is SaleItem => it !== null);
    });
  };

  const handleRemoveFromCart = (productId: string) => {
    setCart((prev) => prev.filter((it) => it.productId !== productId));
  };

  const handleClearCart = () => {
    setCart([]);
    setAmountPaidInput('');
    setSelectedCustomerId('');
    setPaymentMethod('efectivo');
    setPartialPaymentMethod('efectivo');
    setSaleNotes('');
    setPartner1Cash(0);
    setPartner2Cash(0);
    setIsManualSplitOpen(false);
  };

  const handleAmountPaidChange = (val: string) => {
    setAmountPaidInput(val);
    const parsed = parseFloat(val);
    const paid = isNaN(parsed) ? 0 : Math.min(Math.max(0, parsed), cartTotal);
    applyProportionalSplit(paid);
  };

  const handlePaymentMethodChange = (method: PaymentMethod) => {
    setPaymentMethod(method);
    if (
      method === 'efectivo' ||
      method === 'transferencia' ||
      method === 'tarjeta_debito' ||
      method === 'tarjeta_credito'
    ) {
      setPartialPaymentMethod(method);
    }

    if (method === 'cuenta_corriente') {
      setAmountPaidInput('0');
      setPartner1Cash(0);
      setPartner2Cash(0);
    } else if (method === 'mixto') {
      // Default to 50% paid
      const half = Math.round(cartTotal / 2);
      setAmountPaidInput(String(half));
      applyProportionalSplit(half);
    } else {
      setAmountPaidInput(String(cartTotal));
      applyProportionalSplit(cartTotal);
    }
  };

  const totalAssignedCash = partner1Cash + partner2Cash;
  const isCashSplitValid = Math.abs(totalAssignedCash - amountPaidNum) < 1;

  const handleConfirmSale = () => {
    if (cart.length === 0) return;

    if (amountToAccount > 0 && !selectedCustomerId) {
      alert('Para dejar saldo a cuenta corriente, debe seleccionar un cliente registrado.');
      return;
    }

    if (!isCashSplitValid && amountPaidNum > 0) {
      alert(
        `La suma de dinero asignada a los socios (${formatCurrency(totalAssignedCash, config.currency)}) no coincide con el total cobrado (${formatCurrency(amountPaidNum, config.currency)}). Por favor ajuste la asignación.`
      );
      return;
    }

    const customerName = selectedCustomer ? selectedCustomer.name : 'Consumidor Final';

    const sale = createSale({
      customerId: selectedCustomerId || undefined,
      customerName,
      items: cart,
      paymentMethod,
      ...(amountToAccount > 0 && amountPaidNum > 0 ? { partialPaymentMethod } : {}),
      amountPaid: amountPaidNum,
      amountToAccount,
      collectedPartner1: partner1Cash,
      collectedPartner2: partner2Cash,
      notes: saleNotes.trim() || undefined,
    });

    setCompletedSale(sale);
    handleClearCart();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT COLUMN: Product Catalog (7 cols on lg) */}
      <div className="lg:col-span-7 xl:col-span-8 space-y-4">
        {/* Search & Filters */}
        <div className="bg-white p-4 rounded-xl border border-neutral-200/80 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar prenda por nombre, código SKU o color..."
                className="w-full pl-9 pr-4 py-2 bg-neutral-50 hover:bg-neutral-100/70 focus:bg-white text-sm border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900 transition-all placeholder:text-neutral-400"
              />
            </div>

            {/* Partner filter segmented buttons */}
            <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-lg text-xs shrink-0 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setSelectedPartnerFilter('all')}
                className={`px-3 py-1.5 font-medium rounded-md transition-colors ${
                  selectedPartnerFilter === 'all'
                    ? 'bg-white text-neutral-900 shadow-xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => setSelectedPartnerFilter('partner1')}
                className={`px-3 py-1.5 font-medium rounded-md transition-colors ${
                  selectedPartnerFilter === 'partner1'
                    ? 'bg-white text-neutral-900 shadow-xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {config.partner1.name}
              </button>
              <button
                type="button"
                onClick={() => setSelectedPartnerFilter('partner2')}
                className={`px-3 py-1.5 font-medium rounded-md transition-colors ${
                  selectedPartnerFilter === 'partner2'
                    ? 'bg-white text-neutral-900 shadow-xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {config.partner2.name}
              </button>
            </div>

            {/* Fullscreen Toggle Button */}
            <button
              type="button"
              onClick={toggleFullscreen}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all shrink-0 self-start sm:self-auto shadow-2xs ${
                isFullscreen
                  ? 'bg-neutral-900 text-white border-neutral-900 hover:bg-neutral-800'
                  : 'bg-neutral-50 hover:bg-neutral-100 border-neutral-200 text-neutral-700'
              }`}
              title={
                isFullscreen
                  ? 'Salir de pantalla completa (Esc)'
                  : 'Activar modo pantalla completa para trabajar sin distracciones'
              }
            >
              {isFullscreen ? (
                <>
                  <Minimize className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Salir Pantalla Completa</span>
                </>
              ) : (
                <>
                  <Maximize className="w-3.5 h-3.5 text-neutral-600" />
                  <span className="hidden sm:inline">Pantalla Completa</span>
                </>
              )}
            </button>
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
            <button
              onClick={() => setSelectedCategory('all')}
              className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === 'all'
                  ? 'bg-neutral-900 text-white font-medium'
                  : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
              }`}
            >
              Todas las prendas ({products.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-neutral-900 text-white font-medium'
                    : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Product Cards Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
          {filteredProducts.length === 0 ? (
            <div className="col-span-full py-12 text-center bg-white rounded-xl border border-neutral-200 p-6">
              <p className="text-sm font-medium text-neutral-600">No se encontraron prendas con ese filtro</p>
              <p className="text-xs text-neutral-400 mt-1">Pruebe limpiando la búsqueda o cambiando de socio.</p>
            </div>
          ) : (
            filteredProducts.map((prod) => {
              const inCartItem = cart.find((it) => it.productId === prod.id);
              const inCartQty = inCartItem?.quantity || 0;
              const isLowStock = prod.stock <= prod.minStockAlert;
              const isOut = prod.stock <= 0;
              const isMaxInCart = inCartQty >= prod.stock;

              return (
                <div
                  key={prod.id}
                  onClick={() => !isOut && !isMaxInCart && handleAddToCart(prod)}
                  className={`group relative flex flex-col justify-between p-3.5 bg-white rounded-xl border transition-all text-left ${
                    isOut
                      ? 'opacity-50 border-neutral-200 cursor-not-allowed bg-neutral-50/50'
                      : isMaxInCart
                      ? 'border-neutral-300 bg-neutral-50 cursor-default'
                      : 'border-neutral-200 hover:border-neutral-400 hover:shadow-sm cursor-pointer active:scale-[0.99]'
                  }`}
                >
                  <div>
                    {/* Header info */}
                    <div className="flex items-center justify-between text-[11px] mb-1.5 text-neutral-500">
                      <span className="font-mono tracking-tight">{prod.sku}</span>
                      <span
                        className={`font-medium ${
                          prod.partnerId === 'partner1' ? 'text-indigo-600' : 'text-emerald-700'
                        }`}
                      >
                        {prod.partnerId === 'partner1' ? config.partner1.name : config.partner2.name}
                      </span>
                    </div>

                    <h4 className="text-sm font-semibold text-neutral-900 group-hover:text-black line-clamp-2 leading-tight">
                      {prod.name}
                    </h4>

                    {/* Metadata line without pills */}
                    <div className="flex items-center gap-1.5 text-xs text-neutral-500 mt-1">
                      <span>Talle {prod.size}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{prod.color}</span>
                    </div>
                  </div>

                  {/* Price & Stock Footer */}
                  <div className="mt-3 pt-2.5 border-t border-neutral-100 flex items-center justify-between">
                    <div>
                      <div className="text-sm font-bold text-neutral-900 tabular-nums">
                        {formatCurrency(prod.salePrice, config.currency)}
                      </div>
                      <div
                        className={`text-[11px] font-mono tabular-nums ${
                          isOut
                            ? 'text-red-600 font-bold'
                            : isLowStock
                            ? 'text-amber-600 font-medium'
                            : 'text-neutral-500'
                        }`}
                      >
                        {isOut
                          ? 'Agotado'
                          : `${prod.stock} disponibles${isLowStock ? ' (¡Stock bajo!)' : ''}`}
                      </div>
                    </div>

                    {inCartQty > 0 ? (
                      <span className="w-6 h-6 rounded-full bg-neutral-900 text-white text-xs font-bold flex items-center justify-center">
                        {inCartQty}
                      </span>
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-neutral-100 text-neutral-600 group-hover:bg-neutral-900 group-hover:text-white text-xs flex items-center justify-center transition-colors">
                        <Plus className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* RIGHT COLUMN: POS Checkout & Cart Panel (5 cols on lg) */}
      <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-xl border border-neutral-200/90 shadow-sm p-4 sticky top-20 space-y-4">
        {/* Cart Header */}
        <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-neutral-800" />
            <h3 className="font-semibold text-neutral-900 text-sm">Ticket Actual</h3>
            <span className="text-xs text-neutral-400 font-mono">({cart.length} prendas)</span>
          </div>
          {cart.length > 0 && (
            <button
              onClick={handleClearCart}
              className="text-xs text-neutral-500 hover:text-red-600 transition-colors"
            >
              Vaciar carrito
            </button>
          )}
        </div>

        {/* Customer Selector */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-neutral-700 flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-neutral-500" />
            Cliente (opcional si es al contado)
          </label>
          <select
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className="w-full text-xs py-2 px-3 bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900 text-neutral-800"
          >
            <option value="">Consumidor Final (Mostrador)</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.currentAccountBalance > 0 ? `(Debe: ${formatCurrency(c.currentAccountBalance, config.currency)})` : '(Al día)'}
              </option>
            ))}
          </select>
          {selectedCustomer && (
            <div className="p-2 bg-neutral-50 rounded-lg text-xs flex justify-between items-center text-neutral-600 border border-neutral-100">
              <span>Estado en Cuenta Corriente:</span>
              <span
                className={`font-semibold tabular-nums ${
                  selectedCustomer.currentAccountBalance > 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {selectedCustomer.currentAccountBalance > 0
                  ? `Debe ${formatCurrency(selectedCustomer.currentAccountBalance, config.currency)}`
                  : 'Al día ($ 0)'}
              </span>
            </div>
          )}
        </div>

        {/* Cart Items List */}
        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {cart.length === 0 ? (
            <div className="py-8 text-center text-neutral-400 text-xs">
              El carrito está vacío. Haga clic en una prenda del catálogo para sumarla al ticket.
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={item.productId}
                className="flex items-center justify-between p-2.5 bg-neutral-50/70 hover:bg-neutral-50 rounded-lg border border-neutral-100 text-xs gap-2"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-neutral-900 truncate">{item.productName}</div>
                  <div className="text-[11px] text-neutral-500 flex items-center gap-1.5 mt-0.5">
                    <span>Talle {item.size}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-medium ${
                        item.partnerId === 'partner1' ? 'text-indigo-600' : 'text-emerald-700'
                      }`}
                    >
                      {item.partnerId === 'partner1' ? config.partner1.name : config.partner2.name}
                    </span>
                  </div>
                </div>

                {/* Quantity Controls */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => handleUpdateQuantity(item.productId, -1)}
                    className="p-1 rounded bg-white hover:bg-neutral-200 border border-neutral-200 text-neutral-700 transition-colors"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-5 text-center font-mono font-bold text-neutral-800 tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    onClick={() => handleUpdateQuantity(item.productId, 1)}
                    className="p-1 rounded bg-white hover:bg-neutral-200 border border-neutral-200 text-neutral-700 transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                {/* Subtotal & Delete */}
                <div className="text-right shrink-0">
                  <div className="font-semibold text-neutral-900 tabular-nums">
                    {formatCurrency(item.subtotal, config.currency)}
                  </div>
                  <button
                    onClick={() => handleRemoveFromCart(item.productId)}
                    className="text-neutral-400 hover:text-red-600 transition-colors mt-0.5"
                  >
                    <Trash2 className="w-3.5 h-3.5 ml-auto" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Cart Partner Composition Preview */}
        {cart.length > 0 && (
          <div className="p-2.5 bg-neutral-50 rounded-lg border border-neutral-200/80 text-xs space-y-1.5">
            <div className="flex justify-between items-center text-neutral-500 text-[11px]">
              <span className="font-medium uppercase tracking-wider">Subtotal por Socio</span>
              <span className="font-mono">
                {partner1CartValue > 0 && partner2CartValue > 0 ? 'Venta compartida' : 'Un solo socio'}
              </span>
            </div>
            <div className="flex justify-between text-neutral-700">
              <span className="text-indigo-900 font-medium">Prendas de {config.partner1.name}:</span>
              <span className="font-mono font-semibold tabular-nums">
                {formatCurrency(partner1CartValue, config.currency)}
              </span>
            </div>
            <div className="flex justify-between text-neutral-700">
              <span className="text-emerald-900 font-medium">Prendas de {config.partner2.name}:</span>
              <span className="font-mono font-semibold tabular-nums">
                {formatCurrency(partner2CartValue, config.currency)}
              </span>
            </div>
          </div>
        )}

        {/* Payment Methods */}
        <div className="space-y-2 pt-2 border-t border-neutral-100">
          <label className="text-xs font-medium text-neutral-700">Medio de Pago</label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => handlePaymentMethodChange('efectivo')}
              className={`py-2 px-1.5 rounded-lg border font-medium flex flex-col items-center gap-1 transition-all whitespace-nowrap ${
                paymentMethod === 'efectivo'
                  ? 'border-neutral-900 bg-neutral-900 text-white'
                  : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              <DollarSign className="w-3.5 h-3.5" />
              <span>Efectivo</span>
            </button>
            <button
              type="button"
              onClick={() => handlePaymentMethodChange('transferencia')}
              className={`py-2 px-1.5 rounded-lg border font-medium flex flex-col items-center gap-1 transition-all whitespace-nowrap ${
                paymentMethod === 'transferencia'
                  ? 'border-neutral-900 bg-neutral-900 text-white'
                  : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Transf.</span>
            </button>
            <button
              type="button"
              onClick={() => handlePaymentMethodChange('tarjeta_debito')}
              className={`py-2 px-1.5 rounded-lg border font-medium flex flex-col items-center gap-1 transition-all whitespace-nowrap ${
                paymentMethod === 'tarjeta_debito'
                  ? 'border-neutral-900 bg-neutral-900 text-white'
                  : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Débito</span>
            </button>
            <button
              type="button"
              onClick={() => handlePaymentMethodChange('tarjeta_credito')}
              className={`py-2 px-1.5 rounded-lg border font-medium flex flex-col items-center gap-1 transition-all whitespace-nowrap ${
                paymentMethod === 'tarjeta_credito'
                  ? 'border-neutral-900 bg-neutral-900 text-white'
                  : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Crédito</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-xs pt-1">
            <button
              type="button"
              onClick={() => handlePaymentMethodChange('cuenta_corriente')}
              className={`py-1.5 px-2 rounded-lg border font-medium flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                paymentMethod === 'cuenta_corriente'
                  ? 'border-amber-800 bg-amber-800 text-white'
                  : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Cuenta Corriente</span>
            </button>
            <button
              type="button"
              onClick={() => handlePaymentMethodChange('mixto')}
              className={`py-1.5 px-2 rounded-lg border font-medium flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                paymentMethod === 'mixto'
                  ? 'border-neutral-900 bg-neutral-900 text-white'
                  : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Pago Parcial</span>
            </button>
          </div>
        </div>

        {/* Amount Paid Input & Balance calculation */}
        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-xs gap-2">
            <span className="font-medium text-neutral-700">
              {paymentMethod === 'cuenta_corriente'
                ? 'Entrega Parcial en el Momento (opcional):'
                : 'Monto Abonado al Momento:'}
            </span>
            {paymentMethod === 'cuenta_corriente' ? (
              <button
                type="button"
                onClick={() => handleAmountPaidChange('0')}
                className="text-[11px] text-neutral-500 hover:text-neutral-900 underline whitespace-nowrap"
              >
                100% a cuenta ($ 0)
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleAmountPaidChange(String(cartTotal))}
                className="text-[11px] text-neutral-500 hover:text-neutral-900 underline whitespace-nowrap"
              >
                Pagar total ({formatCurrency(cartTotal, config.currency)})
              </button>
            )}
          </div>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">
              {config.currency}
            </span>
            <input
              type="number"
              min="0"
              step="any"
              value={amountPaidInput}
              onChange={(e) => handleAmountPaidChange(e.target.value)}
              placeholder={paymentMethod === 'cuenta_corriente' ? '0' : String(cartTotal)}
              className="w-full pl-8 pr-3 py-1.5 text-xs font-mono font-semibold bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-neutral-900 tabular-nums"
            />
          </div>
        </div>

        {/* Partial Payment Delivery Method Selector (when leaving balance to account AND paying an upfront amount) */}
        {(paymentMethod === 'mixto' || (amountToAccount > 0 && amountPaidNum > 0)) && (
          <div className="p-2.5 bg-neutral-50 rounded-lg border border-neutral-200 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-neutral-800">
                Método de Pago de la Entrega Parcial
              </span>
              <span className="font-mono text-neutral-600 tabular-nums">
                {formatCurrency(amountPaidNum, config.currency)}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
              {(
                [
                  { id: 'efectivo', label: 'Efectivo' },
                  { id: 'transferencia', label: 'Transferencia' },
                  { id: 'tarjeta_debito', label: 'T. Débito' },
                  { id: 'tarjeta_credito', label: 'T. Crédito' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setPartialPaymentMethod(opt.id);
                    if (
                      paymentMethod === 'efectivo' ||
                      paymentMethod === 'transferencia' ||
                      paymentMethod === 'tarjeta_debito' ||
                      paymentMethod === 'tarjeta_credito'
                    ) {
                      setPaymentMethod(opt.id);
                    }
                  }}
                  className={`py-1.5 px-2 rounded-md border font-medium transition-colors whitespace-nowrap ${
                    partialPaymentMethod === opt.id
                      ? 'bg-neutral-900 text-white border-neutral-900'
                      : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Residual to Account Banner if partial */}
        {amountToAccount > 0 && (
          <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-900 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Saldo a cuenta corriente:</span>
            </div>
            <span className="font-bold font-mono tabular-nums">
              {formatCurrency(amountToAccount, config.currency)}
            </span>
          </div>
        )}

        {/* DUAL OWNER MANUAL CASH ALLOCATION (Key Requirement) */}
        {amountPaidNum > 0 && (
          <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-900 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                División del Cobro entre Socios
              </span>
              <button
                type="button"
                onClick={() => applyProportionalSplit(amountPaidNum)}
                className="text-[11px] text-indigo-700 hover:underline font-medium"
              >
                Dividir proporcional
              </button>
            </div>
            <p className="text-[11px] text-neutral-500 leading-tight">
              Asigne manualmente cuánto dinero en mano ingresa a la caja de cada socio:
            </p>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="text-[11px] font-medium text-indigo-950 block truncate">
                  Caja {config.partner1.name}
                </label>
                <div className="relative mt-1">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">
                    {config.currency}
                  </span>
                  <input
                    type="number"
                    value={partner1Cash}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value) || 0;
                      setPartner1Cash(v);
                    }}
                    className="w-full pl-7 pr-2 py-1 text-xs font-mono font-medium bg-white border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-indigo-600"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-emerald-950 block truncate">
                  Caja {config.partner2.name}
                </label>
                <div className="relative mt-1">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 font-mono text-xs">
                    {config.currency}
                  </span>
                  <input
                    type="number"
                    value={partner2Cash}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value) || 0;
                      setPartner2Cash(v);
                    }}
                    className="w-full pl-7 pr-2 py-1 text-xs font-mono font-medium bg-white border border-neutral-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
              </div>
            </div>

            {/* Validation badge */}
            <div className="flex items-center justify-between text-[11px] pt-1">
              <span className="text-neutral-500">
                Suma asignada: {formatCurrency(totalAssignedCash, config.currency)} /{' '}
                {formatCurrency(amountPaidNum, config.currency)}
              </span>
              {isCashSplitValid ? (
                <span className="text-emerald-700 font-medium flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Exacto
                </span>
              ) : (
                <span className="text-red-600 font-bold">
                  Diferencia: {formatCurrency(amountPaidNum - totalAssignedCash, config.currency)}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Total Summary */}
        <div className="pt-2 border-t border-neutral-100 space-y-1">
          <div className="flex justify-between text-base font-bold text-neutral-900">
            <span>Total a Pagar</span>
            <span className="tabular-nums font-mono">
              {formatCurrency(cartTotal, config.currency)}
            </span>
          </div>
        </div>

        {/* Action Buttons: Preview & Confirm */}
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={handleOpenPrintPreview}
              className={`py-2 px-3 rounded-lg text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors ${
                cart.length === 0
                  ? 'border-neutral-200 text-neutral-300 cursor-not-allowed'
                  : 'border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-neutral-800'
              }`}
              title="Generar vista previa con formato térmico #printable-receipt"
            >
              <Eye className="w-3.5 h-3.5 text-neutral-600" />
              Vista Previa Ticket
            </button>

            <button
              type="button"
              disabled={cart.length === 0 || (!isCashSplitValid && amountPaidNum > 0)}
              onClick={handleConfirmSale}
              className={`py-2 px-3 rounded-lg text-xs font-semibold tracking-wide transition-all shadow-xs flex items-center justify-center gap-1.5 ${
                cart.length === 0 || (!isCashSplitValid && amountPaidNum > 0)
                  ? 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
                  : 'bg-neutral-900 hover:bg-neutral-800 text-white cursor-pointer active:scale-[0.99]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Cobrar e Imprimir
            </button>
          </div>
        </div>

        {/* Recent Tickets Quick Access Strip */}
        {sales.length > 0 && (
          <div className="pt-3 border-t border-neutral-100 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-neutral-500 font-medium">
              <span>Últimos Tickets Emitidos</span>
              <span className="font-mono text-[10px]">Reimprimir</span>
            </div>
            <div className="space-y-1.5">
              {sales.slice(0, 3).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between p-1.5 px-2 bg-neutral-50 hover:bg-neutral-100/70 rounded-md border border-neutral-100 text-[11px]"
                >
                  <div className="truncate max-w-[65%]">
                    <span className="font-mono font-bold text-neutral-800">{s.receiptNumber}</span>
                    <span className="text-neutral-400 mx-1">·</span>
                    <span className="text-neutral-600 truncate">{s.customerName}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono tabular-nums text-neutral-700">
                      {formatCurrency(s.totalAmount, config.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewSale(s)}
                      className="p-1 text-neutral-400 hover:text-neutral-900 transition-colors"
                      title="Ver e imprimir ticket"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => generateSaleTicketPDF({ config, sale: s, paperWidth: '80mm' })}
                      className="p-1 text-neutral-400 hover:text-neutral-900 transition-colors"
                      title="Descargar ticket en PDF (80 mm)"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Completed Sale Receipt Modal */}
      {completedSale && (
        <ReceiptModal sale={completedSale} onClose={() => setCompletedSale(null)} />
      )}

      {/* Print Preview Modal */}
      {previewSale && (
        <ReceiptModal
          sale={previewSale}
          isPreviewOnly={true}
          onClose={() => setPreviewSale(null)}
        />
      )}
    </div>
  );
};
