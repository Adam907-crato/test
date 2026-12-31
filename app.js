/* ========================================================
   محاسب — mohaseb | app.js (المرحلة 1 + 2)
   ======================================================== */
const { createClient } = supabase;
const sb = createClient(
  window.MOHASEB_CONFIG.SUPABASE_URL,
  window.MOHASEB_CONFIG.SUPABASE_ANON_KEY
);

/* ===== Splash ===== */
window.addEventListener('load', () => {
  setTimeout(() => {
    document.getElementById('splash').classList.add('hidden');
    document.getElementById('topbar').classList.remove('hidden');
    boot();
  }, 800);
});

/* ===== Theme ===== */
const themeBtn = document.getElementById('themeBtn');
themeBtn.onclick = () => {
  document.body.classList.toggle('light');
  themeBtn.textContent = document.body.classList.contains('light') ? '☀️' : '🌙';
  localStorage.setItem('mohaseb_theme', document.body.classList.contains('light') ? 'light' : 'dark');
};
if (localStorage.getItem('mohaseb_theme') === 'light') {
  document.body.classList.add('light');
  themeBtn.textContent = '☀️';
}

/* ===== Calculator (Landing) ===== */
['calcPrice','calcCost','calcFees','calcShip'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('input', calc);
});
function calc(){
  const p = +document.getElementById('calcPrice').value || 0;
  const c = +document.getElementById('calcCost').value || 0;
  const f = +document.getElementById('calcFees').value || 0;
  const s = +document.getElementById('calcShip').value || 0;
  document.getElementById('calcResult').textContent = (p - c - f - s) + ' ج';
}
calc();

/* ===== Auth UI ===== */
function showAuth(mode){
  document.getElementById('authScreen').classList.remove('hidden');
  switchTab(mode);
}
function closeAuth(){ document.getElementById('authScreen').classList.add('hidden'); }
function switchTab(mode){
  document.getElementById('loginForm').classList.toggle('hidden', mode !== 'login');
  document.getElementById('signupForm').classList.toggle('hidden', mode !== 'signup');
  document.getElementById('tabLogin').classList.toggle('active', mode === 'login');
  document.getElementById('tabSignup').classList.toggle('active', mode === 'signup');
  document.getElementById('authMsg').textContent = '';
}
function authMsg(t, ok=false){
  const el = document.getElementById('authMsg');
  el.textContent = t;
  el.className = 'msg' + (ok ? ' ok' : '');
}

document.getElementById('signupForm').onsubmit = async (e) => {
  e.preventDefault();
  const phone = document.getElementById('suPhone').value.trim();
  if (!/^01[0125][0-9]{8}$/.test(phone))
    return authMsg('رقم الموبايل لازم 11 رقم ويبدأ بـ 010/011/012/015');
  if (document.getElementById('suPass').value.length < 8)
    return authMsg('كلمة المرور 8 حروف على الأقل');
  if (document.getElementById('suPass').value !== document.getElementById('suPass2').value)
    return authMsg('كلمتا المرور مش متطابقتين');

  const { error } = await sb.auth.signUp({
    email: document.getElementById('suEmail').value.trim(),
    password: document.getElementById('suPass').value,
    options: {
      data: {
        name: document.getElementById('suName').value.trim(),
        phone,
        field: document.getElementById('suField').value
      }
    }
  });
  if (error) return authMsg(error.message);
  authMsg('تم إنشاء الحساب ✅ افتح إيميلك لتفعيل الحساب', true);
};

document.getElementById('loginForm').onsubmit = async (e) => {
  e.preventDefault();
  const { error } = await sb.auth.signInWithPassword({
    email: document.getElementById('loginEmail').value.trim(),
    password: document.getElementById('loginPass').value
  });
  if (error) return authMsg(error.message);
  closeAuth();
  checkSession();
};

async function forgotPass(){
  const email = prompt('اكتب إيميلك وهنبعتلك رابط تغيير كلمة المرور:');
  if (!email) return;
  const { error } = await sb.auth.resetPasswordForEmail(email);
  alert(error ? error.message : 'اتبعتلك رابط على الإيميل ✅');
}

/* ===== State ===== */
let state = { user:null, profile:null, products:[], orders:[], settings:{} };

/* ===== Session / Routing ===== */
async function checkSession(){
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { showLanding(); return; }
  state.user = session.user;

  const { data: profile } = await sb.from('profiles')
    .select('*').eq('id', session.user.id).maybeSingle();
  state.profile = profile;

  if (!profile || !profile.onboarded) { showOnboard(); return; }
  await loadData();
  showDashboard();
}

function showLanding(){
  document.getElementById('landing').classList.remove('hidden');
  document.getElementById('onboard').classList.add('hidden');
  document.getElementById('dashboard').classList.add('hidden');
}
function showOnboard(){
  document.getElementById('landing').classList.add('hidden');
  document.getElementById('onboard').classList.remove('hidden');
  document.getElementById('dashboard').classList.add('hidden');
}
function showDashboard(){
  document.getElementById('landing').classList.add('hidden');
  document.getElementById('onboard').classList.add('hidden');
  document.getElementById('dashboard').classList.remove('hidden');
  renderDashboard();
}

document.getElementById('onboardForm').onsubmit = async (e) => {
  e.preventDefault();
  const { error } = await sb.from('profiles').upsert({
    id: state.user.id,
    name: state.user.user_metadata?.name || '',
    phone: state.user.user_metadata?.phone || '',
    field: document.getElementById('obField').value,
    business_name: document.getElementById('obName').value,
    sell_where: document.getElementById('obWhere').value,
    has_branches: document.getElementById('obBranches').value === 'أيوه',
    has_staff: document.getElementById('obStaff').value === 'أيوه',
    onboarded: true
  });
  if (error) return alert(error.message);
  state.profile = { ...(state.profile||{}), field: document.getElementById('obField').value, onboarded:true };
  await loadData();
  showDashboard();
};

async function logout(){
  await sb.auth.signOut();
  state = { user:null, profile:null, products:[], orders:[], settings:{} };
  showLanding();
}

/* ===== Data Layer (records table) ===== */
async function loadData(){
  const { data, error } = await sb.from('records').select('*').eq('user_id', state.user.id);
  if (error) { console.error(error); return; }
  state.products = data.filter(r => r.kind === 'product').map(r => ({ id:r.id, ...r.data }));
  state.orders   = data.filter(r => r.kind === 'order').map(r => ({ id:r.id, ...r.data }));
  const st = data.find(r => r.kind === 'settings');
  state.settings = st ? st.data : {};
}

function genId(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,7); }

async function saveRecord(kind, obj){
  const id = obj.id || genId();
  obj.id = id;
  const { error } = await sb.from('records').upsert({
    user_id: state.user.id, kind, id, data: obj, updated_at: new Date().toISOString()
  });
  if (error) { alert('خطأ في الحفظ: ' + error.message); return null; }
  return obj;
}
async function deleteRecord(kind, id){
  await sb.from('records').delete()
    .eq('user_id', state.user.id).eq('kind', kind).eq('id', id);
}

/* ========================================================
   محرك حساب الربح (نفس قواعد الملف بالظبط)
   ======================================================== */
function defaultFees(){
  return [
    { name:'تكت', value:15, method:'per_item', type:'basic' },
    { name:'تغليف', value:60, method:'per_item', type:'basic' },
    { name:'مطبوعات', value:10, method:'per_item', type:'basic' },
    { name:'شحن مصنع', value:50, method:'per_item', type:'basic' },
    { name:'مصد مخاطر', value:50, method:'per_item', type:'held' },
    { name:'صندوق مرتجعات', value:50, method:'per_item', type:'returns_fund' },
    { name:'شرط 2000 ج', value:30, method:'per_order', type:'conditional', threshold:2000 },
    { name:'مصاريف أوردر', value:30, method:'per_order', type:'basic' }
  ];
}

function calcFees(productFees, qty, orderTotal){
  const fees = (productFees && productFees.length) ? productFees : defaultFees();
  let basic = 0, held = 0, returnsFund = 0, conditional = 0;
  fees.forEach(f => {
    let amt = 0;
    if (f.method === 'per_item') amt = (+f.value || 0) * qty;
    else amt = (+f.value || 0);

    if (f.type === 'basic') basic += amt;
    else if (f.type === 'held') held += amt;
    else if (f.type === 'returns_fund') returnsFund += amt;
    else if (f.type === 'conditional') {
      if (orderTotal >= (f.threshold || 2000)) conditional += amt;
    } else if (f.type === 'tiered') {
      const from = f.from || 0, step = f.step || 1000;
      if (orderTotal >= from) {
        const times = 1 + Math.floor((orderTotal - from) / step);
        basic += times * (+f.value || 0);
      }
    }
  });
  return { basic, held, returnsFund, conditional };
}

const STATUS_FINANCIAL = {
  'تحت المراجعة':'prep', 'تم التأكيد':'prep', 'في انتظار الدفع':'prep',
  'تم الدفع':'prep', 'فشل الدفع':'cancelled', 'قيد التجهيز':'prep',
  'بانتظار الشحن':'shipping', 'قيد التوصيل':'delivery', 'تم التوصيل':'delivered',
  'تم الإلغاء':'cancelled', 'مرتجع من الشحن':'returned',
  'العميل طلب الإرجاع':'returned', 'جاري الإرجاع':'returned',
  'تم الإرجاع':'returned', 'عدم الرد':'no_answer'
};
const ORDER_STATUSES = Object.keys(STATUS_FINANCIAL);

/**
 * حساب ربح الأوردر حسب القواعد:
 * - الإجمالي = مجموع(السعر×الكمية) − خصم العميل
 * - الربح = الإيراد − التكلفة − الأساسي − الصندوق − المشروط − المعلق − فرق الشحن
 * - ملغي: 0
 * - مرتجع: خسارة = شحن + رسوم مرتجع (100 ج)
 */
function calcOrderProfit(order){
  const status = order.status || 'تحت المراجعة';
  const fin = STATUS_FINANCIAL[status] || 'prep';
  const discount = (+order.discount || 0);
  const shipping = (+order.shipping || 0);
  const deposit = (+order.deposit || 0);
  const shippingDiff = (+order.shippingDiff || 0);
  const items = order.items || [];

  // ملغي: لا ربح ولا خسارة
  if (fin === 'cancelled') {
    return { revenue:0, cost:0, fees:0, held:0, returnsFund:0, conditional:0,
             profit:0, receivable:0, fin };
  }

  // مرتجع: خسارة الشحن + رسوم المرتجع
  if (fin === 'returned') {
    const returnFee = 100;
    const loss = shipping + returnFee;
    return { revenue:0, cost:0, fees:0, held:0, returnsFund:0, conditional:0,
             profit:-loss, receivable:0, fin, note:'خسارة شحن ورسوم مرتجع' };
  }

  let revenueRaw = 0, cost = 0;
  let basic = 0, held = 0, returnsFund = 0, conditional = 0;

  items.forEach(it => {
    const qty = +it.qty || 0;
    const price = +it.price || 0;
    const unitCost = +it.unitCost || 0;
    revenueRaw += price * qty;
    cost += unitCost * qty;

    // threshold الشرط على إجمالي الأوردر (بعد الخصم)
    const orderTotal = revenueRaw - discount;
    const f = calcFees(it.fees, qty, orderTotal);
    basic += f.basic;
    held += f.held;
    returnsFund += f.returnsFund;
    conditional += f.conditional;
  });

  const revenue = revenueRaw - discount;
  const profit = revenue - cost - basic - returnsFund - conditional - held - shippingDiff;
  const receivable = (+order.total || revenue) + (order.shipOnCustomer ? shipping : 0) - deposit;

  return { revenue, cost, fees:basic, held, returnsFund, conditional, profit, receivable, fin };
}

/* ===== Dashboard ===== */
function renderDashboard(){
  const dash = document.getElementById('dashboard');
  dash.innerHTML = `
    <div class="main-with-side">
      <aside class="sidebar">
        <a href="#" class="active" data-sec="home" onclick="showSection('home');return false">🏠 الرئيسية</a>
        <a href="#" data-sec="products" onclick="showSection('products');return false">📦 المنتجات</a>
        <a href="#" data-sec="orders" onclick="showSection('orders');return false">🧾 الأوردرات</a>
        <a href="#" onclick="logout();return false">🚪 خروج</a>
      </aside>
      <div class="page" id="sec"></div>
    </div>`;
  showSection('home');
}

function showSection(name){
  document.querySelectorAll('.sidebar a').forEach(a => {
    a.classList.toggle('active', a.dataset.sec === name);
  });
  const sec = document.getElementById('sec');
  if (name === 'home') renderHome(sec);
  else if (name === 'products') renderProducts(sec);
  else if (name === 'orders') renderOrders(sec);
}

function todayStr(){ return new Date().toISOString().slice(0,10); }

function renderHome(sec){
  const today = todayStr();
  const todayOrders = state.orders.filter(o =>
    o.status === 'تم التوصيل' && (o.createdAt||'').slice(0,10) === today);
  const todayProfit = todayOrders.reduce((s,o) => s + calcOrderProfit(o).profit, 0);

  const monthPrefix = today.slice(0,7);
  const monthOrders = state.orders.filter(o => (o.createdAt||'').slice(0,7) === monthPrefix);
  let monthProfit = 0;
  monthOrders.forEach(o => { monthProfit += calcOrderProfit(o).profit; });

  sec.innerHTML = `
    <div class="page-head"><h2>الرئيسية</h2></div>
    <div class="help-line">ربح النهارده محسوب من الأوردرات المتسلمة النهارده.</div>
    <div class="grid3">
      <div class="stat-card"><div class="lbl">ربح النهارده</div><div class="num">${todayProfit.toFixed(0)} ج</div></div>
      <div class="stat-card"><div class="lbl">صافي الشهر (تقديري)</div><div class="num">${monthProfit.toFixed(0)} ج</div></div>
      <div class="stat-card"><div class="lbl">عدد المنتجات</div><div class="num">${state.products.length}</div></div>
      <div class="stat-card"><div class="lbl">عدد الأوردرات</div><div class="num">${state.orders.length}</div></div>
    </div>
    <div class="card">
      <h3>ابدأ من هنا</h3>
      <ul>
        <li>ضيف منتجاتك من صفحة <a href="#" onclick="showSection('products');return false">المنتجات</a>.</li>
        <li>سجّل أول أوردر من صفحة <a href="#" onclick="showSection('orders');return false">الأوردرات</a>.</li>
      </ul>
    </div>`;

  const tp = document.getElementById('todayProfit');
  if (tp) tp.innerHTML = `ربح النهارده: <b>${todayProfit.toFixed(0)} ج</b>`;
}

/* ===== Products ===== */
function renderProducts(sec){
  sec.innerHTML = `
    <div class="page-head">
      <h2>المنتجات</h2>
      <button class="btn primary" onclick="openProductForm()">+ منتج جديد</button>
    </div>
    <div class="help-line">كل منتج له سعر بيع وتكلفة وبنود تكلفة. البنود الافتراضية من الملف.</div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>الاسم</th><th>الكود</th><th>سعر البيع</th><th>التكلفة</th><th>الربح المتوقع</th><th></th></tr>
        </thead>
        <tbody id="prodBody"></tbody>
      </table>
    </div>`;

  const tbody = document.getElementById('prodBody');
  if (!state.products.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--muted)">مافيش منتجات لسه</td></tr>`;
    return;
  }

  state.products.forEach(p => {
    const f = calcFees(p.fees, 1, 0);
    const estProfit = (+p.price||0) - (+p.cost||0) - f.basic - f.held - f.returnsFund;
    tbody.innerHTML += `
      <tr>
        <td>${p.name||''}</td>
        <td>${p.code||'-'}</td>
        <td>${(+p.price||0).toFixed(0)} ج</td>
        <td>${(+p.cost||0).toFixed(0)} ج</td>
        <td style="color:${estProfit>=0?'var(--success)':'var(--error)'}">${estProfit.toFixed(0)} ج</td>
        <td>
          <button class="btn link" onclick="editProduct('${p.id}')">تعديل</button>
          <button class="btn link" style="color:var(--error)" onclick="delProduct('${p.id}')">حذف</button>
        </td>
      </tr>`;
  });
}

function feeRowHtml(f={}){
  return `
    <div class="fee-row">
      <input placeholder="الاسم" value="${f.name||''}" style="flex:1.2">
      <input type="number" placeholder="القيمة" value="${f.value||0}" style="width:70px">
      <select style="width:110px">
        <option value="per_item" ${f.method==='per_item'?'selected':''}>لكل قطعة</option>
        <option value="per_order" ${f.method==='per_order'?'selected':''}>لكل أوردر</option>
      </select>
      <select style="width:110px">
        <option value="basic" ${f.type==='basic'?'selected':''}>أساسي</option>
        <option value="held" ${f.type==='held'?'selected':''}>احتياطي معلق</option>
        <option value="returns_fund" ${f.type==='returns_fund'?'selected':''}>صندوق مرتجعات</option>
        <option value="conditional" ${f.type==='conditional'?'selected':''}>مشروط</option>
        <option value="tiered" ${f.type==='tiered'?'selected':''}>متدرج</option>
      </select>
      <button class="rm" type="button" onclick="this.parentElement.remove()">✕</button>
    </div>`;
}

function openProductForm(prod){
  const p = prod || { name:'', code:'', price:0, cost:0, fees:defaultFees(), noStock:false };
  const feeRows = (p.fees||defaultFees()).map(feeRowHtml).join('');

  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.innerHTML = `
    <div class="modal-card">
      <h2>${prod ? 'تعديل منتج' : 'منتج جديد'}</h2>
      <form id="prodForm" class="form">
        <div class="field"><label>الاسم</label><input id="pfName" required value="${p.name||''}"></div>
        <div class="row">
          <div class="field"><label>الكود (اختياري)</label><input id="pfCode" value="${p.code||''}"></div>
          <div class="field"><label>سعر البيع</label><input id="pfPrice" type="number" min="0" value="${p.price||0}" required></div>
        </div>
        <div class="row">
          <div class="field"><label>التكلفة</label><input id="pfCost" type="number" min="0" value="${p.cost||0}" required></div>
          <div class="field"><label>بدون مخزون؟</label>
            <select id="pfNoStock">
              <option value="no" ${!p.noStock?'selected':''}>لا</option>
              <option value="yes" ${p.noStock?'selected':''}>أيوه</option>
            </select>
          </div>
        </div>
        <h3 style="margin-top:14px">بنود التكلفة</h3>
        <div id="feeList">${feeRows}</div>
        <button type="button" class="btn" onclick="addFeeRow()">+ بند</button>
        <div style="margin-top:14px;display:flex;gap:8px">
          <button class="btn primary" type="submit">حفظ</button>
          <button class="btn" type="button" onclick="this.closest('.modal').remove()">إلغاء</button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(modal);

  modal.querySelector('#prodForm').onsubmit = async (e) => {
    e.preventDefault();
    const fees = [...modal.querySelectorAll('#feeList .fee-row')].map(r => {
      const ins = r.querySelectorAll('input');
      const sels = r.querySelectorAll('select');
      return {
        name: ins[0].value.trim(),
        value: +ins[1].value || 0,
        method: sels[0].value,
        type: sels[1].value
      };
    }).filter(f => f.name);

    const obj = {
      id: p.id,
      name: document.getElementById('pfName').value.trim(),
      code: document.getElementById('pfCode').value.trim(),
      price: +document.getElementById('pfPrice').value || 0,
      cost: +document.getElementById('pfCost').value || 0,
      fees,
      noStock: document.getElementById('pfNoStock').value === 'yes'
    };

    const saved = await saveRecord('product', obj);
    if (saved) {
      const idx = state.products.findIndex(x => x.id === saved.id);
      if (idx >= 0) state.products[idx] = saved; else state.products.push(saved);
      modal.remove();
      renderProducts(document.getElementById('sec'));
    }
  };
}

function addFeeRow(){
  const div = document.createElement('div');
  div.innerHTML = feeRowHtml();
  document.getElementById('feeList').appendChild(div.firstElementChild);
}

function editProduct(id){
  const p = state.products.find(x => x.id === id);
  if (p) openProductForm(p);
}
async function delProduct(id){
  if (!confirm('حذف المنتج؟')) return;
  await deleteRecord('product', id);
  state.products = state.products.filter(x => x.id !== id);
  renderProducts(document.getElementById('sec'));
}

/* ===== Orders ===== */
function renderOrders(sec){
  sec.innerHTML = `
    <div class="page-head">
      <h2>الأوردرات</h2>
      <button class="btn primary" onclick="openOrderForm()">+ أوردر جديد</button>
    </div>
    <div class="help-line">الربح حسب الحالة: ملغي = 0، مرتجع = خسارة شحن + 100 ج رسوم. الأوردر باحتفظ بنسخة من السعر والتكلفة وقت التسجيل.</div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>#</th><th>العميل</th><th>الإجمالي</th><th>الحالة</th><th>الربح</th><th></th></tr>
        </thead>
        <tbody id="ordBody"></tbody>
      </table>
    </div>`;

  const tbody = document.getElementById('ordBody');
  if (!state.orders.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--muted)">مافيش أوردرات لسه</td></tr>`;
    return;
  }

  state.orders.slice().reverse().forEach(o => {
    const r = calcOrderProfit(o);
    tbody.innerHTML += `
      <tr>
        <td>${o.number || o.id.slice(0,4)}</td>
        <td>${o.customerName||'-'}</td>
        <td>${(+o.total||0).toFixed(0)} ج</td>
        <td><span class="badge ${r.fin==='cancelled'?'err':r.fin==='returned'?'warn':''}">${o.status}</span></td>
        <td style="color:${r.profit>=0?'var(--success)':'var(--error)'}">${r.profit.toFixed(0)} ج</td>
        <td>
          <button class="btn link" onclick="editOrder('${o.id}')">تعديل</button>
          <button class="btn link" style="color:var(--error)" onclick="delOrder('${o.id}')">حذف</button>
        </td>
      </tr>`;
  });
}

function itemRowHtml(prodOpts, it={}){
  return `
    <div class="fee-row item-row">
      <select class="it-prod">${prodOpts}</select>
      <input type="number" class="it-qty" value="${it.qty||1}" min="1" style="width:60px">
      <input type="number" class="it-price" value="${it.price||0}" style="width:80px">
      <button class="rm" type="button" onclick="this.parentElement.remove()">✕</button>
    </div>`;
}

function addItemRow(){
  const prodOpts = state.products.map(p => `<option value="${p.id}">${p.name} — ${p.price} ج</option>`).join('');
  document.getElementById('itemsList').insertAdjacentHTML('beforeend', itemRowHtml(prodOpts));
}

function openOrderForm(ord){
  const o = ord || { number:'', customerName:'', items:[], status:'تحت المراجعة',
                     discount:0, shipping:0, deposit:0, shipOnCustomer:false, shippingDiff:0 };
  const prodOpts = state.products.map(p => `<option value="${p.id}">${p.name} — ${p.price} ج</option>`).join('');
  let itemRows = '';
  if (o.items && o.items.length) {
    itemRows = o.items.map(it => {
      const opts = state.products.map(p =>
        `<option value="${p.id}" ${p.id===it.productId?'selected':''}>${p.name} — ${p.price} ج</option>`).join('');
      return itemRowHtml(opts, it);
    }).join('');
  } else {
    itemRows = itemRowHtml(prodOpts);
  }

  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.innerHTML = `
    <div class="modal-card" style="max-width:560px">
      <h2>${ord ? 'تعديل أوردر' : 'أوردر جديد'}</h2>
      <form id="ordForm" class="form">
        <div class="row">
          <div class="field"><label>رقم الأوردر</label><input id="ofNum" value="${o.number||''}"></div>
          <div class="field"><label>اسم العميل</label><input id="ofCust" value="${o.customerName||''}"></div>
        </div>
        <div class="field"><label>الحالة</label>
          <select id="ofStatus">
            ${ORDER_STATUSES.map(s=>`<option ${o.status===s?'selected':''}>${s}</option>`).join('')}
          </select>
        </div>
        <h3>المنتجات</h3>
        <div id="itemsList">${itemRows}</div>
        <button type="button" class="btn" onclick="addItemRow()">+ منتج</button>
        <div class="row" style="margin-top:10px">
          <div class="field"><label>خصم</label><input id="ofDisc" type="number" value="${o.discount||0}"></div>
          <div class="field"><label>شحن</label><input id="ofShip" type="number" value="${o.shipping||0}"></div>
        </div>
        <div class="row">
          <div class="field"><label>عربون</label><input id="ofDep" type="number" value="${o.deposit||0}"></div>
          <div class="field"><label>فرق شحن</label><input id="ofShipDiff" type="number" value="${o.shippingDiff||0}"></div>
        </div>
        <div class="field"><label>الشحن على العميل؟</label>
          <select id="ofShipCust">
            <option value="no" ${!o.shipOnCustomer?'selected':''}>لا</option>
            <option value="yes" ${o.shipOnCustomer?'selected':''}>أيوه</option>
          </select>
        </div>
        <div style="margin-top:12px;display:flex;gap:8px">
          <button class="btn primary" type="submit">حفظ</button>
          <button class="btn" type="button" onclick="this.closest('.modal').remove()">إلغاء</button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(modal);

  // عند تغيير المنتج، السعر الافتراضي يتحدث تلقائيًا
  modal.querySelectorAll('.it-prod').forEach(sel => {
    sel.onchange = () => {
      const p = state.products.find(x => x.id === sel.value);
      const priceIn = sel.parentElement.querySelector('.it-price');
      if (p && priceIn) priceIn.value = p.price || 0;
    };
  });

  modal.querySelector('#ordForm').onsubmit = async (e) => {
    e.preventDefault();
    const items = [...modal.querySelectorAll('#itemsList .item-row')].map(r => {
      const prodId = r.querySelector('.it-prod').value;
      const p = state.products.find(x => x.id === prodId) || {};
      const qty = +r.querySelector('.it-qty').value || 1;
      const price = +r.querySelector('.it-price').value || (+p.price||0);
      return {
        productId: prodId,
        name: p.name || '',
        qty,
        price,
        unitCost: +p.cost || 0,        // نسخة من التكلفة وقت التسجيل
        fees: p.fees || defaultFees()   // نسخة من البنود وقت التسجيل
      };
    });
    const total = items.reduce((s,it)=>s + it.price*it.qty, 0) - (+document.getElementById('ofDisc').value||0);

    const obj = {
      id: o.id,
      number: document.getElementById('ofNum').value.trim(),
      customerName: document.getElementById('ofCust').value.trim(),
      status: document.getElementById('ofStatus').value,
      items,
      discount: +document.getElementById('ofDisc').value || 0,
      shipping: +document.getElementById('ofShip').value || 0,
      deposit: +document.getElementById('ofDep').value || 0,
      shippingDiff: +document.getElementById('ofShipDiff').value || 0,
      shipOnCustomer: document.getElementById('ofShipCust').value === 'yes',
      total,
      createdAt: o.createdAt || new Date().toISOString()
    };

    const saved = await saveRecord('order', obj);
    if (saved) {
      const idx = state.orders.findIndex(x => x.id === saved.id);
      if (idx >= 0) state.orders[idx] = saved; else state.orders.push(saved);
      modal.remove();
      renderOrders(document.getElementById('sec'));
      // تحديث ربح اليوم في الهيدر
      const today = todayStr();
      const todayProfit = state.orders
        .filter(x => x.status === 'تم التوصيل' && (x.createdAt||'').slice(0,10) === today)
        .reduce((s,x) => s + calcOrderProfit(x).profit, 0);
      const tp = document.getElementById('todayProfit');
      if (tp) tp.innerHTML = `ربح النهارده: <b>${todayProfit.toFixed(0)} ج</b>`;
    }
  };
}

function editOrder(id){
  const o = state.orders.find(x => x.id === id);
  if (o) openOrderForm(o);
}
async function delOrder(id){
  if (!confirm('حذف الأوردر؟')) return;
  await deleteRecord('order', id);
  state.orders = state.orders.filter(x => x.id !== id);
  renderOrders(document.getElementById('sec'));
}

/* ===== اختبارات حساب الربح (في الكونسول) ===== */
function runProfitTests(){
  const results = [];
  const fees = [{ name:'بند أساسي', value:50, method:'per_item', type:'basic' }];

  // 1) بيع 500، تكلفة 200، بند أساسي 50 → متسلم = ربح 250
  const o1 = {
    status:'تم التوصيل',
    items:[{ qty:1, price:500, unitCost:200, fees }],
    total:500, discount:0, shipping:0, deposit:0, shippingDiff:0
  };
  results.push(['متسلم = 250', calcOrderProfit(o1).profit === 250, calcOrderProfit(o1).profit]);

  // 2) نفس الأوردر ملغي = 0
  const o2 = { ...o1, status:'تم الإلغاء' };
  results.push(['ملغي = 0', calcOrderProfit(o2).profit === 0, calcOrderProfit(o2).profit]);

  // 3) مرتجع بشحن 60 = خسارة 60 + رسوم 100 = -160
  const o3 = { ...o1, status:'تم الإرجاع', shipping:60 };
  results.push(['مرتجع = -160', calcOrderProfit(o3).profit === -160, calcOrderProfit(o3).profit]);

  console.table(results.map(r => ({ test:r[0], pass:r[1], value:r[2] })));
  return results;
}
window.runProfitTests = runProfitTests;

/* ===== Boot ===== */
async function boot(){
  await checkSession();
  sb.auth.onAuthStateChange(() => checkSession());
}
