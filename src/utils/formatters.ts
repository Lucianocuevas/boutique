export const formatCurrency = (amount: number, currency = '$'): string => {
  return `${currency} ${Math.round(amount).toLocaleString('es-AR')}`;
};

export const formatDate = (isoString: string): string => {
  try {
    const date = new Date(isoString);
    return date.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoString;
  }
};

export const formatDateShort = (isoString: string): string => {
  try {
    const date = new Date(isoString);
    return date.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoString;
  }
};

export const getMonthName = (yearMonth: string): string => {
  // yearMonth: "2026-10"
  try {
    const [year, month] = yearMonth.split('-');
    const date = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
    const name = date.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
    return name.charAt(0).toUpperCase() + name.slice(1);
  } catch {
    return yearMonth;
  }
};

export const getPaymentMethodLabel = (method: string): string => {
  switch (method) {
    case 'efectivo':
      return 'Efectivo';
    case 'transferencia':
      return 'Transferencia';
    case 'tarjeta_debito':
      return 'Tarjeta Débito';
    case 'tarjeta_credito':
      return 'Tarjeta Crédito';
    case 'cuenta_corriente':
      return 'Cuenta Corriente';
    case 'mixto':
      return 'Pago Parcial';
    default:
      return method.replace(/_/g, ' ');
  }
};

export const formatSalePaymentSummary = (sale: {
  paymentMethod: string;
  partialPaymentMethod?: string;
  amountPaid: number;
  amountToAccount: number;
}): string => {
  if (sale.amountToAccount > 0) {
    if (sale.amountPaid <= 0) {
      return '100% Cuenta Corriente';
    }
    const deliveryMethod =
      sale.paymentMethod === 'mixto' || sale.paymentMethod === 'cuenta_corriente'
        ? sale.partialPaymentMethod || 'efectivo'
        : sale.paymentMethod;
    return `Cta. Cte. · Entrega: ${getPaymentMethodLabel(deliveryMethod)}`;
  }
  return getPaymentMethodLabel(sale.paymentMethod);
};
