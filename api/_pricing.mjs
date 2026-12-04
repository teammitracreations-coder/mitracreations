/**
 * Shared product catalog, coupon rules, and server-side total calculation.
 */

export const PRODUCTS = {
  shivsmaran: { name: "Shivsmaran Desk Calendar", price: 249 },
  shambhusmaran: { name: "Shambhusmaran Desk Calendar", price: 249 },
  combo: { name: "Shivsmaran + Shambhusmaran Combo", price: 479 }
};

export const COUPONS = {
  SWARAJYA10: { type: "percentage", value: 10 },
  MITRA50: { type: "flat", value: 50, minSubtotal: 249 },
  SHAMBHU15: { type: "percentage", value: 15 }
};

export const SHIPPING = {
  maharashtra: 30,
  otherState: 50
};

export function normalizeState(state) {
  return String(state || "Maharashtra").trim().toLowerCase();
}

export function getShippingFee(state) {
  return normalizeState(state) === "maharashtra" ? SHIPPING.maharashtra : SHIPPING.otherState;
}

/**
 * Computes authoritative order totals in INR from product quantities and coupon code.
 */
export function computeOrderTotals({ shivsmaranQty, shambhusmaranQty, comboQty, couponCode, state }) {
  const shivQty = Math.max(0, parseInt(shivsmaranQty, 10) || 0);
  const shambhuQty = Math.max(0, parseInt(shambhusmaranQty, 10) || 0);
  const normalizedComboQty = Math.max(0, parseInt(comboQty, 10) || 0);
  const subtotal =
    shivQty * PRODUCTS.shivsmaran.price +
    shambhuQty * PRODUCTS.shambhusmaran.price +
    normalizedComboQty * PRODUCTS.combo.price;

  if (subtotal <= 0) {
    return {
      shivQty,
      shambhuQty,
      comboQty: normalizedComboQty,
      totalItems: 0,
      subtotal: 0,
      discountAmount: 0,
      shippingFee: 0,
      totalAmount: 0,
      appliedCoupon: "None"
    };
  }

  const normalizedCode = String(couponCode || "").trim().toUpperCase();
  const coupon = normalizedCode ? COUPONS[normalizedCode] : null;
  let discountAmount = 0;
  let appliedCoupon = "None";

  if (coupon && (!coupon.minSubtotal || subtotal >= coupon.minSubtotal)) {
    discountAmount =
      coupon.type === "percentage"
        ? Math.round((subtotal * coupon.value) / 100)
        : Math.min(subtotal, coupon.value);
    appliedCoupon = normalizedCode;
  }

  const shippingFee = getShippingFee(state);
  const totalAmount = Math.max(1, subtotal - discountAmount + shippingFee);
  return {
    shivQty,
    shambhuQty,
    comboQty: normalizedComboQty,
    totalItems: shivQty + shambhuQty + (normalizedComboQty * 2),
    subtotal,
    discountAmount,
    shippingFee,
    totalAmount,
    appliedCoupon
  };
}
