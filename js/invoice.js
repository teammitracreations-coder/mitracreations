/**
 * =========================================================================
 * MITRA CREATIONS — ORDER INVOICE GENERATOR (MOBILE & DESKTOP PDF DOWNLOAD)
 * =========================================================================
 */

const InvoiceManager = {
  _pdfCache: {},
  _preparedPdf: null,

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
        name: 'शिवस्मरण + शंभूस्मरण कॉम्बो (Combo Set)',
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

  loadLogoImage: function() {
    return new Promise(resolve => {
      try {
        const logoUrl = new URL('assets/images/logo.png', window.location.href).href;
        let settled = false;
        const finish = (val) => {
          if (!settled) {
            settled = true;
            resolve(val);
          }
        };
        const timer = setTimeout(() => finish(null), 1000);

        if (typeof fetch === 'function' && /^https?:/i.test(window.location.protocol)) {
          fetch(logoUrl, { credentials: 'same-origin' })
            .then(resp => {
              if (!resp.ok) throw new Error('Logo fetch failed');
              return resp.blob();
            })
            .then(blob => {
              const objectUrl = URL.createObjectURL(blob);
              const img = new Image();
              img.onload = () => {
                clearTimeout(timer);
                setTimeout(() => URL.revokeObjectURL(objectUrl), 5000);
                finish(img);
              };
              img.onerror = () => {
                clearTimeout(timer);
                URL.revokeObjectURL(objectUrl);
                finish(null);
              };
              img.src = objectUrl;
            })
            .catch(() => {
              clearTimeout(timer);
              finish(null);
            });
          return;
        }

        clearTimeout(timer);
        finish(null);
      } catch {
        resolve(null);
      }
    });
  },

  wrapCanvasText: function(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const lines = [];
    let current = words[0];

    for (let i = 1; i < words.length; i++) {
      const testLine = current + ' ' + words[i];
      if (ctx.measureText(testLine).width <= maxWidth) {
        current = testLine;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
    return lines;
  },

  drawRoundedRect: function(ctx, x, y, w, h, r, fillStyle, strokeStyle, lineWidth) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.lineWidth = lineWidth || 1;
      ctx.strokeStyle = strokeStyle;
      ctx.stroke();
    }
  },

  buildPdfFromJpegDataUrl: function(dataUrl, imgWidth, imgHeight) {
    const base64 = dataUrl.split(',')[1];
    const binary = atob(base64);
    const jpegBytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      jpegBytes[i] = binary.charCodeAt(i);
    }

    const encoder = new TextEncoder();
    const parts = [];
    const offsets = [0];
    let byteOffset = 0;

    const pushAscii = (str) => {
      const bytes = encoder.encode(str);
      parts.push(bytes);
      byteOffset += bytes.length;
    };
    const pushBytes = (bytes) => {
      parts.push(bytes);
      byteOffset += bytes.length;
    };

    pushAscii('%PDF-1.4\n');

    offsets.push(byteOffset);
    pushAscii('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    offsets.push(byteOffset);
    pushAscii('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

    offsets.push(byteOffset);
    pushAscii(
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] ' +
      '/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n'
    );

    offsets.push(byteOffset);
    pushAscii(
      `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    pushBytes(jpegBytes);
    pushAscii('\nendstream\nendobj\n');

    const contentStream = 'q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n';
    offsets.push(byteOffset);
    pushAscii(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream\nendobj\n`);

    const xrefStart = byteOffset;
    pushAscii(`xref\n0 ${offsets.length}\n`);
    pushAscii('0000000000 65535 f \n');
    for (let i = 1; i < offsets.length; i++) {
      pushAscii(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
    }
    pushAscii(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

    return new Blob(parts, { type: 'application/pdf' });
  },

  renderInvoiceCanvas: async function(order, options) {
    const opts = options || {};
    const W = 1240;
    const H = 1754;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready.catch(() => {}),
        new Promise(resolve => setTimeout(resolve, 400))
      ]);
    }
    const logoImg = opts.skipLogo ? null : await this.loadLogoImage();
    const invoice = this.buildInvoiceData(order);
    const fontFamily = '"Mukta", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

    // Outer page & card
    ctx.fillStyle = '#f7f3eb';
    ctx.fillRect(0, 0, W, H);
    this.drawRoundedRect(ctx, 48, 48, W - 96, H - 96, 20, '#ffffff', '#c59b27', 3);

    const leftX = 96;
    const rightX = W - 96;
    const contentW = rightX - leftX;

    // Header
    if (logoImg) {
      ctx.drawImage(logoImg, leftX, 92, 92, 92);
    } else {
      this.drawRoundedRect(ctx, leftX, 92, 92, 92, 16, '#580808', '#c59b27', 2);
      ctx.fillStyle = '#fff5de';
      ctx.font = `700 32px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.fillText('MC', leftX + 46, 150);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#580808';
    ctx.font = `800 30px ${fontFamily}`;
    ctx.fillText(`${CONFIG.brand.name} (${CONFIG.brand.marathiName})`, leftX + 114, 126);

    ctx.fillStyle = '#5f564d';
    ctx.font = `500 20px ${fontFamily}`;
    ctx.fillText(`${CONFIG.brand.phone}  |  ${CONFIG.brand.email}`, leftX + 114, 158);
    ctx.fillText('https://www.mitracreations.com', leftX + 114, 186);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#580808';
    ctx.font = `800 28px ${fontFamily}`;
    ctx.fillText('ORDER INVOICE', rightX, 124);

    ctx.fillStyle = '#2b1b17';
    ctx.font = `600 20px ${fontFamily}`;
    ctx.fillText(`Invoice No: ${invoice.invoiceNo}`, rightX, 156);
    ctx.fillText(`Date: ${invoice.dateIst} IST`, rightX, 184);

    // Header divider
    ctx.fillStyle = '#580808';
    ctx.fillRect(leftX, 214, contentW, 4);

    // Customer & Payment Boxes
    const boxTop = 248;
    const boxGap = 28;
    const boxW = (contentW - boxGap) / 2;
    const boxPad = 24;

    ctx.font = `500 20px ${fontFamily}`;
    const locationLine = [order.city, order.district, order.state].filter(Boolean).join(', ') +
      (order.pincode ? ` — ${order.pincode}` : '');
    const addressLines = [
      ...this.wrapCanvasText(ctx, order.address || '', boxW - boxPad * 2),
      ...this.wrapCanvasText(ctx, locationLine, boxW - boxPad * 2)
    ];
    const custLines = [
      { text: order.name || '', bold: true },
      { text: `Mobile / WhatsApp: +91 ${order.phone || ''}` },
      ...(order.email ? [{ text: `Email: ${order.email}` }] : []),
      ...addressLines.map(line => ({ text: line }))
    ];
    const payLines = [
      { text: `Status: ${order.paymentStatus || 'Paid — Razorpay Verified'}`, bold: true },
      ...(order.utrNumber && order.utrNumber !== 'N/A'
        ? [{ text: `Payment ID: ${order.utrNumber}` }]
        : []),
      { text: `Delivery Method: ${order.deliveryPreference || 'Courier'}` },
      { text: `Delivery Charges: ₹${order.shippingFee != null ? order.shippingFee : 0}` }
    ];

    const lineStep = 30;
    const maxBoxLines = Math.max(custLines.length, payLines.length);
    const boxH = Math.max(210, 74 + maxBoxLines * lineStep + 22);

    this.drawRoundedRect(ctx, leftX, boxTop, boxW, boxH, 12, '#fcf9f2', '#eadcc2', 1.5);
    this.drawRoundedRect(ctx, leftX + boxW + boxGap, boxTop, boxW, boxH, 12, '#fcf9f2', '#eadcc2', 1.5);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#8b5e18';
    ctx.font = `800 18px ${fontFamily}`;
    ctx.fillText('CUSTOMER & SHIPPING DETAILS', leftX + boxPad, boxTop + 38);
    ctx.fillText('PAYMENT INFORMATION', leftX + boxW + boxGap + boxPad, boxTop + 38);

    custLines.forEach((item, idx) => {
      ctx.fillStyle = '#2b1b17';
      ctx.font = `${item.bold ? '700' : '500'} 20px ${fontFamily}`;
      ctx.fillText(item.text, leftX + boxPad, boxTop + 78 + idx * lineStep);
    });

    payLines.forEach((item, idx) => {
      ctx.fillStyle = '#2b1b17';
      ctx.font = `${item.bold ? '700' : '500'} 20px ${fontFamily}`;
      ctx.fillText(item.text, leftX + boxW + boxGap + boxPad, boxTop + 78 + idx * lineStep);
    });

    // Items table
    let y = boxTop + boxH + 42;
    const rowH = 58;
    const colDescX = leftX + 20;
    const colQtyX = leftX + contentW * 0.62;
    const colPriceX = leftX + contentW * 0.79;
    const colAmtX = rightX - 20;

    ctx.fillStyle = '#580808';
    ctx.fillRect(leftX, y, contentW, 54);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 20px ${fontFamily}`;
    ctx.textAlign = 'left';
    ctx.fillText('Item Description', colDescX, y + 34);
    ctx.textAlign = 'center';
    ctx.fillText('Qty', colQtyX, y + 34);
    ctx.textAlign = 'right';
    ctx.fillText('Price', colPriceX, y + 34);
    ctx.fillText('Amount', colAmtX, y + 34);
    y += 54;

    const drawTableDivider = (posY, color, thickness) => {
      ctx.fillStyle = color || '#eee4d2';
      ctx.fillRect(leftX, posY, contentW, thickness || 1.5);
    };

    invoice.items.forEach(item => {
      ctx.fillStyle = '#2b1b17';
      ctx.font = `500 20px ${fontFamily}`;
      ctx.textAlign = 'left';
      ctx.fillText(item.name, colDescX, y + 37);
      ctx.textAlign = 'center';
      ctx.fillText(String(item.qty), colQtyX, y + 37);
      ctx.textAlign = 'right';
      ctx.fillText(`₹${item.unitPrice}`, colPriceX, y + 37);
      ctx.font = `700 20px ${fontFamily}`;
      ctx.fillText(`₹${item.lineTotal}`, colAmtX, y + 37);
      y += rowH;
      drawTableDivider(y);
    });

    const drawSummaryRow = (label, value, color, bold) => {
      ctx.fillStyle = color || '#2b1b17';
      ctx.font = `${bold ? '700' : '500'} 20px ${fontFamily}`;
      ctx.textAlign = 'right';
      ctx.fillText(label, colPriceX, y + 37);
      ctx.fillText(value, colAmtX, y + 37);
      y += 52;
      drawTableDivider(y);
    };

    drawSummaryRow('Subtotal', `₹${order.subtotal}`);
    if (order.discountAmount > 0) {
      drawSummaryRow(`Coupon Discount (${order.appliedCoupon})`, `- ₹${order.discountAmount}`, '#15803d');
    }
    drawSummaryRow('Delivery Charges', `₹${order.shippingFee != null ? order.shippingFee : 0}`);

    // Grand total row
    ctx.fillStyle = '#580808';
    ctx.fillRect(leftX, y, contentW, 3);
    ctx.fillStyle = '#fcf9f2';
    ctx.fillRect(leftX, y + 3, contentW, 64);
    ctx.fillStyle = '#580808';
    ctx.font = `800 25px ${fontFamily}`;
    ctx.textAlign = 'right';
    ctx.fillText('Total Paid', colPriceX, y + 44);
    ctx.fillText(`₹${order.totalAmount}`, colAmtX, y + 44);
    y += 96;

    // Shipping & customer note box
    ctx.font = `500 18px ${fontFamily}`;
    const noteText = `Shipping Note: ${(CONFIG.shipping && CONFIG.shipping.policyNotice) || ''}` +
      (order.notes ? `   |   Customer Note: ${order.notes}` : '');
    const noteLines = this.wrapCanvasText(ctx, noteText, contentW - 44);
    const noteBoxH = Math.max(76, 36 + noteLines.length * 26);

    this.drawRoundedRect(ctx, leftX, y, contentW, noteBoxH, 8, '#fcf9f2', '#eadcc2', 1);
    ctx.fillStyle = '#580808';
    ctx.fillRect(leftX, y, 5, noteBoxH);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#554c43';
    noteLines.forEach((line, idx) => {
      ctx.fillText(line, leftX + 22, y + 34 + idx * 26);
    });

    // Footer
    const footerY = H - 108;
    ctx.strokeStyle = '#d8cdbc';
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(leftX, footerY - 26);
    ctx.lineTo(rightX, footerY - 26);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#6f655a';
    ctx.font = `500 18px ${fontFamily}`;
    ctx.fillText(
      `Thank you for supporting Mitra Creations! For order updates, contact ${CONFIG.brand.phone} or ${CONFIG.brand.email}.`,
      W / 2,
      footerY + 8
    );

    return canvas;
  },

  prepareInvoicePdf: function(order) {
    if (!order || !order.orderId) {
      return Promise.reject(new Error('Invalid order for invoice'));
    }
    if (this._pdfCache[order.orderId]) {
      return this._pdfCache[order.orderId];
    }

    const filename = `Mitra-Creations-Invoice-${order.orderId}.pdf`;
    const exportCanvasToResult = (canvas) => {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      const blob = this.buildPdfFromJpegDataUrl(dataUrl, canvas.width, canvas.height);
      const result = { orderId: order.orderId, blob, imageDataUrl: dataUrl, filename };
      this._preparedPdf = result;
      return result;
    };

    const promise = this.renderInvoiceCanvas(order).then(canvas => {
      try {
        return exportCanvasToResult(canvas);
      } catch (exportErr) {
        // Retry without external logo if canvas was tainted by browser/CORS policy
        return this.renderInvoiceCanvas(order, { skipLogo: true }).then(cleanCanvas => {
          return exportCanvasToResult(cleanCanvas);
        });
      }
    }).catch(err => {
      delete this._pdfCache[order.orderId];
      throw err;
    });

    this._pdfCache[order.orderId] = promise;
    return promise;
  },

  triggerBlobDownload: function(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      if (link.parentNode) link.parentNode.removeChild(link);
    }, 1000);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return url;
  },

  getPlatformInfo: function() {
    const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
    const isIOS = typeof navigator !== 'undefined' && (
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    );
    const isInAppBrowser = /Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Line|Snapchat|Twitter|MicroMessenger|; wv\)/i.test(ua);
    const isSafari = /^((?!chrome|android|crios|fxios).)*safari/i.test(ua);
    return { isIOS, isInAppBrowser, isSafari };
  },

  deliverPreparedPdf: function(order, prepared, fromAsyncWait) {
    const { blob, filename } = prepared;
    const { isIOS, isInAppBrowser, isSafari } = this.getPlatformInfo();

    // Try native file share synchronously on iOS or mobile in-app browsers when supported
    if ((isIOS || isInAppBrowser) && !fromAsyncWait && typeof File !== 'undefined' && navigator.canShare && navigator.share) {
      try {
        const pdfFile = new File([blob], filename, { type: 'application/pdf' });
        if (navigator.canShare({ files: [pdfFile] })) {
          navigator.share({
            files: [pdfFile],
            title: filename
          }).catch(shareErr => {
            if (shareErr && shareErr.name === 'AbortError') return;
            this.openInlineReceiptPreview(order);
          });
          return 'shared';
        }
      } catch (shareErr) {
        if (shareErr && shareErr.name === 'AbortError') return 'aborted';
      }
    }

    // Android/mobile in-app WebViews cannot download blob: URLs via <a download>;
    // show the inline receipt viewer where users can save the image, print, or share.
    if (isInAppBrowser) {
      this.openInlineReceiptPreview(order);
      return 'preview';
    }

    // On iOS without Web Share file support (or after async wait), open PDF in a viewer tab
    // synchronously if possible, otherwise show inline preview with a ready download button.
    if (isIOS) {
      if (!fromAsyncWait) {
        const blobUrl = URL.createObjectURL(blob);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
        const opened = window.open(blobUrl, '_blank');
        if (opened) return 'opened';
      }
      this.openInlineReceiptPreview(order);
      return 'preview';
    }

    // Desktop Safari may block <a download> after an async wait; give inline preview too
    if (isSafari && fromAsyncWait) {
      this.openInlineReceiptPreview(order);
      return 'preview';
    }

    this.triggerBlobDownload(blob, filename);
    return 'downloaded';
  },

  downloadPdfInvoice: function(order, triggerBtn) {
    if (!order || !order.orderId) return;

    const btn = triggerBtn || document.getElementById('btn-modal-invoice');
    const originalText = btn && btn.dataset.originalLabel ? btn.dataset.originalLabel : (btn ? btn.innerHTML : '');
    if (btn && !btn.dataset.originalLabel) {
      btn.dataset.originalLabel = originalText;
    }

    const showSuccessFeedback = (outcome) => {
      if (!btn || outcome === 'aborted') return;
      if (outcome === 'downloaded' || outcome === 'opened' || outcome === 'shared') {
        btn.innerHTML = '✓ पावती डाउनलोड झाली!';
        setTimeout(() => {
          btn.innerHTML = btn.dataset.originalLabel || originalText;
        }, 2500);
      }
    };

    const prepared = this._preparedPdf && this._preparedPdf.orderId === order.orderId
      ? this._preparedPdf
      : null;

    if (prepared) {
      const outcome = this.deliverPreparedPdf(order, prepared, false);
      showSuccessFeedback(outcome);
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '⏳ पावती तयार होत आहे...';
    }

    this.prepareInvoicePdf(order)
      .then(result => {
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = btn.dataset.originalLabel || originalText;
        }
        const outcome = this.deliverPreparedPdf(order, result, true);
        showSuccessFeedback(outcome);
      })
      .catch(err => {
        console.warn('PDF generation fallback:', err);
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = btn.dataset.originalLabel || originalText;
        }
        this.openInlineReceiptPreview(order);
      });
  },

  buildPrintableHtml: function(order, options) {
    const opts = options || {};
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
  ${opts.embedded ? '' : `<div class="toolbar">
    <button class="btn btn-secondary" onclick="window.close()">बंद करा (Close)</button>
    <button class="btn btn-primary" onclick="window.print()">🖨️ Print / Save as PDF</button>
  </div>`}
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
      Thank you for supporting Mitra Creations! Contact us on ${esc(CONFIG.brand.phone)} or ${esc(CONFIG.brand.email)}.
    </div>
  </div>
</body>
</html>`;
  },

  openInlineReceiptPreview: function(order) {
    const html = this.buildPrintableHtml(order, { embedded: true });
    let overlay = document.getElementById('inline-receipt-modal');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'inline-receipt-modal';
      overlay.className = 'modal-overlay';
      overlay.style.zIndex = '1100';
      overlay.innerHTML =
        '<div class="modal-card" style="max-width:820px; width:100%; height:88vh; display:flex; flex-direction:column; overflow:hidden; padding:0;">' +
          '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding:12px 16px; background:#580808; color:#fff;">' +
            '<strong style="font-size:0.95rem;">पावती (Order Receipt)</strong>' +
            '<div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">' +
              '<button type="button" id="inline-receipt-download-pdf" style="border:1px solid #c59b27; background:#fff5de; color:#580808; border-radius:6px; padding:6px 12px; font-weight:700; cursor:pointer; font-size:0.8rem;">📥 PDF डाउनलोड</button>' +
              '<button type="button" id="inline-receipt-print" style="border:1px solid #c59b27; background:#fff; color:#580808; border-radius:6px; padding:6px 12px; font-weight:700; cursor:pointer; font-size:0.8rem;">🖨️ प्रिंट / सेव्ह</button>' +
              '<button type="button" id="inline-receipt-download-html" style="border:1px solid #c59b27; background:#fff; color:#580808; border-radius:6px; padding:6px 12px; font-weight:700; cursor:pointer; font-size:0.8rem;">HTML सेव्ह</button>' +
              '<button type="button" id="inline-receipt-close" style="border:none; background:rgba(255,255,255,0.2); color:#fff; width:32px; height:32px; border-radius:50%; cursor:pointer; font-size:1rem;">✕</button>' +
            '</div>' +
          '</div>' +
          '<iframe id="inline-receipt-frame" style="flex:1; width:100%; border:0; background:#f7f3eb;" title="Order Receipt"></iframe>' +
        '</div>';
      document.body.appendChild(overlay);

      overlay.addEventListener('click', (e) => {
        if (e.target === overlay || e.target.id === 'inline-receipt-close') {
          overlay.classList.remove('active');
        }
      });
    }

    this.prepareInvoicePdf(order).catch(() => {});

    const frame = document.getElementById('inline-receipt-frame');
    if (frame) {
      frame.srcdoc = html;
    }

    const pdfBtn = document.getElementById('inline-receipt-download-pdf');
    if (pdfBtn) {
      pdfBtn.onclick = () => {
        this.downloadPdfInvoice(order, pdfBtn);
      };
    }

    const printBtn = document.getElementById('inline-receipt-print');
    if (printBtn) {
      printBtn.onclick = () => {
        try {
          if (frame && frame.contentWindow) {
            frame.contentWindow.focus();
            frame.contentWindow.print();
            return;
          }
        } catch (printErr) {
          console.warn('Iframe print note:', printErr);
        }
        const win = window.open('', '_blank');
        if (win) {
          win.document.open();
          win.document.write(this.buildPrintableHtml(order));
          win.document.close();
          win.focus();
          win.print();
        }
      };
    }

    const htmlBtn = document.getElementById('inline-receipt-download-html');
    if (htmlBtn) {
      htmlBtn.onclick = () => {
        const printable = this.buildPrintableHtml(order);
        const blob = new Blob([printable], { type: 'text/html;charset=utf-8' });
        this.triggerBlobDownload(blob, `Invoice-${order.orderId}.html`);
      };
    }

    overlay.classList.add('active');
  },

  openPrintableInvoice: function(order) {
    return this.downloadPdfInvoice(order);
  }
};

if (typeof window !== 'undefined') {
  window.InvoiceManager = InvoiceManager;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = InvoiceManager;
}
