import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { workshopService } from '../../services/workshopService';
import { invoiceService } from '../../services/invoiceService';
import { useToast } from '../../context/ToastContext';
import StatusBadge from '../../components/common/StatusBadge';
import ConfirmationModal from '../../components/common/ConfirmationModal';
import { formatINR } from '../../utils/currency';
import { 
  ArrowLeft, 
  Sliders, 
  User, 
  Car, 
  Wrench, 
  Clock, 
  CheckCircle2, 
  Plus, 
  Trash2, 
  Save, 
  AlertCircle, 
  Check, 
  FileText,
  DollarSign,
  Activity,
  Package,
  ShieldCheck,
  Receipt,
  Download,
  Banknote,
  X
} from 'lucide-react';

const STAGES = [
  { id: 'inspection', name: '1. Inspection', desc: 'Intake & diagnostic' },
  { id: 'parts_pending', name: '2. Parts Pending', desc: 'Awaiting component arrival' },
  { id: 'in_progress', name: '3. In Progress', desc: 'Mechanic active on floor' },
  { id: 'quality_check', name: '4. Quality Check', desc: 'QC & road inspection' },
  { id: 'completed', name: '5. Completed', desc: 'Finished & ready for invoice' }
];

const VALID_NEXT_STAGES = {
  inspection: ['parts_pending', 'in_progress'],
  parts_pending: ['in_progress'],
  in_progress: ['parts_pending', 'quality_check'],
  quality_check: ['in_progress', 'completed'],
  completed: []
};

export default function JobCardDetail() {
  const { id } = useParams();
  const { addToast } = useToast();

  const [jobCard, setJobCard] = useState(null);
  const [mechanics, setMechanics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Status Update Modal State
  const [targetStatus, setTargetStatus] = useState(null);
  const [statusNotes, setStatusNotes] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Mechanic Assignment State
  const [selectedMechanicId, setSelectedMechanicId] = useState('');
  const [assigningMechanic, setAssigningMechanic] = useState(false);

  // Add Part Form State
  const [partForm, setPartForm] = useState({
    part_name: '',
    part_number: '',
    quantity: 1,
    unit_price: ''
  });
  const [addingPart, setAddingPart] = useState(false);

  // Labour Form State
  const [labourCharge, setLabourCharge] = useState('');
  const [labourDesc, setLabourDesc] = useState('');
  const [updatingLabour, setUpdatingLabour] = useState(false);

  // Delete Part Modal State
  const [deletePartTarget, setDeletePartTarget] = useState(null);
  const [deletingPart, setDeletingPart] = useState(false);

  // Invoice & Billing State
  const [invoice, setInvoice] = useState(null);
  const [invoicePreview, setInvoicePreview] = useState(null);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [discountInput, setDiscountInput] = useState('0');
  const [invoiceNotes, setInvoiceNotes] = useState('');
  const [generatingInvoice, setGeneratingInvoice] = useState(false);

  // Offline Payment Settlement
  const [showOfflinePayModal, setShowOfflinePayModal] = useState(false);
  const [offlineMethod, setOfflineMethod] = useState('cash');
  const [offlineNotes, setOfflineNotes] = useState('');
  const [offlineLoading, setOfflineLoading] = useState(false);

  const fetchDetails = async () => {
    setLoading(true);
    try {
      const [jcRes, mechRes] = await Promise.all([
        workshopService.getJobCard(id),
        workshopService.getMechanics()
      ]);
      setJobCard(jcRes.data);
      setMechanics(mechRes.data || []);
      setSelectedMechanicId(jcRes.data.mechanic_id || '');
      setLabourCharge(jcRes.data.labour_charge || 0);
      setLabourDesc(jcRes.data.labour_description || '');

      // If completed, fetch invoice preview / existing invoice
      if (jcRes.data.status === 'completed') {
        try {
          const prevRes = await invoiceService.previewInvoiceCharges(id);
          if (prevRes.success) {
            setInvoicePreview(prevRes.data);
            if (prevRes.data.has_existing_invoice) {
              const invList = await invoiceService.getInvoices({ job_card_id: jcRes.data.id });
              if (invList.success && invList.data?.length > 0) {
                setInvoice(invList.data[0]);
              }
            }
          }
        } catch (e) {
          console.error('Invoice fetch:', e);
        }
      }
    } catch (err) {
      setError(err.message || 'Failed to retrieve job card details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetails();
  }, [id]);

  const handleAssignMechanic = async (newMechanicId) => {
    setAssigningMechanic(true);
    try {
      const res = await workshopService.assignMechanic(
        id, 
        newMechanicId ? parseInt(newMechanicId) : null
      );
      addToast('Technician assignment updated.', 'success');
      setSelectedMechanicId(newMechanicId);
      fetchDetails();
    } catch (err) {
      addToast(err.message || 'Failed to assign mechanic.', 'error');
    } finally {
      setAssigningMechanic(false);
    }
  };

  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    setUpdatingStatus(true);
    try {
      await workshopService.updateJobCardStatus(id, targetStatus, statusNotes);
      addToast(`Status advanced to ${targetStatus.replace(/_/g, ' ')}!`, 'success');
      setTargetStatus(null);
      setStatusNotes('');
      fetchDetails();
    } catch (err) {
      addToast(err.message || 'Status transition rejected.', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAddPart = async (e) => {
    e.preventDefault();
    if (!partForm.part_name || !partForm.unit_price) {
      addToast('Part name and unit price are required.', 'error');
      return;
    }
    setAddingPart(true);
    try {
      await workshopService.addJobCardPart(id, {
        part_name: partForm.part_name,
        part_number: partForm.part_number,
        quantity: parseInt(partForm.quantity) || 1,
        unit_price: parseFloat(partForm.unit_price)
      });
      addToast(`Part '${partForm.part_name}' added to job card.`, 'success');
      setPartForm({ part_name: '', part_number: '', quantity: 1, unit_price: '' });
      fetchDetails();
    } catch (err) {
      addToast(err.message || 'Failed to add part.', 'error');
    } finally {
      setAddingPart(false);
    }
  };

  const handleDeletePartConfirm = async () => {
    if (!deletePartTarget) return;
    setDeletingPart(true);
    try {
      await workshopService.deleteJobCardPart(id, deletePartTarget.id);
      addToast('Part removed from job card.', 'success');
      setDeletePartTarget(null);
      fetchDetails();
    } catch (err) {
      addToast(err.message || 'Failed to remove part.', 'error');
    } finally {
      setDeletingPart(false);
    }
  };

  const handleOpenGenerateModal = () => {
    setDiscountInput('0');
    setInvoiceNotes('');
    setShowGenerateModal(true);
  };

  const handleConfirmGenerateInvoice = async (e) => {
    e.preventDefault();
    setGeneratingInvoice(true);
    try {
      const res = await invoiceService.generateInvoice({
        job_card_id: jobCard.id,
        discount_amount: parseFloat(discountInput) || 0,
        notes: invoiceNotes
      });
      if (res.success) {
        addToast(`Invoice #${res.data.invoice_number} generated successfully!`, 'success');
        setInvoice(res.data);
        setShowGenerateModal(false);
        fetchDetails();
      }
    } catch (err) {
      addToast(err.message || 'Failed to generate invoice.', 'error');
    } finally {
      setGeneratingInvoice(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!invoice) return;
    try {
      await invoiceService.downloadInvoicePdf(invoice.id, invoice.invoice_number);
    } catch (err) {
      addToast('Failed to download invoice PDF.', 'error');
    }
  };

  const handleRecordOfflinePayment = async (e) => {
    e.preventDefault();
    if (!invoice || !offlineNotes.trim()) {
      addToast('Payment reference notes are required.', 'error');
      return;
    }
    setOfflineLoading(true);
    try {
      const res = await invoiceService.recordOfflinePayment(invoice.id, {
        payment_method: offlineMethod,
        transaction_notes: offlineNotes
      });
      if (res.success) {
        addToast('Offline settlement recorded! Invoice marked as PAID.', 'success');
        setShowOfflinePayModal(false);
        setOfflineNotes('');
        fetchDetails();
      }
    } catch (err) {
      addToast(err.message || 'Failed to record payment.', 'error');
    } finally {
      setOfflineLoading(false);
    }
  };

  const handleUpdateLabour = async (e) => {
    e.preventDefault();
    setUpdatingLabour(true);
    try {
      await workshopService.updateJobCardLabour(id, {
        labour_charge: parseFloat(labourCharge) || 0,
        labour_description: labourDesc
      });
      addToast('Labour charges saved.', 'success');
      fetchDetails();
    } catch (err) {
      addToast(err.message || 'Failed to update labour charges.', 'error');
    } finally {
      setUpdatingLabour(false);
    }
  };

  if (loading) {
    return (
      <div className="py-24 text-center bg-white rounded-2xl border border-slate-200">
        <div className="text-sm font-semibold text-slate-500">Loading technician workbench...</div>
      </div>
    );
  }

  if (error || !jobCard) {
    return (
      <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center justify-between">
        <div className="flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{error || 'Job card not found.'}</span>
        </div>
        <Link to="/job-cards" className="px-4 py-2 bg-white border border-rose-300 rounded-xl text-xs font-semibold">
          Return to Floor List
        </Link>
      </div>
    );
  }

  const nextValidStages = VALID_NEXT_STAGES[jobCard.status] || [];
  const partsTotal = (jobCard.parts || []).reduce(
    (sum, p) => sum + (Number(p.unit_price) * p.quantity), 
    0
  );
  const totalBillable = partsTotal + Number(jobCard.labour_charge || 0);

  return (
    <div className="space-y-6">
      {/* Top Header Bar */}
      <div className="flex items-center justify-between">
        <Link
          to="/job-cards"
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Floor Job Cards</span>
        </Link>

        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold text-slate-900 bg-white px-3 py-1 rounded-lg border border-slate-200">
            Booking Ref: {jobCard.booking_number}
          </span>
          {invoice && (
            <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
              invoice.payment_status === 'paid' 
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}>
              Invoice #{invoice.invoice_number} ({invoice.payment_status.toUpperCase()})
            </span>
          )}
          <StatusBadge status={jobCard.status} />
        </div>
      </div>

      {/* Main Workbench Banner */}
      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-2">
            <Wrench className="w-3.5 h-3.5" />
            <span>Operational Job Card</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Workbench: {jobCard.job_card_number}
          </h1>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 mt-2">
            <span className="flex items-center gap-1.5">
              <Car className="w-3.5 h-3.5 text-slate-400" />
              <strong className="text-slate-900">{jobCard.vehicle_plate}</strong> {jobCard.vehicle_details ? `(${jobCard.vehicle_details})` : ''}
            </span>
            <span>•</span>
            <span>Intake Odometer: <strong className="text-slate-900">{jobCard.odometer_reading_in ? `${Number(jobCard.odometer_reading_in).toLocaleString()} km` : 'N/A'}</strong></span>
            <span>•</span>
            <span>Customer: <strong className="text-slate-900">{jobCard.customer_name || 'Registered Customer'}</strong></span>
          </div>
        </div>

        {/* Mechanic Quick Assign Selector */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 shrink-0 w-full md:w-64 space-y-1.5">
          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
            Assigned Technician
          </label>
          <select
            value={selectedMechanicId}
            disabled={assigningMechanic || jobCard.status === 'completed'}
            onChange={(e) => handleAssignMechanic(e.target.value)}
            className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
          >
            <option value="">Unassigned</option>
            {mechanics.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Stage Progression Control Card */}
      <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">Repair Stage Workflow</h2>
            <p className="text-xs text-slate-500 mt-0.5">Transition vehicle through sequential quality stages</p>
          </div>
          {jobCard.status === 'completed' ? (
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              Vehicle Completed & Ready for Invoice
            </span>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Advance to:</span>
              {nextValidStages.map((nextStage) => (
                <button
                  key={nextStage}
                  onClick={() => setTargetStatus(nextStage)}
                  className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition capitalize"
                >
                  {nextStage.replace(/_/g, ' ')}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 5-Stage Stepper Ribbon */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 pt-2">
          {STAGES.map((s, idx) => {
            const isCompletedStage = jobCard.status === 'completed';
            const currentIdx = STAGES.findIndex((st) => st.id === jobCard.status);
            const isPast = isCompletedStage || idx < currentIdx;
            const isCurrent = !isCompletedStage && idx === currentIdx;

            return (
              <div
                key={s.id}
                className={`
                  p-3 rounded-xl border text-left transition
                  ${isCurrent ? 'bg-blue-50/80 border-blue-400 ring-1 ring-blue-400' : ''}
                  ${isPast ? 'bg-slate-50 border-slate-200 text-slate-700' : ''}
                  ${!isCurrent && !isPast ? 'bg-white border-slate-200 opacity-50' : ''}
                `}
              >
                <div className="flex items-center justify-between text-xs font-bold mb-1">
                  <span className={isCurrent ? 'text-blue-700' : 'text-slate-800'}>{s.name}</span>
                  {isPast && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                </div>
                <p className="text-[10px] text-slate-500 leading-tight">{s.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main 2-Column Floor Layout: Parts & Labour vs Notes & Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Parts & Labour Management */}
        <div className="lg:col-span-2 space-y-6">
          {/* Installed Components & Parts Table */}
          <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">Replaced Components & Parts</h3>
              </div>
              <span className="text-xs font-bold text-slate-900 bg-slate-100 px-3 py-1 rounded-lg border border-slate-200">
                Parts Subtotal: {formatINR(partsTotal)}
              </span>
            </div>

            {/* Add Part Form */}
            {jobCard.status !== 'completed' && (
              <form onSubmit={handleAddPart} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                  Record Replaced Component
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      required
                      placeholder="Part Name (e.g. Brake Pads)"
                      value={partForm.part_name}
                      onChange={(e) => setPartForm({ ...partForm, part_name: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      placeholder="Part # (e.g. BP-402)"
                      value={partForm.part_number}
                      onChange={(e) => setPartForm({ ...partForm, part_number: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="number"
                      required
                      min={1}
                      placeholder="Qty"
                      value={partForm.quantity}
                      onChange={(e) => setPartForm({ ...partForm, quantity: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div className="sm:col-span-3 flex items-center gap-2">
                    <input
                      type="number"
                      required
                      min={0}
                      step="0.01"
                      placeholder="Unit Price"
                      value={partForm.unit_price}
                      onChange={(e) => setPartForm({ ...partForm, unit_price: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="submit"
                      disabled={addingPart}
                      className="p-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white shrink-0 shadow-xs transition"
                      title="Add Part"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Parts Table */}
            {(!jobCard.parts || jobCard.parts.length === 0) ? (
              <p className="text-xs text-slate-400 italic py-4 text-center">No spare parts recorded on this job card.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Part Details</th>
                      <th className="py-2.5 px-3">Part #</th>
                      <th className="py-2.5 px-3">Quantity</th>
                      <th className="py-2.5 px-3">Unit Price</th>
                      <th className="py-2.5 px-3">Total</th>
                      {jobCard.status !== 'completed' && <th className="py-2.5 px-3 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {jobCard.parts.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-bold text-slate-900">{p.part_name}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-500">{p.part_number || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-800">{p.quantity}</td>
                        <td className="py-2.5 px-3 text-slate-800">{formatINR(p.unit_price)}</td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          {formatINR(Number(p.unit_price) * p.quantity)}
                        </td>
                        {jobCard.status !== 'completed' && (
                          <td className="py-2.5 px-3 text-right">
                            <button
                              onClick={() => setDeletePartTarget(p)}
                              className="text-slate-400 hover:text-rose-600 transition"
                              title="Delete part"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Labour Charges Form */}
          <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">Technician Labour Charges</h3>
              </div>
              <span className="text-xs font-bold text-slate-900 bg-slate-100 px-3 py-1 rounded-lg border border-slate-200">
                Labour: {formatINR(jobCard.labour_charge || 0)}
              </span>
            </div>

            <form onSubmit={handleUpdateLabour} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Labour Charge (₹)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    disabled={jobCard.status === 'completed'}
                    value={labourCharge}
                    onChange={(e) => setLabourCharge(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Labour Description / Operations Performed</label>
                  <input
                    type="text"
                    disabled={jobCard.status === 'completed'}
                    placeholder="e.g. Brake pad replacement, rotor calibration, full synthetic oil flush"
                    value={labourDesc}
                    onChange={(e) => setLabourDesc(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                  />
                </div>
              </div>

              {jobCard.status !== 'completed' && (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={updatingLabour}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{updatingLabour ? 'Saving...' : 'Save Labour Charges'}</span>
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>

        {/* Right 1 Column: Diagnostic Notes, Total Summary, and Audit Trail */}
        <div className="space-y-6">
          {/* Diagnostic & Intake Notes */}
          <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Intake Diagnostic Notes</h3>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Customer Complaints</span>
                <p className="text-slate-800 mt-1 leading-relaxed">
                  {jobCard.customer_complaints || 'No specific complaints recorded at intake.'}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Technician Diagnostic</span>
                <p className="text-slate-800 mt-1 leading-relaxed">
                  {jobCard.diagnostic_notes || 'Pending initial diagnostic review.'}
                </p>
              </div>
            </div>
          </div>

          {/* Billable Grand Total & Invoice Summary */}
          <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Job Cost & Billing</h3>
              {invoice && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  invoice.payment_status === 'paid'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}>
                  {invoice.payment_status.toUpperCase()}
                </span>
              )}
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Spare Parts:</span>
                <span className="font-bold text-slate-900">{formatINR(partsTotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Labour Charges:</span>
                <span className="font-bold text-slate-900">{formatINR(jobCard.labour_charge || 0)}</span>
              </div>
              <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-black text-slate-900">
                <span>Subtotal Accumulated:</span>
                <span className="text-blue-700">{formatINR(totalBillable)}</span>
              </div>
            </div>

            {/* Invoicing Control Section for Finished Jobs */}
            {jobCard.status === 'completed' && (
              <div className="pt-3 border-t border-slate-100 space-y-3">
                {invoice ? (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">Invoice Ref:</span>
                      <span className="font-mono font-bold text-blue-700">{invoice.invoice_number}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">Total with 18% GST:</span>
                      <span className="font-extrabold text-slate-900">{formatINR(invoice.total_amount)}</span>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleDownloadPdf}
                        className="flex-1 py-2 px-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </button>

                      {invoice.payment_status === 'unpaid' && (
                        <button
                          type="button"
                          onClick={() => {
                            setOfflineMethod('cash');
                            setOfflineNotes('');
                            setShowOfflinePayModal(true);
                          }}
                          className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition"
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          <span>Settle Offline</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenGenerateModal}
                    className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition"
                  >
                    <Receipt className="w-4 h-4" />
                    <span>Review & Issue Invoice</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Timestamped Stage Transition Audit Logs */}
          <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-4">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900">Timestamped Activity Log</h3>
            </div>

            <div className="space-y-3">
              {(!jobCard.logs || jobCard.logs.length === 0) ? (
                <p className="text-xs text-slate-400 italic">No transition logs yet.</p>
              ) : (
                jobCard.logs.map((log) => (
                  <div key={log.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 capitalize">
                        {log.to_status ? log.to_status.replace(/_/g, ' ') : 'Updated'}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Logged by {log.changed_by_name || 'Staff Member'}
                    </div>
                    {log.notes && (
                      <p className="text-[11px] text-slate-700 italic pt-1 border-t border-slate-200/60">
                        "{log.notes}"
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Stage Transition Notes Modal */}
      {targetStatus && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-base font-bold text-slate-900 mb-2">
              Advance Job Card to <span className="text-blue-600 capitalize">{targetStatus.replace(/_/g, ' ')}</span>
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Enter technician audit notes for this stage progression. These will be logged with your timestamp.
            </p>

            <form onSubmit={handleStatusSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Stage Progression Notes</label>
                <textarea
                  rows={3}
                  placeholder="e.g. Replaced front brake pads, tested fluid levels, ready for QC road test..."
                  value={statusNotes}
                  onChange={(e) => setStatusNotes(e.target.value)}
                  className="w-full p-3 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setTargetStatus(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-800 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingStatus}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-50"
                >
                  {updatingStatus ? 'Updating...' : 'Confirm Stage Change'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Part Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!deletePartTarget}
        onClose={() => setDeletePartTarget(null)}
        onConfirm={handleDeletePartConfirm}
        title="Remove Spare Part"
        message={`Remove '${deletePartTarget?.part_name}' (${deletePartTarget?.quantity}x @ ${formatINR(deletePartTarget?.unit_price || 0)}) from this job card?`}
        confirmText="Remove Part"
        variant="danger"
        isLoading={deletingPart}
      />

      {/* Review & Issue Invoice Modal */}
      {showGenerateModal && invoicePreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">Issue Tax Invoice</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGenerateModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Calculations Breakdown */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Booked Packages Total:</span>
                <span className="font-semibold text-slate-800">{formatINR(invoicePreview.services_total)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Replacement Parts Total:</span>
                <span className="font-semibold text-slate-800">{formatINR(invoicePreview.parts_total)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Workshop Labour Charges:</span>
                <span className="font-semibold text-slate-800">{formatINR(invoicePreview.labor_total)}</span>
              </div>
              <div className="flex justify-between text-slate-900 font-bold pt-1 border-t border-slate-200">
                <span>Gross Taxable Subtotal:</span>
                <span>{formatINR(invoicePreview.subtotal)}</span>
              </div>
              {(parseFloat(discountInput) || 0) > 0 && (
                <div className="flex justify-between text-emerald-600 font-medium">
                  <span>Goodwill Discount Applied:</span>
                  <span>-{formatINR(parseFloat(discountInput) || 0)}</span>
                </div>
              )}
              {(() => {
                const disc = Math.max(0, parseFloat(discountInput) || 0);
                const sub = Math.max(0, (invoicePreview.subtotal || 0) - disc);
                const tax = Math.round(sub * (Number(invoicePreview.tax_rate || 18) / 100) * 100) / 100;
                const grand = sub + tax;
                return (
                  <>
                    <div className="flex justify-between text-slate-600">
                      <span>Standard GST ({invoicePreview.tax_rate}%):</span>
                      <span>{formatINR(tax)}</span>
                    </div>
                    <div className="flex justify-between text-slate-900 font-black text-sm pt-2 border-t border-slate-200">
                      <span>Estimated Invoice Total:</span>
                      <span className="text-blue-700">{formatINR(grand)}</span>
                    </div>
                  </>
                );
              })()}
            </div>

            <form onSubmit={handleConfirmGenerateInvoice} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Discretionary Goodwill Discount (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Billing Notes (Optional)
                </label>
                <input
                  type="text"
                  value={invoiceNotes}
                  onChange={(e) => setInvoiceNotes(e.target.value)}
                  placeholder="E.g. Completed comprehensive 30-point check and fluid flush."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={generatingInvoice}
                  onClick={() => setShowGenerateModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={generatingInvoice}
                  className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition disabled:opacity-50"
                >
                  {generatingInvoice ? 'Generating...' : 'Confirm & Issue Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Offline Settlement Modal */}
      {showOfflinePayModal && invoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200 shrink-0">
                <Banknote className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Record Offline Settlement</h3>
                <span className="text-xs text-slate-500">Invoice #{invoice.invoice_number} ({formatINR(invoice.total_amount)})</span>
              </div>
            </div>

            <form onSubmit={handleRecordOfflinePayment} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Settlement Method</label>
                <select
                  value={offlineMethod}
                  onChange={(e) => setOfflineMethod(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="cash">Cash at Billing Counter</option>
                  <option value="card">Workshop POS Card Swipe</option>
                  <option value="upi">Direct Workshop UPI QR Transfer</option>
                  <option value="netbanking">Direct Bank IMPS/NEFT</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Receipt / Bank Reference <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={offlineNotes}
                  onChange={(e) => setOfflineNotes(e.target.value)}
                  placeholder="E.g. Cash Receipt #CR-882, POS Slip #TX9912"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={offlineLoading}
                  onClick={() => setShowOfflinePayModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={offlineLoading || !offlineNotes.trim()}
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm transition disabled:opacity-50"
                >
                  {offlineLoading ? 'Settling...' : `Settle ${formatINR(invoice.total_amount)}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
