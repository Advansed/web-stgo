export type InvoiceFilter = 'new' | 'work' | 'completed' | 'other';
export type InvoiceTone = 'neutral' | 'new' | 'assigned' | 'work' | 'hold' | 'success';

const OPEN = new Set(['новый', 'новая', 'назначен', 'назначена', 'в работе', 'отложен', 'отложена']);
const COMPLETED = new Set(['завершен', 'завершён', 'завершено', 'завершена', 'выполнена', 'выполнено']);

export const invoiceStatus = (invoice: any): { label: string; tone: InvoiceTone; open: boolean; completed: boolean } => {
  const label = String(invoice.status || invoice.Статус || '').trim();
  const key = label.toLocaleLowerCase('ru-RU');
  return {
    label: label || 'Без статуса',
    tone: COMPLETED.has(key) ? 'success' : key === 'в работе' ? 'work' : key === 'назначен' || key === 'назначена' ? 'assigned' : key === 'отложен' || key === 'отложена' ? 'hold' : key === 'новый' || key === 'новая' ? 'new' : 'neutral',
    open: OPEN.has(key),
    completed: COMPLETED.has(key),
  };
};

const dayKey = (raw: unknown): string | null => {
  if (!raw) return null;
  const value = String(raw).trim();
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[0];
  const ru = value.match(/^(\d{2})[.,/](\d{2})[.,/](\d{4})/);
  if (ru) return `${ru[3]}-${ru[2]}-${ru[1]}`;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
};

export const isInvoiceOverdue = (invoice: any, today: string): boolean => {
  const due = dayKey(invoice.plan_date);
  return invoiceStatus(invoice).open && !!due && due < today;
};

export const formatDeadline = (raw: unknown): string => {
  const day = dayKey(raw);
  if (!day) return 'Срок не указан';
  const [year, month, date] = day.split('-').map(Number);
  const value = new Date(year, month - 1, date);
  return value.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', ...(year !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
};

export const invoiceAddress = (invoice: any): string => {
  const raw = invoice.address || invoice.Адрес;
  return typeof raw === 'string' ? raw.trim() || 'Адрес не указан' : String(raw?.address || raw?.value || 'Адрес не указан');
};

export const matchesInvoiceSearch = (invoice: any, query: string): boolean => {
  const words = query.toLocaleLowerCase('ru-RU').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const fields = [
    invoice.number, invoice.Номер, invoiceAddress(invoice), invoice.description, invoice.service,
    invoice.comment, invoice.applicant, invoice.lic, invoiceStatus(invoice).label, invoice.worker?.name,
    ...(Array.isArray(invoice.works) ? invoice.works.flatMap((work: any) => [work.work, work.equipment]) : []),
  ];
  const text = fields.map((value) => String(value || '')).join(' ').toLocaleLowerCase('ru-RU');
  return words.every((word) => text.includes(word));
};

const NEW_STATUS = new Set(['новый', 'новая']);
const WORK_STATUS = new Set(['назначен', 'назначена', 'в работе']);
const DONE_STATUS = new Set(['завершен', 'завершён', 'завершено', 'завершена']);

export const invoiceGroup = (invoice: any): InvoiceFilter => {
  const key = String(invoice.status || invoice.Статус || '').trim().toLocaleLowerCase('ru-RU');
  if (NEW_STATUS.has(key)) return 'new';
  if (WORK_STATUS.has(key)) return 'work';
  if (DONE_STATUS.has(key)) return 'completed';
  return 'other';
};

export const matchesInvoiceFilter = (invoice: any, filter: InvoiceFilter, _today: string): boolean =>
  invoiceGroup(invoice) === filter;

const sameText = (left: unknown, right: unknown) => {
  const a = String(left || '').trim();
  const b = String(right || '').trim();
  return !!a && !!b && a.localeCompare(b, 'ru-RU', { sensitivity: 'accent' }) === 0;
};

const guidKey = (value: unknown) => String(value || '').replace(/[{}]/g, '').trim().toLowerCase();

const NIL_GUID = '00000000-0000-0000-0000-000000000000';

export const invoiceExecutor = (
  invoice: any,
  workers: Array<{ id?: string; name?: string }> = [],
): { id: string; name: string } => {
  const raw = String(invoice?.executor || invoice?.worker?.id || '').replace(/[{}]/g, '').trim();
  const storedName = String(invoice?.worker?.name || '').trim();
  if (!raw || guidKey(raw) === NIL_GUID) return { id: '', name: storedName };
  if (!/^[0-9a-f-]{36}$/i.test(raw)) {
    const byName = workers.find((worker) => sameText(worker?.name, raw));
    return { id: String(byName?.id || ''), name: String(byName?.name || raw).trim() };
  }
  const key = guidKey(raw);
  const match = workers.find((worker) => guidKey(worker?.id) === key);
  return { id: String(match?.id || raw), name: String(match?.name || storedName).trim() };
};

export const matchesInvoiceWorker = (invoice: any, worker: { id?: string; name?: string } | null): boolean => {
  const workerId = String(worker?.id || '').trim();
  if (!workerId) return true;
  const executor = invoice?.executor;
  const linkedId = invoice?.worker?.id;
  if (sameText(executor, workerId) || sameText(linkedId, workerId)) return true;
  const hasId = String(executor || '').trim() || String(linkedId || '').trim();
  if (!hasId) return sameText(invoice?.worker?.name, worker?.name);
  return false;
};
