/**
 * =========================================================================
 * MITRA CREATIONS — ORDER INVOICE GENERATOR (PRINT / PDF & WHATSAPP)
 * =========================================================================
 */

const InvoiceManager = {
  escapeHtml: function(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  formatIstDate: function(isoString) {
    try {
      const date = isoString ? new Date(isoString) : new Date();
      return date.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return new Date().toLocaleDateString('en-IN');
    }
  },

  buildInvoiceData: function(order) {
    const shivPrice = (CONFIG.products && CONFIG.products.shivsmaran && CONFIG.products.shivsmaran.price) || 249;
    const shambhuPrice = (CONFIG.products && CONFIG.products.shambhusmaran && CONFIG.products.shambhusmaran.price) || 249;
    const comboPrice = (CONFIG.products && CONFIG.products.combo && CONFIG.products.combo.price) || 479;

    const items = [];
    if (order.shivsmaranQty > 0) {
      items.push({
        name: 'शिवस्मरण दिनदर्शिका (Shivsmaran Desk Calendar)',
        qty: order.shivsmaranQty,
        unitPrice: shivPrice,
        lineTotal: order.shivsmaranQty * shivPrice
      });
    }
    if (order.shambhusmaranQty > 0) {
      items.push({
        name: 'शंभूस्मरण दिनदर्शिका (Shambhusmaran Desk Calendar)',
        qty: order.shambhusmaranQty,
        unitPrice: shambhuPrice,
        lineTotal: order.shambhusmaranQty * shambhuPrice
      });
    }
    if (order.comboQty > 0) {
      items.push({
        name: 'शिवस्मरण + शंभूस्मरण दिनदर्शिका कॉम्बो',
        qty: order.comboQty,
        unitPrice: comboPrice,
        lineTotal: order.comboQty * comboPrice
      });
    }

    return {
      invoiceNo: order.orderId,
      dateIst: this.formatIstDate(order.timestamp),
      items: items
    };
  },

  formatWhatsAppInvoice: function(order) {
    const invoice = this.buildInvoiceData(order);
    const itemsText = invoice.items
      .map(item => `• ${item.name}: ${item.qty} × ₹${item.unitPrice} = ₹${item.lineTotal}`)
      .join('\n');

    const discountText = order.discountAmount > 0
      ? `*कूपन सवलत (${order.appliedCoupon}):* - ₹${order.discountAmount}\n`
      : '';

    return '🚩 *मित्र क्रिएशन्स — ऑर्डर पावती (INVOICE)* 🚩\n' +
      '————————————\n' +
      '*इन्व्हॉइस / ऑर्डर क्र.:* ' + order.orderId + '\n' +
      '*तारीख:* ' + invoice.dateIst + '\n' +
      '*ग्राहक नाव:* ' + order.name + '\n' +
      '*मोबाईल / व्हॉट्सअ‍ॅप:* ' + order.phone + '\n' +
      '————————————\n' +
      '*तपशील:*\n' + itemsText + '\n' +
      '*उप-एकूण (Subtotal):* ₹' + order.subtotal + '\n' +
      discountText +
      '*डिलिव्हरी शुल्क:* ₹' + order.shippingFee + '\n' +
      '*एकूण भरलेली रक्कम:* ₹' + order.totalAmount + '\n' +
      '*पेमेंट स्थिती:* ' + order.paymentStatus + '\n' +
      (order.utrNumber && order.utrNumber !== 'N/A' ? '*संदर्भ / Payment ID:* ' + order.utrNumber + '\n' : '') +
      '————————————\n' +
      '*डिलिव्हरी पत्ता:*\n' +
      order.address + '\n' +
      order.city + ', ' + order.district + ', ' + order.state + ' — ' + order.pincode + '\n' +
      (order.notes ? '*विशेष सूचना:* ' + order.notes + '\n' : '') +
      '————————————\n' +
      'ऑनलाइन पेमेंट यशस्वी झाले असून ऑर्डर निश्चित झाली आहे. धन्यवाद!';
  },

  buildPrintableHtml: function(order) {
    const esc = this.escapeHtml;
    const invoice = this.buildInvoiceData(order);
    const logoUrl = new URL('assets/images/logo.png', window.location.href).href;

    const itemRows = invoice.items.map(item => `
      <tr>
        <td>${esc(item.name)}</td>
        <td style="text-align:center;">${esc(item.qty)}</td>
        <td style="text-align:right;">₹${esc(item.unitPrice)}</td>
        <td style="text-align:right;"><strong>₹${esc(item.lineTotal)}</strong></td>
      </tr>
    `).join('');

    const discountRow = order.discountAmount > 0 ? `
      <tr>
        <td colspan="3" style="text-align:right; color:#15803d;">Coupon Discount (${esc(order.appliedCoupon)})</td>
        <td style="text-align:right; color:#15803d;">- ₹${esc(order.discountAmount)}</td>
      </tr>
    ` : '';

    return `<!DOCTYPE html>
<html lang="mr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Invoice ${esc(invoice.invoiceNo)} — ${esc(CONFIG.brand.name)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background:#f7f3eb; color:#2b1b17; margin:0; padding:24px; }
    .toolbar { max-width:760px; margin:0 auto 16px; display:flex; justify-content:flex-end; gap:10px; }
    .btn { border:none; border-radius:8px; padding:10px 18px; font-weight:600; cursor:pointer; font-size:14px; }
    .btn-primary { background:#580808; color:#fff; }
    .btn-secondary { background:#fff; color:#580808; border:1px solid #c59b27; }
    .invoice-card { max-width:760px; margin:0 auto; background:#fff; border:1.5px solid #c59b27; border-radius:12px; padding:32px; box-shadow:0 8px 24px rgba(0,0,0,0.06); }
    .header { display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid #580808; padding-bottom:20px; margin-bottom:24px; gap:16px; flex-wrap:wrap; }
    .brand { display:flex; align-items:center; gap:14px; }
    .brand img { width:56px; height:56px; object-fit:contain; border-radius:8px; }
    .brand h1 { margin:0; font-size:20px; color:#580808; letter-spacing:0.5px; }
    .brand p { margin:3px 0 0; font-size:12px; color:#666; }
    .meta { text-align:right; font-size:13px; }
    .meta .inv-title { font-size:18px; font-weight:700; color:#580808; margin-bottom:4px; }
    .grid { display:grid; grid-template-columns:1fr 1fr; gap:20px; margin-bottom:24px; }
    .box { background:#fcf9f2; border:1px solid #eadcc2; border-radius:8px; padding:14px 16px; font-size:13px; line-height:1.55; }
    .box h3 { margin:0 0 6px; font-size:12px; text-transform:uppercase; color:#8b5e18; letter-spacing:0.5px; }
    table { width:100%; border-collapse:collapse; margin-bottom:18px; font-size:14px; }
    th { background:#580808; color:#fff; padding:10px 12px; text-align:left; font-size:13px; }
    td { padding:10px 12px; border-bottom:1px solid #eee4d2; }
    .total-row td { font-size:16px; font-weight:700; color:#580808; border-top:2px solid #580808; border-bottom:none; background:#fcf9f2; }
    .note { font-size:12px; color:#666; background:#fcf9f2; border-left:3px solid #c59b27; padding:10px 12px; border-radius:4px; }
    .footer { margin-top:24px; text-align:center; font-size:12px; color:#777; border-top:1px dashed #ddd; padding-top:14px; }
    @media print {
      body { background:#fff; padding:0; }
      .toolbar { display:none; }
      .invoice-card { box-shadow:none; border:1px solid #ccc; }
    }
    @media (max-width:600px) {
      .grid { grid-template-columns:1fr; }
      .meta { text-align:left; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button class="btn btn-secondary" onclick="window.close()">बंद करा (Close)</button>
    <button class="btn btn-primary" onclick="window.print()">🖨️ Print / Save as PDF</button>
  </div>
  <div class="invoice-card">
    <div class="header">
      <div class="brand">
        <img src="${esc(logoUrl)}" alt="${esc(CONFIG.brand.name)}">
        <div>
          <h1>${esc(CONFIG.brand.name)} (${esc(CONFIG.brand.marathiName)})</h1>
          <p>${esc(CONFIG.brand.phone)} | ${esc(CONFIG.brand.email)}</p>
          <p>https://www.mitracreations.com</p>
        </div>
      </div>
      <div class="meta">
        <div class="inv-title">ORDER INVOICE</div>
        <div><strong>Invoice No:</strong> ${esc(invoice.invoiceNo)}</div>
        <div><strong>Date:</strong> ${esc(invoice.dateIst)} IST</div>
      </div>
    </div>

    <div class="grid">
      <div class="box">
        <h3>Customer &amp; Shipping Details</h3>
        <div><strong>${esc(order.name)}</strong></div>
        <div>Mobile / WhatsApp: +91 ${esc(order.phone)}</div>
        ${order.email ? `<div>Email: ${esc(order.email)}</div>` : ''}
        <div>${esc(order.address)}</div>
        <div>${esc(order.city)}, ${esc(order.district)}, ${esc(order.state)} — ${esc(order.pincode)}</div>
      </div>
      <div class="box">
        <h3>Payment Information</h3>
        <div><strong>Status:</strong> ${esc(order.paymentStatus)}</div>
        ${order.utrNumber && order.utrNumber !== 'N/A' ? `<div><strong>Transaction / Ref ID:</strong> ${esc(order.utrNumber)}</div>` : ''}
        <div><strong>Delivery Method:</strong> ${esc(order.deliveryPreference || 'Courier')}</div>
        <div><strong>Delivery Charges:</strong> ₹${esc(order.shippingFee)}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Item Description</th>
          <th style="text-align:center;">Qty</th>
          <th style="text-align:right;">Price</th>
          <th style="text-align:right;">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${itemRows}
        <tr>
          <td colspan="3" style="text-align:right;">Subtotal</td>
          <td style="text-align:right;">₹${esc(order.subtotal)}</td>
        </tr>
        ${discountRow}
        <tr>
          <td colspan="3" style="text-align:right;">Delivery Charges</td>
          <td style="text-align:right;">₹${esc(order.shippingFee)}</td>
        </tr>
        <tr class="total-row">
          <td colspan="3" style="text-align:right;">Total Paid</td>
          <td style="text-align:right;">₹${esc(order.totalAmount)}</td>
        </tr>
      </tbody>
    </table>

    <div class="note">
      <strong>Shipping Note:</strong> ${esc(CONFIG.shipping.policyNotice)}
      ${order.notes ? `<br><br><strong>Customer Note:</strong> ${esc(order.notes)}` : ''}
    </div>

    <div class="footer">
      Thank you for supporting Mitra Creations! For order updates, WhatsApp us on ${esc(CONFIG.brand.phone)}.
    </div>
  </div>
</body>
</html>`;
  },

  openPrintableInvoice: function(order) {
    const html = this.buildPrintableHtml(order);
    const win = window.open('', '_blank');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      win.focus();
      return;
    }

    // Fallback if browser blocks popups: download printable HTML invoice file
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Invoice-${order.orderId}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
};

if (typeof window !== 'undefined') {
  window.InvoiceManager = InvoiceManager;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = InvoiceManager;
}
