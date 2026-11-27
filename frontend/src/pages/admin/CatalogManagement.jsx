import React, { useState, useEffect } from 'react';
import { adminService } from '../../services/adminService';
import { useToast } from '../../context/ToastContext';
import ConfirmationModal from '../../components/common/ConfirmationModal';
import { formatINR } from '../../utils/currency';
import { 
  Tag, 
  Plus, 
  Edit3, 
  Trash2, 
  Search, 
  Filter, 
  Layers, 
  Wrench, 
  Clock, 
  IndianRupee, 
  X, 
  AlertCircle,
  CheckCircle2,
  ShieldCheck
} from 'lucide-react';

export default function CatalogManagement() {
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState('services'); // 'services' | 'categories'

  // Data states
  const [services, setServices] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  // Service Modal State
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [serviceFormData, setServiceFormData] = useState({
    name: '',
    category_id: '',
    base_price: '',
    estimated_hours: 1.0,
    description: '',
    is_active: true
  });
  const [submittingService, setSubmittingService] = useState(false);
  const [serviceErrors, setServiceErrors] = useState([]);

  // Category Modal State
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [categoryFormData, setCategoryFormData] = useState({
    name: '',
    description: '',
    icon_name: 'Wrench',
    is_active: true
  });
  const [submittingCategory, setSubmittingCategory] = useState(false);
  const [categoryErrors, setCategoryErrors] = useState([]);

  // Delete Confirm State
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'service' | 'category', item }
  const [deleting, setDeleting] = useState(false);

  const fetchCatalogData = async () => {
    setLoading(true);
    try {
      const [catsRes, srvsRes] = await Promise.all([
        adminService.getCategories(),
        adminService.getServices()
      ]);
      setCategories(catsRes.data || []);
      setServices(srvsRes.data || []);
    } catch (err) {
      addToast(err.message || 'Failed to load catalog data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCatalogData();
  }, []);

  // Filtered services
  const filteredServices = services.filter((s) => {
    const matchesSearch = !search || s.name.toLowerCase().includes(search.toLowerCase()) || 
      (s.description && s.description.toLowerCase().includes(search.toLowerCase()));
    const matchesCat = categoryFilter === 'all' || s.category_id === parseInt(categoryFilter);
    return matchesSearch && matchesCat;
  });

  // Service Handlers
  const openAddServiceModal = () => {
    setEditingService(null);
    setServiceFormData({
      name: '',
      category_id: categories[0]?.id || '',
      base_price: '',
      estimated_hours: 1.5,
      description: '',
      is_active: true
    });
    setServiceErrors([]);
    setServiceModalOpen(true);
  };

  const openEditServiceModal = (s) => {
    setEditingService(s);
    setServiceFormData({
      name: s.name,
      category_id: s.category_id,
      base_price: s.base_price,
      estimated_hours: s.estimated_hours,
      description: s.description || '',
      is_active: s.is_active
    });
    setServiceErrors([]);
    setServiceModalOpen(true);
  };

  const handleSaveService = async (e) => {
    e.preventDefault();
    setSubmittingService(true);
    setServiceErrors([]);

    const priceNum = parseFloat(serviceFormData.base_price);
    if (isNaN(priceNum) || priceNum < 0) {
      setServiceErrors(['Base price must be a valid non-negative number in INR (₹).']);
      setSubmittingService(false);
      return;
    }

    try {
      const payload = {
        ...serviceFormData,
        base_price: priceNum,
        category_id: parseInt(serviceFormData.category_id)
      };

      if (editingService) {
        await adminService.updateService(editingService.id, payload);
        addToast(`Service '${payload.name}' updated successfully!`, 'success');
      } else {
        await adminService.createService(payload);
        addToast(`Service '${payload.name}' added to catalog!`, 'success');
      }
      setServiceModalOpen(false);
      fetchCatalogData();
    } catch (err) {
      setServiceErrors([err.message || 'Failed to save service.']);
    } finally {
      setSubmittingService(false);
    }
  };

  // Category Handlers
  const openAddCategoryModal = () => {
    setEditingCategory(null);
    setCategoryFormData({
      name: '',
      description: '',
      icon_name: 'Wrench',
      is_active: true
    });
    setCategoryErrors([]);
    setCategoryModalOpen(true);
  };

  const openEditCategoryModal = (c) => {
    setEditingCategory(c);
    setCategoryFormData({
      name: c.name,
      description: c.description || '',
      icon_name: c.icon_name || 'Wrench',
      is_active: c.is_active
    });
    setCategoryErrors([]);
    setCategoryModalOpen(true);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    setSubmittingCategory(true);
    setCategoryErrors([]);

    try {
      if (editingCategory) {
        await adminService.updateCategory(editingCategory.id, categoryFormData);
        addToast(`Category '${categoryFormData.name}' updated!`, 'success');
      } else {
        await adminService.createCategory(categoryFormData);
        addToast(`Category '${categoryFormData.name}' created!`, 'success');
      }
      setCategoryModalOpen(false);
      fetchCatalogData();
    } catch (err) {
      setCategoryErrors([err.message || 'Failed to save category.']);
    } finally {
      setSubmittingCategory(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'service') {
        await adminService.deleteService(deleteTarget.item.id);
        addToast(`Service '${deleteTarget.item.name}' deactivated.`, 'success');
      } else if (deleteTarget.type === 'category') {
        const res = await adminService.deleteCategory(deleteTarget.item.id);
        addToast(res.message || 'Category deleted.', 'success');
      }
      setDeleteTarget(null);
      fetchCatalogData();
    } catch (err) {
      addToast(err.message || 'Deletion failed.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-semibold mb-2">
            <Tag className="w-3.5 h-3.5" />
            <span>Pricing & Catalog Hub</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Service Catalog & Pricing
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Configure workshop offerings, labor duration, categories, and base pricing in Indian Rupees (₹).
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'services' ? (
            <button
              onClick={openAddServiceModal}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Service</span>
            </button>
          ) : (
            <button
              onClick={openAddCategoryModal}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              <span>Add Category</span>
            </button>
          )}
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('services')}
          className={`flex items-center gap-2 px-5 py-3 text-xs font-bold border-b-2 transition -mb-px ${
            activeTab === 'services'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Wrench className="w-4 h-4" />
          <span>Services & Pricing ({services.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('categories')}
          className={`flex items-center gap-2 px-5 py-3 text-xs font-bold border-b-2 transition -mb-px ${
            activeTab === 'categories'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Categories ({categories.length})</span>
        </button>
      </div>

      {/* Tab 1: Services List */}
      {activeTab === 'services' && (
        <div className="space-y-4">
          {/* Toolbar */}
          <div className="p-4 rounded-xl bg-white border border-slate-200/80 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
              <input
                type="text"
                placeholder="Search services by title or description..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Services Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            {loading ? (
              <div className="py-20 text-center text-xs text-slate-400">Loading catalog services...</div>
            ) : filteredServices.length === 0 ? (
              <div className="py-16 text-center p-8">
                <Tag className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h3 className="text-sm font-bold text-slate-800">No services found</h3>
                <p className="text-xs text-slate-500 mt-1">No services matched your filter.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200/80 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                      <th className="py-3 px-4">Service Name & Scope</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Est. Duration</th>
                      <th className="py-3 px-4">Base Price (INR)</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredServices.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/60 transition">
                        <td className="py-3.5 px-4">
                          <span className="font-bold text-slate-900 block">{s.name}</span>
                          <span className="text-[11px] text-slate-500 line-clamp-1">{s.description || 'Standard repair procedure.'}</span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                            {s.category_name || 'General'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 font-medium">
                          ~{s.estimated_hours} hrs
                        </td>
                        <td className="py-3.5 px-4 font-black text-slate-900 text-sm font-mono">
                          {formatINR(s.base_price)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            s.is_active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${s.is_active ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                            {s.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-2">
                          <button
                            onClick={() => openEditServiceModal(s)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition"
                          >
                            Edit
                          </button>
                          {s.is_active && (
                            <button
                              onClick={() => setDeleteTarget({ type: 'service', item: s })}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold transition"
                            >
                              Deactivate
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Categories List */}
      {activeTab === 'categories' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((c) => (
            <div key={c.id} className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Layers className="w-5 h-5" />
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    c.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                  }`}>
                    {c.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <h3 className="font-bold text-slate-900 text-sm">{c.name}</h3>
                <p className="text-xs text-slate-500 mt-1 line-clamp-2">{c.description || 'Service category group.'}</p>
                <div className="mt-3 inline-block px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-100 text-[11px] font-bold text-slate-600">
                  {c.services_count || 0} services linked
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-end gap-2 text-xs">
                <button
                  onClick={() => openEditCategoryModal(c)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition"
                >
                  Edit
                </button>
                <button
                  onClick={() => setDeleteTarget({ type: 'category', item: c })}
                  className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold transition"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Service Modal */}
      {serviceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <h3 className="text-sm font-bold text-slate-900">
                {editingService ? `Edit Service: ${editingService.name}` : 'Add Service to Catalog'}
              </h3>
              <button
                onClick={() => setServiceModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="p-6 space-y-4 text-xs">
              {serviceErrors.length > 0 && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{serviceErrors[0]}</span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Service Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Brake Fluid Flush & Bleed"
                  value={serviceFormData.name}
                  onChange={(e) => setServiceFormData({ ...serviceFormData, name: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Category *</label>
                  <select
                    value={serviceFormData.category_id}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, category_id: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Base Price (INR ₹) *</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    placeholder="1499"
                    value={serviceFormData.base_price}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, base_price: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Estimated Duration (Hours)</label>
                  <input
                    type="number"
                    min={0.5}
                    step="0.5"
                    value={serviceFormData.estimated_hours}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, estimated_hours: parseFloat(e.target.value) || 1.0 })}
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Catalog Status</label>
                  <select
                    value={serviceFormData.is_active ? 'active' : 'inactive'}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, is_active: e.target.value === 'active' })}
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  >
                    <option value="active">Active (Available for booking)</option>
                    <option value="inactive">Inactive (Hidden from booking)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Service Description & Checklist</label>
                <textarea
                  rows={3}
                  placeholder="Details on what this service package includes..."
                  value={serviceFormData.description}
                  onChange={(e) => setServiceFormData({ ...serviceFormData, description: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setServiceModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-800 font-semibold transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingService}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs transition disabled:opacity-50"
                >
                  {submittingService ? 'Saving...' : editingService ? 'Update Service' : 'Add Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Category Modal */}
      {categoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <h3 className="text-sm font-bold text-slate-900">
                {editingCategory ? `Edit Category: ${editingCategory.name}` : 'New Service Category'}
              </h3>
              <button
                onClick={() => setCategoryModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="p-6 space-y-4 text-xs">
              {categoryErrors.length > 0 && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{categoryErrors[0]}</span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Category Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Brake Services & Diagnostics"
                  value={categoryFormData.name}
                  onChange={(e) => setCategoryFormData({ ...categoryFormData, name: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  placeholder="Category scope and overview..."
                  value={categoryFormData.description}
                  onChange={(e) => setCategoryFormData({ ...categoryFormData, description: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-800 font-semibold transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCategory}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs transition disabled:opacity-50"
                >
                  {submittingCategory ? 'Saving...' : editingCategory ? 'Update Category' : 'Create Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={deleteTarget?.type === 'category' ? 'Delete Category' : 'Deactivate Service'}
        message={`Are you sure you want to remove or deactivate '${deleteTarget?.item.name}'? Existing bookings using this service will preserve their locked price snapshots.`}
        confirmText="Confirm"
        variant="danger"
        isLoading={deleting}
      />
    </div>
  );
}
