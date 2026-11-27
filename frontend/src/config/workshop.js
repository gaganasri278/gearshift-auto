// Centralized configurable workshop information
export const WORKSHOP_CONFIG = {
  name: 'GearShift Auto Service Centre',
  // Workshop hotline: null by default if not a verified telephone number
  phone: import.meta.env.VITE_WORKSHOP_PHONE || null,
  supportEmail: import.meta.env.VITE_WORKSHOP_EMAIL || 'service@gearshiftauto.in',
  operatingHours: 'Monday – Saturday: 8:00 AM – 7:00 PM IST',
  bayAddress: 'GearShift Auto Bay #4, Industrial Area, Bangalore 560034',
};
