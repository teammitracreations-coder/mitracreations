/**
 * =========================================================================
 * MITRA CREATIONS — BRAND & BUSINESS CONFIGURATION
 * =========================================================================
 */

const CONFIG = {
  brand: {
    name: "MITRA CREATIONS",
    marathiName: "मित्र क्रिएशन्स",
    
    primaryTagline: "इतिहासाचा अभिमान, संस्कृतीचा सन्मान.",
    taglineOptions: [
      "इतिहासाचा अभिमान, संस्कृतीचा सन्मान.",
      "स्वराज्याच्या इतिहासाची प्रेरणा प्रत्येक घरापर्यंत.",
      "इतिहासाशी नातं, संस्कृतीशी बांधिलकी.",
      "आपल्या इतिहासाचा अभिमान जपूया."
    ],

    introShort: "मित्र क्रिएशन्सच्या माध्यमातून मराठी इतिहास, संस्कृती आणि स्वराज्याचा गौरव नव्या पिढीपर्यंत पोहोचवण्याचा आमचा एक छोटासा प्रयत्न.",
    introAlternative: "इतिहास केवळ वाचण्याची गोष्ट नाही, तर तो जगण्याची आणि पुढील पिढीपर्यंत पोहोचवण्याची प्रेरणा आहे. याच विचारातून मित्र क्रिएशन्सचा हा छोटासा उपक्रम.",

    phone: "+91 78230 88724",
    phoneClean: "917823088724",
    email: "team.mitra.creations@gmail.com",
    instagram: "mitra_creations_26",
    instagramUrl: "https://www.instagram.com/mitra_creations_26/",
    location: "Maharashtra, India"
  },

  googleSheets: {
    webhookUrl: "https://script.google.com/macros/s/AKfycbxBJKwwHDEFhipObCDKOvazh6KAm03mSWc7cti3GEfbjnjxnkpXRGiett_o-mCIbJMUWA/exec"
  },

  payment: {
    upiId: "mitracreations@okaxis",
    payeeName: "Mitra Creations",
    qrImage: "assets/images/upi-qr.svg",
    razorpay: {
      enabled: true,
      keyId: "rzp_live_U7tIdQPNB5ru9a",
      createOrderEndpoint: "/api/create-order",
      verifyEndpoint: "/api/verify-payment",
      themeColor: "#681D24"
    }
  },

  invoice: {
    sendEndpoint: "/api/send-invoice",
    smsEndpoint: "/api/send-sms",
    whatsappEnabled: false,
    smsEnabled: false
  },

  shipping: {
    maharashtraFee: 30,
    otherStateFee: 50,
    policyNotice: "Delivery charges are ₹30 within Maharashtra and ₹50 for all other Indian states and Union Territories.",
    policyNoticeMarathi: "महाराष्ट्रासाठी डिलिव्हरी शुल्क ₹३० आणि इतर सर्व राज्ये व केंद्रशासित प्रदेशांसाठी ₹५० आहे."
  },

  coupons: {
    "SWARAJYA10": {
      code: "SWARAJYA10",
      type: "percentage",
      value: 10,
      description: "१०% विशेष सवलत (10% Off)"
    },
    "MITRA50": {
      code: "MITRA50",
      type: "flat",
      value: 50,
      minSubtotal: 249,
      description: "₹50 Flat Off"
    },
    "SHAMBHU15": {
      code: "SHAMBHU15",
      type: "percentage",
      value: 15,
      description: "१५% विशेष सवलत (15% Off)"
    }
  },

  products: {
    shivsmaran: {
      id: "shivsmaran",
      name: "शिवस्मरण | SHIVSMARAN",
      englishName: "Shivsmaran Desk Calendar",
      originalPrice: 400,
      price: 249,
      coverImage: "assets/images/Marathi portrait desk calendar mockup.webp",
      description: "छत्रपती शिवाजी महाराजांचे कार्य, विचार आणि स्वराज्याच्या प्रेरणादायी इतिहासाचे स्मरण करून देणारी दिनदर्शिका."
    },

    shambhusmaran: {
      id: "shambhusmaran",
      name: "शंभूस्मरण | SHAMBHUSMARAN",
      englishName: "Shambhusmaran Desk Calendar",
      originalPrice: 400,
      price: 249,
      coverImage: "assets/images/Shambhusmaran portrait desk calendar mockup.webp",
      description: "छत्रपती संभाजी महाराजांचे शौर्य, स्वाभिमान आणि प्रेरणादायी इतिहास जपणारी दिनदर्शिका."
    },

    combo: {
      id: "combo",
      name: "शिवस्मरण + शंभूस्मरण कॉम्बो",
      englishName: "Shivsmaran + Shambhusmaran Combo",
      originalPrice: 800,
      price: 479,
      description: "शिवस्मरण आणि शंभूस्मरण या दोन्ही टेबल दिनदर्शिकांचा कॉम्बो."
    }
  }
};

if (typeof window !== 'undefined') {
  const DEFAULT_COUPONS = JSON.parse(JSON.stringify(CONFIG.coupons || {}));
  const COUPON_STORAGE_KEY = 'mitra_admin_coupons_v1';

  CONFIG.couponStorageKey = COUPON_STORAGE_KEY;
  CONFIG.defaultCoupons = DEFAULT_COUPONS;
  CONFIG._remoteCoupons = null;

  CONFIG.getLocalCouponState = function() {
    try {
      const parsed = JSON.parse(window.localStorage.getItem(COUPON_STORAGE_KEY) || '{}');
      return {
        coupons: parsed && typeof parsed.coupons === 'object' && parsed.coupons ? parsed.coupons : {},
        deletedDefaults: Array.isArray(parsed && parsed.deletedDefaults) ? parsed.deletedDefaults : []
      };
    } catch (e) {
      return { coupons: {}, deletedDefaults: [] };
    }
  };

  CONFIG.saveLocalCouponState = function(state) {
    try {
      window.localStorage.setItem(COUPON_STORAGE_KEY, JSON.stringify({
        coupons: (state && state.coupons) || {},
        deletedDefaults: Array.isArray(state && state.deletedDefaults) ? state.deletedDefaults : []
      }));
    } catch (e) {
      console.warn('Unable to save coupon state:', e);
    }
  };

  CONFIG.getResolvedCoupons = function() {
    const localState = CONFIG.getLocalCouponState();
    const deletedSet = new Set(localState.deletedDefaults.map(c => String(c || '').trim().toUpperCase()));
    const merged = {};

    if (CONFIG._remoteCoupons && typeof CONFIG._remoteCoupons === 'object') {
      Object.entries(CONFIG._remoteCoupons).forEach(([code, item]) => {
        const key = String(code || '').trim().toUpperCase();
        if (key && item && !deletedSet.has(key)) merged[key] = item;
      });
    } else {
      Object.entries(DEFAULT_COUPONS).forEach(([code, item]) => {
        const key = String(code || '').trim().toUpperCase();
        if (key && !deletedSet.has(key)) merged[key] = item;
      });
    }

    Object.entries(localState.coupons).forEach(([code, item]) => {
      const key = String(code || '').trim().toUpperCase();
      if (key && item && !deletedSet.has(key)) merged[key] = item;
    });

    CONFIG.coupons = merged;
    return merged;
  };

  CONFIG.syncRemoteCoupons = async function() {
    const webhookUrl = CONFIG.googleSheets && CONFIG.googleSheets.webhookUrl;
    if (!webhookUrl || typeof window.fetch !== 'function') {
      return { synced: false, coupons: CONFIG.getResolvedCoupons() };
    }

    try {
      const sep = webhookUrl.includes('?') ? '&' : '?';
      const resp = await window.fetch(`${webhookUrl}${sep}action=list_coupons`, { method: 'GET' });
      const data = await resp.json().catch(() => null);
      if (resp.ok && data && data.status === 'success' && data.coupons && typeof data.coupons === 'object') {
        CONFIG._remoteCoupons = data.coupons;
        return { synced: true, coupons: CONFIG.getResolvedCoupons() };
      }
    } catch (err) {
      // Silent fallback to defaults/localStorage
    }
    return { synced: false, coupons: CONFIG.getResolvedCoupons() };
  };

  CONFIG.getResolvedCoupons();
  window.CONFIG = CONFIG;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CONFIG;
}
