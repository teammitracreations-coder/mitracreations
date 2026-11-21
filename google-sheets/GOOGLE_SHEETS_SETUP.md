# Mitra Creations - Google Sheets Master Workbook Setup Guide
(गुगल शीट्स मास्टर वर्कबुक जोडणी मार्गदर्शक)

This guide shows you how to connect your Mitra Creations website directly to your existing Google Sheet in less than 3 minutes. Once connected, **every customer order will automatically land as a new row in your spreadsheet** with zero manual typing required!

---

## ⚡ 3-Minute Quick Setup

### Step 1: Open Your Existing Google Sheet
1. Open Google Sheets ([sheets.google.com](https://sheets.google.com)).
2. Open your existing business master workbook (or create a new sheet named **"Mitra Creations Master Orders"**).

### Step 2: Open Apps Script
1. In the top menu bar of your Google Sheet, click **Extensions** (विस्तार) ➔ **Apps Script**.
2. A new code editor tab will open.
3. Select and delete any code currently inside the editor (like `function myFunction() { ... }`).

### Step 3: Copy & Paste the Script
1. Open the file [`google-sheets/Code.gs`](file:///Users/shinchan/Desktop/mitracreations/google-sheets/Code.gs) from this folder.
2. Copy all the contents and paste them into the Google Apps Script editor.
3. Click the **Save** icon (💾 floppy disk) or press `Ctrl + S` / `Cmd + S`.

### Step 4: Deploy as a Web App (Very Important!)
1. In the top right corner of Apps Script, click the blue **Deploy** (तैनात करा) button ➔ choose **New deployment**.
2. Next to "Select type", click the **Gear icon (⚙️)** and choose **Web app**.
3. Fill in the fields:
   - **Description:** `Mitra Creations Order Webhook`
   - **Execute as:** `Me (your-email@gmail.com)`
   - **Who has access:** **Anyone** (कोणीही)  
     *(⚠️ IMPORTANT: This must be set to "Anyone" so customers on the website can submit orders without needing a Google login).*
4. Click **Deploy**.
5. Google will ask for permission on your first setup:
   - Click **Authorize access**.
   - Choose your Google account.
   - Click **Advanced** (प्रगत) ➔ click **Go to Untitled project (unsafe)**.
   - Click **Allow**.

### Step 5: Copy the Web App URL & Add to Website
1. You will see a box titled **"Web app"** with a URL that looks like:  
   `https://script.google.com/macros/s/AKfycb.../exec`
2. Click **Copy**.
3. Open `js/config.js` in your website folder.
4. Replace `'PASTE_YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE'` with your copied URL:
   ```javascript
   GOOGLE_SHEET_WEBHOOK_URL: 'https://script.google.com/macros/s/AKfycb.../exec',
   ```
5. Save `js/config.js`. **Done! 🎉**

---

## 📊 What Your Google Sheet Will Look Like Automatically

The script automatically generates a dedicated **"Orders"** sheet with formatted royal headers:

| Order ID | Timestamp (IST) | Customer Name | Mobile / WhatsApp | Email | Delivery Address | Landmark | City | District | State | Pincode | Shivsmaran Qty | Shambhusmaran Qty | Combo Qty | Total Items | Total Amount | Payment Method | Transaction ID (UTR) | Notes | Order Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| MC-261121-8492 | 21-Nov-2026 10:45 PM | Rahul Patil | 9876543210 | rahul@... | Flat 402, Shivshrusti Apts | Near Shivaji Chowk | Pune | Pune | Maharashtra | 411038 | 1 | 1 | 0 | 2 | ₹598.00 | UPI | 334589218491 | Urgent gift delivery | नवीन ऑर्डर (New) |

---

## 🛡️ Built-in Zero-Loss Safety Features

1. **Automatic Backup via WhatsApp**:
   Whenever a customer submits an order, they also receive an instant pre-filled WhatsApp confirmation message button. If their internet drops or your sheet is temporarily unavailable, you still receive their exact order on your WhatsApp number!
2. **Local Storage Backup**:
   Orders are saved locally in the browser storage, allowing you to preview or export recent orders directly from the website's built-in Admin drawer.
3. **Leading Zero Preservation**:
   Phone numbers and 6-digit Pincodes are formatted automatically with `'` in the script, so Google Sheets will never drop leading zeros (e.g. `022...` or `01...`).

---

## 🧪 Testing the Connection
You can test the connection in two ways:
1. Open the Web App URL directly in your browser. You will see a green JSON response:
   ```json
   {"status":"connected","message":"Mitra Creations Google Sheets Order Webhook is LIVE and ready!"}
   ```
2. Place a test order through the website order form. Within 2 seconds, the new row will appear live in your Google Sheet!
