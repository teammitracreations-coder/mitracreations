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

/**
 * Handle incoming POST requests from the website order form
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  // Wait up to 30 seconds for concurrent orders
  lock.tryLock(30000);

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAME);

    // If sheet doesn't exist, create it and setup royal headers
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_NAME);
      setupHeaders(sheet);
    } else if (sheet.getLastRow() === 0) {
      setupHeaders(sheet);
    }

    // Parse the incoming order data
    var rawData = e.postData.contents;
    var data = {};
    try {
      data = JSON.parse(rawData);
    } catch (parseErr) {
      // In case data arrived as URL-encoded parameters
      data = e.parameter;
    }

    // Format Indian Standard Time (IST)
    var now = new Date();
    var istTimestamp = Utilities.formatDate(now, "Asia/Kolkata", "dd-MMM-yyyy hh:mm:ss a");

    // Extract Order details
    var orderId = data.orderId || ("MC-" + Utilities.formatDate(now, "Asia/Kolkata", "yyMMdd") + "-" + Math.floor(1000 + Math.random() * 9000));
    var customerName = data.name || "";
    var phone = data.phone ? ("'" + data.phone) : ""; // Lead with apostrophe to preserve leading zeros in Excel/Sheets
    var email = data.email || "";
    var flatStreet = data.address || "";
    var landmark = data.landmark || "";
    var city = data.city || "";
    var district = data.district || "";
    var state = data.state || "Maharashtra";
    var pincode = data.pincode ? ("'" + data.pincode) : "";
    
    // Product quantities
    var shivsmaranQty = Number(data.shivsmaranQty) || 0;
    var shambhusmaranQty = Number(data.shambhusmaranQty) || 0;
    var comboQty = Number(data.comboQty) || 0;
    var totalItems = (shivsmaranQty + shambhusmaranQty + (comboQty * 2));
    
    // Financials
    var totalAmount = Number(data.totalAmount) || 0;
    var paymentMethod = data.paymentMethod || "UPI";
    var utrNumber = data.utrNumber || data.transactionId || "N/A";
    var notes = data.notes || "";
    var orderStatus = data.status || "नवीन ऑर्डर (New)";

    // Append the row
    var newRow = [
      orderId,
      istTimestamp,
      customerName,
      phone,
      email,
      flatStreet,
      landmark,
      city,
      district,
      state,
      pincode,
      shivsmaranQty,
      shambhusmaranQty,
      comboQty,
      totalItems,
      totalAmount,
      paymentMethod,
      utrNumber,
      notes,
      orderStatus
    ];

    sheet.appendRow(newRow);

    // Style the new row slightly for readability
    var lastRowIndex = sheet.getLastRow();
    var rowRange = sheet.getRange(lastRowIndex, 1, 1, newRow.length);
    rowRange.setVerticalAlignment("middle");
    
    // Format currency column (Total Amount)
    sheet.getRange(lastRowIndex, 16).setNumberFormat("₹#,##0.00");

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
    "मोबाईल / व्हॉट्सअ‍ॅप (Phone)",
    "ईमेल (Email)",
    "पत्ता (Delivery Address)",
    "लँडमार्क (Landmark)",
    "गाव / शहर (City)",
    "जिल्हा (District)",
    "राज्य (State)",
    "पिनकोड (Pincode)",
    "शिवस्मरण नग (Shivsmaran Qty)",
    "शंभूस्मरण नग (Shambhusmaran Qty)",
    "कॉम्बो संच नग (Combo Qty)",
    "एकूण दिनदर्शिका (Total Items)",
    "एकूण रक्कम (Total Amount)",
    "पेमेंट प्रकार (Payment Method)",
    "UTR / व्यवहार क्रमांक (Transaction ID)",
    "टीप / संदेश (Customer Notes)",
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
