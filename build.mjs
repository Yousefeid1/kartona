// يحدّث الأرقام المكتوبة في index.html من data.json (عشان الصفحة تبان صح لو الجافاسكربت مقفول)
// الاستخدام: node build.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const data = JSON.parse(readFileSync('data.json', 'utf8'));
const s = data['الإعدادات'] || data.settings || {};
const ledger = data['التحويلات'] || data.donations || [];

const transfer = String(s['رقم_التحويل'] ?? s.transfer ?? '').trim();
const whatsapp = String(s['رقم_واتساب'] ?? s.whatsapp ?? '').trim();

const fmtInt = (n) => new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 0 }).format(n);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const don = ledger.map((d) => ({
  name: String(d['الاسم'] ?? d.name ?? '').trim(),
  amount: Number(d['المبلغ'] ?? d.amount) || 0,
  date: String(d['التاريخ'] ?? d.date ?? '')
}));

const paid = Number(data['الإجمالي_المدفوع'] ?? data.total_paid);
const total = Number.isNaN(paid) ? don.reduce((a, b) => a + b.amount, 0) : paid;

function waNumber(raw) {
  let d = String(raw || '').replace(/[^0-9]/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('01')) d = '20' + d.slice(1);
  if (d.length === 10 && d.startsWith('1')) d = '20' + d;
  return d;
}

const doc = readFileSync('index.html', 'utf8');
const cut = doc.indexOf('<script>');
if (cut < 0) throw new Error('مفيش <script> في الصفحة');
const script = doc.slice(cut);
let html = doc.slice(0, cut);

const setById = (id, value) => {
  const re = new RegExp(`(id="${id}"[^>]{0,60}>)([^<]*)(<)`, 'm');
  if (!re.test(html)) throw new Error('مش لاقي العنصر: ' + id);
  html = html.replace(re, `$1${value}$3`);
};

setById('moneyStat', fmtInt(total));
setById('ledgerCount', fmtInt(don.length));
setById('transferValue', transfer || 'لسه مفيش رقم');

html = html.replace(/(id="copyBtn"[^>]*data-value=")[^"]*(")/, `$1${esc(transfer)}$2`);

const num = waNumber(whatsapp || transfer);
if (num) {
  const href = 'https://wa.me/' + num + '?text=' + encodeURIComponent('تحويل كرتونة، المبلغ: ');
  html = html.replace(/(id="waLink"[^>]*href=")[^"]*(")/, `$1${href}$2`);
}

// الدفتر: رقم تسلسلي واسم وتاريخ، من غير مبالغ
const ledgerRows = don.length
  ? don.map((d, i) => ({ serial: i + 1, name: d.name, date: d.date }))
      .reverse()
      .map((r) =>
        `<tr><td><span class="box-tag">#${r.serial}</span></td><td>${esc(r.name || 'فاعل خير')}</td>` +
        `<td class="qty">${esc(r.date)}</td></tr>`
      ).join('\n          ')
  : `<tr><td colspan="3"><div class="empty"><strong>لسه مفيش تحويلات مسجّلة</strong>أول ما يوصل تحويل، بيتسجل هنا في نفس اليوم.</div></td></tr>`;
html = html.replace(/(<tbody id="ledgerBody">)[\s\S]*?(<\/tbody>)/, `$1\n          ${ledgerRows}\n        $2`);

writeFileSync('index.html', html + script);
console.log(`اتجمع=${total} تحويلات=${don.length}`);
