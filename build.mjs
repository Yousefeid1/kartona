// يحدّث الأرقام المكتوبة في index.html من data.json (عشان الصفحة تبان صح لو الجافاسكربت مقفول)
// الاستخدام: node build.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const data = JSON.parse(readFileSync('data.json', 'utf8'));
const s = data['الإعدادات'] || data.settings || {};
const list = data['الكرتونة'] || data.items || [];
const ledger = data['التحويلات'] || data.donations || [];

const price = Number(s['سعر_الكرتونة'] ?? s.box_price) || 450;
const target = Number(s['عدد_الكراتين_المستهدف'] ?? s.target_boxes) || 100;
const transfer = String(s['رقم_التحويل'] ?? s.transfer ?? '').trim();
const whatsapp = String(s['رقم_واتساب'] ?? s.whatsapp ?? '').trim();

const fmtInt = (n) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(n);
const fmtMoney = (n) => new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const items = list.map((it) => {
  const qty = Number(it['الكمية'] ?? it.qty ?? it.quantity) || 1;
  const unit = Number(it['السعر'] ?? it.price) || 0;
  return { name: String(it['الصنف'] ?? it.name ?? ''), qty, line: Math.round(qty * unit * 100) / 100 };
});
const goods = Math.round(items.reduce((a, b) => a + b.line, 0) * 100) / 100;

const don = ledger.map((d) => ({
  box: Number(d['كرتونة'] ?? d.box) || null,
  name: String(d['الاسم'] ?? d.name ?? '').trim(),
  amount: Number(d['المبلغ'] ?? d.amount) || 0,
  date: String(d['التاريخ'] ?? d.date ?? '')
}));

const total = don.reduce((a, b) => a + b.amount, 0);
const boxes = Math.floor(total / price);
const goal = target * price;
const pct = Math.max(0, Math.min(100, Math.round((total / goal) * 100)));
const remain = Math.max(0, goal - total);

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
const setFill = (key, value) => {
  const re = new RegExp(`(data-fill="${key}"[^>]{0,60}>)([^<]*)(<)`, 'g');
  html = html.replace(re, `$1${value}$3`);
};

setFill('price', fmtInt(price));
setFill('target', fmtInt(target));
setFill('itemCount', fmtInt(items.length));

setById('moneyStat', fmtInt(total));
setById('boxStat', String(boxes));
setById('pctText', pct + '%');
setById('remainText', fmtInt(remain) + ' جنيه فاضلين للهدف');
setById('ledgerCount', String(don.length));
setById('goodsTotal', fmtMoney(goods));
setById('cartonCost', fmtMoney(Math.max(0, Math.round((price - goods) * 100) / 100)));
setById('boxTotal', fmtMoney(price));
setById('transferValue', transfer || 'لسه مفيش رقم');

html = html.replace(/(id="barFill"[^>]*style="width:)[^"]*(")/, `$1${pct}%$2`);
html = html.replace(/(id="bar"[^>]*aria-valuenow=")[^"]*(")/, `$1${pct}$2`);
html = html.replace(/(id="copyBtn"[^>]*data-value=")[^"]*(")/, `$1${esc(transfer)}$2`);

const num = waNumber(whatsapp || transfer);
if (num) {
  const href = 'https://wa.me/' + num + '?text=' + encodeURIComponent('حوّلت في كرتونة، ودي صورة التحويل');
  html = html.replace(/(id="waLink"[^>]*href=")[^"]*(")/, `$1${href}$2`);
}

// جدول الكرتونة
const boxRows = items.map((it) =>
  `<tr><td>${esc(it.name)}</td><td class="qty">${fmtInt(it.qty)}</td><td class="num price">${fmtMoney(it.line)}</td></tr>`
).join('\n          ');
html = html.replace(/(<tbody id="boxBody">)[\s\S]*?(<\/tbody>)/, `$1\n          ${boxRows}\n        $2`);

// الدفتر
const ledgerRows = don.length
  ? don.slice().sort((a, b) => (b.box || 0) - (a.box || 0)).map((d) =>
      `<tr><td><span class="box-tag">#${d.box ?? '-'}</span></td><td>${esc(d.name || 'فاعل خير')}</td>` +
      `<td class="num price">${fmtInt(d.amount)}</td><td class="num qty">${esc(d.date)}</td></tr>`
    ).join('\n          ')
  : `<tr><td colspan="4"><div class="empty"><strong>لسه مفيش تحويلات مسجّلة</strong>أول ما يوصل تحويل، بيتسجل هنا في نفس اليوم.</div></td></tr>`;
html = html.replace(/(<tbody id="ledgerBody">)[\s\S]*?(<\/tbody>)/, `$1\n          ${ledgerRows}\n        $2`);

writeFileSync('index.html', html + script);
console.log(`الكرتونة=${price} الهدف=${target} السلع=${goods} اتجمع=${total} كراتين=${boxes} نسبة=${pct}% تحويلات=${don.length}`);
