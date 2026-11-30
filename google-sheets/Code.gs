/**
 * =========================================================================
 * MITRA CREATIONS - GOOGLE SHEETS ORDER MASTER WORKBOOK CONNECTOR
 * =========================================================================
 * 
 * This script connects your Mitra Creations website order form directly
 * to your existing Google Sheets master workbook.
 * 
 * EVERY TIME A CUSTOMER PLACES AN ORDER ON THE WEBSITE:
 * 1. A new row is automatically added to your sheet.
 * 2. Columns are organized cleanly with zero manual data entry.
 * 3. An Order ID and timestamp (IST) are recorded.
 * 
 * INSTRUCTIONS:
 * 1. Open your existing Google Sheet (Master Workbook).
 * 2. Click "Extensions" (विस्तार) > "Apps Script".
 * 3. Delete any default code in Code.gs and PASTE THIS ENTIRE SCRIPT.
 * 4. Click "Save" (Floppy icon or Ctrl+S).
 * 5. Click "Deploy" (तैनात करा) > "New deployment".
 * 6. Select type: "Web app" (वेब अॅप).
 * 7. Set:
 *    - Description: "Mitra Creations Order API"
 *    - Execute as: "Me" (your Google account)
 *    - Who has access: "Anyone" (कोणीही) <-- IMPORTANT!
 * 8. Click "Deploy", authorize permissions, and COPY THE WEB APP URL.
 * 9. Paste this Web App URL into your website's `js/config.js` file:
 *    `GOOGLE_SHEET_WEBHOOK_URL: 'YOUR_COPIED_URL'`
 * =========================================================================
 */

// Target sheet name inside your workbook (will be created automatically if not present)
var SHEET_NAME = "Orders";

var RZP_PRODUCTS = {
  shivsmaran: { price: 249 },
  shambhusmaran: { price: 249 }
};

var RZP_COUPONS = {
  SWARAJYA10: { type: "percentage", value: 10 },
  MITRA50: { type: "flat", value: 50, minSubtotal: 249 },
  SHAMBHU15: { type: "percentage", value: 15 }
};

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Create a Razorpay Order using Script Properties:
 * RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET
 */
function handleCreateRazorpayOrder(data) {
  var props = PropertiesService.getScriptProperties();
  var keyId = props.getProperty("rzp_test_U4X7rOztCyKwmt");
  var keySecret = props.getProperty("NN4qux0LpkhG5lkD9aMY9TsK");

  if (!keyId || !keySecret) {
    return jsonResponse({
      status: "error",
      code: "MISSING_KEYS",
      error: "RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET not set in Apps Script Properties."
    });
  }

  var shivQty = Math.max(0, parseInt(data.shivsmaranQty, 10) || 0);
  var shambhuQty = Math.max(0, parseInt(data.shambhusmaranQty, 10) || 0);
  if (shivQty + shambhuQty <= 0) {
    return jsonResponse({ status: "error", error: "At least 1 item is required." });
  }

  var subtotal = (shivQty * RZP_PRODUCTS.shivsmaran.price) + (shambhuQty * RZP_PRODUCTS.shambhusmaran.price);
  var couponCode = String(data.couponCode || "").trim().toUpperCase();
  var discount = 0;
  var coupon = couponCode ? RZP_COUPONS[couponCode] : null;
  if (coupon && (!coupon.minSubtotal || subtotal >= coupon.minSubtotal)) {
    discount = coupon.type === "percentage"
      ? Math.round((subtotal * coupon.value) / 100)
      : Math.min(subtotal, coupon.value);
  }

  var totalAmountInr = Math.max(1, subtotal - discount);
  var amountInPaise = totalAmountInr * 100;
  var receipt = String(data.receipt || ("MC-" + Date.now())).slice(0, 40);

  var authHeader = "Basic " + Utilities.base64Encode(keyId + ":" + keySecret);
  var response = UrlFetchApp.fetch("https://api.razorpay.com/v1/orders", {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: authHeader },
    payload: JSON.stringify({
      amount: amountInPaise,
      currency: "INR",
      receipt: receipt,
      notes: {
        shivsmaranQty: String(shivQty),
        shambhusmaranQty: String(shambhuQty),
        couponCode: coupon ? couponCode : "None"
      }
    }),
    muteHttpExceptions: true
  });

  var respCode = response.getResponseCode();
  var rzpData = JSON.parse(response.getContentText() || "{}");
  if (respCode < 200 || respCode >= 300 || !rzpData.id) {
    return jsonResponse({
      status: "error",
      error: (rzpData.error && rzpData.error.description) || "Failed to create Razorpay order."
    });
  }

  return jsonResponse({
    status: "success",
    orderId: rzpData.id,
    amount: rzpData.amount,
    currency: rzpData.currency,
    keyId: keyId
  });
}

/**
 * Verify Razorpay payment signature (HMAC-SHA256)
 */
function handleVerifyRazorpayPayment(data) {
  var props = PropertiesService.getScriptProperties();
  var keySecret = props.getProperty("RAZORPAY_KEY_SECRET");
  if (!keySecret) {
    return jsonResponse({ verified: false, code: "MISSING_KEYS", error: "RAZORPAY_KEY_SECRET not configured." });
  }

  var orderId = data.razorpay_order_id;
  var paymentId = data.razorpay_payment_id;
  var signature = data.razorpay_signature;
  if (!orderId || !paymentId || !signature) {
    return jsonResponse({ verified: false, error: "Missing Razorpay verification parameters." });
  }

  var rawBytes = Utilities.computeHmacSha256Signature(orderId + "|" + paymentId, keySecret);
  var expectedHex = rawBytes.map(function(b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? "0" + v : v;
  }).join("");

  var verified = expectedHex === String(signature).toLowerCase();
  return jsonResponse({
    verified: verified,
    orderId: orderId,
    paymentId: paymentId
  });
}

/**
 * Handle incoming POST requests from the website order form
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  // Wait up to 30 seconds for concurrent orders
  lock.tryLock(30000);

  try {
    // Parse the incoming order/action data first
    var rawData = (e && e.postData && e.postData.contents) ? e.postData.contents : "";
    var data = {};
    try {
      data = JSON.parse(rawData);
    } catch (parseErr) {
      data = (e && e.parameter) ? e.parameter : {};
    }

    if (data.action === "create_razorpay_order") {
      return handleCreateRazorpayOrder(data);
    }
    if (data.action === "verify_razorpay_payment") {
      return handleVerifyRazorpayPayment(data);
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAME);

    // If sheet doesn't exist, create it and setup royal headers
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_NAME);
      setupHeaders(sheet);
    } else if (sheet.getLastRow() === 0) {
      setupHeaders(sheet);
    }

    // Format Indian Standard Time (IST)
    var now = new Date();
    var istTimestamp = Utilities.formatDate(now, "Asia/Kolkata", "dd-MMM-yyyy hh:mm:ss a");

    // Extract Order details
    var orderId = data.orderId || ("MC-" + Utilities.formatDate(now, "Asia/Kolkata", "yyMMdd") + "-" + Math.floor(1000 + Math.random() * 9000));
    var customerName = data.name || "";
    var phone = data.phone ? ("'" + data.phone) : ""; // Lead with apostrophe to preserve leading zeros in Excel/Sheets
    var whatsapp = data.whatsapp ? ("'" + data.whatsapp) : phone;
    var instagram = data.instagram || "";
    var email = data.email || "";
    var flatStreet = data.address || "";
    var city = data.city || "";
    var state = data.state || "Maharashtra";
    var pincode = data.pincode ? ("'" + data.pincode) : "";
    var deliveryPreference = data.deliveryPreference || "Courier";
    
    // Product quantities
    var shivsmaranQty = Number(data.shivsmaranQty) || 0;
    var shambhusmaranQty = Number(data.shambhusmaranQty) || 0;
    var totalItems = Number(data.totalItems) || (shivsmaranQty + shambhusmaranQty);
    
    // Financials & Discounts
    var subtotal = Number(data.subtotal) || 0;
    var appliedCoupon = data.appliedCoupon || "None";
    var discountAmount = Number(data.discountAmount) || 0;
    var shippingStatus = data.shippingStatus || "पडताळणीनंतर निश्चित होईल";
    var totalAmount = Number(data.totalAmount) || 0;
    var paymentStatus = data.paymentStatus || "Not Paid Yet";
    var utrNumber = data.utrNumber || "N/A";
    var notes = data.notes || "";
    var orderStatus = data.orderStatus || "नवीन ऑर्डर (New)";

    // Append the row
    var newRow = [
      orderId,
      istTimestamp,
      customerName,
      phone,
      whatsapp,
      instagram,
      email,
      flatStreet,
      city,
      state,
      pincode,
      deliveryPreference,
      shivsmaranQty,
      shambhusmaranQty,
      totalItems,
      subtotal,
      appliedCoupon,
      discountAmount,
      shippingStatus,
      totalAmount,
      paymentStatus,
      utrNumber,
      notes,
      orderStatus
    ];

    sheet.appendRow(newRow);

    // Style the new row slightly for readability
    var lastRowIndex = sheet.getLastRow();
    var rowRange = sheet.getRange(lastRowIndex, 1, 1, newRow.length);
    rowRange.setVerticalAlignment("middle");
    
    // Format currency columns
    sheet.getRange(lastRowIndex, 16).setNumberFormat("₹#,##0.00");
    sheet.getRange(lastRowIndex, 18).setNumberFormat("₹#,##0.00");
    sheet.getRange(lastRowIndex, 20).setNumberFormat("₹#,##0.00");

    // Return JSON response to the website
    return ContentService
      .createTextOutput(JSON.stringify({
        status: "success",
        message: "Order placed and recorded successfully in Google Sheets!",
        orderId: orderId,
        timestamp: istTimestamp
      }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({
        status: "error",
        message: error.toString()
      }))
      .setMimeType(ContentService.MimeType.JSON);

  } finally {
    lock.releaseLock();
  }
}

/**
 * Handle GET requests (useful for testing if the Webhook URL is healthy)
 */
function doGet(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return ContentService
    .createTextOutput(JSON.stringify({
      status: "connected",
      message: "Mitra Creations Google Sheets Order Webhook is LIVE and ready!",
      spreadsheetName: ss.getName(),
      sheetName: SHEET_NAME,
      timestamp: Utilities.formatDate(new Date(), "Asia/Kolkata", "dd-MMM-yyyy hh:mm:ss a")
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Helper to setup beautiful frozen headers in the master sheet
 */
function setupHeaders(sheet) {
  var headers = [
    "ऑर्डर क्रमांक (Order ID)",
    "तारीख व वेळ (Timestamp IST)",
    "ग्राहकाचे नाव (Customer Name)",
    "मोबाईल (Phone)",
    "व्हॉट्सअ‍ॅप (WhatsApp)",
    "इन्स्टाग्राम (Instagram)",
    "ईमेल (Email)",
    "पत्ता (Delivery Address)",
    "गाव / शहर (City)",
    "राज्य (State)",
    "पिनकोड (Pincode)",
    "डिलिव्हरी पद्धत (Delivery Method)",
    "शिवस्मरण नग (Shivsmaran Qty)",
    "शंभूस्मरण नग (Shambhusmaran Qty)",
    "एकूण दिनदर्शिका (Total Items)",
    "मूळ मूल्य (Subtotal)",
    "कूपन कोड (Coupon Code)",
    "सवलत (Discount)",
    "डिलिव्हरी शुल्क (Shipping)",
    "एकूण देय रक्कम (Grand Total)",
    "पेमेंट स्थिती (Payment Status)",
    "UTR / व्यवहार क्रमांक (Transaction ID)",
    "विशेष सूचना (Customer Notes)",
    "ऑर्डर स्थिती (Status)"
  ];

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  
  // Format Header Row
  var headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange.setBackground("#4A0404"); // Royal Maroon
  headerRange.setFontColor("#FFFFFF"); // White text
  headerRange.setFontWeight("bold");
  headerRange.setFontFamily("Inter");
  headerRange.setHorizontalAlignment("center");
  headerRange.setVerticalAlignment("middle");
  sheet.setRowHeight(1, 40);

  // Freeze top row
  sheet.setFrozenRows(1);
  
  // Auto-resize columns
  for (var i = 1; i <= headers.length; i++) {
    sheet.autoResizeColumn(i);
  }
}
