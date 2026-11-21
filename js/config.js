/**
 * =========================================================================
 * MITRA CREATIONS - BUSINESS CONFIGURATION
 * =========================================================================
 * Easily modify product pricing, contact details, UPI details, and
 * your Google Sheets Webhook URL here.
 * =========================================================================
 */

const CONFIG = {
  // Brand Information
  brand: {
    name: "Mitra Creations",
    marathiName: "मित्र क्रिएशन्स",
    tagline: "Preserving & Celebrating Royal Maratha Heritage Through Timeless Art",
    marathiTagline: "शिवकालीन गौरवशाली इतिहासाची प्रेरक कलाकृती",
    phone: "+91 98765 43210",
    phoneClean: "919876543210", // No spaces/symbols for WhatsApp API
    email: "mitracreations.official@gmail.com",
    location: "Pune / Satara, Maharashtra, India",
    workingHours: "सोमवार ते शनिवार : सकाळी ९ ते रात्री ८",
    instagram: "https://instagram.com/mitracreations",
    facebook: "https://facebook.com/mitracreations"
  },

  // Google Sheets Integration URL
  // Paste your deployed Google Apps Script Web App URL here:
  // e.g. "https://script.google.com/macros/s/AKfycb.../exec"
  googleSheets: {
    webhookUrl: "" // Leave empty to test locally; paste your URL when ready!
  },

  // Payment UPI Configuration
  payment: {
    upiId: "mitracreations@okaxis", // Change to your business UPI ID
    payeeName: "Mitra Creations",
    qrImage: "assets/images/upi-qr.svg",
    acceptCod: true // Allow cash on delivery or payment on phone confirmation
  },

  // Shipping & Delivery Policy
  shipping: {
    standardFee: 50, // Standard shipping for single calendar
    freeShippingMinimumQty: 2, // Free delivery for 2+ items or any Combo pack
    deliveryTime: "३ ते ५ कामकाजाचे दिवस (3 to 5 business days across Maharashtra)"
  },

  // Product Catalog
  products: {
    shivsmaran: {
      id: "shivsmaran",
      name: "शिवस्मरण दिनदर्शिका २०२६-२७",
      englishName: "Shivsmaran Royal Wall Calendar",
      tribute: "छत्रपती शिवाजी महाराज गौरव दिनदर्शिका",
      price: 299,
      originalPrice: 399,
      discount: "२५% सवलत",
      badge: "सर्वाधिक लोकप्रिय (Bestseller)",
      themeColor: "#800020",
      accentColor: "#D4AF37",
      coverImage: "assets/images/shivsmaran-cover.svg",
      previewImage: "assets/images/shivsmaran-preview1.svg",
      shortDesc: "छत्रपती शिवाजी महाराजांच्या जाज्वल्य जीवनकार्यावर आधारित दुर्मीळ दुर्ग चित्रे, अस्सल शिवशक आणि ऐतिहासिक संदर्भांनी समृद्ध १२ पानांची भव्य दिनदर्शिका.",
      features: [
        "१२ महिन्यांची १२ दुर्मीळ ऐतिहासिक चित्रे व दुर्ग रेखाटने",
        "अस्सल शिवशक, हिंदू पंचांग तिथी व राष्ट्रीय दिनविशेष",
        "अभिजात २५० GSM वेलव्हेट मॅट रॉयल आर्ट पेपर",
        "गोल्डन फॉईल व वायर-ओ स्पायरल हँगर बाइंडिंग",
        "घरात, कार्यालयात व अभ्यासिकेत लावण्यासाठी अत्यंत शोभिवंत"
      ],
      specs: {
        dimensions: '12" x 18" इंच (Wall Calendar Size)',
        pages: "12 Pages + Ornate Cover",
        paperGsm: "250 GSM Premium Velvet Art Paper",
        binding: "Wire-O Spiral with Sturdy Wall Hanger",
        language: "मराठी (English Dates & Captions Included)"
      }
    },

    shambhusmaran: {
      id: "shambhusmaran",
      name: "शंभूस्मरण दिनदर्शिका २०२६-२७",
      englishName: "Shambhusmaran Royal Wall Calendar",
      tribute: "धर्मवीर छत्रपती संभाजी महाराज गौरव दिनदर्शिका",
      price: 299,
      originalPrice: 399,
      discount: "२५% सवलत",
      badge: "विशेषांक (Collector's Edition)",
      themeColor: "#1A2A40",
      accentColor: "#F1C40F",
      coverImage: "assets/images/shambhusmaran-cover.svg",
      previewImage: "assets/images/shambhusmaran-preview1.svg",
      shortDesc: "अतुलनीय रणपराक्रम आणि 'बुधभूषणम्' ग्रंथाचे गाढे विद्वत्तापूर्ण संदर्भ उलगडणारी धर्मवीर छत्रपती संभाजी महाराजांच्या शौर्याला वाहिलेली महा-दिनदर्शिका.",
      features: [
        "१२ महिन्यांमध्ये शंभूराजांच्या शौर्यगाथा व १२८ अजिंक्य लढायांचे पुरावे",
        "'बुधभूषणम्' संस्कृत ग्रंथातील निवडक प्रेरक श्लोक व अर्थ",
        "जलदुर्ग व गिरिदुर्गांच्या मोहिमांची सविस्तर मांडणी",
        "२५० GSM उत्कृष्ट मॅट कोटेड हेवी आर्ट पेपर",
        "संग्राह्य डिझाईन आणि सुंदर डिझाईन बॉक्स पॅकिंग"
      ],
      specs: {
        dimensions: '12" x 18" इंच (Wall Calendar Size)',
        pages: "12 Pages + Ornate Cover",
        paperGsm: "250 GSM Premium Velvet Art Paper",
        binding: "Wire-O Spiral with Sturdy Wall Hanger",
        language: "मराठी (English Dates & Captions Included)"
      }
    },

    combo: {
      id: "combo",
      name: "शिव-शंभू स्मरण महासंच (Royal Combo Set)",
      englishName: "Shiv-Shambhu Dual Calendar Combo Set",
      tribute: "१x शिवस्मरण + १x शंभूस्मरण + मोफत राजमुद्रा बुकमार्क",
      price: 549,
      originalPrice: 798,
      discount: "३१% बचत (Save ₹249)",
      badge: "विशेष कॉम्बो ऑफर (Best Value)",
      bannerImage: "assets/images/combo-banner.svg",
      shortDesc: "दोन्ही महान छत्रपतींचा वारसा एकाच संचात! शिवस्मरण व शंभूस्मरण दिनदर्शिकांचा भव्य कॉम्बो संच. सोबत सुवर्ण राजमुद्रा बुकमार्क अगदी मोफत!",
      features: [
        "१x शिवस्मरण दिनदर्शिका (छत्रपती शिवाजी महाराज)",
        "१x शंभूस्मरण दिनदर्शिका (छत्रपती संभाजी महाराज)",
        "मोफत मेटल-फिनिश सुवर्ण राजमुद्रा बुकमार्क",
        "महाराष्ट्रात कुठेही १००% मोफत कुरिअर डिलिव्हरी",
        "सुरक्षित हार्डबोर्ड पॅकेजिंग (No damage guarantee)"
      ]
    }
  }
};

// Ensure global accessibility in browser and node environments
if (typeof window !== 'undefined') {
  window.CONFIG = CONFIG;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CONFIG;
}

