# 🚩 Mitra Creations (मित्र क्रिएशन्स)
### Official Website & Direct Ordering Platform

An elegant, royal, and lightweight product-display and direct-ordering website for **Mitra Creations**, introducing the **Shivsmaran (शिवस्मरण)** and **Shambhusmaran (शंभूस्मरण)** 2026–2027 Wall Calendars.

---

## 🌟 Key Features

1. **Heritage & Royal Aesthetics**:
   - Designed with deep Royal Crimson Maroon (`#580808`), Warm Saffron (`#E65100`), Antique Gold (`#C59B27`), and Ivory Cream (`#FCF9F2`).
   - Traditional typography using `Cinzel`, `Yatra One`, and `Inter`.
   - Cultural authenticity honoring Chhatrapati Shivaji Maharaj and Chhatrapati Sambhaji Maharaj.

2. **Product Showcase & Pricing**:
   - **Shivsmaran Calendar (शिवस्मरण দিনदर्शिका)**: ₹299 (Original ₹399) — 12 royal pages, fort sketches, authentic Shivshak & Tithi.
   - **Shambhusmaran Calendar (शंभूस्मरण দিনदर्शिका)**: ₹299 (Original ₹399) — 12 battle chronicles, Budhabhushanam Sanskrit verses.
   - **Royal Combo Set (शिव-शंभू स्मरण महासंच)**: ₹549 (Original ₹798) — Dual set + FREE brass-finish Rajmudra bookmark + FREE shipping across Maharashtra!
   - Detailed Technical Specifications table (12" x 18" Wall Size, 250 GSM Velvet Art Paper, Wire-O Spiral with Sturdy Hanger).

3. **Direct Ordering & Structured Data Collection**:
   - Interactive quantity selector (+ / -) with live calculation of subtotal, delivery fee, and grand total.
   - Structured customer form collecting:
     - Full Name
     - Mobile / WhatsApp Number (10 digits)
     - Email (optional)
     - Complete Delivery Address, Landmark, City/Town, District, State, 6-digit Pincode
     - Payment Mode: UPI (with live QR code, copy UPI ID button, and UTR field) or Pay on Confirmation
     - Order Notes / Gift message

4. **Zero-Manual-Entry Google Sheets Integration**:
   - Comes with a production-grade Google Apps Script in [`google-sheets/Code.gs`](file:///Users/shinchan/Desktop/mitracreations/google-sheets/Code.gs).
   - Every submitted order is automatically added as a formatted new row in your existing Google Sheet workbook.
   - Step-by-step 3-minute setup guide in [`google-sheets/GOOGLE_SHEETS_SETUP.md`](file:///Users/shinchan/Desktop/mitracreations/google-sheets/GOOGLE_SHEETS_SETUP.md).

5. **Zero-Loss Safety Features**:
   - **Instant WhatsApp Backup**: Customers receive a pre-formatted WhatsApp order confirmation message with 1 click so no order is ever missed even if their network drops.
   - **Local Storage Backup**: All orders are stored in the browser.
   - **Admin Drawer**: Press `Alt + O` or click *बिझनेस मॅनेजर* in the footer to test your Google Sheet connection or export recent orders to CSV.

6. **Spaces for Logo & Photos**:
   - High-fidelity SVGs included out of the box (`logo.svg`, covers, inner month pages, combo banner, UPI QR).
   - Interactive Photo Gallery with filter tabs and a fullscreen zoom Lightbox.
   - Easy photo swap instructions in [`assets/images/IMAGE_GUIDE.md`](file:///Users/shinchan/Desktop/mitracreations/assets/images/IMAGE_GUIDE.md).

7. **Lightweight & Mobile-First**:
   - Pure HTML5 + CSS3 + modern JavaScript (zero heavy frameworks, zero node_modules needed to run).
   - Sticky bottom order bar on mobile devices for seamless checkout.

---

## 📂 Project Structure

```
mitracreations/
├── index.html                     # Main landing & ordering page
├── css/
│   ├── style.css                  # Royal design system, typography, layout & responsiveness
│   └── components.css             # Modals, lightbox, toasts, FAQ, drawers & review cards
├── js/
│   ├── config.js                  # Easy business configuration (Prices, UPI ID, Phone, Sheet URL)
│   ├── order.js                   # Live cart calculator, form validation, Google Sheets & WhatsApp
│   └── app.js                     # Gallery tabs, image lightbox, FAQ accordion, clipboard & admin drawer
├── assets/
│   ├── images/
│   │   ├── logo.svg               # Mitra Creations royal emblem logo
│   │   ├── shivsmaran-cover.svg   # Shivsmaran calendar cover art
│   │   ├── shivsmaran-preview1.svg# Shivsmaran Rajyabhishek inner page
│   │   ├── shambhusmaran-cover.svg# Shambhusmaran calendar cover art
│   │   ├── shambhusmaran-preview1.svg# Shambhusmaran inner page
│   │   ├── combo-banner.svg       # Combo pack showcase banner
│   │   ├── upi-qr.svg             # UPI Scan & Pay QR code
│   │   └── IMAGE_GUIDE.md         # Guide on replacing placeholders with real photos
├── google-sheets/
│   ├── Code.gs                    # Ready-to-paste Google Apps Script code
│   └── GOOGLE_SHEETS_SETUP.md     # 3-minute setup instructions for your Google Sheet
└── README.md                      # Documentation
```

---

## 🚀 How to Run & Preview Locally

Because this is a clean, lightweight web project:
- You can simply **double-click `index.html`** in any web browser (Chrome, Safari, Edge, Firefox)!
- Or run a simple local server in terminal:
  ```bash
  python3 -m http.server 8000
  ```
  Then open `http://localhost:8000` in your browser.

---

## ⚙️ Quick Customization (in `js/config.js`)

Open [`js/config.js`](file:///Users/shinchan/Desktop/mitracreations/js/config.js) to edit any of the following:

- **Google Sheet URL**: Paste your Web App URL into `webhookUrl`
- **Phone / WhatsApp Number**: Change `phoneClean: "919876543210"` to your number
- **UPI ID**: Change `upiId: "mitracreations@okaxis"`
- **Product Prices**: Edit `price` or `originalPrice` for any calendar

---

## 🌐 Deploying to the Internet (Free Options)

You can host this website online for free in under 2 minutes:
1. **Netlify**: Drag and drop the `mitracreations` folder onto [app.netlify.com/drop](https://app.netlify.com/drop).
2. **Vercel**: Run `vercel` or link your GitHub repository.
3. **GitHub Pages**: Push to a repository and enable GitHub Pages in *Settings > Pages*.
4. **Any Standard Web Hosting**: Upload all files to `public_html` via cPanel or FTP.
# mitracreations
