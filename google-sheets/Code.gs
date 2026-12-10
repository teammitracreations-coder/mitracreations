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
var COUPONS_SHEET_NAME = "Coupons";
var DEFAULT_ADMIN_PASSWORD_HASH = "e136f7af8f84a86db66a4f87cc9a436b7a20f1a114115adca55b747d1b693dc2";
var INVOICE_FOLDER_NAME = "Mitra Creations Invoices";
var INVOICE_PDF_COL = 25;
var INVOICE_PDF_HEADER = "इन्व्हॉइस PDF (Invoice PDF)";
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
  var keyId = props.getProperty("RAZORPAY_KEY_ID");
  var keySecret = props.getProperty("RAZORPAY_KEY_SECRET");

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
  var activeCoupons = getActiveCouponsMap_();
  var coupon = couponCode ? activeCoupons[couponCode] : null;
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
    if (data.action === "verify_admin") {
      return jsonResponse({ status: "success", authorized: isAdminPasswordValid_(data.password) });
    }
    if (data.action === "save_coupon") {
      return handleSaveCoupon_(data);
    }
    if (data.action === "delete_coupon") {
      return handleDeleteCoupon_(data);
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAME);

    // If sheet doesn't exist, create it and setup royal headers
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_NAME);
      setupHeaders(sheet);
    } else if (sheet.getLastRow() === 0) {
      setupHeaders(sheet);
    } else {
      ensureInvoiceColumn_(sheet);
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

    // Check if an order with the same Order ID or Razorpay Payment/UTR ID already exists
    var existingRowIndex = findExistingOrderRow_(sheet, orderId, utrNumber);
    if (existingRowIndex !== -1) {
      var existingValues = sheet.getRange(existingRowIndex, 1, 1, INVOICE_PDF_COL).getValues()[0];
      var existingOrderId = String(existingValues[0] || orderId).trim();
      var existingPaymentStatus = String(existingValues[20] || "").trim();
      var existingUtr = String(existingValues[21] || "").trim();
      var pdfCell = sheet.getRange(existingRowIndex, INVOICE_PDF_COL);
      var hasPdfLink = Boolean(pdfCell.getFormula() || pdfCell.getValue());
      var alreadyPaid = isPaidStatus_(existingPaymentStatus) && existingUtr && existingUtr !== "N/A";
      var incomingPaid = isPaidStatus_(paymentStatus);

      if (!alreadyPaid && (incomingPaid || (utrNumber && utrNumber !== "N/A"))) {
        if (subtotal > 0) {
          sheet.getRange(existingRowIndex, 16).setValue(subtotal).setNumberFormat("₹#,##0.00");
        }
        if (appliedCoupon && appliedCoupon !== "None") {
          sheet.getRange(existingRowIndex, 17).setValue(appliedCoupon);
        }
        if (discountAmount >= 0 && subtotal > 0) {
          sheet.getRange(existingRowIndex, 18).setValue(discountAmount).setNumberFormat("₹#,##0.00");
        }
        if (shippingStatus) {
          sheet.getRange(existingRowIndex, 19).setValue(shippingStatus);
        }
        if (totalAmount > 0) {
          sheet.getRange(existingRowIndex, 20).setValue(totalAmount).setNumberFormat("₹#,##0.00");
        }
        sheet.getRange(existingRowIndex, 21).setValue(paymentStatus);
        sheet.getRange(existingRowIndex, 22).setValue(utrNumber);
        if (notes && !String(existingValues[22] || "").trim()) {
          sheet.getRange(existingRowIndex, 23).setValue(notes);
        }
        sheet.getRange(existingRowIndex, 24).setValue(orderStatus);

        var updatedPdfResult = { saved: hasPdfLink };
        var updatedEmailResult = { sentToOwner: false, sentToCustomer: false };
        var refreshedRow = sheet.getRange(existingRowIndex, 1, 1, INVOICE_PDF_COL).getValues()[0];
        var updatedInv = buildInvoiceDataFromRow_(refreshedRow);
        if (updatedInv && (updatedInv.shivsmaranQty + updatedInv.shambhusmaranQty + updatedInv.comboQty > 0)) {
          var updatedArtifact = createInvoicePdfArtifact_(updatedInv);
          updatedPdfResult = saveInvoicePdfToDrive_(updatedInv.orderId, updatedArtifact.pdfBlob);
          if (updatedPdfResult.saved && updatedPdfResult.downloadUrl) {
            setSheetInvoiceHyperlink_(sheet, existingRowIndex, updatedPdfResult.downloadUrl);
          }
          if (incomingPaid) {
            updatedEmailResult = sendInvoiceEmails_(updatedInv, updatedArtifact);
          }
        }

        return jsonResponse({
          status: "success",
          updated: true,
          message: "Existing order payment status updated in Google Sheets!",
          orderId: existingOrderId,
          invoicePdf: updatedPdfResult,
          emailResult: updatedEmailResult
        });
      }

      var existingPdfResult = { saved: hasPdfLink };
      if (!hasPdfLink) {
        existingPdfResult = generateRowInvoicePdf_(sheet, existingRowIndex) || existingPdfResult;
      }
      return jsonResponse({
        status: "success",
        duplicate: true,
        message: "Order payment already recorded in Google Sheets.",
        orderId: existingOrderId,
        invoicePdf: existingPdfResult
      });
    }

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
      orderStatus,
      ""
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

    // Generate PDF once, save downloadable link in Google Sheet + Drive, and email copies
    var emailResult = { sentToOwner: false, sentToCustomer: false };
    var invoicePdfResult = { saved: false, fileId: null, downloadUrl: null, viewUrl: null };
    if (totalItems > 0) {
      var invoiceData = {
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
        notes: stripInternalMetaNotes_(notes)
      };

      var invoiceArtifact = createInvoicePdfArtifact_(invoiceData);
      invoicePdfResult = saveInvoicePdfToDrive_(orderId, invoiceArtifact.pdfBlob);
      if (invoicePdfResult.saved && invoicePdfResult.downloadUrl) {
        setSheetInvoiceHyperlink_(sheet, lastRowIndex, invoicePdfResult.downloadUrl);
      }

      emailResult = sendInvoiceEmails_(invoiceData, invoiceArtifact);
    }

    // Return JSON response to the website
    return ContentService
      .createTextOutput(JSON.stringify({
        status: "success",
        message: "Order placed and recorded successfully in Google Sheets!",
        orderId: orderId,
        timestamp: istTimestamp,
        invoicePdf: invoicePdfResult,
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
  if (e && e.parameter && e.parameter.action === "list_coupons") {
    return jsonResponse({
      status: "success",
      coupons: getActiveCouponsMap_()
    });
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var mailAuthorized = false;
  var mailQuotaRemaining = null;
  var driveAuthorized = false;
  try {
    mailQuotaRemaining = MailApp.getRemainingDailyQuota();
    mailAuthorized = true;
  } catch (err) {
    mailAuthorized = false;
  }
  try {
    DriveApp.getRootFolder().getName();
    driveAuthorized = true;
  } catch (driveErr) {
    driveAuthorized = false;
  }

  return ContentService
    .createTextOutput(JSON.stringify({
      status: "connected",
      version: "2026-12-06-drive-invoice-pdf",
      message: "Mitra Creations Google Sheets Order Webhook is LIVE and ready!",
      spreadsheetName: ss.getName(),
      sheetName: SHEET_NAME,
      mailAuthorized: mailAuthorized,
      mailQuotaRemaining: mailQuotaRemaining,
      driveAuthorized: driveAuthorized,
      invoiceFolder: INVOICE_FOLDER_NAME,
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
    "ऑर्डर स्थिती (Status)",
    INVOICE_PDF_HEADER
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

        (inv.notes
          ? "<div style='font-size:11px; color:#555; background:#fcf9f2; border-left:3px solid #c59b27; padding:10px 12px;'>" +
              "<strong>Customer Note:</strong> " + esc(inv.notes) +
            "</div>"
          : "") +

        "<div style='margin-top:18px; text-align:center; font-size:11px; color:#777; border-top:1px dashed #ccc; padding-top:10px;'>" +
          "Thank you for ordering from Mitra Creations! Contact: " + esc(BRAND_PHONE) + " | " + esc(OWNER_EMAIL) +
        "</div>" +
      "</div>" +
    "</body></html>";
}

function authorizeEmail() {
  Logger.log("Remaining email quota: " + MailApp.getRemainingDailyQuota());
  Logger.log("Invoice folder ready: " + getOrCreateInvoiceFolder_().getName());
}

function isPaidStatus_(status) {
  var normalized = String(status || "").trim().toLowerCase();
  return normalized.indexOf("paid") !== -1 || normalized.indexOf("verified") !== -1;
}

function findExistingOrderRow_(sheet, orderId, utrNumber) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;

  var cleanOrderId = String(orderId || "").trim();
  var cleanUtr = String(utrNumber || "").trim();
  var hasValidUtr = Boolean(cleanUtr && cleanUtr !== "N/A");

  var orderIds = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  var utrs = hasValidUtr ? sheet.getRange(2, 22, lastRow - 1, 1).getValues() : null;

  for (var i = orderIds.length - 1; i >= 0; i--) {
    var rowOrderId = String(orderIds[i][0] || "").trim();
    if (cleanOrderId && rowOrderId === cleanOrderId) {
      return i + 2;
    }
    if (utrs) {
      var rowUtr = String(utrs[i][0] || "").trim();
      if (rowUtr && rowUtr === cleanUtr) {
        return i + 2;
      }
    }
  }
  return -1;
}

function stripInternalMetaNotes_(notes) {
  return String(notes || "")
    .replace(/\s*\[(?:Combo x\d+|District:|Delivery:)[^\]]*\]\s*$/i, "")
    .trim();
}

function ensureInvoiceColumn_(sheet) {
  var headerCell = sheet.getRange(1, INVOICE_PDF_COL);
  if (String(headerCell.getValue() || "").trim() !== INVOICE_PDF_HEADER) {
    headerCell.setValue(INVOICE_PDF_HEADER);
    headerCell.setBackground("#4A0404");
    headerCell.setFontColor("#FFFFFF");
    headerCell.setFontWeight("bold");
    headerCell.setFontFamily("Inter");
    headerCell.setHorizontalAlignment("center");
    headerCell.setVerticalAlignment("middle");
  }
}

function getOrCreateInvoiceFolder_() {
  var folders = DriveApp.getFoldersByName(INVOICE_FOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(INVOICE_FOLDER_NAME);
}

function createInvoicePdfArtifact_(inv) {
  var invoiceHtml = buildInvoiceHtml_(inv);
  var fileName = "Mitra-Creations-Invoice-" + inv.orderId + ".pdf";
  var pdfBlob = Utilities.newBlob(invoiceHtml, "text/html", "Invoice-" + inv.orderId + ".html")
    .getAs("application/pdf")
    .setName(fileName);
  return {
    html: invoiceHtml,
    pdfBlob: pdfBlob,
    fileName: fileName
  };
}

function saveInvoicePdfToDrive_(orderId, pdfBlob) {
  var out = { saved: false, fileId: null, downloadUrl: null, viewUrl: null };
  try {
    var folder = getOrCreateInvoiceFolder_();
    var fileName = "Mitra-Creations-Invoice-" + orderId + ".pdf";
    var existing = folder.getFilesByName(fileName);
    while (existing.hasNext()) {
      existing.next().setTrashed(true);
    }

    var file = folder.createFile(pdfBlob);
    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (shareErr) {
      Logger.log("Invoice Drive sharing note: " + shareErr.toString());
    }
    var fileId = file.getId();
    out.saved = true;
    out.fileId = fileId;
    out.downloadUrl = "https://drive.google.com/uc?export=download&id=" + fileId;
    out.viewUrl = file.getUrl();
  } catch (driveErr) {
    Logger.log("Invoice Drive save error: " + driveErr.toString());
    out.error = driveErr.toString();
  }
  return out;
}

function setSheetInvoiceHyperlink_(sheet, rowIndex, downloadUrl) {
  var cell = sheet.getRange(rowIndex, INVOICE_PDF_COL);
  cell.setFormula('=HYPERLINK("' + downloadUrl + '", "📥 Download PDF")');
  cell.setHorizontalAlignment("center");
  cell.setVerticalAlignment("middle");
}

function buildInvoiceDataFromRow_(row) {
  var orderId = String(row[0] || "").trim();
  if (!orderId) return null;

  var rawPhone = String(row[3] || "").replace(/^'/, "").trim();
  var rawPin = String(row[10] || "").replace(/^'/, "").trim();
  var state = String(row[9] || "Maharashtra").trim() || "Maharashtra";
  var effectiveShiv = Math.max(0, Number(row[12]) || 0);
  var effectiveShambhu = Math.max(0, Number(row[13]) || 0);
  var rawNotes = String(row[22] || "");

  var comboMatch = rawNotes.match(/Combo\s*x(\d+)/i);
  var comboQty = comboMatch ? Math.max(0, parseInt(comboMatch[1], 10) || 0) : 0;
  var shivQty = Math.max(0, effectiveShiv - comboQty);
  var shambhuQty = Math.max(0, effectiveShambhu - comboQty);

  var shippingStatus = String(row[18] || "").trim();
  var feeMatch = shippingStatus.match(/(\d+)/);
  var shippingFee = feeMatch
    ? Number(feeMatch[1])
    : (state.toLowerCase() === "maharashtra" ? 30 : 50);

  return {
    orderId: orderId,
    istTimestamp: String(row[1] || "").trim(),
    name: String(row[2] || "").trim(),
    phone: rawPhone,
    email: String(row[6] || "").trim(),
    address: String(row[7] || "").trim(),
    city: String(row[8] || "").trim(),
    state: state,
    pincode: rawPin,
    deliveryPreference: String(row[11] || "Courier").trim() || "Courier",
    shivsmaranQty: shivQty,
    shambhusmaranQty: shambhuQty,
    comboQty: comboQty,
    subtotal: Number(row[15]) || 0,
    appliedCoupon: String(row[16] || "None").trim() || "None",
    discountAmount: Number(row[17]) || 0,
    shippingFee: shippingFee,
    shippingStatus: shippingStatus || ("₹" + shippingFee),
    totalAmount: Number(row[19]) || 0,
    paymentStatus: String(row[20] || "Paid — Razorpay Verified").trim(),
    utrNumber: String(row[21] || "N/A").trim(),
    notes: stripInternalMetaNotes_(rawNotes)
  };
}

function generateRowInvoicePdf_(sheet, rowIndex) {
  var rowValues = sheet.getRange(rowIndex, 1, 1, INVOICE_PDF_COL).getValues()[0];
  var inv = buildInvoiceDataFromRow_(rowValues);
  if (!inv) return null;
  if (inv.shivsmaranQty + inv.shambhusmaranQty + inv.comboQty <= 0) return null;

  var artifact = createInvoicePdfArtifact_(inv);
  var saved = saveInvoicePdfToDrive_(inv.orderId, artifact.pdfBlob);
  if (saved.saved && saved.downloadUrl) {
    setSheetInvoiceHyperlink_(sheet, rowIndex, saved.downloadUrl);
  }
  return saved;
}

/**
 * Adds a custom "Mitra Creations" menu inside Google Sheets to generate/refresh PDF links.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Mitra Creations")
    .addItem("Generate Invoice PDF (Selected Row)", "generateSelectedRowInvoicePdf")
    .addItem("Generate Missing Invoice PDFs (All Rows)", "generateMissingInvoicePdfs")
    .addToUi();
}

function generateSelectedRowInvoicePdf() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.getActiveSheet();
  ensureInvoiceColumn_(sheet);
  var rowIndex = sheet.getActiveRange().getRow();
  if (rowIndex <= 1) {
    SpreadsheetApp.getUi().alert("Please select an order row (row 2 or below).");
    return;
  }
  var res = generateRowInvoicePdf_(sheet, rowIndex);
  if (res && res.saved) {
    SpreadsheetApp.getUi().alert("Invoice PDF generated and linked in column Y!");
  } else {
    SpreadsheetApp.getUi().alert("Could not generate invoice PDF for row " + rowIndex + ".");
  }
}

function generateMissingInvoicePdfs() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return 0;

  ensureInvoiceColumn_(sheet);
  var lastRow = sheet.getLastRow();
  var pdfCells = sheet.getRange(2, INVOICE_PDF_COL, lastRow - 1, 1);
  var formulas = pdfCells.getFormulas();
  var values = pdfCells.getValues();
  var generated = 0;

  for (var i = 0; i < lastRow - 1; i++) {
    var hasLink = Boolean(formulas[i][0] || values[i][0]);
    if (!hasLink) {
      var res = generateRowInvoicePdf_(sheet, i + 2);
      if (res && res.saved) {
        generated += 1;
      }
    }
  }
  return generated;
}

function sendInvoiceEmails_(inv, existingArtifact) {
  var result = { sentToOwner: false, sentToCustomer: false };

  try {
    if (MailApp.getRemainingDailyQuota() <= 0) {
      Logger.log("MailApp daily quota exhausted.");
      result.reason = "QUOTA_EXCEEDED";
      return result;
    }

    var artifact = existingArtifact || createInvoicePdfArtifact_(inv);
    var invoiceHtml = artifact.html;
    var pdfBlob = artifact.pdfBlob;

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

function sha256Hex_(input) {
  var rawBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input || ""), Utilities.Charset.UTF_8);
  return rawBytes.map(function(b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? "0" + v : v;
  }).join("");
}

function isAdminPasswordValid_(password) {
  var provided = String(password || "");
  if (!provided) return false;
  var configured = PropertiesService.getScriptProperties().getProperty("ADMIN_PASSWORD");
  if (configured) {
    return provided === configured;
  }
  return sha256Hex_(provided) === DEFAULT_ADMIN_PASSWORD_HASH;
}

function getOrSeedCouponsSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(COUPONS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(COUPONS_SHEET_NAME);
    sheet.getRange(1, 1, 1, 5).setValues([["Code", "Type", "Value", "MinSubtotal", "Description"]]);
    sheet.setFrozenRows(1);
    var seedRows = [
      ["SWARAJYA10", "percentage", 10, 0, "१०% विशेष सवलत (10% Off)"],
      ["MITRA50", "flat", 50, 249, "₹50 Flat Off"],
      ["SHAMBHU15", "percentage", 15, 0, "१५% विशेष सवलत (15% Off)"]
    ];
    sheet.getRange(2, 1, seedRows.length, 5).setValues(seedRows);
  }
  return sheet;
}

function getActiveCouponsMap_() {
  var map = {};
  try {
    var sheet = getOrSeedCouponsSheet_();
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return map;
    var values = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
    for (var i = 0; i < values.length; i++) {
      var code = String(values[i][0] || "").trim().toUpperCase();
      if (!code) continue;
      var type = String(values[i][1] || "percentage").trim().toLowerCase() === "flat" ? "flat" : "percentage";
      var value = Number(values[i][2]) || 0;
      var minSubtotal = Math.max(0, Number(values[i][3]) || 0);
      var description = String(values[i][4] || "").trim();
      if (value > 0) {
        map[code] = {
          code: code,
          type: type,
          value: value,
          description: description || (type === "percentage" ? (value + "% Off") : ("₹" + value + " Flat Off"))
        };
        if (minSubtotal > 0) map[code].minSubtotal = minSubtotal;
      }
    }
  } catch (err) {
    return RZP_COUPONS;
  }
  return map;
}

function handleSaveCoupon_(data) {
  if (!isAdminPasswordValid_(data.password)) {
    return jsonResponse({ status: "error", code: "UNAUTHORIZED", error: "Invalid admin password" });
  }
  var coupon = data.coupon || {};
  var code = String(coupon.code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  var type = coupon.type === "flat" ? "flat" : "percentage";
  var value = Math.round(Number(coupon.value) || 0);
  var minSubtotal = Math.max(0, Math.round(Number(coupon.minSubtotal) || 0));
  var description = String(coupon.description || "").trim();
  if (!code || code.length < 3 || value <= 0 || (type === "percentage" && value > 90)) {
    return jsonResponse({ status: "error", error: "Invalid coupon fields" });
  }

  var sheet = getOrSeedCouponsSheet_();
  var lastRow = sheet.getLastRow();
  var rowIndex = -1;
  if (lastRow >= 2) {
    var codes = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < codes.length; i++) {
      if (String(codes[i][0] || "").trim().toUpperCase() === code) {
        rowIndex = i + 2;
        break;
      }
    }
  }
  var rowData = [[code, type, value, minSubtotal, description]];
  if (rowIndex !== -1) {
    sheet.getRange(rowIndex, 1, 1, 5).setValues(rowData);
  } else {
    sheet.appendRow(rowData[0]);
  }
  return jsonResponse({ status: "success", coupons: getActiveCouponsMap_() });
}

function handleDeleteCoupon_(data) {
  if (!isAdminPasswordValid_(data.password)) {
    return jsonResponse({ status: "error", code: "UNAUTHORIZED", error: "Invalid admin password" });
  }
  var code = String(data.code || "").trim().toUpperCase();
  if (!code) {
    return jsonResponse({ status: "error", error: "Missing coupon code" });
  }
  var sheet = getOrSeedCouponsSheet_();
  var lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    var codes = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = codes.length - 1; i >= 0; i--) {
      if (String(codes[i][0] || "").trim().toUpperCase() === code) {
        sheet.deleteRow(i + 2);
      }
    }
  }
  return jsonResponse({ status: "success", coupons: getActiveCouponsMap_() });
}
