// Authoritative Frontend Price Calculator (mirrors backend validation rules)

export const INSURANCE_PER_PERSON = 499;
export const GST_RATE = 0.12;
export const SERVICE_FEE = 350;

export const PROMO_CODES = {
  WELCOME500: { amount: 500, label: 'Welcome discount (₹500 off)' },
  TRAVEL500: { amount: 500, label: 'Travelora saver (₹500 off)' },
  EXPLORE500: { amount: 500, label: 'Explore discount (₹500 off)' },
  TRAVEL1000: { amount: 1000, label: 'Super Deal (₹1,000 off)' },
  FIRST1000: { amount: 1000, label: 'First trip offer (₹1,000 off)' },
};

export const calculateBookingPrice = ({
  basePrice = 0,
  travellerCount = 1,
  roomUpgrade = 0,
  appliedDiscount = 0,
  insuranceSelected = false,
}) => {
  const safeBase = Math.max(0, Number(basePrice) || 0);
  const safeCount = Math.max(1, Math.floor(Number(travellerCount) || 1));
  const safeUpgrade = Math.max(0, Number(roomUpgrade) || 0);

  const baseSubtotal = Math.round(safeBase * safeCount);
  const roomCost = Math.round(safeUpgrade * safeCount);
  const insuranceCost = insuranceSelected ? INSURANCE_PER_PERSON * safeCount : 0;

  const subtotal = baseSubtotal + roomCost + insuranceCost;
  const taxes = Math.round(subtotal * GST_RATE);
  const serviceFee = SERVICE_FEE;
  const discount = Math.max(0, Math.min(Math.round(Number(appliedDiscount) || 0), subtotal));

  const total = Math.max(0, subtotal + taxes + serviceFee - discount);

  return {
    basePrice: safeBase,
    travellerCount: safeCount,
    baseSubtotal,
    roomCost,
    insuranceCost,
    subtotal,
    taxes,
    serviceFee,
    discount,
    total,
  };
};