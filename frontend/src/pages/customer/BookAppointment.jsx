import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { vehicleService } from '../../services/vehicleService';
import { serviceCatalogService } from '../../services/serviceCatalogService';
import { bookingService } from '../../services/bookingService';
import { useToast } from '../../context/ToastContext';
import { formatINR } from '../../utils/currency';
import { 
  Car, 
  Wrench, 
  Calendar, 
  Clock, 
  FileCheck2, 
  CheckCircle2, 
  ArrowRight, 
  ArrowLeft, 
  Plus, 
  AlertCircle, 
  ShieldCheck, 
  Tag, 
  Activity, 
  Check,
  Copy,
  Printer,
  Search,
  Sparkles,
  Info,
  X,
  Gauge,
  Fuel
} from 'lucide-react';

const STEPS = [
  { id: 1, title: 'Vehicle', desc: 'Select car' },
  { id: 2, title: 'Services', desc: 'Choose repairs' },
  { id: 3, title: 'Date', desc: 'Preferred date' },
  { id: 4, title: 'Time Slot', desc: 'Available bay' },
  { id: 5, title: 'Review', desc: 'Price estimate' },
  { id: 6, title: 'Confirmed', desc: 'Booking voucher' },
];

export default function BookAppointment() {
  const [searchParams] = useSearchParams();
  const [currentStep, setCurrentStep] = useState(1);
  const [vehicles, setVehicles] = useState([]);
  const [services, setServices] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [serviceSearch, setServiceSearch] = useState('');
  const [slotsData, setSlotsData] = useState([]);

  // Selected Wizard State
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [selectedServices, setSelectedServices] = useState([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  
  // Inline Add Vehicle Modal State
  const [addVehicleOpen, setAddVehicleOpen] = useState(false);
  const [newVehicleForm, setNewVehicleForm] = useState({
    license_plate: '',
    make: '',
    model: '',
    year: new Date().getFullYear(),
    current_mileage: '',
    fuel_type: 'petrol',
    vin: ''
  });
  const [addingVehicle, setAddingVehicle] = useState(false);
  const [addVehicleErrors, setAddVehicleErrors] = useState([]);

  // API and Loading States
  const [loading, setLoading] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [error, setError] = useState(null);

  const { addToast } = useToast();
  const navigate = useNavigate();

  // Load vehicles and services catalog once on mount
  useEffect(() => {
    let isMounted = true;
    const initData = async () => {
      setLoading(true);
      try {
        const [vRes, sRes, cRes] = await Promise.all([
          vehicleService.list(),
          serviceCatalogService.listServices(),
          serviceCatalogService.listCategories(),
        ]);
        if (!isMounted) return;
        setVehicles(vRes.data || []);
        setServices(sRes.data || []);
        setCategories(cRes.data || []);
      } catch (err) {
        if (!isMounted) return;
        setError(err.message || 'Failed to load booking dependencies.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    initData();
    return () => {
      isMounted = false;
    };
  }, []);

  // Handle vehicle selection / pre-selection when vehicles list or query param changes
  // Separated from initial API fetching to avoid repeated network calls when query params change
  useEffect(() => {
    if (vehicles.length === 0) return;

    const paramVehicleId = searchParams.get('vehicle_id');
    if (paramVehicleId) {
      const matched = vehicles.find((v) => v.id === parseInt(paramVehicleId));
      if (matched) {
        setSelectedVehicle(matched);
        setCurrentStep(2); // Jump straight to service selection
        return;
      }
    }

    // Default to first vehicle if none currently selected
    setSelectedVehicle((prev) => prev || vehicles[0]);
  }, [searchParams, vehicles]);

  // Fetch slots whenever selectedDate changes
  useEffect(() => {
    if (!selectedDate) return;
    const fetchSlots = async () => {
      setLoadingSlots(true);
      setError(null);
      setSelectedSlot('');
      try {
        const res = await bookingService.getSlots(selectedDate);
        setSlotsData(res.slots || []);
      } catch (err) {
        setError(err.message || 'Failed to retrieve available slots.');
        setSlotsData([]);
      } finally {
        setLoadingSlots(false);
      }
    };
    fetchSlots();
  }, [selectedDate]);

  // Minimum date is today
  const todayStr = new Date().toISOString().split('T')[0];

  // Quick date pickers
  const setQuickDate = (daysAhead) => {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    setSelectedDate(d.toISOString().split('T')[0]);
  };

  // Helper toggle service selection
  const toggleService = (service) => {
    if (selectedServices.some((s) => s.id === service.id)) {
      setSelectedServices(selectedServices.filter((s) => s.id !== service.id));
    } else {
      setSelectedServices([...selectedServices, service]);
    }
  };

  // Pricing calculations
  const totalEstimatedCost = selectedServices.reduce((sum, s) => sum + Number(s.base_price), 0);
  const totalEstimatedHours = selectedServices.reduce((sum, s) => sum + Number(s.estimated_hours), 0);

  // Step Navigations
  const handleNext = () => {
    setError(null);
    if (currentStep === 1) {
      if (!selectedVehicle) {
        setError('Please select a vehicle to proceed.');
        return;
      }
    } else if (currentStep === 2) {
      if (selectedServices.length === 0) {
        setError('Please select at least one service package.');
        return;
      }
    } else if (currentStep === 3) {
      if (!selectedDate) {
        setError('Please choose an appointment date.');
        return;
      }
    } else if (currentStep === 4) {
      if (!selectedSlot) {
        setError('Please select an available workshop time slot.');
        return;
      }
    }
    setCurrentStep((prev) => Math.min(prev + 1, 6));
  };

  const handlePrev = () => {
    setError(null);
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  // Inline Quick Add Vehicle Submit
  const handleInlineAddVehicle = async (e) => {
    e.preventDefault();
    setAddingVehicle(true);
    setAddVehicleErrors([]);

    try {
      const res = await vehicleService.create({
        ...newVehicleForm,
        current_mileage: parseInt(newVehicleForm.current_mileage) || 0,
        year: parseInt(newVehicleForm.year) || new Date().getFullYear(),
      });
      addToast(`Vehicle ${newVehicleForm.license_plate} registered successfully!`, 'success');
      
      // Refresh vehicles and select the newly added vehicle
      const vListRes = await vehicleService.list();
      const updatedList = vListRes.data || [];
      setVehicles(updatedList);
      const newlyCreated = updatedList.find((v) => v.license_plate === newVehicleForm.license_plate) || res.data;
      setSelectedVehicle(newlyCreated);

      setAddVehicleOpen(false);
      setNewVehicleForm({
        license_plate: '',
        make: '',
        model: '',
        year: new Date().getFullYear(),
        current_mileage: '',
        fuel_type: 'petrol',
        vin: ''
      });
    } catch (err) {
      if (err.data?.details) {
        setAddVehicleErrors(err.data.details);
      } else {
        setAddVehicleErrors([err.message || 'Failed to register vehicle.']);
      }
    } finally {
      setAddingVehicle(false);
    }
  };

  // Submit Final Booking
  const handleConfirmBooking = async () => {
    setSubmitting(true);
    setError(null);

    const payload = {
      vehicle_id: selectedVehicle.id,
      service_ids: selectedServices.map((s) => s.id),
      scheduled_date: selectedDate,
      scheduled_slot: selectedSlot,
      customer_notes: customerNotes.trim(),
    };

    try {
      const res = await bookingService.create(payload);
      setConfirmedBooking(res.data);
      addToast(`Booking #${res.data.booking_number} confirmed!`, 'success');
      setCurrentStep(6);
    } catch (err) {
      const msg = err.data?.message || err.message || 'Failed to finalize appointment.';
      setError(msg);
      addToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Copy booking reference
  const handleCopyReference = () => {
    if (confirmedBooking?.booking_number) {
      navigator.clipboard.writeText(confirmedBooking.booking_number);
      setCopiedRef(true);
      addToast('Booking reference copied to clipboard!', 'info');
      setTimeout(() => setCopiedRef(false), 2000);
    }
  };

  // Filtered Services list with Category and Search
  const filteredServices = services.filter((s) => {
    const matchesCategory = selectedCategory ? s.category_id === selectedCategory : true;
    const matchesSearch = serviceSearch 
      ? s.name.toLowerCase().includes(serviceSearch.toLowerCase()) || 
        s.description.toLowerCase().includes(serviceSearch.toLowerCase())
      : true;
    return matchesCategory && matchesSearch;
  });

  if (loading) {
    return (
      <div className="py-24 text-center bg-white rounded-2xl border border-slate-200 shadow-sm max-w-4xl mx-auto">
        <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <div className="text-sm font-semibold text-slate-700">Loading authorized service catalog...</div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top Header Card */}
      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-2">
              <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
              <span>GearShift Certified Workshop Booking</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Book Vehicle Service
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Select your vehicle, choose maintenance packages, and reserve an authorized workshop service bay.
            </p>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 px-3.5 py-2 rounded-xl shrink-0">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>100% OEM Spare Parts Guarantee</span>
          </div>
        </div>

        {/* Step Progress Tracker */}
        <div className="mt-8 border-t border-slate-100 pt-6">
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {STEPS.map((s) => {
              const isPast = s.id < currentStep;
              const isCurrent = s.id === currentStep;
              return (
                <div key={s.id} className="flex flex-col items-center text-center">
                  <div
                    className={`
                      w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition mb-1.5
                      ${isCurrent ? 'bg-blue-600 text-white ring-4 ring-blue-100 shadow-sm' : ''}
                      ${isPast ? 'bg-emerald-600 text-white' : ''}
                      ${!isCurrent && !isPast ? 'bg-slate-100 text-slate-400' : ''}
                    `}
                  >
                    {isPast ? <Check className="w-4 h-4" /> : s.id}
                  </div>
                  <span className={`text-xs font-bold ${isCurrent ? 'text-blue-600' : isPast ? 'text-slate-800' : 'text-slate-400'}`}>
                    {s.title}
                  </span>
                  <span className="text-[10px] text-slate-400 hidden sm:inline">{s.desc}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1: Select Vehicle */}
      {currentStep === 1 && (
        <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Step 1: Choose Your Vehicle</h2>
              <p className="text-xs text-slate-500 mt-0.5">Which vehicle needs workshop service today?</p>
            </div>
            
            {/* Inline Quick Add Button */}
            <button
              onClick={() => setAddVehicleOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold transition self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Add Vehicle to Garage</span>
            </button>
          </div>

          {vehicles.length === 0 ? (
            <div className="py-12 text-center border-2 border-dashed border-slate-200 rounded-xl p-6">
              <Car className="w-12 h-12 text-slate-300 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-800">Your garage is empty</h3>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Add your vehicle details now to continue booking an appointment.
              </p>
              <button
                onClick={() => setAddVehicleOpen(true)}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition"
              >
                Add Your Vehicle Now
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {vehicles.map((v) => {
                const isSelected = selectedVehicle?.id === v.id;
                return (
                  <div
                    key={v.id}
                    onClick={() => setSelectedVehicle(v)}
                    className={`
                      p-4 rounded-xl border cursor-pointer transition flex items-center justify-between
                      ${isSelected ? 'border-blue-600 bg-blue-50/50 ring-2 ring-blue-500/20 shadow-xs' : 'border-slate-200 hover:border-slate-300 bg-white'}
                    `}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-black text-slate-900 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
                          {v.license_plate}
                        </span>
                        <span className="text-[10px] uppercase font-bold text-slate-500 px-2 py-0.5 rounded-full bg-slate-100">
                          {v.fuel_type}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 mt-1">
                        {v.make} {v.model}
                      </h4>
                      <p className="text-xs text-slate-500">
                        Year {v.year} • {Number(v.current_mileage || 0).toLocaleString()} km
                      </p>
                    </div>

                    <div className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${isSelected ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300'}`}>
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* STEP 2: Select Services */}
      {currentStep === 2 && (
        <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Step 2: Select Required Services</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                For: <strong className="text-slate-800">{selectedVehicle?.make} {selectedVehicle?.model} ({selectedVehicle?.license_plate})</strong>
              </p>
            </div>
            
            {/* Live Subtotal Pill */}
            <div className="text-xs font-semibold text-slate-700 bg-slate-100 px-3.5 py-1.5 rounded-xl border border-slate-200 flex items-center gap-2">
              <span>Selected: <strong className="text-blue-700 font-bold">{selectedServices.length}</strong></span>
              <span>•</span>
              <span>~{totalEstimatedHours} hrs</span>
              <span>•</span>
              <span className="text-slate-900 font-bold">{formatINR(totalEstimatedCost)}</span>
            </div>
          </div>

          {/* Search & Category Filter Toolbar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                placeholder="Search repairs or checks..."
                value={serviceSearch}
                onChange={(e) => setServiceSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex flex-wrap gap-1.5 w-full sm:w-auto">
              <button
                onClick={() => setSelectedCategory(null)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  selectedCategory === null ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All Packages
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedCategory(c.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    selectedCategory === c.id ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          {/* Services Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            {filteredServices.map((s) => {
              const isChecked = selectedServices.some((sel) => sel.id === s.id);
              return (
                <div
                  key={s.id}
                  onClick={() => toggleService(s)}
                  className={`
                    p-4 rounded-xl border cursor-pointer transition flex flex-col justify-between
                    ${isChecked ? 'border-blue-600 bg-blue-50/40 ring-2 ring-blue-500/20 shadow-xs' : 'border-slate-200 hover:border-slate-300 bg-white'}
                  `}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">{s.name}</h4>
                        <span className="text-[10px] text-blue-600 font-semibold bg-blue-50 px-2 py-0.5 rounded border border-blue-100 inline-block mt-1">
                          {s.category_name || 'Workshop Service'}
                        </span>
                      </div>
                      <div className={`w-5 h-5 rounded border shrink-0 flex items-center justify-center ${isChecked ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 bg-white'}`}>
                        {isChecked && <Check className="w-3.5 h-3.5" />}
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                      {s.description}
                    </p>

                    {/* Standard Inclusions Checklist */}
                    <div className="mt-3 space-y-1 text-[11px] text-slate-500">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span>Genuine OEM fluids & replacement parts</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span>Certified ASE technician labor included</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500 flex items-center gap-1 font-medium">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      ~{s.estimated_hours} hrs service bay
                    </span>
                    <span className="font-bold text-slate-900 text-base">
                      {formatINR(s.base_price)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 3: Select Date */}
      {currentStep === 3 && (
        <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Step 3: Appointment Date</h2>
            <p className="text-xs text-slate-500 mt-0.5">Select vehicle check-in date at our workshop.</p>
          </div>

          {/* Quick Date Shortcuts */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider block">
              Quick Selection:
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setQuickDate(0)}
                className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-blue-400 transition"
              >
                Today ({todayStr})
              </button>
              <button
                type="button"
                onClick={() => setQuickDate(1)}
                className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-blue-400 transition"
              >
                Tomorrow
              </button>
              <button
                type="button"
                onClick={() => setQuickDate(2)}
                className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-blue-400 transition"
              >
                In 2 Days
              </button>
            </div>
          </div>

          <div className="max-w-md space-y-3 pt-2">
            <label className="block text-xs font-bold text-slate-700">Specific Service Date *</label>
            <input
              type="date"
              min={todayStr}
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-white border border-slate-300 text-slate-900 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition shadow-xs"
            />
            <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-100 text-xs text-slate-600 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <strong className="text-slate-800">Workshop Operational Hours:</strong> Monday through Saturday, 08:00 AM – 07:00 PM. Sunday: Emergency breakdown intake only.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: Select Time Slot */}
      {currentStep === 4 && (
        <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Step 4: Select Service Bay Slot</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time bay availability for <span className="font-bold text-slate-800">{selectedDate}</span>
              </p>
            </div>
            {loadingSlots && <span className="text-xs text-blue-600 animate-pulse font-semibold">Updating bay occupancy...</span>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
            {slotsData.map((slot) => {
              const isSelected = selectedSlot === slot.slot;
              const isAvailable = slot.is_available !== undefined ? slot.is_available : (slot.available !== undefined ? slot.available : true);
              const remaining = slot.available_spots !== undefined ? slot.available_spots : (slot.remaining !== undefined ? slot.remaining : (slot.capacity - (slot.booked_count || 0)));
              const booked = slot.booked_count !== undefined ? slot.booked_count : (slot.booked || 0);

              return (
                <div
                  key={slot.slot}
                  onClick={() => isAvailable && setSelectedSlot(slot.slot)}
                  className={`
                    p-4 rounded-xl border transition flex flex-col justify-between
                    ${!isAvailable ? 'bg-slate-50 border-slate-200 opacity-50 cursor-not-allowed' : 'cursor-pointer hover:border-slate-300'}
                    ${isSelected && isAvailable ? 'border-blue-600 bg-blue-50/50 ring-2 ring-blue-500/20 shadow-xs' : 'bg-white'}
                  `}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-900">{slot.slot}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isAvailable
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {isAvailable ? `${remaining} bay${remaining !== 1 ? 's' : ''} left` : 'Fully Booked'}
                      </span>
                    </div>

                    {/* Visual Capacity Meter Bar */}
                    <div className="w-full bg-slate-100 rounded-full h-1.5 mt-3 overflow-hidden">
                      <div 
                        className={`h-full rounded-full ${remaining === 0 ? 'bg-rose-500' : remaining === 1 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                        style={{ width: `${Math.min(100, (booked / slot.capacity) * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="text-xs text-slate-500 mt-3 flex items-center justify-between">
                    <span>Capacity: {slot.capacity} bays</span>
                    <span className="font-mono text-[11px] text-slate-600 font-medium">
                      {booked}/{slot.capacity} occupied
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 5: Review & Cost Estimate */}
      {currentStep === 5 && (
        <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Step 5: Review & Cost Estimate</h2>
            <p className="text-xs text-slate-500 mt-0.5">Please review your service appointment specifications.</p>
          </div>

          {/* Vehicle & Schedule Summary Card */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div className="space-y-1">
              <span className="text-slate-400 uppercase font-bold text-[10px] tracking-wider block">Intake Vehicle</span>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                  {selectedVehicle?.license_plate}
                </span>
                <span className="font-bold text-slate-900 text-sm">
                  {selectedVehicle?.make} {selectedVehicle?.model}
                </span>
              </div>
              <span className="text-slate-500 block">
                Year {selectedVehicle?.year} • Mileage: {Number(selectedVehicle?.current_mileage || 0).toLocaleString()} km • {selectedVehicle?.fuel_type}
              </span>
            </div>

            <div className="space-y-1">
              <span className="text-slate-400 uppercase font-bold text-[10px] tracking-wider block">Confirmed Bay Schedule</span>
              <span className="font-bold text-slate-900 text-sm block">
                {selectedDate}
              </span>
              <span className="text-blue-700 font-semibold block">
                Service Bay Window: {selectedSlot}
              </span>
            </div>
          </div>

          {/* Itemized Services Breakdown Table */}
          <div>
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5">
              Itemized Service Breakdown
            </h4>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
              {selectedServices.map((s) => (
                <div key={s.id} className="p-3.5 bg-white flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-slate-900 block">{s.name}</span>
                    <span className="text-slate-500 text-[11px]">Est. Bay Time: ~{s.estimated_hours} hrs</span>
                  </div>
                  <span className="font-bold text-slate-900">{formatINR(s.base_price)}</span>
                </div>
              ))}
              <div className="p-4 bg-slate-50 flex items-center justify-between text-xs font-bold text-slate-900">
                <span>Total Estimated Base Cost</span>
                <span className="text-base text-blue-700">{formatINR(totalEstimatedCost)}</span>
              </div>
            </div>
            <p className="text-[11px] text-slate-400 mt-2">
              * Estimate includes diagnostic intake and standard service labor. Final billable invoice will detail any consumed spare parts and applicable 18% GST upon vehicle release.
            </p>
          </div>

          {/* Customer Complaints / Technician Instructions */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Customer Complaints & Specific Technician Notes (Optional)
            </label>
            <textarea
              rows={3}
              placeholder="e.g. Squeaking noise from front right brake when slowing down, check tire pressure and battery charge..."
              value={customerNotes}
              onChange={(e) => setCustomerNotes(e.target.value)}
              className="w-full p-3 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
            />
          </div>
        </div>
      )}

      {/* STEP 6: Confirmation Receipt Voucher */}
      {currentStep === 6 && confirmedBooking && (
        <div className="p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm text-center space-y-6">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto ring-8 ring-emerald-50">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              Appointment Successfully Reserved
            </span>
            <div className="flex items-center justify-center gap-2 mt-3">
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
                Booking #{confirmedBooking.booking_number}
              </h2>
              <button
                onClick={handleCopyReference}
                className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-slate-100 transition"
                title="Copy Booking Reference"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Your service appointment is logged in our workshop system. You can track real-time technician progress on your live dashboard.
            </p>
          </div>

          {/* Official Booking Voucher Card */}
          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 max-w-md mx-auto text-left text-xs space-y-2.5">
            <div className="flex justify-between items-center pb-2 border-b border-slate-200">
              <span className="text-slate-500">Scheduled Date:</span>
              <span className="font-bold text-slate-900">{confirmedBooking.scheduled_date}</span>
            </div>
            <div className="flex justify-between items-center pb-2 border-b border-slate-200">
              <span className="text-slate-500">Service Bay Slot:</span>
              <span className="font-bold text-blue-700">{confirmedBooking.scheduled_slot}</span>
            </div>
            <div className="flex justify-between items-center pb-2 border-b border-slate-200">
              <span className="text-slate-500">Estimated Cost:</span>
              <span className="font-bold text-slate-900 text-sm">{formatINR(confirmedBooking.estimated_cost)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Intake Status:</span>
              <span className="font-bold text-emerald-600 uppercase bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                {confirmedBooking.status}
              </span>
            </div>
          </div>

          {/* Post-Booking Action Controls */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold border border-slate-300 transition"
            >
              <Printer className="w-4 h-4 text-slate-500" />
              <span>Print Slip</span>
            </button>
            <Link
              to={`/track/${confirmedBooking.id}`}
              className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition active:scale-[0.98]"
            >
              <Activity className="w-4 h-4" />
              <span>Track Service Progress</span>
            </Link>
            <Link
              to="/bookings"
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition"
            >
              My Bookings
            </Link>
          </div>
        </div>
      )}

      {/* Wizard Bottom Navigation Buttons */}
      {currentStep < 6 && (
        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex items-center justify-between">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentStep === 1}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-slate-600 hover:text-slate-900 text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          {currentStep < 5 ? (
            <button
              type="button"
              onClick={handleNext}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition active:scale-[0.98]"
            >
              <span>Next Step</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmBooking}
              disabled={submitting}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition active:scale-[0.98] disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{submitting ? 'Confirming...' : 'Confirm Appointment'}</span>
            </button>
          )}
        </div>
      )}

      {/* Inline Quick Add Vehicle Modal */}
      {addVehicleOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Car className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900">Add Vehicle to Garage</h3>
              </div>
              <button
                onClick={() => setAddVehicleOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {addVehicleErrors.length > 0 && (
              <div className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                <div className="font-bold mb-1">Registration Error:</div>
                <ul className="list-disc list-inside space-y-0.5">
                  {addVehicleErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            <form onSubmit={handleInlineAddVehicle} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">License Plate *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. MH-02-CB-1234 or KA-05-MJ-9921"
                  value={newVehicleForm.license_plate}
                  onChange={(e) => setNewVehicleForm({ ...newVehicleForm, license_plate: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 font-mono text-xs uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Make / Brand *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Hyundai"
                    value={newVehicleForm.make}
                    onChange={(e) => setNewVehicleForm({ ...newVehicleForm, make: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Model *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Creta"
                    value={newVehicleForm.model}
                    onChange={(e) => setNewVehicleForm({ ...newVehicleForm, model: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Year *</label>
                  <input
                    type="number"
                    required
                    min={1970}
                    max={new Date().getFullYear() + 1}
                    value={newVehicleForm.year}
                    onChange={(e) => setNewVehicleForm({ ...newVehicleForm, year: parseInt(e.target.value) || '' })}
                    className="w-full px-2.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Fuel Type *</label>
                  <select
                    value={newVehicleForm.fuel_type}
                    onChange={(e) => setNewVehicleForm({ ...newVehicleForm, fuel_type: e.target.value })}
                    className="w-full px-2 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="petrol">Petrol</option>
                    <option value="diesel">Diesel</option>
                    <option value="cng">CNG</option>
                    <option value="electric">Electric</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Mileage (km)</label>
                  <input
                    type="number"
                    min={0}
                    placeholder="e.g. 25000"
                    value={newVehicleForm.current_mileage}
                    onChange={(e) => setNewVehicleForm({ ...newVehicleForm, current_mileage: e.target.value })}
                    className="w-full px-2 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAddVehicleOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-800 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingVehicle}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-50"
                >
                  {addingVehicle ? 'Registering...' : 'Add & Select'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
