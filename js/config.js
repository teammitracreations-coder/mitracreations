/**
 * =========================================================================
 * MITRA CREATIONS - BRAND & BUSINESS CONFIGURATION
 * =========================================================================
 * Section 2.1: Brand Name - MITRA CREATIONS
 * Section 2.2: Purpose - Celebrate & present Marathi history & heritage
 * Section 2.3: Authentic Marathi Copy & Taglines
 * Section 2.4: Dignified, authentic, elegant presentation
 * =========================================================================
 */

const CONFIG = {
  // Brand Identity (Section 2.1, 2.2, 2.3)
  brand: {
    name: "MITRA CREATIONS",
    marathiName: "मित्र क्रिएशन्स",
    
    // Official Tagline Options (Section 2.3)
    primaryTagline: "स्वराज्याच्या इतिहासाची प्रेरणा प्रत्येक घरापर्यंत.",
    secondaryTagline: "इतिहासाचा अभिमान, संस्कृतीचा सन्मान.",
    taglineOptions: [
      "स्वराज्याच्या इतिहासाची प्रेरणा प्रत्येक घरापर्यंत.",
      "इतिहासाचा अभिमान, संस्कृतीचा सन्मान.",
      "इतिहासाशी नातं, संस्कृतीशी बांधिलकी.",
      "आपल्या इतिहासाचा अभिमान जपूया."
    ],

    // Brand Introductions (Section 2.3)
    introShort: "मित्र क्रिएशन्सच्या माध्यमातून मराठी इतिहास, संस्कृती आणि स्वराज्याचा गौरव नव्या पिढीपर्यंत पोहोचवण्याचा आमचा एक छोटासा प्रयत्न.",
    introAlternative: "इतिहास केवळ वाचण्याची गोष्ट नाही, तर तो जगण्याची आणि पुढील पिढीपर्यंत पोहोचवण्याची प्रेरणा आहे. याच विचारातून मित्र क्रिएशन्सचा हा छोटासा उपक्रम.",

    // Core Focus
    focus: [
      "छत्रपती शिवाजी महाराज (Chhatrapati Shivaji Maharaj)",
      "छत्रपती संभाजी महाराज (Chhatrapati Sambhaji Maharaj)"
    ],

    // Contact Details
    phone: "+91 98765 43210",
    phoneClean: "919876543210", // Clean digits for WhatsApp confirmation
    email: "mitracreations.official@gmail.com",
    location: "महाराष्ट्र, भारत (Maharashtra, India)",
    workingHours: "सोमवार ते शनिवार : सकाळी १० ते सायंकाळी ७"
  },

  // Google Sheets Integration (Master Workbook)
  googleSheets: {
    webhookUrl: "" // Paste your deployed Google Apps Script URL here
  },

  // Payment Details (UPI)
  payment: {
    upiId: "mitracreations@okaxis",
    payeeName: "Mitra Creations",
    qrImage: "assets/images/upi-qr.svg"
  },

  // Shipping & Dispatch
  shipping: {
    standardFee: 50,
    freeShippingMinimumQty: 2, // Free shipping on 2+ calendars or Combo set
    deliveryTimeline: "३ ते ५ कामकाजाचे दिवस (सुरक्षित पॅकिंगसह घरपोच कुरिअर)"
  },

  // Product Catalog
  products: {
    shivsmaran: {
      id: "shivsmaran",
      name: "शिवस्मरण दिनदर्शिका २०२६–२७",
      englishName: "Shivsmaran Wall Calendar 2026-27",
      tribute: "छत्रपती शिवाजी महाराज गौरव दिनदर्शिका",
      price: 299,
      themeColor: "#580808",
      accentColor: "#C59B27",
      coverImage: "assets/images/shivsmaran-cover.svg",
      previewImage: "assets/images/shivsmaran-preview1.svg",
      description: "छत्रपती शिवाजी महाराजांच्या जाज्वल्य जीवनकार्यावर आधारित दुर्मीळ दुर्ग चित्रे, अस्सल शिवशक आणि ऐतिहासिक संदर्भांनी समृद्ध १२ पानांची देखणी दिनदर्शिका.",
      features: [
        "१२ महिन्यांची १२ दुर्मीळ ऐतिहासिक चित्रे व दुर्ग रेखाटने",
        "अस्सल शिवशक, हिंदू पंचांग तिथी व राष्ट्रीय दिनविशेष",
        "२५० GSM उत्कृष्ट मॅट वेलव्हेट आर्ट पेपर",
        "मजबूत वायर-ओ स्पायरल व वॉल हँगर",
        "घरात व कार्यालयात लावण्यासाठी अत्यंत शोभिवंत"
      ],
      specs: {
        dimensions: '१२" x १८" इंच (Wall Calendar)',
        pages: "१२ महिने पाने + राजेशाही मुखपृष्ठ",
        paper: "२५० GSM हेवी वेलव्हेट आर्ट पेपर",
        binding: "मेटॅलिक वायर-ओ स्पायरल व हँगर लूप",
        language: "मराठी (English Dates & Captions)"
      }
    },

    shambhusmaran: {
      id: "shambhusmaran",
      name: "शंभूस्मरण दिनदर्शिका २०२६–२७",
      englishName: "Shambhusmaran Wall Calendar 2026-27",
      tribute: "छत्रपती संभाजी महाराज गौरव दिनदर्शिका",
      price: 299,
      themeColor: "#152238",
      accentColor: "#F1C40F",
      coverImage: "assets/images/shambhusmaran-cover.svg",
      previewImage: "assets/images/shambhusmaran-preview1.svg",
      description: "अतुलनीय रणपराक्रम आणि 'बुधभूषणम्' ग्रंथाचे गाढे विद्वत्तापूर्ण संदर्भ उलगडणारी धर्मवीर छत्रपती संभाजी महाराजांच्या शौर्याला वाहिलेली महा-दिनदर्शिका.",
      features: [
        "१२ महिन्यांमध्ये शंभूराजांच्या शौर्यगाथा व १२८ अजिंक्य लढायांचे संदर्भ",
        "'बुधभूषणम्' संस्कृत ग्रंथातील निवडक प्रेरक श्लोक व अर्थ",
        "जलदुर्ग व गिरिदुर्गांच्या मोहिमांची सविस्तर मांडणी",
        "२५० GSM उत्कृष्ट मॅट वेलव्हेट आर्ट पेपर",
        "संग्राह्य व विचारप्रवर्तक मांडणी"
      ],
      specs: {
        dimensions: '१२" x १८" इंच (Wall Calendar)',
        pages: "१२ महिने पाने + राजेशाही मुखपृष्ठ",
        paper: "२५० GSM हेवी वेलव्हेट आर्ट पेपर",
        binding: "मेटॅलिक वायर-ओ स्पायरल व हँगर लूप",
        language: "मराठी (English Dates & Captions)"
      }
    },

    combo: {
      id: "combo",
      name: "शिव-शंभू स्मरण संच (दोन्ही दिनदर्शिका)",
      englishName: "Shiv-Shambhu Dual Calendar Set",
      tribute: "१x शिवस्मरण + १x शंभूस्मरण + राजमुद्रा बुकमार्क भेट",
      price: 549,
      bannerImage: "assets/images/combo-banner.svg",
      description: "दोन्ही महान छत्रपतींचा वारसा एकाच संचात. शिवस्मरण व शंभूस्मरण दिनदर्शिकांचा संच, सोबत सुवर्ण राजमुद्रा बुकमार्क आणि महाराष्ट्रात मोफत डिलिव्हरी.",
      features: [
        "१x शिवस्मरण दिनदर्शिका (छत्रपती शिवाजी महाराज)",
        "१x शंभूस्मरण दिनदर्शिका (छत्रपती संभाजी महाराज)",
        "मेटल-फिनिश सुवर्ण राजमुद्रा बुकमार्क",
        "महाराष्ट्रात मोफत घरपोच कुरिअर डिलिव्हरी",
        "कठिण कार्डबोर्ड बॉक्स पॅकिंग (कोणतीही चुरगळ न होता)"
      ]
    }
  }
};

// Ensure global accessibility
if (typeof window !== 'undefined') {
  window.CONFIG = CONFIG;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CONFIG;
}
