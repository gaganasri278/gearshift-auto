import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { vehicleService } from '../../services/vehicleService';
import { useToast } from '../../context/ToastContext';
import ConfirmationModal from '../../components/common/ConfirmationModal';
import { 
  Car, 
  Plus, 
  Edit3, 
  Trash2, 
  Gauge, 
  Fuel, 
  Hash, 
  Calendar, 
  X, 
  AlertCircle,
  CheckCircle2,
  CalendarClock,
  ShieldCheck,
  ChevronRight,
  History,
  FileText,
  Clock,
  Wrench
} from 'lucide-react';
import { formatINR } from '../../utils/currency';

export default function MyVehicles() {
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState(null);
  const [deleteConfirmVehicle, setDeleteConfirmVehicle] = useState(null);
  const [mileageModalVehicle, setMileageModalVehicle] = useState(null);
  const [newMileage, setNewMileage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState([]);

  // Vehicle History Modal State
  const [historyVehicle, setHistoryVehicle] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyData, setHistoryData] = useState(null);

  const { addToast } = useToast();

  const [formData, setFormData] = useState({
    license_plate: '',
    make: '',
    model: '',
    year: new Date().getFullYear(),
    current_mileage: 0,
    fuel_type: 'petrol',
    vin: '',
  });

  const fetchVehicles = async () => {
    setLoading(true);
    try {
      const res = await vehicleService.list();
      setVehicles(res.data || []);
    } catch (err) {
      addToast(err.message || 'Failed to load vehicles', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVehicles();
  }, []);

  const openAddModal = () => {
    setEditingVehicle(null);
    setFormData({
      license_plate: '',
      make: '',
      model: '',
      year: new Date().getFullYear(),
      current_mileage: 0,
      fuel_type: 'petrol',
      vin: '',
    });
    setFormErrors([]);
    setModalOpen(true);
  };

  const openHistoryModal = async (v) => {
    setHistoryVehicle(v);
    setHistoryLoading(true);
    setHistoryData(null);
    try {
      const res = await vehicleService.getServiceHistory(v.id);
      if (res.success) {
        setHistoryData(res.data);
      }
    } catch (err) {
      addToast(err.message || 'Failed to load vehicle history.', 'error');
    } finally {
      setHistoryLoading(false);
    }
  };

  const openEditModal = (v) => {
    setEditingVehicle(v);
    setFormData({
      license_plate: v.license_plate,
      make: v.make,
      model: v.model,
      year: v.year,
      current_mileage: v.current_mileage,
      fuel_type: v.fuel_type,
      vin: v.vin || '',
    });
    setFormErrors([]);
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormErrors([]);

    try {
      if (editingVehicle) {
        if (parseInt(formData.current_mileage, 10) < (editingVehicle.current_mileage || 0)) {
          setFormErrors([
            `Odometer reading cannot be decreased below previous recorded mileage (${(editingVehicle.current_mileage || 0).toLocaleString()} km).`
          ]);
          setSubmitting(false);
          return;
        }
        await vehicleService.update(editingVehicle.id, formData);
        addToast(`Vehicle ${formData.license_plate} updated successfully!`, 'success');
      } else {
        await vehicleService.create(formData);
        addToast(`Vehicle ${formData.license_plate} registered successfully!`, 'success');
      }
      setModalOpen(false);
      fetchVehicles();
    } catch (err) {
      if (err.data?.details) {
        setFormErrors(err.data.details);
      } else {
        setFormErrors([err.message || 'Failed to save vehicle.']);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirmVehicle) return;
    setSubmitting(true);
    try {
      await vehicleService.delete(deleteConfirmVehicle.id);
      addToast(`Vehicle ${deleteConfirmVehicle.license_plate} deleted successfully.`, 'success');
      setDeleteConfirmVehicle(null);
      fetchVehicles();
    } catch (err) {
      addToast(err.message || 'Cannot delete vehicle with active booking records.', 'error');
      setDeleteConfirmVehicle(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateMileage = async (e) => {
    e.preventDefault();
    if (!mileageModalVehicle) return;
    const mileageNum = parseInt(newMileage, 10);
    if (isNaN(mileageNum) || mileageNum < 0) {
      addToast('Please enter a valid mileage in km.', 'error');
      return;
    }
    if (mileageNum < (mileageModalVehicle.current_mileage || 0)) {
      addToast(
        `Odometer reading cannot be decreased below previous reading (${(mileageModalVehicle.current_mileage || 0).toLocaleString()} km).`,
        'error'
      );
      return;
    }
    setSubmitting(true);
    try {
      await vehicleService.update(mileageModalVehicle.id, {
        ...mileageModalVehicle,
        current_mileage: mileageNum,
      });
      addToast(`Mileage updated to ${mileageNum.toLocaleString()} km!`, 'success');
      setMileageModalVehicle(null);
      fetchVehicles();
    } catch (err) {
      addToast(err.message || 'Failed to update mileage.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-2">
            <Car className="w-3.5 h-3.5" />
            <span>Customer Vehicle Registry</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            My Registered Vehicles
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Maintain vehicle specifications, current mileage, and schedule workshop visits.
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition active:scale-[0.98] self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Vehicle</span>
        </button>
      </div>

      {/* Vehicle Grid */}
      {loading ? (
        <div className="py-16 text-center text-sm text-slate-400 bg-white rounded-2xl border border-slate-200">
          Loading your garage...
        </div>
      ) : vehicles.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-2xl border-2 border-dashed border-slate-200 p-8">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 mx-auto flex items-center justify-center mb-4">
            <Car className="w-8 h-8" />
          </div>
          <h3 className="text-base font-bold text-slate-900">No vehicles registered yet</h3>
          <p className="text-sm text-slate-500 mt-1.5 max-w-sm mx-auto">
            Add your car details including license plate, make, model and mileage to start scheduling service appointments.
          </p>
          <button
            onClick={openAddModal}
            className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Vehicle Now</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {vehicles.map((v) => (
            <div
              key={v.id}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-sm hover:border-slate-300 hover:shadow-md transition flex flex-col justify-between overflow-hidden"
            >
              <div className="p-5 space-y-4">
                {/* Card Header with Plate */}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="font-mono text-xs font-black tracking-wider text-slate-900 bg-slate-100 border border-slate-200 px-3 py-1 rounded-lg inline-block">
                      {v.license_plate}
                    </span>
                    <h3 className="text-lg font-bold text-slate-900 mt-2">
                      {v.make} {v.model}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openHistoryModal(v)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                      title="View complete service history"
                    >
                      <History className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        setMileageModalVehicle(v);
                        setNewMileage(v.current_mileage || '');
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                      title="Update odometer mileage"
                    >
                      <Gauge className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => openEditModal(v)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                      title="Edit vehicle"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteConfirmVehicle(v)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                      title="Delete vehicle"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Specs List */}
                <div className="grid grid-cols-2 gap-2.5 py-3 border-y border-slate-100 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Year {v.year}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Fuel className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="capitalize">{v.fuel_type}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Gauge className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{v.current_mileage ? `${Number(v.current_mileage).toLocaleString()} km` : '0 km'}</span>
                  </div>
                  <div className="flex items-center gap-2 overflow-hidden">
                    <Hash className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate font-mono text-[11px]" title={v.vin || 'N/A'}>
                      {v.vin ? `VIN: ${v.vin}` : 'No VIN'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Bar */}
              <div className="p-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Service Status: Ready</span>
                <Link
                  to={`/book?vehicle_id=${v.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition"
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span>Schedule Service</span>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Vehicle Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Car className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingVehicle ? 'Edit Vehicle Details' : 'Register New Vehicle'}
                </h3>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formErrors.length > 0 && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  <div className="flex items-center gap-2 font-semibold mb-1">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>Please correct the following errors:</span>
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 pl-1">
                    {formErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700">
                    License Plate / Registration No. *
                  </label>
                  <span className="text-[11px] text-blue-600 font-medium">Indian Format (RTO)</span>
                </div>
                <input
                  type="text"
                  required
                  placeholder="e.g. KA-05-MJ-9921 or MH-02-CB-1234"
                  value={formData.license_plate}
                  onChange={(e) => setFormData({ ...formData, license_plate: e.target.value.toUpperCase() })}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 font-mono text-sm uppercase placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Enter valid state code & series (e.g., DL-01-AB-1234, MH-12-DE-5678, KA-03-HA-4321).
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Make / Brand *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Toyota"
                    value={formData.make}
                    onChange={(e) => setFormData({ ...formData, make: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Model *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Camry"
                    value={formData.model}
                    onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Year *</label>
                  <input
                    type="number"
                    required
                    min={1970}
                    max={new Date().getFullYear() + 1}
                    value={formData.year}
                    onChange={(e) => setFormData({ ...formData, year: parseInt(e.target.value) || '' })}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Fuel Type *</label>
                  <select
                    value={formData.fuel_type}
                    onChange={(e) => setFormData({ ...formData, fuel_type: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  >
                    <option value="petrol">Petrol</option>
                    <option value="diesel">Diesel</option>
                    <option value="electric">Electric</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="cng">CNG</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Mileage (km)</label>
                  <input
                    type="number"
                    min={0}
                    value={formData.current_mileage}
                    onChange={(e) => setFormData({ ...formData, current_mileage: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">VIN (Optional)</label>
                <input
                  type="text"
                  placeholder="17-character VIN"
                  value={formData.vin}
                  onChange={(e) => setFormData({ ...formData, vin: e.target.value.toUpperCase() })}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 font-mono text-sm uppercase placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-800 text-sm font-semibold transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : editingVehicle ? 'Update Vehicle' : 'Register Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Mileage Update Modal */}
      {mileageModalVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Gauge className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Update Odometer</h3>
                  <p className="text-[11px] text-slate-500 font-mono">{mileageModalVehicle.license_plate}</p>
                </div>
              </div>
              <button
                onClick={() => setMileageModalVehicle(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateMileage} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Current Odometer Reading (km) *
                </label>
                <input
                  type="number"
                  min={mileageModalVehicle?.current_mileage || 0}
                  required
                  placeholder="e.g. 45200"
                  value={newMileage}
                  onChange={(e) => setNewMileage(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  autoFocus
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Keeping your mileage updated ensures accurate service interval recommendations.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setMileageModalVehicle(null)}
                  className="px-3 py-1.5 rounded-lg text-slate-600 hover:text-slate-800 text-xs font-semibold transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition disabled:opacity-50"
                >
                  {submitting ? 'Updating...' : 'Save Odometer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!deleteConfirmVehicle}
        onClose={() => setDeleteConfirmVehicle(null)}
        onConfirm={handleDelete}
        title="Delete Vehicle"
        message={`Are you sure you want to remove ${deleteConfirmVehicle?.license_plate} (${deleteConfirmVehicle?.make} ${deleteConfirmVehicle?.model}) from your profile? Vehicles with active service bookings cannot be deleted.`}
        confirmText="Yes, Delete Vehicle"
        variant="danger"
        isLoading={submitting}
      />

      {/* Vehicle Maintenance History Modal */}
      {historyVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Maintenance History: {historyVehicle.make} {historyVehicle.model}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-mono">
                    Plate: {historyVehicle.license_plate} &bull; Odometer: {historyVehicle.current_mileage?.toLocaleString()} km
                  </p>
                </div>
              </div>
              <button
                onClick={() => setHistoryVehicle(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {historyLoading ? (
                <div className="py-12 text-center text-slate-500 text-xs">
                  <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
                  <span>Loading verified service records...</span>
                </div>
              ) : !historyData || historyData.history.length === 0 ? (
                <div className="py-12 text-center text-slate-400 space-y-2">
                  <Wrench className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="text-xs font-semibold text-slate-600">No completed service records yet</p>
                  <p className="text-[11px] text-slate-400">Completed jobs and paid invoices for this vehicle will appear here automatically.</p>
                </div>
              ) : (
                <>
                  {/* Summary Metric Chips */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 bg-blue-50 border border-blue-100 rounded-xl">
                      <span className="block text-[10px] font-bold text-blue-600 uppercase">Completed Services</span>
                      <span className="text-lg font-extrabold text-blue-900">{historyData.total_services_completed}</span>
                    </div>
                    <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl">
                      <span className="block text-[10px] font-bold text-emerald-600 uppercase">Total Lifetime Spend</span>
                      <span className="text-lg font-extrabold text-emerald-900">{formatINR(historyData.total_expenditure)}</span>
                    </div>
                  </div>

                  {/* Chronological Service Events */}
                  <div className="space-y-3">
                    {historyData.history.map((record) => (
                      <div key={record.job_card_id} className="p-4 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-700">
                              {record.job_card_number}
                            </span>
                            <span className="text-xs font-bold text-slate-800">
                              {record.service_date || 'Service Event'}
                            </span>
                          </div>
                          {record.invoice && (
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              record.invoice.payment_status === 'paid' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}>
                              {record.invoice.payment_status.toUpperCase()} ({formatINR(record.invoice.total_amount)})
                            </span>
                          )}
                        </div>

                        {/* Services performed */}
                        {record.services.length > 0 && (
                          <div className="text-xs text-slate-600">
                            <span className="font-semibold text-slate-700">Packages: </span>
                            {record.services.map(s => s.name).join(', ')}
                          </div>
                        )}

                        {/* Parts replaced */}
                        {record.parts.length > 0 && (
                          <div className="text-xs text-slate-600">
                            <span className="font-semibold text-slate-700">Replaced Parts: </span>
                            {record.parts.map(p => `${p.part_name} (${p.quantity}x)`).join(', ')}
                          </div>
                        )}

                        {/* Mechanic & Odometer */}
                        <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                          <span>Tech: {record.mechanic_name}</span>
                          <span>Odometer: {record.odometer_reading ? `${record.odometer_reading.toLocaleString()} km` : 'Recorded'}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setHistoryVehicle(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition"
              >
                Close History
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
