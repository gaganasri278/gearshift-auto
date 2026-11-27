import api from './api';

export const serviceCatalogService = {
  listCategories: async () => {
    const resp = await api.get('/services/categories');
    return resp.data;
  },

  listServices: async (categoryId = null) => {
    const url = categoryId ? `/services?category_id=${categoryId}` : '/services';
    const resp = await api.get(url);
    return resp.data;
  },
};
