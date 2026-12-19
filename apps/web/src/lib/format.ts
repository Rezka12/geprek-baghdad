const money = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0, minimumFractionDigits: 0 });
const quantity = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });
const jakarta = { timeZone: 'Asia/Jakarta' };
const isoFormat = new Intl.DateTimeFormat('sv-SE', { ...jakarta, year: 'numeric', month: '2-digit', day: '2-digit' });
export const formatRupiah = (value: number | string) => money.format(Number(value)).replace(/\u00a0/g, ' ');
export const formatJumlah = (value: number | string) => quantity.format(Number(value));
/** Jumlah bertanda, misalnya +50 atau −5.000. */
export const formatSigned = (value: number) => (value > 0 ? '+' : value < 0 ? '−' : '') + quantity.format(Math.abs(value));
export const dateOffset = (days = 0) => isoFormat.format(Date.now() + days * 86_400_000);
export const formatDate = (date: string, long = false) => new Intl.DateTimeFormat('id-ID', { ...jakarta, dateStyle: long ? 'full' : 'medium' }).format(new Date(date + 'T12:00:00+07:00'));
/** Tanggal pendek tanpa tahun, misalnya "19 Nov". */
export const formatDay = (date: string) => new Intl.DateTimeFormat('id-ID', { ...jakarta, day: 'numeric', month: 'short' }).format(new Date(date + 'T12:00:00+07:00')).replace('.', '');
/** Jam dengan titik, misalnya "15.10". */
export const formatTime = (value: string) => value.slice(0, 5).replace(':', '.');
export const timeNow = () => new Intl.DateTimeFormat('sv-SE', { ...jakarta, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
/** Nilai untuk input datetime-local, misalnya "2026-12-19T15:10". */
export const dateTimeNow = () => dateOffset() + 'T' + timeNow();
export const splitDateTime = (value: string) => ({ date: value.slice(0, 10), time: value.slice(11, 16) });
