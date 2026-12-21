/* auth.js — lớp đăng nhập dùng chung cho mọi trang (đặt cùng thư mục với index.html).
   Mỗi trang con chỉ cần thêm 1 dòng trong <head>:  <script src="auth.js"></script>
   Trang cần quyền riêng:  <script src="auth.js" data-feature="qa_expired"></script> */
(function () {
  var KEY = 'hub_session', HOME = 'index.html';
  var HUB_API = "https://script.google.com/macros/s/AKfycbzQj1ADrFFHyaCPARFNXzs5aBicbgVFklN6w8XEMzOMwAMH-eVly-mkAcBzyPEgtFoR2g/exec";
  var root = document.documentElement, cs = document.currentScript;
  var FEATURE = (cs && cs.getAttribute('data-feature')) || '';

  function load() { try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.token && s.exp > Date.now()) return s; } catch (e) {} return null; }
  function can(s) { var f = (s && s.features) || []; return !FEATURE || f.indexOf('*') !== -1 || f.indexOf(FEATURE) !== -1; }
  var s = load();

  window.HubAuth = {
    session: function () { return s; },
    isAdmin: function () { return !!(s && s.admin); },
    store: function () { return s && !s.admin ? String(s.store || '') : ''; },
    token: function () { return s ? s.token : ''; },
    logout: function () { try { localStorage.removeItem(KEY); } catch (e) {} location.replace(HOME); }
  };

  function deny(clear) {
    if (clear) { try { localStorage.removeItem(KEY); } catch (e) {} }
    root.style.visibility = 'hidden';
    location.replace(HOME);
  }
  if (!s) return deny(true);                 // chưa đăng nhập / hết hạn
  if (!can(s)) return deny(false);           // không có quyền trang này

  var admin = !!s.admin, st = String(s.store || '');

  // Cửa hàng thường: ép mọi trang dùng đúng số cửa hàng đã đăng nhập (admin tự chọn)
  if (!admin) {
    try {
      ['mtoz_store', 'store_no', 'gv_store', 'daotao_last_store', 'tagStore', 'timeline_store_v1'].forEach(function (k) { localStorage.setItem(k, st); });
      localStorage.setItem('timeline_stores_list_v1', JSON.stringify([st]));
    } catch (e) {}
    var css = document.createElement('style');
    css.textContent = '#bStore,#storeBtn,#storeChip{display:none!important}';   // nút "đổi cửa hàng" của từng trang
    document.head.appendChild(css);
    document.addEventListener('DOMContentLoaded', function () {
      ['storeNo', 'storeSet', 'inStore'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) { el.value = st; el.readOnly = true; el.style.opacity = '.7'; }
      });
    });
  }

  // Gửi yêu cầu tới Apps Script của hệ thống, kèm token (+ số cửa hàng với tài khoản cửa hàng).
  // Trang nào cần thì gọi HubAuth.fetch(...). Hàm fetch gốc của trình duyệt được giữ nguyên.
  var hubBase = HUB_API.split('/exec')[0];
  window.HubAuth.fetch = function (input, init) {
    var url = String(input);
    if (s && url.indexOf('https://script.google.com/') === 0 && url.indexOf(hubBase) !== 0) {
      var method = ((init && init.method) || 'GET').toUpperCase();
      if (method === 'GET') {
        var u = new URL(url);
        u.searchParams.set('hubToken', s.token);
        if (!admin) {
          u.searchParams.set('hubStore', st);
          ['store', 'storeNo'].forEach(function (k) { if (u.searchParams.has(k)) u.searchParams.set(k, st); });
        }
        url = u.toString();
      } else if (init && typeof init.body === 'string' && init.body.charAt(0) === '{') {
        var b = JSON.parse(init.body);
        b.hubToken = s.token;
        if (!admin) {
          b.hubStore = st;
          ['store', 'storeNo'].forEach(function (k) { if (k in b) b[k] = st; });
          if (Array.isArray(b.data)) b.data.forEach(function (it) { if (it && typeof it === 'object' && 'store' in it) it.store = st; });
        }
        init = Object.assign({}, init, { body: JSON.stringify(b) });
      }
    }
    return window.fetch(url, init);
  };

  // Xác thực lại với máy chủ ở nền (khóa tài khoản / đổi mật khẩu nơi khác thì tự đăng xuất)
  fetch(HUB_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'verify', token: s.token }) })
    .then(function (r) { return r.text(); }).then(function (t) {
      var j = JSON.parse(t);
      if (!j.ok) return deny(true);
      s.features = j.data.features || []; s.name = j.data.name || s.name; s.mustChange = false;
      try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
      if (!can(s)) deny(false);
    }).catch(function () { /* mất mạng: giữ phiên cục bộ */ });
})();