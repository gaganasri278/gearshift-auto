import api from './api';

export const invoiceService = {
  /**
   * List invoices (customer sees own, staff/admin sees workshop-wide)
   */
  getInvoices: async (params = {}) => {
    const response = await api.get('/invoices', { params });
    return response.data;
  },

  /**
   * Get invoice details by ID
   */
  getInvoice: async (id) => {
    const response = await api.get(`/invoices/${id}`);
    return response.data;
  },

  /**
   * Download or view Invoice PDF as a Blob
   */
  downloadInvoicePdf: async (id, invoiceNumber = 'invoice') => {
    const token = localStorage.getItem('access_token');
    const response = await api.get(`/invoices/${id}/pdf`, {
      responseType: 'blob',
    });

    const blob = new Blob([response.data], { type: 'application/pdf' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Invoice-${invoiceNumber}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.parentNode.removeChild(link);
    window.URL.revokeObjectURL(url);
    return true;
  },

  /**
   * Preview draft charges for a completed job card before issuing invoice
   */
  previewInvoiceCharges: async (jobCardId) => {
    const response = await api.get(`/invoices/preview/${jobCardId}`);
    return response.data;
  },

  /**
   * Formally generate and issue an invoice for a completed job card (staff/admin)
   */
  generateInvoice: async (payload) => {
    const response = await api.post('/invoices/generate', payload);
    return response.data;
  },

  /**
   * Create payment gateway order for an unpaid invoice
   */
  createPaymentOrder: async (invoiceId) => {
    const response = await api.post(`/invoices/${invoiceId}/payments/order`);
    return response.data;
  },

  /**
   * Verify completed payment signature
   */
  verifyPayment: async (payload) => {
    const response = await api.post('/invoices/payments/verify', payload);
    return response.data;
  },

  /**
   * Record authorized offline payment (cash, workshop POS, direct UPI)
   */
  recordOfflinePayment: async (invoiceId, payload) => {
    const response = await api.post(`/invoices/${invoiceId}/payments/record-offline`, payload);
    return response.data;
  },

  /**
   * List payment records
   */
  getPayments: async (params = {}) => {
    const response = await api.get('/invoices/payments', { params });
    return response.data;
  },

  // Admin invoice endpoints
  getAdminInvoices: async (params = {}) => {
    const response = await api.get('/admin/invoices', { params });
    return response.data;
  },

  getAdminInvoiceDetail: async (id) => {
    const response = await api.get(`/admin/invoices/${id}`);
    return response.data;
  },

  cancelAdminInvoice: async (id, reason) => {
    const response = await api.patch(`/admin/invoices/${id}/status`, {
      status: 'cancelled',
      reason,
    });
    return response.data;
  },

  getAdminPayments: async (params = {}) => {
    const response = await api.get('/admin/payments', { params });
    return response.data;
  },
};

export default invoiceService;
