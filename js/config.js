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
    webhookUrl: "https://script.google.com/macros/s/AKfycbwKE1GSgCUUEyLT66paCn3P1gwh0XbsfTXc-V-8tJdkMvU_aLux-zwjYHVzEZVQDDre6g/exec"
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
    smsEnabled: false
  },

  shipping: {
    standardFee: null, // To be confirmed by team based on location and quantity
    policyNotice: "Shipping charges may vary depending on the delivery location and order quantity. Where applicable, our team will confirm the shipping charges before final payment.",
    policyNoticeMarathi: "डिलिव्हरीचे ठिकाण व दिनदर्शिकांच्या संख्येनुसार कुरिअर शुल्क बदलू शकते. अंतिम पेमेंटपूर्वी आमची टीम आपल्याशी संपर्क साधून कुरिअर शुल्काची माहिती देईल."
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
      description: "₹५० थेट सवलत (₹50 Flat Off)"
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
      englishName: "Shivsmaran Wall Calendar",
      price: 249,
      coverImage: "assets/images/shivsmaran-cover.jpg",
      description: "छत्रपती शिवाजी महाराजांचे कार्य, विचार आणि स्वराज्याच्या प्रेरणादायी इतिहासाचे स्मरण करून देणारी दिनदर्शिका."
    },

    shambhusmaran: {
      id: "shambhusmaran",
      name: "शंभूस्मरण | SHAMBHUSMARAN",
      englishName: "Shambhusmaran Wall Calendar",
      price: 249,
      coverImage: "assets/images/shambhusmaran-cover.jpg",
      description: "छत्रपती संभाजी महाराजांचे शौर्य, स्वाभिमान आणि प्रेरणादायी इतिहास जपणारी दिनदर्शिका."
    }
  }
};

if (typeof window !== 'undefined') {
  window.CONFIG = CONFIG;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CONFIG;
}
