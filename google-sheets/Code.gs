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
var OWNER_EMAIL = "team.mitra.creations@gmail.com";
var BRAND_NAME = "Mitra Creations";
var BRAND_PHONE = "+91 78230 88724";
var BRAND_WEBSITE = "https://www.mitracreations.com";

var RZP_PRODUCTS = {
  shivsmaran: { price: 249 },
  shambhusmaran: { price: 249 },
  combo: { price: 479 }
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
  var comboQty = Math.max(0, parseInt(data.comboQty, 10) || 0);
  if (shivQty + shambhuQty + comboQty <= 0) {
    return jsonResponse({ status: "error", error: "At least 1 item is required." });
  }

  var subtotal = (shivQty * RZP_PRODUCTS.shivsmaran.price) + (shambhuQty * RZP_PRODUCTS.shambhusmaran.price) + (comboQty * RZP_PRODUCTS.combo.price);
  var couponCode = String(data.couponCode || "").trim().toUpperCase();
  var discount = 0;
  var coupon = couponCode ? RZP_COUPONS[couponCode] : null;
  if (coupon && (!coupon.minSubtotal || subtotal >= coupon.minSubtotal)) {
    discount = coupon.type === "percentage"
      ? Math.round((subtotal * coupon.value) / 100)
      : Math.min(subtotal, coupon.value);
  }

  var state = String(data.state || "Maharashtra").trim().toLowerCase();
  var shippingFee = state === "maharashtra" ? 30 : 50;
  var totalAmountInr = Math.max(1, subtotal - discount + shippingFee);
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
        comboQty: String(comboQty),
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
    var district = data.district || "";
    var city = data.rawCity || data.city || "";
    if (!data.rawCity && district && city.indexOf(district) === -1) {
      city = city ? (city + ", " + district) : district;
    }
    var state = data.state || "Maharashtra";
    var pincode = data.pincode ? ("'" + data.pincode) : "";
    var deliveryPreference = data.deliveryPreference || "Courier";
    
    // Product quantities
    var comboQty = Number(data.comboQty) || 0;
    var shivsmaranQty = data.rawShivsmaranQty !== undefined
      ? (Number(data.rawShivsmaranQty) || 0)
      : (data.includesComboInItemQty ? Math.max(0, (Number(data.shivsmaranQty) || 0) - comboQty) : (Number(data.shivsmaranQty) || 0));
    var shambhusmaranQty = data.rawShambhusmaranQty !== undefined
      ? (Number(data.rawShambhusmaranQty) || 0)
      : (data.includesComboInItemQty ? Math.max(0, (Number(data.shambhusmaranQty) || 0) - comboQty) : (Number(data.shambhusmaranQty) || 0));
    var totalItems = Number(data.totalItems) || (shivsmaranQty + shambhusmaranQty + (comboQty * 2));
    var effectiveShivQty = shivsmaranQty + comboQty;
    var effectiveShambhuQty = shambhusmaranQty + comboQty;
    
    // Financials & Discounts
    var subtotal = Number(data.subtotal) || 0;
    var appliedCoupon = data.appliedCoupon || "None";
    var discountAmount = Number(data.discountAmount) || 0;
    var shippingFee = (data.shippingFee !== undefined && data.shippingFee !== null && data.shippingFee !== "")
      ? Number(data.shippingFee)
      : (String(state).trim().toLowerCase() === "maharashtra" ? 30 : 50);
    var shippingStatus = data.shippingStatus || ("₹" + shippingFee);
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
      effectiveShivQty,
      effectiveShambhuQty,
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

    // Send PDF Invoice emails to owner and customer (non-blocking)
    var emailResult = { sentToOwner: false, sentToCustomer: false };
    if (totalItems > 0) {
      emailResult = sendInvoiceEmails_({
        orderId: orderId,
        istTimestamp: istTimestamp,
        name: customerName,
        phone: String(data.phone || ""),
        email: String(email || "").trim(),
        address: flatStreet,
        city: district && city.indexOf(district) === -1 ? (city + ", " + district) : city,
        state: state,
        pincode: String(data.pincode || ""),
        deliveryPreference: deliveryPreference,
        shivsmaranQty: shivsmaranQty,
        shambhusmaranQty: shambhusmaranQty,
        comboQty: comboQty,
        subtotal: subtotal,
        appliedCoupon: appliedCoupon,
        discountAmount: discountAmount,
        shippingFee: shippingFee,
        shippingStatus: shippingStatus,
        totalAmount: totalAmount,
        paymentStatus: paymentStatus,
        utrNumber: utrNumber,
        notes: notes
      });
    }

    // Return JSON response to the website
    return ContentService
      .createTextOutput(JSON.stringify({
        status: "success",
        message: "Order placed and recorded successfully in Google Sheets!",
        orderId: orderId,
        timestamp: istTimestamp,
        emailResult: emailResult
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
  var mailAuthorized = false;
  var mailQuotaRemaining = null;
  try {
    mailQuotaRemaining = MailApp.getRemainingDailyQuota();
    mailAuthorized = true;
  } catch (err) {
    mailAuthorized = false;
  }

  return ContentService
    .createTextOutput(JSON.stringify({
      status: "connected",
      version: "2026-12-04-pdf-email",
      message: "Mitra Creations Google Sheets Order Webhook is LIVE and ready!",
      spreadsheetName: ss.getName(),
      sheetName: SHEET_NAME,
      mailAuthorized: mailAuthorized,
      mailQuotaRemaining: mailQuotaRemaining,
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

function escapeInvoiceHtml_(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildInvoiceHtml_(inv) {
  var esc = escapeInvoiceHtml_;
  var rowsHtml = "";

  if (inv.shivsmaranQty > 0) {
    var shivTotal = inv.shivsmaranQty * RZP_PRODUCTS.shivsmaran.price;
    rowsHtml +=
      "<tr>" +
        "<td style='padding:10px 12px; border-bottom:1px solid #eee;'>Shivsmaran (2027-2028)</td>" +
        "<td style='padding:10px 12px; border-bottom:1px solid #eee; text-align:center;'>" + inv.shivsmaranQty + "</td>" +
        "<td style='padding:10px 12px; border-bottom:1px solid #eee; text-align:right;'>Rs. " + RZP_PRODUCTS.shivsmaran.price + "</td>" +
        "<td style='padding:10px 12px; border-bottom:1px solid #eee; text-align:right; font-weight:bold;'>Rs. " + shivTotal + "</td>" +
      "</tr>";
  }

  if (inv.shambhusmaranQty > 0) {
    var shambhuTotal = inv.shambhusmaranQty * RZP_PRODUCTS.shambhusmaran.price;
    rowsHtml +=
      "<tr>" +
        "<td style='padding:10px 12px; border-bottom:1px solid #eee;'>Shambhusmaran (2027-2028)</td>" +
        "<td style='padding:10px 12px; border-bottom:1px solid #eee; text-align:center;'>" + inv.shambhusmaranQty + "</td>" +
        "<td style='padding:10px 12px; border-bottom:1px solid #eee; text-align:right;'>Rs. " + RZP_PRODUCTS.shambhusmaran.price + "</td>" +
        "<td style='padding:10px 12px; border-bottom:1px solid #eee; text-align:right; font-weight:bold;'>Rs. " + shambhuTotal + "</td>" +
      "</tr>";
  }

  if (inv.comboQty > 0) {
    var comboTotal = inv.comboQty * RZP_PRODUCTS.combo.price;
    rowsHtml +=
      "<tr>" +
        "<td style='padding:10px 12px; border-bottom:1px solid #eee;'>Shivsmaran + Shambhusmaran Combo (2027-2028)</td>" +
        "<td style='padding:10px 12px; border-bottom:1px solid #eee; text-align:center;'>" + inv.comboQty + "</td>" +
        "<td style='padding:10px 12px; border-bottom:1px solid #eee; text-align:right;'>Rs. " + RZP_PRODUCTS.combo.price + "</td>" +
        "<td style='padding:10px 12px; border-bottom:1px solid #eee; text-align:right; font-weight:bold;'>Rs. " + comboTotal + "</td>" +
      "</tr>";
  }

  var discountRowHtml = "";
  if (inv.discountAmount > 0) {
    discountRowHtml =
      "<tr>" +
        "<td colspan='3' style='padding:9px 12px; text-align:right; color:#15803d; border-bottom:1px solid #eee;'>Coupon Discount (" + esc(inv.appliedCoupon) + ")</td>" +
        "<td style='padding:9px 12px; text-align:right; color:#15803d; border-bottom:1px solid #eee;'>- Rs. " + inv.discountAmount + "</td>" +
      "</tr>";
  }

  return "<!DOCTYPE html>" +
    "<html><head><meta charset='UTF-8'></head>" +
    "<body style='font-family:Arial, Helvetica, sans-serif; color:#2b1b17; margin:0; padding:24px;'>" +
      "<div style='border:2px solid #c59b27; border-radius:8px; padding:24px;'>" +
        "<table style='width:100%; border-collapse:collapse; border-bottom:2px solid #580808; margin-bottom:18px;'>" +
          "<tr>" +
            "<td style='padding-bottom:14px; vertical-align:top;'>" +
              "<div style='font-size:22px; font-weight:bold; color:#580808;'>" + esc(BRAND_NAME) + "</div>" +
              "<div style='font-size:12px; color:#555; margin-top:4px;'>" + esc(BRAND_PHONE) + " | " + esc(OWNER_EMAIL) + "</div>" +
              "<div style='font-size:12px; color:#555;'>" + esc(BRAND_WEBSITE) + "</div>" +
            "</td>" +
            "<td style='padding-bottom:14px; text-align:right; vertical-align:top;'>" +
              "<div style='font-size:18px; font-weight:bold; color:#580808;'>ORDER INVOICE</div>" +
              "<div style='font-size:12px; margin-top:4px;'><strong>Invoice No:</strong> " + esc(inv.orderId) + "</div>" +
              "<div style='font-size:12px;'><strong>Date:</strong> " + esc(inv.istTimestamp) + " IST</div>" +
            "</td>" +
          "</tr>" +
        "</table>" +

        "<table style='width:100%; border-collapse:collapse; margin-bottom:18px;'>" +
          "<tr>" +
            "<td style='width:50%; padding:12px; background:#fcf9f2; border:1px solid #eadcc2; vertical-align:top; font-size:12px; line-height:1.5;'>" +
              "<div style='font-weight:bold; color:#8b5e18; text-transform:uppercase; margin-bottom:6px;'>Customer &amp; Shipping</div>" +
              "<div><strong>" + esc(inv.name) + "</strong></div>" +
              "<div>Mobile / WhatsApp: +91 " + esc(inv.phone) + "</div>" +
              (inv.email ? "<div>Email: " + esc(inv.email) + "</div>" : "") +
              "<div>" + esc(inv.address) + "</div>" +
              "<div>" + esc(inv.city) + ", " + esc(inv.state) + " - " + esc(inv.pincode) + "</div>" +
            "</td>" +
            "<td style='width:50%; padding:12px; background:#fcf9f2; border:1px solid #eadcc2; vertical-align:top; font-size:12px; line-height:1.5;'>" +
              "<div style='font-weight:bold; color:#8b5e18; text-transform:uppercase; margin-bottom:6px;'>Payment Details</div>" +
              "<div><strong>Status:</strong> " + esc(inv.paymentStatus) + "</div>" +
              (inv.utrNumber && inv.utrNumber !== "N/A" ? "<div><strong>Transaction / Ref ID:</strong> " + esc(inv.utrNumber) + "</div>" : "") +
              "<div><strong>Delivery Method:</strong> " + esc(inv.deliveryPreference || "Courier") + "</div>" +
              "<div><strong>Courier Fee:</strong> Rs. " + esc(inv.shippingFee != null ? inv.shippingFee : String(inv.shippingStatus || "").replace(/[^0-9.]/g, "")) + "</div>" +
            "</td>" +
          "</tr>" +
        "</table>" +

        "<table style='width:100%; border-collapse:collapse; font-size:13px; margin-bottom:16px;'>" +
          "<thead>" +
            "<tr style='background:#580808; color:#ffffff;'>" +
              "<th style='padding:10px 12px; text-align:left;'>Item Description</th>" +
              "<th style='padding:10px 12px; text-align:center;'>Qty</th>" +
              "<th style='padding:10px 12px; text-align:right;'>Price</th>" +
              "<th style='padding:10px 12px; text-align:right;'>Amount</th>" +
            "</tr>" +
          "</thead>" +
          "<tbody>" +
            rowsHtml +
            "<tr>" +
              "<td colspan='3' style='padding:9px 12px; text-align:right; border-bottom:1px solid #eee;'>Subtotal</td>" +
              "<td style='padding:9px 12px; text-align:right; border-bottom:1px solid #eee;'>Rs. " + inv.subtotal + "</td>" +
            "</tr>" +
            discountRowHtml +
            "<tr>" +
              "<td colspan='3' style='padding:9px 12px; text-align:right; border-bottom:1px solid #eee;'>Courier Fee</td>" +
              "<td style='padding:9px 12px; text-align:right; border-bottom:1px solid #eee;'>Rs. " + esc(inv.shippingFee != null ? inv.shippingFee : String(inv.shippingStatus || "").replace(/[^0-9.]/g, "")) + "</td>" +
            "</tr>" +
            "<tr style='background:#fcf9f2;'>" +
              "<td colspan='3' style='padding:11px 12px; text-align:right; font-weight:bold; font-size:15px; color:#580808; border-top:2px solid #580808;'>Total Paid</td>" +
              "<td style='padding:11px 12px; text-align:right; font-weight:bold; font-size:15px; color:#580808; border-top:2px solid #580808;'>Rs. " + inv.totalAmount + "</td>" +
            "</tr>" +
          "</tbody>" +
        "</table>" +

        "<div style='font-size:11px; color:#555; background:#fcf9f2; border-left:3px solid #c59b27; padding:10px 12px;'>" +
          "<strong>Shipping Note:</strong> Delivery is Rs. 30 within Maharashtra and Rs. 50 for all other Indian states and Union Territories." +
          (inv.notes ? "<br><br><strong>Customer Note:</strong> " + esc(inv.notes) : "") +
        "</div>" +

        "<div style='margin-top:18px; text-align:center; font-size:11px; color:#777; border-top:1px dashed #ccc; padding-top:10px;'>" +
          "Thank you for ordering from Mitra Creations! Contact: " + esc(BRAND_PHONE) + " | " + esc(OWNER_EMAIL) +
        "</div>" +
      "</div>" +
    "</body></html>";
}

function authorizeEmail() {
  Logger.log("Remaining email quota: " + MailApp.getRemainingDailyQuota());
}

function sendInvoiceEmails_(inv) {
  var result = { sentToOwner: false, sentToCustomer: false };

  try {
    if (MailApp.getRemainingDailyQuota() <= 0) {
      Logger.log("MailApp daily quota exhausted.");
      result.reason = "QUOTA_EXCEEDED";
      return result;
    }

    var invoiceHtml = buildInvoiceHtml_(inv);
    var pdfBlob = Utilities.newBlob(invoiceHtml, "text/html", "Invoice-" + inv.orderId + ".html")
      .getAs("application/pdf")
      .setName("Mitra-Creations-Invoice-" + inv.orderId + ".pdf");

    var plainSummary =
      "Mitra Creations — Order Invoice (" + inv.orderId + ")\n" +
      "Customer: " + inv.name + "\n" +
      "Mobile / WhatsApp: +91 " + inv.phone + "\n" +
      "Total Paid (including courier fee): Rs. " + inv.totalAmount + "\n" +
      "Payment Status: " + inv.paymentStatus + "\n" +
      (inv.utrNumber && inv.utrNumber !== "N/A" ? "Transaction / Ref ID: " + inv.utrNumber + "\n" : "") +
      "Delivery Address: " + inv.address + ", " + inv.city + ", " + inv.state + " - " + inv.pincode + "\n\n" +
      "Please find the PDF invoice attached.";

    // 1. Send copy to Mitra Creations owner email
    MailApp.sendEmail({
      to: OWNER_EMAIL,
      subject: "New Order Invoice " + inv.orderId + " — " + inv.name + " (Rs. " + inv.totalAmount + ")",
      body: plainSummary,
      htmlBody: invoiceHtml,
      attachments: [pdfBlob],
      name: "Mitra Creations Orders"
    });
    result.sentToOwner = true;

    // 2. Send copy to customer email if valid and different from owner
    var isValidCustomerEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inv.email);
    if (isValidCustomerEmail) {
      if (inv.email.toLowerCase() === OWNER_EMAIL.toLowerCase()) {
        result.sentToCustomer = true;
      } else if (MailApp.getRemainingDailyQuota() > 0) {
        MailApp.sendEmail({
          to: inv.email,
          replyTo: OWNER_EMAIL,
          subject: "Your Mitra Creations Order Invoice — " + inv.orderId,
          body:
            "Namaskar " + inv.name + ",\n\n" +
            "Thank you for ordering from Mitra Creations!\n" +
            "Your order (" + inv.orderId + ") has been recorded. Please find your PDF invoice attached.\n\n" +
            plainSummary,
          htmlBody: invoiceHtml,
          attachments: [pdfBlob],
          name: "Mitra Creations"
        });
        result.sentToCustomer = true;
      }
    }
  } catch (mailErr) {
    Logger.log("Invoice email error: " + mailErr.toString());
    result.error = mailErr.toString();
  }

  return result;
}
