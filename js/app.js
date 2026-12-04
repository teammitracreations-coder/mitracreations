/**
 * =========================================================================
 * MITRA CREATIONS - APP USER INTERFACE INTERACTIONS
 * =========================================================================
 * Lightbox, gallery tabs, UPI clipboard copy, and admin drawer
 * =========================================================================
 */

document.addEventListener('DOMContentLoaded', function() {
  // Lead with the products after the hero; keep the brand story below them.
  const aboutSection = document.getElementById('about');
  const calendarsSection = document.getElementById('calendars');
  if (aboutSection && calendarsSection && aboutSection.parentNode === calendarsSection.parentNode) {
    const dividerAfterAbout = aboutSection.nextElementSibling;
    aboutSection.parentNode.insertBefore(calendarsSection, aboutSection);
    if (dividerAfterAbout && dividerAfterAbout.classList.contains('heritage-divider')) {
      aboutSection.parentNode.insertBefore(dividerAfterAbout, aboutSection);
    }
    if (window.location.hash === '#calendars') {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const previousScrollBehavior = document.documentElement.style.scrollBehavior;
        document.documentElement.style.scrollBehavior = 'auto';
        calendarsSection.scrollIntoView({ block: 'start' });
        document.documentElement.style.scrollBehavior = previousScrollBehavior;
      }));
    }
  }

  // Initialize Order Logic
  if (typeof OrderManager !== 'undefined') {
    OrderManager.init();
  }

  // Lightweight 3D product preview using the transparent calendar mockups.
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!prefersReducedMotion) {
    document.querySelectorAll('.shop-product-card .product-card-header').forEach(viewer => {
      const control = viewer.querySelector('.product-3d-control');
      let animationFrame = null;
      let resetTimer = null;
      let tapStep = 0;

      const applyTilt = (tiltX, tiltY) => {
        viewer.style.setProperty('--tilt-x', tiltX.toFixed(2) + 'deg');
        viewer.style.setProperty('--tilt-y', tiltY.toFixed(2) + 'deg');
        viewer.style.setProperty('--shadow-x', (-tiltY * 0.7).toFixed(2) + 'px');
        viewer.classList.add('is-tilting');
      };

      const resetTilt = () => {
        viewer.style.setProperty('--tilt-x', '0deg');
        viewer.style.setProperty('--tilt-y', '0deg');
        viewer.style.setProperty('--shadow-x', '0px');
        viewer.classList.remove('is-tilting');
      };

      viewer.addEventListener('pointermove', event => {
        if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
        const rect = viewer.getBoundingClientRect();
        const normalizedX = ((event.clientX - rect.left) / rect.width) - 0.5;
        const normalizedY = ((event.clientY - rect.top) / rect.height) - 0.5;
        if (animationFrame) cancelAnimationFrame(animationFrame);
        animationFrame = requestAnimationFrame(() => {
          applyTilt(normalizedY * -9, normalizedX * 14);
        });
      });

      viewer.addEventListener('pointerleave', () => {
        if (animationFrame) cancelAnimationFrame(animationFrame);
        resetTilt();
      });

      if (control) {
        control.addEventListener('click', event => {
          event.stopPropagation();
          window.clearTimeout(resetTimer);
          tapStep = (tapStep + 1) % 3;
          if (tapStep === 1) applyTilt(-3, 12);
          else if (tapStep === 2) applyTilt(2, -12);
          else resetTilt();
          resetTimer = window.setTimeout(() => {
            tapStep = 0;
            resetTilt();
          }, 1800);
        });
      }
    });
  }

  // 1. Mobile Menu Toggle
  const mobileToggle = document.getElementById('mobile-nav-toggle');
  const navLinks = document.getElementById('nav-links');
  if (mobileToggle && navLinks) {
    mobileToggle.addEventListener('click', function() {
      navLinks.classList.toggle('show');
      mobileToggle.setAttribute('aria-expanded', navLinks.classList.contains('show') ? 'true' : 'false');
    });

    // Close when clicking any nav item
    navLinks.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        navLinks.classList.remove('show');
        mobileToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // Reveal the mobile order bar only after the focused hero leaves view.
  const mobileStickyBar = document.querySelector('.mobile-sticky-bar');
  const heroSection = document.getElementById('home');
  if (mobileStickyBar && heroSection) {
    if ('IntersectionObserver' in window) {
      const heroObserver = new IntersectionObserver(([entry]) => {
        mobileStickyBar.classList.toggle('is-visible', !entry.isIntersecting);
      }, { threshold: 0.12 });
      heroObserver.observe(heroSection);
    } else {
      mobileStickyBar.classList.add('is-visible');
    }
  }

  // 2. Photo Gallery Tab Switching
  const galleryTabs = document.querySelectorAll('.gallery-tab-btn');
  const galleryItems = document.querySelectorAll('.gallery-item-card');

  galleryTabs.forEach(tab => {
    tab.addEventListener('click', function() {
      galleryTabs.forEach(t => t.classList.remove('active'));
      this.classList.add('active');

      const filter = this.getAttribute('data-filter');
      galleryItems.forEach(item => {
        const category = item.getAttribute('data-category');
        if (filter === 'all' || category === filter) {
          item.style.display = 'block';
        } else {
          item.style.display = 'none';
        }
      });
    });
  });

  // 3. Image Lightbox Modal
  const lightboxModal = document.getElementById('image-lightbox-modal');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxTitle = document.getElementById('lightbox-title');
  const lightboxSub = document.getElementById('lightbox-sub');

  window.openLightbox = function(imgSrc, title, subtitle) {
    if (!lightboxModal) return;
    lightboxImg.src = imgSrc;
    lightboxTitle.textContent = title || 'Mitra Creations Calendar Showcase';
    lightboxSub.textContent = subtitle || 'Royal Collector Edition 2026-2027';
    lightboxModal.classList.add('active');
  };

  // Swap product card main image when clicking thumbnail
  window.swapProductImage = function(productId, imgSrc, title, subtitle, thumbEl) {
    const mainImg = document.getElementById(productId + '-main-img');
    if (mainImg) {
      mainImg.src = imgSrc;
      const parentWrap = mainImg.closest('.product-image-wrap');
      if (parentWrap) {
        parentWrap.onclick = function() {
          openLightbox(imgSrc, title, subtitle);
        };
      }
    }
    // Update active thumb styling
    if (thumbEl && thumbEl.parentElement) {
      thumbEl.parentElement.querySelectorAll('.product-thumb-item').forEach(el => el.classList.remove('active'));
      thumbEl.classList.add('active');
    }
  };

  // Close modals when clicking close button or background overlay
  document.querySelectorAll('.modal-overlay').forEach(modal => {
    modal.addEventListener('click', function(e) {
      if (e.target === this || e.target.closest('.modal-close-btn')) {
        this.classList.remove('active');
      }
    });
  });

  // Privacy Policy Modal Handler
  const openPrivacyBtn = document.getElementById('open-privacy-policy');
  const privacyModal = document.getElementById('privacy-policy-modal');
  if (openPrivacyBtn && privacyModal) {
    openPrivacyBtn.addEventListener('click', function(e) {
      e.preventDefault();
      privacyModal.classList.add('active');
    });
  }

  // 4. Copy UPI ID with Toast Notification
  const copyUpiBtn = document.getElementById('btn-copy-upi');
  if (copyUpiBtn) {
    copyUpiBtn.addEventListener('click', function() {
      const upiId = CONFIG.payment.upiId;
      navigator.clipboard.writeText(upiId).then(() => {
        showToast('✓ UPI आयडी कॉपी केला: ' + upiId, 'success');
      }).catch(() => {
        prompt('UPI आयडी कॉपी करा:', upiId);
      });
    });
  }

  // 6. Toast Notification Helper
  window.showToast = function(message, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `<span>${message}</span>`;
    container.appendChild(toast);

    setTimeout(() => toast.classList.add('show'), 50);
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  };

  // 7. Business Owner Admin Drawer (Shortcut: Alt + O or click footer link)
  const adminDrawer = document.getElementById('admin-drawer');
  const openAdminBtn = document.getElementById('open-admin-drawer');
  const closeAdminBtn = document.getElementById('close-admin-drawer');

  if (openAdminBtn && adminDrawer) {
    openAdminBtn.addEventListener('click', (e) => {
      e.preventDefault();
      adminDrawer.classList.add('open');
      refreshAdminOrdersList();
    });
  }

  if (closeAdminBtn && adminDrawer) {
    closeAdminBtn.addEventListener('click', () => adminDrawer.classList.remove('open'));
  }

  // Keyboard shortcut Alt + O
  document.addEventListener('keydown', (e) => {
    if (e.altKey && (e.key === 'o' || e.key === 'O')) {
      if (adminDrawer) {
        adminDrawer.classList.toggle('open');
        refreshAdminOrdersList();
      }
    }
  });

  // Admin: Test Google Sheets Connection
  const testSheetsBtn = document.getElementById('btn-test-sheets-connection');
  if (testSheetsBtn) {
    testSheetsBtn.addEventListener('click', async function() {
      const statusText = document.getElementById('sheets-status-text');
      const statusDot = document.getElementById('sheets-status-dot');
      
      const url = CONFIG.googleSheets.webhookUrl;
      if (!url || url.trim() === '') {
        statusText.innerHTML = '<span style="color:#D32F2F;">URL जोडलेली नाही! कृपया google-sheets/GOOGLE_SHEETS_SETUP.md पहा.</span>';
        statusDot.className = 'status-dot disconnected';
        return;
      }

      statusText.textContent = 'तपासणी सुरू आहे... (Testing connection...)';
      try {
        const resp = await fetch(url.trim(), { method: 'GET' });
        const result = await resp.json();
        if (result.status === 'connected') {
          statusText.innerHTML = '<span style="color:#2E7D32;">✓ जोडणी यशस्वी! गुगल शीट तयार आहे.</span>';
          statusDot.className = 'status-dot connected';
          showToast('गुगल शीट यशस्वीरित्या जोडली गेली आहे!', 'success');
        } else {
          statusText.textContent = 'अनोळखी प्रतिसाद: ' + JSON.stringify(result);
        }
      } catch (err) {
        statusText.innerHTML = '<span style="color:#D32F2F;">जोडणी अयशस्वी. वेब अॅप Access "Anyone" केले आहे का ते तपासा.</span>';
        statusDot.className = 'status-dot disconnected';
      }
    });
  }

  // Admin: Export Orders to CSV
  const exportCsvBtn = document.getElementById('btn-export-orders-csv');
  if (exportCsvBtn) {
    exportCsvBtn.addEventListener('click', function() {
      const orders = JSON.parse(localStorage.getItem('mitra_orders') || '[]');
      if (orders.length === 0) {
        alert('सध्या कोणतीही ऑर्डर उपलब्ध नाही.');
        return;
      }

      let csv = 'Order ID,Timestamp,Name,Phone,Address,City,District,State,Pincode,Shivsmaran,Shambhusmaran,Combo,Total Amount,Payment,UTR\n';
      orders.forEach(o => {
        csv += `"${o.orderId}","${o.timestamp}","${o.name}","${o.phone}","${o.address}","${o.city}","${o.district || ''}","${o.state}","${o.pincode}",${o.shivsmaranQty},${o.shambhusmaranQty},${o.comboQty},${o.totalAmount},"${o.paymentStatus}","${o.utrNumber}"\n`;
      });

      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Mitra_Creations_Orders_${new Date().toISOString().slice(0,10)}.csv`;
      a.click();
    });
  }

  function refreshAdminOrdersList() {
    const listContainer = document.getElementById('admin-recent-orders');
    if (!listContainer) return;
    const orders = JSON.parse(localStorage.getItem('mitra_orders') || '[]');

    if (orders.length === 0) {
      listContainer.innerHTML = '<p style="color:#888; font-size:0.85rem;">अजून एकही ऑर्डर नोंदवलेली नाही. वेबसाईटवरून चाचणी ऑर्डर करून पहा!</p>';
      return;
    }

    let html = '';
    orders.slice(0, 10).forEach(o => {
      html += `
        <div style="background:#FFF; border:1px solid #E0D7C6; border-radius:6px; padding:10px; margin-bottom:8px; font-size:0.82rem;">
          <div style="display:flex; justify-content:space-between; font-weight:700; color:#580808;">
            <span>${o.orderId}</span>
            <span>₹${o.totalAmount}</span>
          </div>
          <div style="color:#333; margin:4px 0;"><strong>${o.name}</strong> (${o.phone})</div>
          <div style="color:#666;">${o.city} • ${o.shivsmaranQty ? 'शिव: ' + o.shivsmaranQty : ''} ${o.shambhusmaranQty ? 'शंभू: ' + o.shambhusmaranQty : ''} ${o.comboQty ? 'कॉम्बो: ' + o.comboQty : ''}</div>
        </div>
      `;
    });
    listContainer.innerHTML = html;
  }
});
