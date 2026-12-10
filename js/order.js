/**
 * =========================================================================
 * MITRA CREATIONS — ORDER MANAGEMENT
 * =========================================================================
 * Handles order calculation, validation, submission to Google Sheets,
 * and WhatsApp instant backup.
 * =========================================================================
 */

const OrderManager = {
  cartStorageKey: 'mitra_cart',

  state: {
    shivsmaranQty: 0,
    shambhusmaranQty: 0,
    comboQty: 0,
    paymentStatus: 'Razorpay Online',
    subtotal: 0,
    discountAmount: 0,
    appliedCoupon: null,
    shippingFee: 0,
    totalAmount: 0,
    lastSubmittedOrder: null
  },

  init: function() {
    this.hydrateCart();
    this.bindInputs();
    this.bindCoupon();
    this.calculateTotals();
    this.setupFormSubmit();
    if (typeof CONFIG !== 'undefined' && typeof CONFIG.syncRemoteCoupons === 'function') {
      CONFIG.syncRemoteCoupons();
    }
  },

  hydrateCart: function() {
    try {
      const savedCart = JSON.parse(localStorage.getItem(this.cartStorageKey) || '{}');
      this.state.shivsmaranQty = Math.max(0, parseInt(savedCart.shivsmaranQty, 10) || 0);
      this.state.shambhusmaranQty = Math.max(0, parseInt(savedCart.shambhusmaranQty, 10) || 0);
      this.state.comboQty = Math.max(0, parseInt(savedCart.comboQty, 10) || 0);
    } catch (error) {
      console.warn('Unable to restore cart:', error);
    }

    const quantities = {
      shivsmaran: this.state.shivsmaranQty,
      shambhusmaran: this.state.shambhusmaranQty,
      combo: this.state.comboQty
    };
    Object.keys(quantities).forEach(key => {
      const input = document.getElementById('qty-' + key);
      if (input) input.value = quantities[key];
    });
  },

  persistCart: function() {
    try {
      localStorage.setItem(this.cartStorageKey, JSON.stringify({
        shivsmaranQty: this.state.shivsmaranQty,
        shambhusmaranQty: this.state.shambhusmaranQty,
        comboQty: this.state.comboQty
      }));
    } catch (error) {
      console.warn('Unable to save cart:', error);
    }
  },

  bindInputs: function() {
    const self = this;

    // Quantity buttons
    document.querySelectorAll('[data-qty-action]').forEach(btn => {
      btn.addEventListener('click', function(e) {
        e.preventDefault();
        const productKey = this.getAttribute('data-product');
        const action = this.getAttribute('data-qty-action');
        const inputEl = document.getElementById('qty-' + productKey);
        
        let currentVal = parseInt(inputEl.value, 10) || 0;
        if (action === 'increase') {
          currentVal += 1;
        } else if (action === 'decrease') {
          currentVal = Math.max(0, currentVal - 1);
        }
        inputEl.value = currentVal;
        self.state[productKey + 'Qty'] = currentVal;
        self.calculateTotals();
      });
    });

    // Direct input changes
    ['shivsmaran', 'shambhusmaran', 'combo'].forEach(key => {
      const input = document.getElementById('qty-' + key);
      if (input) {
        input.addEventListener('change', function() {
          let val = Math.max(0, parseInt(this.value, 10) || 0);
          this.value = val;
          self.state[key + 'Qty'] = val;
          self.calculateTotals();
        });
      }
    });

    const stateSelect = document.getElementById('cust-state');
    if (stateSelect) {
      stateSelect.addEventListener('change', function() {
        self.calculateTotals();
      });
    }

    // Purchase-first product cards: add one item without forcing a page jump.
    document.querySelectorAll('[data-add-product]').forEach(btn => {
      btn.addEventListener('click', function(e) {
        e.preventDefault();
        const productKey = this.getAttribute('data-add-product');
        self.addProduct(productKey, this);
      });
    });
  },

  setSelection: function(shivQty, shambhuQty, comboQty = 0) {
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

  addProduct: function(productKey, buttonEl) {
    if (!['shivsmaran', 'shambhusmaran', 'combo'].includes(productKey)) return;

    const stateKey = productKey + 'Qty';
    const nextQty = (this.state[stateKey] || 0) + 1;
    this.state[stateKey] = nextQty;

    const inputEl = document.getElementById('qty-' + productKey);
    if (inputEl) inputEl.value = nextQty;

    this.calculateTotals();
  },

  updateProductCardCounts: function() {
    ['shivsmaran', 'shambhusmaran', 'combo'].forEach(productKey => {
      const qty = this.state[productKey + 'Qty'] || 0;
      const addButton = document.querySelector('[data-add-product="' + productKey + '"]');
      const quantityControl = document.querySelector('[data-card-qty="' + productKey + '"]');
      const quantityInput = document.getElementById('qty-' + productKey);

      if (quantityInput) quantityInput.value = qty;
      if (addButton) addButton.hidden = qty > 0;
      if (quantityControl) quantityControl.hidden = qty <= 0;
    });
  },

  scrollToOrder: function() {
    const orderSection = document.getElementById('order-now');
    if (orderSection) {
      orderSection.scrollIntoView({ behavior: 'smooth' });
    }
  },

  bindCoupon: function() {
    const self = this;
    const applyBtn = document.getElementById('btn-apply-coupon');
    const couponInput = document.getElementById('coupon-code-input');
    const removeBtn = document.getElementById('btn-remove-coupon');

    if (applyBtn && couponInput) {
      applyBtn.addEventListener('click', function(e) {
        e.preventDefault();
        const code = couponInput.value.trim().toUpperCase();
        if (!code) {
          self.showCouponMessage('कृपया कूपन कोड प्रविष्ट करा.', 'error');
          return;
        }

        if (self.state.subtotal <= 0) {
          self.showCouponMessage('कूपन लागू करण्यासाठी प्रथम दिनदर्शिका निवडा.', 'error');
          return;
        }

        const activeCoupons = typeof CONFIG.getResolvedCoupons === 'function'
          ? CONFIG.getResolvedCoupons()
          : (CONFIG.coupons || {});
        const coupon = activeCoupons[code] || null;
        if (!coupon) {
          self.showCouponMessage('अवैध कूपन कोड. कृपया योग्य कोड टाका.', 'error');
          return;
        }

        if (coupon.minSubtotal && self.state.subtotal < coupon.minSubtotal) {
          self.showCouponMessage(`हा कोड किमान ₹${coupon.minSubtotal} च्या ऑर्डरवर लागू होतो.`, 'error');
          return;
        }

        self.state.appliedCoupon = coupon;
        self.showCouponMessage(`'${coupon.code}' कूपन लागू झाले! (${coupon.description})`, 'success');
        self.calculateTotals();

        if (removeBtn) removeBtn.style.display = 'inline-block';
        couponInput.disabled = true;
        applyBtn.style.display = 'none';
      });
    }

    if (removeBtn && couponInput && applyBtn) {
      removeBtn.addEventListener('click', function(e) {
        e.preventDefault();
        self.state.appliedCoupon = null;
        self.state.discountAmount = 0;
        couponInput.disabled = false;
        couponInput.value = '';
        applyBtn.style.display = 'inline-block';
        removeBtn.style.display = 'none';
        self.showCouponMessage('कूपन हटवले गेले.', 'info');
        self.calculateTotals();
      });
    }
  },

  showCouponMessage: function(msg, type) {
    const msgEl = document.getElementById('coupon-message');
    if (msgEl) {
      msgEl.textContent = msg;
      msgEl.className = 'coupon-message ' + type;
      msgEl.style.display = 'block';
    }
  },

  getShippingFee: function(stateName) {
    const normalizedState = String(stateName || 'Maharashtra').trim().toLowerCase();
    return normalizedState === 'maharashtra'
      ? CONFIG.shipping.maharashtraFee
      : CONFIG.shipping.otherStateFee;
  },

  calculateTotals: function() {
    const shivQty = this.state.shivsmaranQty;
    const shambhuQty = this.state.shambhusmaranQty;
    const comboQty = this.state.comboQty;

    const shivPrice = CONFIG.products.shivsmaran.price;
    const shambhuPrice = CONFIG.products.shambhusmaran.price;
    const comboPrice = CONFIG.products.combo.price;

    const totalItems = shivQty + shambhuQty + (comboQty * 2);
    const subtotal = (shivQty * shivPrice) + (shambhuQty * shambhuPrice) + (comboQty * comboPrice);

    // Calculate coupon discount
    let discount = 0;
    if (this.state.appliedCoupon && subtotal > 0) {
      const coupon = this.state.appliedCoupon;
      if (coupon.type === 'percentage') {
        discount = Math.round((subtotal * coupon.value) / 100);
      } else if (coupon.type === 'flat') {
        discount = Math.min(subtotal, coupon.value);
      }
    } else if (subtotal === 0 && this.state.appliedCoupon) {
      // Reset if quantity dropped to 0
      discount = 0;
    }
    this.state.discountAmount = discount;

    const discountedSubtotal = Math.max(0, subtotal - discount);

    const stateSelect = document.getElementById('cust-state');
    const selectedState = stateSelect ? stateSelect.value : 'Maharashtra';
    const shipping = totalItems > 0 ? this.getShippingFee(selectedState) : 0;
    const totalAmount = discountedSubtotal + shipping;

    this.state.subtotal = subtotal;
    this.state.shippingFee = shipping;
    this.state.totalAmount = totalAmount;

    this.persistCart();
    this.updateSummaryUI(subtotal, discount, shipping, totalAmount, totalItems);
    this.updateProductCardCounts();
  },

  updateSummaryUI: function(subtotal, discount, shipping, totalAmount, totalItems) {
    const summaryItemsEl = document.getElementById('summary-total-items');
    const summarySubtotalEl = document.getElementById('summary-subtotal');
    const summaryDiscountRow = document.getElementById('summary-discount-row');
    const summaryDiscountEl = document.getElementById('summary-discount');
    const summaryShippingEl = document.getElementById('summary-shipping');
    const summaryGrandTotalEl = document.getElementById('summary-grand-total');
    const stickyGrandTotalEl = document.getElementById('sticky-mobile-total');
    const cartQuantity = this.state.shivsmaranQty + this.state.shambhusmaranQty + this.state.comboQty;

    document.querySelectorAll('[data-cart-items]').forEach(el => {
      el.textContent = cartQuantity;
      el.hidden = cartQuantity === 0;
    });
    document.querySelectorAll('[data-cart-total]').forEach(el => {
      el.textContent = '₹' + totalAmount;
    });

    if (summaryItemsEl) summaryItemsEl.textContent = totalItems + ' प्रत';
    if (summarySubtotalEl) summarySubtotalEl.textContent = '₹' + subtotal;

    if (summaryDiscountRow && summaryDiscountEl) {
      if (discount > 0) {
        summaryDiscountRow.style.display = 'flex';
        summaryDiscountEl.textContent = '- ₹' + discount;
      } else {
        summaryDiscountRow.style.display = 'none';
      }
    }
    
    if (summaryShippingEl) {
      summaryShippingEl.textContent = totalItems === 0 ? '—' : '₹' + shipping;
    }

    if (summaryGrandTotalEl) {
      if (totalItems === 0) {
        summaryGrandTotalEl.textContent = '₹०';
      } else {
        summaryGrandTotalEl.textContent = '₹' + totalAmount;
      }
    }

    if (stickyGrandTotalEl) {
      stickyGrandTotalEl.textContent = '₹' + totalAmount;
    }

    const paymentPayableEl = document.getElementById('payment-payable-amount');
    if (paymentPayableEl) {
      paymentPayableEl.textContent = '₹' + totalAmount;
    }
  },

  updatePaymentUI: function(selectedMethod) {
    const submitBtn = document.getElementById('btn-submit-order');
    if (submitBtn) {
      submitBtn.innerHTML = '💳 सुरक्षित ऑनलाइन पेमेंट करा ➔';
    }
  },

  setupFormSubmit: function() {
    const form = document.getElementById('mitra-order-form');
    if (!form) return;

    const self = this;
    form.addEventListener('submit', async function(e) {
      e.preventDefault();

      const totalItems = self.state.shivsmaranQty + self.state.shambhusmaranQty + (self.state.comboQty * 2);
      if (totalItems <= 0) {
        alert('कृपया ऑर्डर करण्यासाठी किमान १ दिनदर्शिका निवडा.');
        return;
      }

      // Consent check
      const consent = document.getElementById('consent-checkbox');
      if (consent && !consent.checked) {
        alert('कृपया पुढे जाण्यासाठी संमती बॉक्सवर टिक करा.');
        return;
      }

      // Collect fields
      const name = document.getElementById('cust-name').value.trim();
      const phone = document.getElementById('cust-phone').value.trim();
      const instagram = document.getElementById('cust-instagram') ? document.getElementById('cust-instagram').value.trim() : '';
      const email = document.getElementById('cust-email') ? document.getElementById('cust-email').value.trim() : '';
      const address = document.getElementById('cust-address').value.trim();
      const city = document.getElementById('cust-city').value.trim();
      const district = document.getElementById('cust-district') ? document.getElementById('cust-district').value.trim() : '';
      const state = document.getElementById('cust-state').value.trim() || 'Maharashtra';
      const pincode = document.getElementById('cust-pincode').value.trim();
      const deliveryPref = document.getElementById('cust-delivery-pref') ? document.getElementById('cust-delivery-pref').value : 'Courier';
      const notes = document.getElementById('cust-notes') ? document.getElementById('cust-notes').value.trim() : '';

      const paymentStatus = 'Razorpay Online';

      if (!district) {
        alert('कृपया जिल्हा प्रविष्ट करा.');
        document.getElementById('cust-district').focus();
        return;
      }

      // Validate & normalize Indian 10-digit mobile number (handles +91 or leading 0 autofill)
      let cleanPhone = phone.replace(/[^0-9]/g, '');
      if (cleanPhone.length === 12 && cleanPhone.startsWith('91')) {
        cleanPhone = cleanPhone.slice(2);
      } else if (cleanPhone.length === 11 && cleanPhone.startsWith('0')) {
        cleanPhone = cleanPhone.slice(1);
      }
      if (cleanPhone.length !== 10) {
        alert('कृपया वैध १० अंकी मोबाईल / व्हॉट्सअ‍ॅप नंबर प्रविष्ट करा.');
        document.getElementById('cust-phone').focus();
        return;
      }

      // Validate PIN
      const cleanPincode = pincode.replace(/[^0-9]/g, '');
      if (cleanPincode.length !== 6) {
        alert('कृपया वैध ६ अंकी पिन कोड प्रविष्ट करा.');
        document.getElementById('cust-pincode').focus();
        return;
      }

      // Validate email (required for PDF invoice delivery)
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        alert('कृपया वैध ईमेल आयडी प्रविष्ट करा (PDF इन्व्हॉइस पाठवण्यासाठी आवश्यक).');
        document.getElementById('cust-email').focus();
        return;
      }

      const orderId = self.generateOrderId();

      const orderData = {
        orderId: orderId,
        timestamp: new Date().toISOString(),
        name: name,
        phone: cleanPhone,
        whatsapp: cleanPhone,
        instagram: instagram,
        email: email,
        address: address,
        city: city,
        district: district,
        state: state,
        pincode: cleanPincode,
        deliveryPreference: deliveryPref,
        shivsmaranQty: self.state.shivsmaranQty,
        shambhusmaranQty: self.state.shambhusmaranQty,
        comboQty: self.state.comboQty,
        totalItems: totalItems,
        subtotal: self.state.subtotal,
        appliedCoupon: self.state.appliedCoupon ? self.state.appliedCoupon.code : 'None',
        discountAmount: self.state.discountAmount,
        shippingFee: self.state.shippingFee,
        shippingStatus: '₹' + self.state.shippingFee,
        totalAmount: self.state.totalAmount,
        paymentStatus: paymentStatus,
        utrNumber: 'N/A',
        notes: notes,
        orderStatus: 'Paid & Confirmed'
      };

      // Disable button
      const submitBtn = document.getElementById('btn-submit-order');
      const originalBtnText = submitBtn.innerHTML;
      submitBtn.disabled = true;
      submitBtn.innerHTML = '⏳ Processing...';

      const resetSubmitButton = () => {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnText;
      };

      try {
        await self.startRazorpayCheckout(orderData, form, resetSubmitButton);
      } catch (err) {
        console.error('Order processing error:', err);
        alert('पेमेंट पूर्ण झाले नाही. कृपया पुन्हा प्रयत्न करा. कोणतीही ऑर्डर नोंदवली गेलेली नाही.');
        resetSubmitButton();
      }
    });
  },

  buildGoogleSheetsPayload: function(orderData) {
    const comboQty = Number(orderData.comboQty) || 0;
    const shivQty = Number(orderData.shivsmaranQty) || 0;
    const shambhuQty = Number(orderData.shambhusmaranQty) || 0;
    const district = String(orderData.district || '').trim();
    const cityWithDistrict = district
      ? `${orderData.city}, ${district}`
      : orderData.city;

    const metaNotes = [];
    if (comboQty > 0) {
      const comboPrice = (CONFIG.products && CONFIG.products.combo && CONFIG.products.combo.price) || 479;
      metaNotes.push(`Combo x${comboQty} (₹${comboQty * comboPrice})`);
    }
    if (district) {
      metaNotes.push(`District: ${district}`);
    }
    if (orderData.shippingFee !== undefined && orderData.shippingFee !== null) {
      metaNotes.push(`Delivery: ₹${orderData.shippingFee}`);
    }
    const combinedNotes = [orderData.notes, metaNotes.length ? `[${metaNotes.join(' | ')}]` : '']
      .filter(Boolean)
      .join(' ');

    return {
      ...orderData,
      rawCity: orderData.city,
      city: cityWithDistrict,
      rawShivsmaranQty: shivQty,
      rawShambhusmaranQty: shambhuQty,
      shivsmaranQty: shivQty + comboQty,
      shambhusmaranQty: shambhuQty + comboQty,
      includesComboInItemQty: comboQty > 0,
      notes: combinedNotes
    };
  },

  finalizeOrder: async function(orderData, form) {
    if (!orderData.paymentVerified || orderData.paymentStatus !== 'Paid — Razorpay Verified' || !orderData.razorpayPaymentId) {
      throw new Error('Verified online payment is required before order finalization');
    }

    this.saveOrderLocally(orderData);

    this.state.lastSubmittedOrder = orderData;
    this.showSuccessModal(orderData);

    if (!orderData.sheetsRecorded && CONFIG.googleSheets && CONFIG.googleSheets.webhookUrl && CONFIG.googleSheets.webhookUrl.trim() !== '') {
      try {
        const sheetsPayload = this.buildGoogleSheetsPayload(orderData);
        await fetch(CONFIG.googleSheets.webhookUrl.trim(), {
          method: 'POST',
          mode: 'no-cors',
          keepalive: true,
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(sheetsPayload)
        });
      } catch (netErr) {
        console.warn('Google Sheets submission note:', netErr);
      }
    }

    form.reset();
    this.setSelection(0, 0, 0);

    this.state.paymentStatus = 'Razorpay Online';
  },

  startRazorpayCheckout: async function(orderData, form, onCompleteOrCancel) {
    const rzpConfig = CONFIG.payment && CONFIG.payment.razorpay;

    if (!rzpConfig || !rzpConfig.enabled || typeof window.Razorpay === 'undefined') {
      alert('ऑनलाइन पेमेंट सध्या उपलब्ध नाही. कोणतीही ऑर्डर नोंदवली गेलेली नाही. कृपया पुन्हा प्रयत्न करा.');
      onCompleteOrCancel();
      return;
    }

    try {
      const createResp = await fetch(rzpConfig.createOrderEndpoint || '/api/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currency: 'INR',
          receipt: orderData.orderId,
          shivsmaranQty: orderData.shivsmaranQty,
          shambhusmaranQty: orderData.shambhusmaranQty,
          comboQty: orderData.comboQty,
          couponCode: orderData.appliedCoupon !== 'None' ? orderData.appliedCoupon : '',
          state: orderData.state,
          order: this.buildGoogleSheetsPayload(orderData)
        })
      });

      const createData = await createResp.json();
      const orderId = createData.order_id || createData.orderId;

      if (!createResp.ok || !orderId) {
        if (createData.code === 'MISSING_KEYS') {
          alert('Razorpay API Keys सर्व्हरवर सेट केलेल्या नाहीत.');
        } else {
          alert(createData.error || 'पेमेंट सुरू करण्यात अडचण आली. कृपया पुन्हा प्रयत्न करा.');
        }
        onCompleteOrCancel();
        return;
      }

      const self = this;
      const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || (window.innerWidth <= 768);

      const displayConfig = isMobile ? {
        blocks: {
          upi_apps: {
            name: 'UPI Apps (GPay / PhonePe / Paytm / Any UPI)',
            instruments: [
              {
                method: 'upi',
                flows: ['intent', 'collect']
              }
            ]
          },
          other: {
            name: 'Cards / Netbanking / Wallets',
            instruments: [
              {
                method: 'card'
              },
              {
                method: 'netbanking'
              },
              {
                method: 'wallet'
              }
            ]
          }
        },
        sequence: ['block.upi_apps', 'block.other'],
        preferences: {
          show_default_blocks: true
        }
      } : {
        blocks: {
          upi_qr: {
            name: 'UPI QR Code (Scan & Pay)',
            instruments: [
              {
                method: 'upi',
                flows: ['qr']
              }
            ]
          },
          other: {
            name: 'UPI Apps / Cards / Netbanking',
            instruments: [
              {
                method: 'upi',
                flows: ['intent', 'collect']
              },
              {
                method: 'card'
              },
              {
                method: 'netbanking'
              },
              {
                method: 'wallet'
              }
            ]
          }
        },
        sequence: ['block.upi_qr', 'block.other'],
        preferences: {
          show_default_blocks: true
        }
      };

      const options = {
        key: createData.key_id || createData.keyId || rzpConfig.keyId,
        amount: createData.amount,
        currency: createData.currency || 'INR',
        name: CONFIG.brand.name,
        description: `Order ${orderData.orderId} (${orderData.totalItems} प्रत)`,
        order_id: orderId,
        prefill: {
          name: orderData.name,
          email: orderData.email || undefined,
          contact: orderData.phone
        },
        notes: {
          internalOrderId: orderData.orderId,
          city: orderData.city,
          district: orderData.district
        },
        theme: {
          color: rzpConfig.themeColor || '#681D24'
        },
        config: {
          display: displayConfig
        },
        modal: {
          ondismiss: function() {
            onCompleteOrCancel();
          }
        },
        handler: async function(response) {
          try {
            const verifyResp = await fetch(rzpConfig.verifyEndpoint || '/api/verify-payment', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                shivsmaranQty: orderData.shivsmaranQty,
                shambhusmaranQty: orderData.shambhusmaranQty,
                comboQty: orderData.comboQty,
                couponCode: orderData.appliedCoupon !== 'None' ? orderData.appliedCoupon : '',
                state: orderData.state,
                order: self.buildGoogleSheetsPayload(orderData)
              })
            });
            const verifyData = await verifyResp.json();

            if (!verifyResp.ok || !verifyData.verified) {
              alert('पेमेंट पडताळणी अपयशी ठरली: ' + (verifyData.error || 'अवैध पेमेंट'));
              onCompleteOrCancel();
              return;
            }

            orderData.paymentStatus = 'Paid — Razorpay Verified';
            orderData.utrNumber = response.razorpay_payment_id;
            orderData.razorpayOrderId = response.razorpay_order_id;
            orderData.razorpayPaymentId = response.razorpay_payment_id;
            orderData.razorpaySignature = response.razorpay_signature;
            orderData.paymentVerified = true;
            orderData.sheetsRecorded = Boolean(verifyData.sheetsRecorded);
            orderData.whatsappSent = Boolean(verifyData.whatsappSent);
            if (verifyData.totals) {
              orderData.subtotal = verifyData.totals.subtotal;
              orderData.discountAmount = verifyData.totals.discountAmount;
              orderData.shippingFee = verifyData.totals.shippingFee;
              orderData.shippingStatus = '₹' + verifyData.totals.shippingFee;
              orderData.totalAmount = verifyData.totals.totalAmount;
            }
            await self.finalizeOrder(orderData, form);
          } catch (verifyErr) {
            console.error('Razorpay verify error:', verifyErr);
            alert('पेमेंट झाले असल्यास कृपया Payment ID (' + response.razorpay_payment_id + ') सह WhatsApp वर संपर्क साधा.');
          } finally {
            onCompleteOrCancel();
          }
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', function(failResp) {
        const reason = (failResp && failResp.error && failResp.error.description) || 'Payment failed';
        alert('पेमेंट पूर्ण झाले नाही: ' + reason);
        onCompleteOrCancel();
      });
      rzp.open();
    } catch (err) {
      console.error('Razorpay init error:', err);
      alert('पेमेंट गेटवेशी संपर्क साधता आला नाही. कृपया पुन्हा प्रयत्न करा.');
      onCompleteOrCancel();
    }
  },

  generateOrderId: function() {
    const d = new Date();
    const yy = String(d.getFullYear()).slice(-2);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const random = Math.floor(1000 + Math.random() * 9000);
    return 'MC-' + yy + mm + dd + '-' + random;
  },

  saveOrderLocally: function(orderData) {
    try {
      const existing = JSON.parse(localStorage.getItem('mitra_orders') || '[]');
      existing.unshift(orderData);
      localStorage.setItem('mitra_orders', JSON.stringify(existing.slice(0, 50)));
    } catch (e) {
      console.warn('LocalStorage error:', e);
    }
  },

  sendWhatsAppInvoice: async function(orderData) {
    const statusEl = document.getElementById('success-whatsapp-status');
    const endpoint = (CONFIG.invoice && CONFIG.invoice.sendEndpoint) || '/api/send-invoice';

    if (statusEl) {
      statusEl.textContent = '⏳ WhatsApp इन्व्हॉइस पाठवला जात आहे...';
    }

    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order: orderData })
      });
      const result = await resp.json().catch(() => ({}));

      if (!statusEl) return;

      if (result.sentToCustomer) {
        statusEl.textContent = orderData.email
          ? `✅ PDF पावती WhatsApp (+91 ${orderData.phone}) आणि ईमेल (${orderData.email}) वर पाठवली आहे.`
          : `✅ PDF पावती आपल्या WhatsApp (+91 ${orderData.phone}) वर पाठवली आहे.`;
      } else if (CONFIG.googleSheets && CONFIG.googleSheets.webhookUrl && orderData.email) {
        statusEl.textContent = `📧 PDF इन्व्हॉइस आपल्या ईमेलवर (${orderData.email}) पाठवला आहे! खालील बटनावरूनही PDF डाउनलोड करू शकता.`;
      } else {
        statusEl.textContent = '📄 इन्व्हॉइस तयार आहे! खालील बटनावरून PDF डाउनलोड करा किंवा WhatsApp वर शेअर करा.';
      }
    } catch (err) {
      console.warn('WhatsApp invoice dispatch note:', err);
      if (statusEl) {
        statusEl.textContent = (CONFIG.googleSheets && CONFIG.googleSheets.webhookUrl && orderData.email)
          ? `📧 PDF इन्व्हॉइस आपल्या ईमेलवर (${orderData.email}) पाठवला आहे! खालील बटनावरूनही PDF डाउनलोड करू शकता.`
          : '📄 इन्व्हॉइस तयार आहे! खालील बटनावरून PDF डाउनलोड करा किंवा WhatsApp वर शेअर करा.';
      }
    }
  },

  sendPaymentSms: async function(orderData) {
    const endpoint = (CONFIG.invoice && CONFIG.invoice.smsEndpoint) || '/api/send-sms';
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order: orderData })
      });
      const result = await resp.json().catch(() => ({}));
      const statusEl = document.getElementById('success-whatsapp-status');
      if (result.sent && statusEl) {
        statusEl.textContent += ` 📩 पेमेंट पुष्टी SMS (+91 ${orderData.phone}) पाठवला आहे.`;
      }
    } catch (err) {
      console.warn('Payment SMS dispatch note:', err);
    }
  },

  formatWhatsAppMessage: function(order) {
    if (typeof InvoiceManager !== 'undefined' && InvoiceManager.formatWhatsAppInvoice) {
      return InvoiceManager.formatWhatsAppInvoice(order);
    }

    let itemsText = '';
    if (order.shivsmaranQty > 0) itemsText += '• शिवस्मरण: ' + order.shivsmaranQty + ' प्रत\n';
    if (order.shambhusmaranQty > 0) itemsText += '• शंभूस्मरण: ' + order.shambhusmaranQty + ' प्रत\n';
    if (order.comboQty > 0) itemsText += '• शिवस्मरण + शंभूस्मरण कॉम्बो: ' + order.comboQty + ' सेट\n';

    let discountText = '';
    if (order.discountAmount > 0) {
      discountText = '*कूपन सवलत (' + order.appliedCoupon + '):* - ₹' + order.discountAmount + '\n';
    }

    return '🚩 *मित्र क्रिएशन्स — दिनदर्शिका ऑर्डर* 🚩\n' +
      '————————————\n' +
      '*ऑर्डर क्र.:* ' + order.orderId + '\n' +
      '*ग्राहक नाव:* ' + order.name + '\n' +
      '*मोबाईल:* ' + order.phone + '\n' +
      '————————————\n' +
      '*निवडलेली दिनदर्शिका:*\n' + itemsText +
      '*दिनदर्शिका मूल्य:* ₹' + order.subtotal + '\n' +
      discountText +
      '*डिलिव्हरी शुल्क:* ₹' + order.shippingFee + '\n' +
      '*एकूण भरलेली रक्कम:* ₹' + order.totalAmount + '\n' +
      '*पेमेंट स्थिती:* ' + order.paymentStatus + '\n' +
      (order.utrNumber !== 'N/A' ? '*UTR / संदर्भ क्र.:* ' + order.utrNumber + '\n' : '') +
      '————————————\n' +
      '*पत्ता:*\n' +
      order.address + '\n' +
      order.city + ', ' + order.district + ', ' + order.state + ' — ' + order.pincode + '\n' +
      (order.notes ? '*विशेष सूचना:* ' + order.notes + '\n' : '') +
      '————————————\n' +
      'ऑनलाइन पेमेंट यशस्वी झाले असून ऑर्डर निश्चित झाली आहे. धन्यवाद!';
  },

  openWhatsAppOrder: function(order) {
    const message = this.formatWhatsAppMessage(order);
    const encoded = encodeURIComponent(message);
    const whatsappUrl = 'https://wa.me/' + CONFIG.brand.phoneClean + '?text=' + encoded;
    window.open(whatsappUrl, '_blank');
  },

  showSuccessModal: function(order) {
    const modal = document.getElementById('order-success-modal');
    if (!modal) return;

    document.getElementById('success-order-id').textContent = order.orderId;
    document.getElementById('success-cust-name').textContent = order.name;
    document.getElementById('success-total-amount').textContent = '₹' + order.totalAmount;
    document.getElementById('success-delivery-city').textContent = order.city + ', ' + order.district + ' — ' + order.pincode;

    const paymentStatusEl = document.getElementById('success-payment-status');
    if (paymentStatusEl) {
      paymentStatusEl.textContent = order.utrNumber && order.utrNumber !== 'N/A'
        ? `${order.paymentStatus} (${order.utrNumber})`
        : order.paymentStatus;
    }

    const emailStatusEl = document.getElementById('success-email-status') || document.getElementById('success-whatsapp-status');
    if (emailStatusEl) {
      if (order.whatsappSent) {
        emailStatusEl.textContent = (CONFIG.googleSheets && CONFIG.googleSheets.webhookUrl && order.email)
          ? `✅ PDF पावती WhatsApp (+91 ${order.phone}) आणि ईमेल (${order.email}) वर पाठवली आहे.`
          : `✅ PDF पावती आपल्या WhatsApp (+91 ${order.phone}) वर पाठवली आहे.`;
      } else {
        emailStatusEl.textContent = (CONFIG.googleSheets && CONFIG.googleSheets.webhookUrl && order.email)
          ? `📧 PDF पावती आपल्या ईमेलवर (${order.email}) पाठवली आहे. खालील बटनावरूनही थेट PDF डाउनलोड करू शकता.`
          : '📄 खालील बटनावरून आपली पावती (PDF) डाउनलोड करा.';
      }
    }

    if (typeof InvoiceManager !== 'undefined' && InvoiceManager.prepareInvoicePdf) {
      InvoiceManager.prepareInvoicePdf(order).catch(err => {
        console.warn('PDF prebuild note:', err);
      });
    }

    const invoiceBtn = document.getElementById('btn-modal-invoice');
    if (invoiceBtn) {
      invoiceBtn.onclick = () => {
        if (typeof InvoiceManager !== 'undefined' && InvoiceManager.downloadPdfInvoice) {
          InvoiceManager.downloadPdfInvoice(order, invoiceBtn);
        }
      };
    }

    const viewReceiptBtn = document.getElementById('btn-modal-view-receipt');
    if (viewReceiptBtn) {
      viewReceiptBtn.onclick = () => {
        if (typeof InvoiceManager !== 'undefined' && InvoiceManager.openInlineReceiptPreview) {
          InvoiceManager.openInlineReceiptPreview(order);
        }
      };
    }

    modal.classList.add('active');
  }
};

if (typeof window !== 'undefined') {
  window.OrderManager = OrderManager;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = OrderManager;
}
