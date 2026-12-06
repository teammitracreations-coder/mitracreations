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
    webhookUrl: "https://script.google.com/macros/s/AKfycbyRKf2bR2DZkdQy-t4u1kZqBSX6NlUAX6cSY33zYAYJjY5gwXVyMRheKA85tdYogIpxcA/exec"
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
  window.CONFIG = CONFIG;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CONFIG;
}
