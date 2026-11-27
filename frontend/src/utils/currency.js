/**
 * Currency Formatting Utility for Indian Rupee (INR)
 * Formats monetary amounts using the Indian locale (en-IN) and Indian numbering system:
 * Examples:
 *   formatINR(499)      => "₹499"
 *   formatINR(1499)     => "₹1,499"
 *   formatINR(12500)    => "₹12,500"
 *   formatINR(125000)   => "₹1,25,000"
 *   formatINR(1499.50)  => "₹1,499.50"
 */

export const formatINR = (amount, options = {}) => {
  const num = Number(amount);
  if (isNaN(num)) return '₹0';

  const hasPaise = num % 1 !== 0;
  const defaultOptions = {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: options.showDecimals !== undefined 
      ? (options.showDecimals ? 2 : 0) 
      : (hasPaise ? 2 : 0),
    ...options
  };

  return new Intl.NumberFormat('en-IN', defaultOptions).format(num);
};

export const formatCurrency = (amount, options = {}) => {
  return formatINR(amount, options);
};

export default formatINR;
