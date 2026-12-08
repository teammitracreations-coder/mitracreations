/**
 * Hidden /admin Coupon Management Controller (No separate backend required).
 * Persists locally in localStorage and syncs to Google Sheets when deployed.
 */
(function() {
  const ADMIN_PASSWORD_HASH = 'e136f7af8f84a86db66a4f87cc9a436b7a20f1a114115adca55b747d1b693dc2';
  const SESSION_KEY = 'mitra_admin_session_pw';

  // Pure-JS SHA-256 so password hashing works on plain HTTP LAN URLs (e.g. 192.168.x.x) too.
  function sha256Hex(input) {
    const bytes = new TextEncoder().encode(String(input || ''));
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    const H = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ];

    const bitLen = bytes.length * 8;
    const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
    const buf = new Uint8Array(paddedLen);
    buf.set(bytes);
    buf[bytes.length] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(paddedLen - 4, bitLen >>> 0, false);

    const w = new Uint32Array(64);
    const rotr = (n, x) => (x >>> n) | (x << (32 - n));

    for (let offset = 0; offset < paddedLen; offset += 64) {
      for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
        const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }

      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
      H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
      H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }

    return H.map(v => v.toString(16).padStart(8, '0')).join('');
  }

  const loginSection = document.getElementById('admin-login-section');
  const panelSection = document.getElementById('admin-panel-section');
  const loginForm = document.getElementById('admin-login-form');
  const passwordInput = document.getElementById('admin-password-input');
  const loginStatus = document.getElementById('login-status');
  const createForm = document.getElementById('create-coupon-form');
  const actionStatus = document.getElementById('admin-action-status');
  const couponListEl = document.getElementById('admin-coupon-list');
  const syncPill = document.getElementById('sync-status-pill');
  const logoutBtn = document.getElementById('btn-admin-logout');

  let remoteCouponsSupported = false;

  function showStatus(el, msg, type) {
    if (!el) return;
    el.textContent = msg;
    el.className = 'status-banner is-visible is-' + (type || 'info');
  }

  function clearStatus(el) {
    if (!el) return;
    el.className = 'status-banner';
    el.textContent = '';
  }

  async function verifyPassword(password) {
    if (sha256Hex(password) === ADMIN_PASSWORD_HASH) {
      return true;
    }
    const webhookUrl = CONFIG.googleSheets && CONFIG.googleSheets.webhookUrl;
    if (!webhookUrl || !remoteCouponsSupported) return false;

    try {
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'verify_admin', password })
      });
      const data = await resp.json().catch(() => null);
      return Boolean(resp.ok && data && data.authorized === true);
    } catch (e) {
      return false;
    }
  }

  async function postSheetAction(payload) {
    const webhookUrl = CONFIG.googleSheets && CONFIG.googleSheets.webhookUrl;
    if (!webhookUrl || !remoteCouponsSupported) return { synced: false };

    try {
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      const data = await resp.json().catch(() => null);
      if (resp.ok && data && data.status === 'success' && data.coupons && typeof data.coupons === 'object') {
        CONFIG._remoteCoupons = data.coupons;
        remoteCouponsSupported = true;
        return { synced: true, data };
      }
      if (data && data.code === 'UNAUTHORIZED') {
        return { synced: false, unauthorized: true, error: data.error };
      }
    } catch (e) {
      // Fall back to local storage sync
    }
    return { synced: false };
  }

  function renderCouponList() {
    if (!couponListEl) return;
    const coupons = CONFIG.getResolvedCoupons();
    const entries = Object.values(coupons);
    couponListEl.textContent = '';

    if (entries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'सध्या कोणताही सक्रिय कूपन कोड नाही.';
      couponListEl.appendChild(empty);
      return;
    }

    entries.forEach(coupon => {
      const row = document.createElement('div');
      row.className = 'coupon-row';

      const info = document.createElement('div');
      info.className = 'coupon-row-info';

      const codeEl = document.createElement('strong');
      codeEl.textContent = coupon.code;

      const badge = document.createElement('span');
      badge.className = 'coupon-row-badge';
      badge.textContent = coupon.type === 'percentage'
        ? `${coupon.value}% OFF`
        : `₹${coupon.value} OFF`;

      const meta = document.createElement('span');
      meta.className = 'coupon-row-meta';
      const minText = coupon.minSubtotal > 0 ? ` · किमान ₹${coupon.minSubtotal}` : '';
      meta.textContent = `${coupon.description || ''}${minText}`;

      info.appendChild(codeEl);
      info.appendChild(badge);
      info.appendChild(meta);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-danger';
      delBtn.textContent = 'हटवा (Delete)';
      delBtn.addEventListener('click', () => handleDeleteCoupon(coupon.code, delBtn));

      row.appendChild(info);
      row.appendChild(delBtn);
      couponListEl.appendChild(row);
    });
  }

  async function refreshCoupons() {
    const res = await CONFIG.syncRemoteCoupons();
    remoteCouponsSupported = Boolean(res && res.synced);
    if (syncPill) {
      syncPill.textContent = remoteCouponsSupported
        ? 'Google Sheets Synced'
        : 'Local Storage Mode';
    }
    renderCouponList();
  }

  async function handleCreateCoupon(event) {
    event.preventDefault();
    clearStatus(actionStatus);

    const codeInput = document.getElementById('new-coupon-code');
    const typeInput = document.getElementById('new-coupon-type');
    const valueInput = document.getElementById('new-coupon-value');
    const minInput = document.getElementById('new-coupon-min');
    const descInput = document.getElementById('new-coupon-desc');
    const submitBtn = document.getElementById('btn-create-coupon');

    const code = String(codeInput.value || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const type = typeInput.value === 'flat' ? 'flat' : 'percentage';
    const value = Math.round(Number(valueInput.value) || 0);
    const minSubtotal = Math.max(0, Math.round(Number(minInput.value) || 0));
    const rawDesc = String(descInput.value || '').trim();

    if (!code || code.length < 3) {
      showStatus(actionStatus, 'कूपन कोड किमान ३ अक्षरे/अंकांचा असावा (उदा. DIWALI20).', 'error');
      return;
    }
    if (value <= 0 || (type === 'percentage' && value > 90)) {
      showStatus(actionStatus, type === 'percentage' ? 'टक्केवारी १ ते ९० दरम्यान असावी.' : 'सूट रक्कम ₹१ पेक्षा जास्त असावी.', 'error');
      return;
    }

    const description = rawDesc || (type === 'percentage' ? `${value}% विशेष सवलत (${value}% Off)` : `₹${value} Flat Off`);
    const coupon = { code, type, value, description, ...(minSubtotal > 0 ? { minSubtotal } : {}) };

    submitBtn.disabled = true;
    const password = sessionStorage.getItem(SESSION_KEY) || '';
    const remoteRes = await postSheetAction({ action: 'save_coupon', password, coupon });

    if (remoteRes.unauthorized) {
      submitBtn.disabled = false;
      showStatus(actionStatus, 'सर्व्हर पासवर्ड जुळला नाही.', 'error');
      return;
    }

    const localState = CONFIG.getLocalCouponState();
    localState.deletedDefaults = localState.deletedDefaults.filter(c => c !== code);
    if (remoteRes.synced) {
      delete localState.coupons[code];
    } else {
      localState.coupons[code] = coupon;
    }
    CONFIG.saveLocalCouponState(localState);

    createForm.reset();
    if (minInput) minInput.value = '0';
    submitBtn.disabled = false;
    renderCouponList();
    showStatus(
      actionStatus,
      remoteRes.synced
        ? `✓ '${code}' तयार केले आणि Google Sheets मध्ये सेव्ह झाले.`
        : `✓ '${code}' तयार केले (सध्या या ब्राउझरवर सक्रिय).`,
      'success'
    );
  }

  async function handleDeleteCoupon(code, btn) {
    clearStatus(actionStatus);
    if (btn) btn.disabled = true;

    const password = sessionStorage.getItem(SESSION_KEY) || '';
    const remoteRes = await postSheetAction({ action: 'delete_coupon', password, code });

    if (remoteRes.unauthorized) {
      if (btn) btn.disabled = false;
      showStatus(actionStatus, 'सर्व्हर पासवर्ड जुळला नाही.', 'error');
      return;
    }

    const localState = CONFIG.getLocalCouponState();
    delete localState.coupons[code];
    if (!remoteRes.synced && CONFIG.defaultCoupons && CONFIG.defaultCoupons[code]) {
      if (!localState.deletedDefaults.includes(code)) {
        localState.deletedDefaults.push(code);
      }
    }
    CONFIG.saveLocalCouponState(localState);

    renderCouponList();
    showStatus(
      actionStatus,
      remoteRes.synced
        ? `✓ '${code}' Google Sheets मधून हटवले गेले.`
        : `✓ '${code}' हटवले गेले.`,
      'info'
    );
  }

  async function unlockPanel(password) {
    sessionStorage.setItem(SESSION_KEY, password);
    loginSection.hidden = true;
    panelSection.hidden = false;
    clearStatus(loginStatus);
    await refreshCoupons();
  }

  if (loginForm) {
    loginForm.addEventListener('submit', async event => {
      event.preventDefault();
      clearStatus(loginStatus);
      const pw = passwordInput ? passwordInput.value : '';
      if (!pw) return;

      const ok = await verifyPassword(pw);
      if (!ok) {
        showStatus(loginStatus, 'चुकीचा पासवर्ड. कृपया पुन्हा प्रयत्न करा.', 'error');
        if (passwordInput) {
          passwordInput.value = '';
          passwordInput.focus();
        }
        return;
      }
      await unlockPanel(pw);
    });
  }

  if (createForm) {
    createForm.addEventListener('submit', handleCreateCoupon);
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      sessionStorage.removeItem(SESSION_KEY);
      panelSection.hidden = true;
      loginSection.hidden = false;
      if (passwordInput) {
        passwordInput.value = '';
        passwordInput.focus();
      }
      clearStatus(actionStatus);
    });
  }

  // Restore active admin tab session if still unlocked
  const existingSession = sessionStorage.getItem(SESSION_KEY);
  if (existingSession) {
    verifyPassword(existingSession).then(ok => {
      if (ok) unlockPanel(existingSession);
      else sessionStorage.removeItem(SESSION_KEY);
    });
  }
})();
