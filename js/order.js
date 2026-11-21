/**
 * =========================================================================
 * MITRA CREATIONS - ORDER MANAGEMENT & GOOGLE SHEETS INTEGRATION
 * =========================================================================
 * Handles real-time order calculation, structured validation, direct
 * submission to Google Sheets master workbook, and WhatsApp instant backup.
 * =========================================================================
 */

const OrderManager = {
  // Current Order State
  state: {
    shivsmaranQty: 1,
    shambhusmaranQty: 0,
    comboQty: 0,
    paymentMethod: 'UPI',
    subtotal: 299,
    discount: 0,
    shippingFee: 50,
    totalAmount: 349,
    lastSubmittedOrder: null
  },

  /**
   * Initialize Order Manager & Event Listeners
   */
  init: function() {
    this.bindInputs();
    this.calculateTotals();
    this.setupFormSubmit();
  },

  /**
   * Bind quantity adjustments (+ / -) and selection inputs
   */
  bindInputs: function() {
    const self = this;

    // Quantity Increment / Decrement buttons
    document.querySelectorAll('[data-qty-action]').forEach(btn => {
      btn.addEventListener('click', function(e) {
        e.preventDefault();
        const productKey = this.getAttribute('data-product');
        const action = this.getAttribute('data-qty-action');
        const inputEl = document.getElementById(`qty-${productKey}`);
        
        let currentVal = parseInt(inputEl.value, 10) || 0;
        if (action === 'increase') {
          currentVal += 1;
        } else if (action === 'decrease') {
          currentVal = Math.max(0, currentVal - 1);
        }
        inputEl.value = currentVal;
        self.state[`${productKey}Qty`] = currentVal;
        self.calculateTotals();
      });
    });

    // Direct input on quantity fields
    ['shivsmaran', 'shambhusmaran', 'combo'].forEach(key => {
      const input = document.getElementById(`qty-${key}`);
      if (input) {
        input.addEventListener('change', function() {
          let val = Math.max(0, parseInt(this.value, 10) || 0);
          this.value = val;
          self.state[`${key}Qty`] = val;
          self.calculateTotals();
        });
      }
    });

    // Payment Method Radio Selection
    document.querySelectorAll('input[name="payment_method"]').forEach(radio => {
      radio.addEventListener('change', function() {
        self.state.paymentMethod = this.value;
        const upiBox = document.getElementById('upi-payment-details');
        const utrField = document.getElementById('utr-group');
        
        if (this.value === 'UPI') {
          if (upiBox) upiBox.style.display = 'block';
          if (utrField) utrField.style.display = 'block';
        } else {
          if (upiBox) upiBox.style.display = 'none';
          if (utrField) utrField.style.display = 'none';
        }
      });
    });

    // Quick Add Combo Button
    const addComboBtn = document.getElementById('btn-add-combo');
    if (addComboBtn) {
      addComboBtn.addEventListener('click', function(e) {
        e.preventDefault();
        self.setSelection(0, 0, 1);
        self.scrollToOrder();
      });
    }

    // Quick Add Shivsmaran Button
    const addShivBtn = document.getElementById('btn-order-shivsmaran');
    if (addShivBtn) {
      addShivBtn.addEventListener('click', function(e) {
        e.preventDefault();
        self.setSelection(1, 0, 0);
        self.scrollToOrder();
      });
    }

    // Quick Add Shambhusmaran Button
    const addShambhuBtn = document.getElementById('btn-order-shambhusmaran');
    if (addShambhuBtn) {
      addShambhuBtn.addEventListener('click', function(e) {
        e.preventDefault();
        self.setSelection(0, 1, 0);
        self.scrollToOrder();
      });
    }
  },

  /**
   * Helper to set specific quantities
   */
  setSelection: function(shivQty, shambhuQty, comboQty) {
    this.state.shivsmaranQty = shivQty;
    this.state.shambhusmaranQty = shambhuQty;
    this.state.comboQty = comboQty;

    const elShiv = document.getElementById('qty-shivsmaran');
    const elShambhu = document.getElementById('qty-shambhusmaran');
    const elCombo = document.getElementById('qty-combo');

    if (elShiv) elShiv.value = shivQty;
    if (elShambhu) elShambhu.value = shambhuQty;
    if (elCombo) elCombo.value = comboQty;

    this.calculateTotals();
  },

  /**
   * Smoothly scroll down to the order section
   */
  scrollToOrder: function() {
    const orderSection = document.getElementById('order-now');
    if (orderSection) {
      orderSection.scrollIntoView({ behavior: 'smooth' });
    }
  },

  /**
   * Real-time calculation of subtotal, shipping, and grand total
   */
  calculateTotals: function() {
    const shivQty = this.state.shivsmaranQty;
    const shambhuQty = this.state.shambhusmaranQty;
    const comboQty = this.state.comboQty;

    const shivPrice = CONFIG.products.shivsmaran.price;
    const shambhuPrice = CONFIG.products.shambhusmaran.price;
    const comboPrice = CONFIG.products.combo.price;

    const totalItems = shivQty + shambhuQty + (comboQty * 2);
    const subtotal = (shivQty * shivPrice) + (shambhuQty * shambhuPrice) + (comboQty * comboPrice);

    // Shipping fee rule: Free delivery for 2+ items OR any combo set
    let shipping = 0;
    if (totalItems === 0) {
      shipping = 0;
    } else if (comboQty > 0 || totalItems >= CONFIG.shipping.freeShippingMinimumQty) {
      shipping = 0; // FREE
    } else {
      shipping = CONFIG.shipping.standardFee;
    }

    const totalAmount = subtotal + shipping;

    this.state.subtotal = subtotal;
    this.state.shippingFee = shipping;
    this.state.totalAmount = totalAmount;

    // Update UI elements
    this.updateSummaryUI(subtotal, shipping, totalAmount, totalItems);
  },

  /**
   * Update all DOM elements showing prices
   */
  updateSummaryUI: function(subtotal, shipping, totalAmount, totalItems) {
    const summaryItemsEl = document.getElementById('summary-total-items');
    const summarySubtotalEl = document.getElementById('summary-subtotal');
    const summaryShippingEl = document.getElementById('summary-shipping');
    const summaryGrandTotalEl = document.getElementById('summary-grand-total');
    const stickyGrandTotalEl = document.getElementById('sticky-mobile-total');

    if (summaryItemsEl) summaryItemsEl.textContent = `${totalItems} दिनदर्शिका`;
    if (summarySubtotalEl) summarySubtotalEl.textContent = `₹${subtotal}`;
    
    if (summaryShippingEl) {
      if (shipping === 0 && totalItems > 0) {
        summaryShippingEl.innerHTML = '<span class="text-success font-weight-bold">विनामूल्य (FREE)</span>';
      } else {
        summaryShippingEl.textContent = `₹${shipping}`;
      }
    }

    if (summaryGrandTotalEl) summaryGrandTotalEl.textContent = `₹${totalAmount}`;
    if (stickyGrandTotalEl) stickyGrandTotalEl.textContent = `₹${totalAmount}`;
  },

  /**
   * Setup Order Form Submission
   */
  setupFormSubmit: function() {
    const form = document.getElementById('mitra-order-form');
    if (!form) return;

    const self = this;
    form.addEventListener('submit', async function(e) {
      e.preventDefault();

      // Check if at least 1 item is chosen
      const totalItems = self.state.shivsmaranQty + self.state.shambhusmaranQty + (self.state.comboQty * 2);
      if (totalItems <= 0) {
        alert('कृपया ऑर्डर करण्यासाठी किमान १ दिनदर्शिका किंवा कॉम्बो निवडा! (Please select at least 1 calendar)');
        return;
      }

      // Collect customer information
      const name = document.getElementById('cust-name').value.trim();
      const phone = document.getElementById('cust-phone').value.trim();
      const email = document.getElementById('cust-email') ? document.getElementById('cust-email').value.trim() : '';
      const address = document.getElementById('cust-address').value.trim();
      const landmark = document.getElementById('cust-landmark') ? document.getElementById('cust-landmark').value.trim() : '';
      const city = document.getElementById('cust-city').value.trim();
      const district = document.getElementById('cust-district').value.trim();
      const state = document.getElementById('cust-state').value.trim() || 'Maharashtra';
      const pincode = document.getElementById('cust-pincode').value.trim();
      const notes = document.getElementById('cust-notes') ? document.getElementById('cust-notes').value.trim() : '';
      const utrNumber = document.getElementById('cust-utr') ? document.getElementById('cust-utr').value.trim() : '';

      // Validate Phone (10 digits)
      const cleanPhone = phone.replace(/[^0-9]/g, '');
      if (cleanPhone.length < 10) {
        alert('कृपया अचूक १० अंकी मोबाईल नंबर टाका! (Please enter a valid 10-digit mobile number)');
        document.getElementById('cust-phone').focus();
        return;
      }

      // Validate PIN code (6 digits)
      const cleanPincode = pincode.replace(/[^0-9]/g, '');
      if (cleanPincode.length !== 6) {
        alert('कृपया अचूक ६ अंकी पिनकोड टाका! (Please enter a valid 6-digit pincode)');
        document.getElementById('cust-pincode').focus();
        return;
      }

      // Generate unique Order ID
      const orderId = self.generateOrderId();

      // Build structured payload
      const orderData = {
        orderId: orderId,
        timestamp: new Date().toISOString(),
        name: name,
        phone: cleanPhone,
        email: email,
        address: address,
        landmark: landmark,
        city: city,
        district: district,
        state: state,
        pincode: cleanPincode,
        shivsmaranQty: self.state.shivsmaranQty,
        shambhusmaranQty: self.state.shambhusmaranQty,
        comboQty: self.state.comboQty,
        totalItems: totalItems,
        totalAmount: self.state.totalAmount,
        paymentMethod: self.state.paymentMethod,
        utrNumber: utrNumber || 'N/A',
        notes: notes,
        status: 'नवीन ऑर्डर (New)'
      };

      // Disable submit button during processing
      const submitBtn = document.getElementById('btn-submit-order');
      const originalBtnText = submitBtn.innerHTML;
      submitBtn.disabled = true;
      submitBtn.innerHTML = '⏳ ऑर्डर नोंदवली जात आहे... (Processing...)';

      try {
        // 1. Always save in localStorage backup
        self.saveOrderLocally(orderData);

        // 2. Submit to Google Sheets Master Workbook if Webhook URL is configured
        let googleSheetsSuccess = false;
        if (CONFIG.googleSheets && CONFIG.googleSheets.webhookUrl && CONFIG.googleSheets.webhookUrl.trim() !== '') {
          try {
            await fetch(CONFIG.googleSheets.webhookUrl.trim(), {
              method: 'POST',
              mode: 'no-cors', // Standard cross-origin POST for Google Apps Script Web App
              headers: {
                'Content-Type': 'application/json'
              },
              body: JSON.stringify(orderData)
            });
            googleSheetsSuccess = true;
          } catch (netErr) {
            console.warn('Google Sheets submission note:', netErr);
            // Even if network fails, we proceed with WhatsApp and Local backup!
          }
        }

        // 3. Store in current session
        self.state.lastSubmittedOrder = orderData;

        // 4. Show Order Success Confirmation Modal
        self.showSuccessModal(orderData, googleSheetsSuccess);

        // 5. Reset form
        form.reset();
        self.setSelection(1, 0, 0);

      } catch (err) {
        console.error('Order processing error:', err);
        alert('काही तांत्रिक अडचण आली, परंतु काळजी नसावी! आपण थेट व्हॉट्सअ‍ॅपवर ऑर्डर पाठवू शकता.');
        self.openWhatsAppOrder(orderData);
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnText;
      }
    });
  },

  /**
   * Generate clean Order ID: MC-YYMMDD-XXXX
   */
  generateOrderId: function() {
    const d = new Date();
    const yy = String(d.getFullYear()).slice(-2);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const random = Math.floor(1000 + Math.random() * 9000);
    return `MC-${yy}${mm}${dd}-${random}`;
  },

  /**
   * Save order in browser's localStorage for zero-loss guarantee
   */
  saveOrderLocally: function(orderData) {
    try {
      const existing = JSON.parse(localStorage.getItem('mitra_orders') || '[]');
      existing.unshift(orderData);
      localStorage.setItem('mitra_orders', JSON.stringify(existing.slice(0, 50))); // Keep last 50
    } catch (e) {
      console.warn('LocalStorage error:', e);
    }
  },

  /**
   * Format structured WhatsApp message for instant confirmation
   */
  formatWhatsAppMessage: function(order) {
    let itemsText = '';
    if (order.shivsmaranQty > 0) itemsText += `• शिवस्मरण दिनदर्शिका: ${order.shivsmaranQty} प्रत\n`;
    if (order.shambhusmaranQty > 0) itemsText += `• शंभूस्मरण दिनदर्शिका: ${order.shambhusmaranQty} प्रत\n`;
    if (order.comboQty > 0) itemsText += `• शिव-शंभू कॉम्बो संच: ${order.comboQty} संच\n`;

    const paymentInfo = order.paymentMethod === 'UPI' 
      ? `UPI (व्यवहार/UTR क्र.: ${order.utrNumber})` 
      : order.paymentMethod;

    return `🚩 *मित्र क्रिएशन्स - नवीन दिनदर्शिका ऑर्डर* 🚩\n` +
      `--------------------------------\n` +
      `*ऑर्डर क्र.:* ${order.orderId}\n` +
      `*ग्राहक:* ${order.name}\n` +
      `*मोबाईल:* ${order.phone}\n` +
      `--------------------------------\n` +
      `*मागवलेल्या दिनदर्शिका:*\n${itemsText}` +
      `*एकूण रक्कम:* ₹${order.totalAmount}\n` +
      `*पेमेंट प्रकार:* ${paymentInfo}\n` +
      `--------------------------------\n` +
      `*डिलिव्हरी पत्ता:*\n` +
      `${order.address}\n` +
      (order.landmark ? `लँडमार्क: ${order.landmark}\n` : '') +
      `${order.city}, ${order.district}, ${order.state} - ${order.pincode}\n` +
      (order.notes ? `*टीप:* ${order.notes}\n` : '') +
      `--------------------------------\n` +
      `कृपया माझी ऑर्डर कन्फर्म करावी ही नम्र विनंती!`;
  },

  /**
   * Open WhatsApp with pre-filled order text
   */
  openWhatsAppOrder: function(order) {
    const message = this.formatWhatsAppMessage(order);
    const encoded = encodeURIComponent(message);
    const whatsappUrl = `https://wa.me/${CONFIG.brand.phoneClean}?text=${encoded}`;
    window.open(whatsappUrl, '_blank');
  },

  /**
   * Show Order Success Modal
   */
  showSuccessModal: function(order, sheetsSaved) {
    const modal = document.getElementById('order-success-modal');
    if (!modal) return;

    document.getElementById('success-order-id').textContent = order.orderId;
    document.getElementById('success-cust-name').textContent = order.name;
    document.getElementById('success-total-amount').textContent = `₹${order.totalAmount}`;
    document.getElementById('success-delivery-city').textContent = `${order.city}, ${order.pincode}`;

    // WhatsApp Action Button in Modal
    const waBtn = document.getElementById('btn-modal-whatsapp');
    if (waBtn) {
      waBtn.onclick = () => {
        this.openWhatsAppOrder(order);
      };
    }

    modal.classList.add('active');
  }
};

// Ensure global accessibility in browser and node environments
if (typeof window !== 'undefined') {
  window.OrderManager = OrderManager;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = OrderManager;
}

