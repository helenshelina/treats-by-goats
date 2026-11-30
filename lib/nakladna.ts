import fs from 'fs';
import path from 'path';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { createClient } from '@supabase/supabase-js';

// ─── Постачальник ──────────────────────────────────────────────────────────────
// Реквізити ФГ живуть в env, а не в коді: репозиторій публічний, а реквізити
// специфічні для середовища (у тестах і локально — вигадані значення з .env.example).

const SUPPLIER_ENV = {
  fullName: 'SUPPLIER_FULL_NAME',
  shortName: 'SUPPLIER_SHORT_NAME',
  edrpou: 'SUPPLIER_EDRPOU',
  bankAccount: 'SUPPLIER_IBAN',
  bankName: 'SUPPLIER_BANK_NAME',
  mfo: 'SUPPLIER_MFO',
  releasedBy: 'SUPPLIER_RELEASED_BY',
} as const;

export type Supplier = Record<keyof typeof SUPPLIER_ENV, string>;

// Накладна — бухгалтерський документ, тож без реквізитів краще впасти з
// зрозумілою помилкою, ніж згенерувати PDF з порожніми полями.
export function getSupplier(): Supplier {
  const missing: string[] = [];
  const supplier = {} as Supplier;
  for (const [field, envName] of Object.entries(SUPPLIER_ENV) as [keyof Supplier, string][]) {
    const value = process.env[envName]?.trim();
    if (!value) missing.push(envName);
    supplier[field] = value ?? '';
  }
  if (missing.length) {
    throw new Error(`Не налаштовані реквізити постачальника: ${missing.join(', ')}`);
  }
  return supplier;
}

// ─── Число прописом (українською) ──────────────────────────────────────────────

const ONES_MASC = ['', 'один', 'два', 'три', 'чотири', "п'ять", 'шість', 'сім', 'вісім', "дев'ять"];
const ONES_FEM = ['', 'одна', 'дві', 'три', 'чотири', "п'ять", 'шість', 'сім', 'вісім', "дев'ять"];
const TEENS = ['десять', 'одинадцять', 'дванадцять', 'тринадцять', 'чотирнадцять', "п'ятнадцять", 'шістнадцять', 'сімнадцять', 'вісімнадцять', "дев'ятнадцять"];
const TENS = ['', '', 'двадцять', 'тридцять', 'сорок', "п'ятдесят", 'шістдесят', 'сімдесят', 'вісімдесят', "дев'яносто"];
const HUNDREDS = ['', 'сто', 'двісті', 'триста', 'чотириста', "п'ятсот", 'шістсот', 'сімсот', 'вісімсот', "дев'ятсот"];

function pluralForm(n: number, forms: [string, string, string]): string {
  const mod100 = n % 100;
  const mod10 = n % 10;
  if (mod100 >= 11 && mod100 <= 14) return forms[2];
  if (mod10 === 1) return forms[0];
  if (mod10 >= 2 && mod10 <= 4) return forms[1];
  return forms[2];
}

function tripletToWords(n: number, fem: boolean): string {
  const words: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h) words.push(HUNDREDS[h]);
  if (rest >= 10 && rest < 20) {
    words.push(TEENS[rest - 10]);
  } else {
    const t = Math.floor(rest / 10);
    const u = rest % 10;
    if (t) words.push(TENS[t]);
    if (u) words.push((fem ? ONES_FEM : ONES_MASC)[u]);
  }
  return words.join(' ');
}

function numberToUkrainianWords(n: number): string {
  if (n === 0) return 'нуль';

  const millions = Math.floor(n / 1_000_000) % 1000;
  const thousands = Math.floor(n / 1000) % 1000;
  const units = n % 1000;

  const parts: string[] = [];
  if (millions) {
    parts.push(tripletToWords(millions, false));
    parts.push(pluralForm(millions, ['мільйон', 'мільйони', 'мільйонів']));
  }
  if (thousands) {
    parts.push(tripletToWords(thousands, true));
    parts.push(pluralForm(thousands, ['тисяча', 'тисячі', 'тисяч']));
  }
  if (units || parts.length === 0) {
    parts.push(tripletToWords(units, true));
  }

  return parts.filter(Boolean).join(' ');
}

export function amountToWordsUk(amount: number): string {
  const hryvni = Math.floor(amount);
  const kopiyky = Math.round((amount - hryvni) * 100);
  const words = numberToUkrainianWords(hryvni);
  const capitalized = words.charAt(0).toUpperCase() + words.slice(1);
  const hryvniLabel = pluralForm(hryvni, ['гривня', 'гривні', 'гривень']);
  const kopiykyLabel = pluralForm(kopiyky, ['копійка', 'копійки', 'копійок']);
  return `${capitalized} ${hryvniLabel} ${String(kopiyky).padStart(2, '0')} ${kopiykyLabel}`;
}

// ─── Дата українською ("08 липня 2026 р.") ─────────────────────────────────────

const MONTHS_GENITIVE = [
  'січня', 'лютого', 'березня', 'квітня', 'травня', 'червня',
  'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня',
];

export function formatDateUk(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = MONTHS_GENITIVE[date.getMonth()];
  const year = date.getFullYear();
  return `${day} ${month} ${year} р.`;
}

export function formatDateNumeric(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}.${month}.${date.getFullYear()}`;
}

export function formatMoneyUk(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

export function formatWeightKg(grams: number): string {
  return (grams / 1000).toFixed(3).replace('.', ',');
}

// ─── Наступний номер накладної (ДДММРРРР-N, лічильник за день) ────────────────

function getDb() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function nextNakladnaNumber(date: Date): Promise<{ number: string; documentDate: string }> {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const documentDate = `${yyyy}-${mm}-${dd}`;

  const { count } = await getDb()
    .from('nakladni')
    .select('id', { count: 'exact', head: true })
    .eq('document_date', documentDate);

  const sequence = (count ?? 0) + 1;
  return { number: `${dd}${mm}${yyyy}-${sequence}`, documentDate };
}

// ─── Генерація PDF ──────────────────────────────────────────────────────────────

export type NakladnaItem = {
  name: string;
  unit: string;
  quantity: string;
  price: string;
  sum: string;
};

export type NakladnaData = {
  number: string;
  date: Date;
  clientFirstName: string;
  clientLastName: string | null;
  paymentDate: Date;
  items: NakladnaItem[];
  totalAmount: number;
};

// "Грищенко О." — прізвище + перша літера імені (по батькові не збираємо).
function shortSignatureName(firstName: string, lastName: string | null): string {
  const initial = firstName ? `${firstName.charAt(0).toUpperCase()}.` : '';
  return [lastName, initial].filter(Boolean).join(' ');
}

function loadFont(name: string): Uint8Array {
  return fs.readFileSync(path.join(process.cwd(), 'assets', 'fonts', name));
}

export async function generateNakladnaPdf(data: NakladnaData): Promise<Uint8Array> {
  const SUPPLIER = getSupplier();
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const regular = await pdfDoc.embedFont(loadFont('DejaVuSans.ttf'), { subset: true });
  const bold = await pdfDoc.embedFont(loadFont('DejaVuSans-Bold.ttf'), { subset: true });
  void StandardFonts; // (Стандартні шрифти PDF не підтримують кирилицю — навмисно не використовуються.)

  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const margin = 42;
  const width = page.getWidth() - margin * 2;
  let y = page.getHeight() - margin;

  const black = rgb(0.07, 0.07, 0.07);
  const gray = rgb(0.4, 0.4, 0.4);

  function text(value: string, x: number, size: number, font = regular, color = black) {
    page.drawText(value, { x, y, size, font, color });
  }

  function line(down: number) {
    y -= down;
  }

  // Шапка постачальника
  text(SUPPLIER.fullName, margin, 10, bold);
  line(14);
  text(`Код ЄДРПОУ ${SUPPLIER.edrpou}`, margin, 9, regular, gray);
  line(12);
  text(`п/р ${SUPPLIER.bankAccount}, ${SUPPLIER.bankName}, МФО ${SUPPLIER.mfo}`, margin, 9, regular, gray);
  line(28);

  // Заголовок
  const title = `ВИДАТКОВА НАКЛАДНА № ${data.number} від ${formatDateUk(data.date)}`;
  text(title, margin, 13, bold);
  line(28);

  // Сторони
  text(`Постачальник: ${SUPPLIER.shortName}, код ЄДРПОУ ${SUPPLIER.edrpou}`, margin, 10);
  line(16);
  const fullClientName = [data.clientLastName, data.clientFirstName].filter(Boolean).join(' ');
  text(`Отримувач: ${fullClientName} (фізична особа)`, margin, 10);
  line(16);
  text(`Підстава: оплата за товар, зарахування на рахунок ${formatDateNumeric(data.paymentDate)}`, margin, 10);
  line(26);

  // Таблиця товарів
  const columns = [
    { key: 'index', label: '№', width: 24 },
    { key: 'name', label: 'Назва товару', width: width - 24 - 60 - 60 - 60 - 70 },
    { key: 'unit', label: 'Од. вим.', width: 60 },
    { key: 'quantity', label: 'Кількість', width: 60 },
    { key: 'price', label: 'Ціна', width: 60 },
    { key: 'sum', label: 'Сума', width: 70 },
  ] as const;

  function drawRow(values: string[], font = regular, size = 9) {
    let x = margin;
    values.forEach((value, i) => {
      text(value, x + 2, size, font);
      x += columns[i].width;
    });
  }

  const tableTop = y;
  drawRow(columns.map((c) => c.label), bold, 9);
  line(4);
  page.drawLine({ start: { x: margin, y }, end: { x: margin + width, y }, thickness: 0.75, color: black });
  line(14);

  data.items.forEach((item, i) => {
    drawRow([String(i + 1), item.name, item.unit, item.quantity, item.price, item.sum]);
    line(16);
  });

  page.drawLine({ start: { x: margin, y: y + 4 }, end: { x: margin + width, y: y + 4 }, thickness: 0.75, color: black });

  // Рамка таблиці
  page.drawRectangle({
    x: margin,
    y: y + 4,
    width,
    height: tableTop - y + 10,
    borderColor: black,
    borderWidth: 0.75,
  });

  line(20);

  // Підсумки
  text(`Разом: ${formatMoneyUk(data.totalAmount)} грн`, margin, 10, bold);
  line(14);
  text(`Разом без ПДВ: ${formatMoneyUk(data.totalAmount)} грн`, margin, 9);
  line(13);
  text('ПДВ не нараховується (платник єдиного податку, без ПДВ).', margin, 9, regular, gray);
  line(16);
  text(`Всього до сплати: ${amountToWordsUk(data.totalAmount)}`, margin, 10, bold);
  line(50);

  // Підписи
  text('Відпустив(-ла): ____________________ / ' + SUPPLIER.releasedBy + ' /', margin, 10);
  line(24);
  text('Отримав(-ла): ____________________ / ' + shortSignatureName(data.clientFirstName, data.clientLastName) + ' /', margin, 10);

  return pdfDoc.save();
}
