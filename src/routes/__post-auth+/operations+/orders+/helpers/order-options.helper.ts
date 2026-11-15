import { api } from '~/lib/api';
import type { Option } from '~/types';
import { parseProductPriceRules } from '~/lib/pricing-rules';

export const responseRows = (response: any): any[] => {
  if (Array.isArray(response?.data?.data)) return response.data.data;
  if (Array.isArray(response?.data)) return response.data;
  return [];
};

export const loadPaginatedOptions =
  (endpoint: string, mapper: (row: any) => Option) =>
  async (search: string): Promise<Option[]> => {
    const [path, queryString] = endpoint.split('?');
    const query = new URLSearchParams(queryString || '');
    query.set('limit', '25');
    if (search) query.set('search', search);
    const response = await api.get(`${path}?${query}`);
    return responseRows(response).map(mapper);
  };

export const loadPeriods = async (search: string): Promise<Option[]> => {
  const query = new URLSearchParams({ limit: '50', status: 'OPEN' });
  if (search) query.set('search', search);
  const response = await api.get(`/periods?${query}`);
  const rows = responseRows(response);
  const now = new Date();
  return rows
    .filter((row: any) => {
      const isOpen = (row.status || '').toUpperCase() === 'OPEN';
      if (!isOpen) return false;
      if (row.code === 'READY-STOCK') return true;
      const closeAt = row.orderCloseAt || row.order_close_at;
      return !closeAt || new Date(closeAt) >= now;
    })
    .map((row: any) => {
      const isLive = row.type === 'LIVE_SHOPPING';
      const isReady = row.code === 'READY-STOCK';
      const codePart = row.code ? `Code: ${row.code}` : '';
      const destPart = [row.city, row.country].filter(Boolean).join(', ');
      const subLabelParts = [codePart, destPart].filter(Boolean).join(' • ');

      let tag: string | undefined;
      let tagColor: string | undefined;
      if (isLive) {
        tag = 'Live Shopping';
        tagColor = 'bg-rose-50 text-rose-700 border-rose-200';
      } else if (isReady) {
        tag = 'Ready Stock';
        tagColor = 'bg-emerald-50 text-emerald-700 border-emerald-200';
      }

      return {
        value: row.id,
        label: row.name,
        tag,
        tagColor,
        subLabel: subLabelParts || undefined,
        code: row.code,
        type: row.type,
        orderOpenAt: row.orderOpenAt || row.order_open_at,
        orderCloseAt: row.orderCloseAt || row.order_close_at,
        raw: row,
      };
    });
};

export const loadCustomers = loadPaginatedOptions('/customers', (row) => {
  const code = row.customerCode || row.customer_code || '';
  const name = row.fullName || row.full_name || row.name || `Customer #${row.id}`;
  const wa = row.whatsapp || row.phone || '';
  const vip = row.segment === 'PRIORITY' ? ' (VIP Priority)' : '';
  const subLabelParts = [code ? `ID: ${code}` : `ID: #${row.id}`, wa].filter(Boolean).join(' • ');

  return {
    value: row.id,
    label: `${name}${vip}`,
    subLabel: subLabelParts,
    segment: row.segment,
    raw: row,
  };
});

export const loadProducts = async (
  search: string,
  form?: Record<string, any>,
  page: number = 1
): Promise<Option[]> => {
  const query = new URLSearchParams({ limit: '10', page: String(page) });
  if (search) query.set('search', search);
  if (form?.periodId) query.set('eventId', form.periodId);
  else query.set('activePeriod', 'true');
  const response = await api.get(`/products?${query}`);
  const isReadyStockOnlyForm = form?.periodId_option?.code === 'READY-STOCK';

  const rawRows = responseRows(response).filter((row: any) => {
    const isStrictReady =
      ['READY_STOCK', 'BOTH'].includes(row.stock_mode || row.stockMode) ||
      isReadyStockOnlyForm;
    if (!isStrictReady) return true;
    const qty = row.stock_quantity ?? row.stockQuantity ?? 0;
    const reserved = row.reserved_quantity ?? row.reservedQuantity ?? 0;
    const availStock = Math.max(0, qty - reserved);
    return availStock > 0;
  });

  const items = rawRows.map((row: any) => {
    const qty = row.stock_quantity ?? row.stockQuantity ?? 0;
    const reserved = row.reserved_quantity ?? row.reservedQuantity ?? 0;
    const availStock = Math.max(0, qty - reserved);
    const hasStock =
      availStock > 0 ||
      ['READY_STOCK', 'BOTH'].includes(row.stock_mode || row.stockMode) ||
      isReadyStockOnlyForm;
    const availVarStocks: Array<{ variant: string; size: string; available: number }> =
      Array.isArray(row.available_variant_stocks) ? row.available_variant_stocks : [];

    const availVariants = Array.from(
      new Set(availVarStocks.map((x) => x.variant).filter(Boolean))
    ).join(', ');
    const availSizes = Array.from(
      new Set(availVarStocks.map((x) => x.size).filter(Boolean))
    ).join(', ');

    const variant =
      isReadyStockOnlyForm && availVarStocks.length > 0
        ? availVariants
        : row.variant || row.variation;
    const size =
      isReadyStockOnlyForm && availVarStocks.length > 0 ? availSizes : row.size;
    const details = [variant, size ? `Size: ${size}` : ''].filter(Boolean).join(' • ');
    const stockSuffix = hasStock ? `Ready Stock: ${availStock} pcs` : '';
    const subLabelParts = [row.sku ? `SKU: ${row.sku}` : '', details, stockSuffix]
      .filter(Boolean)
      .join(' • ');

    // Check if this product has bundle promo rules defined
    const priceRules = parseProductPriceRules(row.variant_prices || row.variantPrices);
    const bundleCount = (priceRules.bundleRules || []).length;
    const bundleTag =
      bundleCount > 0
        ? bundleCount === 1
          ? 'Bundle Promo'
          : `${bundleCount} Bundle Promos`
        : availStock > 0
          ? `Stok Tersedia: ${availStock}`
          : undefined;

    return {
      value: row.id,
      label: row.name,
      subLabel: subLabelParts,
      tag: bundleTag,
      stock: hasStock ? availStock : undefined,
      stockMode: hasStock ? 'READY_STOCK' : row.stock_mode || row.stockMode,
      price: Number(row.selling_price ?? row.sellingPrice ?? 0),
      raw: row,
    };
  });

  // Include "+ Create / Add New Product" option on page 1 when not Ready Stock period
  if (page === 1 && !isReadyStockOnlyForm) {
    return [
      { value: '__NEW_PRODUCT__', label: '+ Create / Add New Product', price: 0 },
      ...items,
    ];
  }
  return items;
};

export const getNowDateTimeLocal = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

export const loadUsers = loadPaginatedOptions('/users', (row) => ({
  value: row.id,
  label: `${row.name} • ${row.role?.name || ''}`,
}));
