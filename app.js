const { createClient } = supabase;
const sb = createClient(
  window.MOHASEB_CONFIG.SUPABASE_URL,
  window.MOHASEB_CONFIG.SUPABASE_ANON_KEY
);

// splash
window.addEventListener('load', () => {
  setTimeout(() => {
    document.getElementById('splash').classList.add('hidden');
    document.getElementById('topbar').classList.remove('hidden');
    boot();
  }, 900);
});

// theme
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

// calculator
const calcInputs = ['calcPrice','calcCost','calcFees','calcShip'];
calcInputs.forEach(id => document.getElementById(id).addEventListener('input', calc));
function calc(){
  const p = +document.getElementById('calcPrice').value || 0;
  const c = +document.getElementById('calcCost').value || 0;
  const f = +document.getElementById('calcFees').value || 0;
  const s = +document.getElementById('calcShip').value || 0;
  document.getElementById('calcResult').textContent = (p - c - f - s) + ' ج';
}
calc();

// auth modals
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

// signup
document.getElementById('signupForm').onsubmit = async (e) => {
  e.preventDefault();
  const name = suName.value.trim();
  const phone = suPhone.value.trim();
  const field = suField.value;
  const email = suEmail.value.trim();
  const pass = suPass.value;
  const pass2 = suPass2.value;

  if (!/^01[0125][0-9]{8}$/.test(phone)) return authMsg('رقم الموبايل لازم يبدأ بـ 010/011/012/015 ويكون 11 رقم');
  if (pass.length < 8) return authMsg('كلمة المرور 8 حروف على الأقل');
  if (pass !== pass2) return authMsg('كلمتا المرور مش متطابقتين');

  const { data, error } = await sb.auth.signUp({
    email, password: pass,
    options: { data: { name, phone, field } }
  });
  if (error) return authMsg(error.message);
  authMsg('تم إنشاء الحساب ✅ افتح إيميلك لتفعيل الحساب', true);
};

// login
document.getElementById('loginForm').onsubmit = async (e) => {
  e.preventDefault();
  const { error } = await sb.auth.signInWithPassword({
    email: loginEmail.value.trim(),
    password: loginPass.value
  });
  if (error) return authMsg(error.message);
  authMsg('تم الدخول ✅', true);
  closeAuth();
  checkSession();
};

// forgot
async function forgotPass(){
  const email = prompt('اكتب إيميلك وهنبعتلك رابط تغيير كلمة المرور:');
  if (!email) return;
  const { error } = await sb.auth.resetPasswordForEmail(email);
  if (error) return alert(error.message);
  alert('اتبعتلك رابط على الإيميل ✅');
}

// session
async function checkSession(){
  const { data: { session } } = await sb.auth.getSession();
  if (session) {
    const { data: profile } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    if (!profile || !profile.onboarded) {
      showOnboard();
    } else {
      showDashboard();
    }
  } else {
    showLanding();
  }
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
}

// onboard save
document.getElementById('onboardForm').onsubmit = async (e) => {
  e.preventDefault();
  const { data: { session } } = await sb.auth.getSession();
  const { error } = await sb.from('profiles').upsert({
    id: session.user.id,
    name: session.user.user_metadata?.name || '',
    phone: session.user.user_metadata?.phone || '',
    field: obField.value,
    business_name: obName.value,
    sell_where: obWhere.value,
    has_branches: obBranches.value === 'أيوه',
    has_staff: obStaff.value === 'أيوه',
    onboarded: true
  });
  if (error) return alert(error.message);
  showDashboard();
};

async function logout(){
  await sb.auth.signOut();
  showLanding();
}

// boot
async function boot(){
  await checkSession();
  sb.auth.onAuthStateChange(() => checkSession());
}