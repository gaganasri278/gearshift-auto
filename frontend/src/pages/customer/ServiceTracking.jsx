import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { bookingService } from '../../services/bookingService';
import { workshopService } from '../../services/workshopService';
import StatusBadge from '../../components/common/StatusBadge';
import { formatINR } from '../../utils/currency';
import { WORKSHOP_CONFIG } from '../../config/workshop';
import { 
  Activity, 
  Car, 
  Calendar, 
  Clock, 
  Wrench, 
  CheckCircle2, 
  ArrowLeft, 
  ShieldCheck, 
  AlertCircle,
  FileText,
  User,
  Check,
  Package,
  ChevronRight,
  PhoneCall,
  MapPin,
  Clock3,
  RefreshCw,
  Mail,
  Info
} from 'lucide-react';

const JOB_STAGES = [
  { id: 'inspection', title: '1. Inspection', desc: 'Intake inspection & diagnostic review' },
  { id: 'parts_pending', title: '2. Parts Pending', desc: 'Awaiting replacement components' },
  { id: 'in_progress', title: '3. In Progress', desc: 'Active mechanic repair & service' },
  { id: 'quality_check', title: '4. Quality Check', desc: 'Quality audit & road testing' },
  { id: 'completed', title: '5. Ready for Pickup', desc: 'Job finished & vehicle released' },
];

export default function ServiceTracking() {
  const { id } = useParams();
  const [booking, setBooking] = useState(null);
  const [jobCard, setJobCard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const [error, setError] = useState(null);

  const fetchTrackingData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const bRes = await bookingService.get(id);
      setBooking(bRes.data);

      if (bRes.data && bRes.data.job_card_id) {
        try {
          const jcRes = await workshopService.getJobCard(bRes.data.job_card_id);
          setJobCard(jcRes.data);
        } catch (jcErr) {
          console.log('Job card details not directly loaded:', jcErr);
        }
      }
      setLastRefreshed(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (err) {
      setError(err.message || 'Failed to retrieve service tracking details.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) {
      fetchTrackingData();
    }
  }, [id, fetchTrackingData]);

  const getStageIndex = (stageId) => {
    const idx = JOB_STAGES.findIndex(s => s.id === stageId);
    return idx >= 0 ? idx : 0;
  };

  const isCancelled = booking?.status === 'cancelled';
  const isRejected = booking?.status === 'rejected';

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Back Link, Refresh & Reference */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/bookings"
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to All Bookings</span>
          </Link>
          <span className="text-slate-300">|</span>
          <button
            onClick={() => fetchTrackingData(true)}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-blue-600 text-xs font-semibold shadow-xs transition disabled:opacity-60"
            title="Fetch live workshop updates"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-600' : ''}`} />
            <span>{refreshing ? 'Syncing...' : 'Refresh Status'}</span>
          </button>
          {lastRefreshed && (
            <span className="text-[11px] text-slate-500">
              Synced {lastRefreshed}
            </span>
          )}
        </div>

        {booking && (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="font-mono text-xs font-bold text-slate-900 bg-white px-3 py-1 rounded-lg border border-slate-200">
              Booking: {booking.booking_number}
            </span>
            {jobCard && (
              <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200">
                Job Card: {jobCard.job_card_number}
              </span>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <div className="py-20 text-center text-sm text-slate-400 bg-white rounded-2xl border border-slate-200">
          Loading live vehicle tracking...
        </div>
      ) : error ? (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      ) : (
        <>
          {/* Main Status Hero Card */}
          <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5 mb-2">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Live Tracking</span>
                  <StatusBadge status={booking.status} />
                </div>
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {booking.vehicle_details || `Vehicle #${booking.vehicle_id}`}
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Scheduled for {booking.scheduled_date} at {booking.scheduled_slot}
                </p>
              </div>

              {jobCard && (
                <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200/80 text-xs">
                  <div className="text-[10px] font-bold text-blue-700 uppercase tracking-wider">Assigned Technician</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">{jobCard.mechanic_name || 'Staff Technician'}</div>
                  <div className="text-[11px] text-slate-500">Bay Odometer: {jobCard.odometer_reading_in || 'N/A'} km</div>
                </div>
              )}
            </div>

            {/* Stepper (Only active if not cancelled or rejected) */}
            {!isCancelled && !isRejected ? (
              <div className="pt-6 border-t border-slate-100 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Workshop Progress Timeline
                  </h3>
                  <div className="inline-flex items-center gap-1.5 text-xs text-slate-600 bg-slate-50 px-3 py-1 rounded-lg border border-slate-200">
                    <Clock3 className="w-3.5 h-3.5 text-blue-600" />
                    <span>
                      {jobCard?.status === 'completed'
                        ? 'Vehicle Ready for Customer Handover & Release'
                        : jobCard?.status === 'quality_check'
                        ? 'Quality Audit & Road Testing (Stage estimate — handover confirmed upon road test)'
                        : jobCard?.status === 'in_progress'
                        ? 'Active Service & Repair in Bay (Technician inspection underway)'
                        : jobCard?.status === 'parts_pending'
                        ? 'Awaiting Dispatch of OEM Replacement Parts'
                        : 'Vehicle Intake & Diagnostic Assessment'}
                    </span>
                  </div>
                </div>
                
                <div className="relative">
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                    {JOB_STAGES.map((st, i) => {
                      const currentStageIdx = jobCard ? getStageIndex(jobCard.status) : 0;
                      const isPast = jobCard && i < currentStageIdx;
                      const isCurrent = jobCard && i === currentStageIdx;

                      return (
                        <div key={st.id} className="flex flex-col">
                          <div className="flex items-center gap-2 mb-2">
                            <div
                              className={`
                                w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0
                                ${isCurrent ? 'bg-blue-600 text-white ring-4 ring-blue-100' : ''}
                                ${isPast ? 'bg-emerald-600 text-white' : ''}
                                ${!isCurrent && !isPast ? 'bg-slate-100 text-slate-400' : ''}
                              `}
                            >
                              {isPast ? <Check className="w-3.5 h-3.5" /> : i + 1}
                            </div>
                            <span className={`text-xs font-bold ${isCurrent ? 'text-blue-600' : isPast ? 'text-slate-800' : 'text-slate-400'}`}>
                              {st.title.split('. ')[1]}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 pl-9 md:pl-0 leading-tight">
                            {st.desc}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                <div className="font-bold">Service Discontinued</div>
                <div className="mt-1">
                  Reason: {booking.rejection_reason || booking.cancellation_reason || 'Cancelled'}
                </div>
              </div>
            )}
          </div>

          {/* Workshop Activity Log / Audit Trail */}
          {jobCard && jobCard.logs && jobCard.logs.length > 0 && (
            <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-4">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">Timestamped Stage Logs</h3>
              </div>

              <div className="space-y-3">
                {jobCard.logs.map((log) => (
                  <div key={log.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-start justify-between text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800 capitalize">
                          {log.to_status ? log.to_status.replace(/_/g, ' ') : 'Updated'}
                        </span>
                        <span className="text-[11px] text-slate-400">• By {log.changed_by_name || 'Staff'}</span>
                      </div>
                      {log.notes && (
                        <p className="text-slate-600 mt-1 italic">"{log.notes}"</p>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0">
                      {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Completed Job & Invoice Banner */}
          {jobCard && jobCard.status === 'completed' && (
            <div className="p-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="inline-block px-2 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-bold uppercase tracking-wider">
                  Service Ready For Pickup
                </span>
                <h3 className="text-base sm:text-lg font-black tracking-tight">
                  Your Vehicle is Ready!
                </h3>
                <p className="text-xs text-emerald-100 max-w-md">
                  All workshop inspections and repairs have been completed. You can view your tax invoice and download the official receipt.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Link
                  to="/invoices"
                  className="px-4 py-2.5 rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 font-bold text-xs shadow-sm transition flex items-center gap-1.5"
                >
                  <FileText className="w-4 h-4 text-emerald-600" />
                  <span>View Commercial Invoices</span>
                </Link>
              </div>
            </div>
          )}

          {/* Parts & Labour Summary */}
          {jobCard && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <Package className="w-4 h-4 text-blue-600" />
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Installed OEM Parts</h4>
                </div>
                {!jobCard.parts || jobCard.parts.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No replacement parts required yet.</p>
                ) : (
                  <div className="space-y-2">
                    {jobCard.parts.map((p) => (
                      <div key={p.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100">
                        <div>
                          <span className="font-bold text-slate-800">{p.part_name}</span>
                          <span className="text-[11px] text-slate-400 block">Qty: {p.quantity}</span>
                        </div>
                        <span className="font-bold text-slate-900">{formatINR(Number(p.unit_price) * p.quantity)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <Wrench className="w-4 h-4 text-blue-600" />
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Technician Labour</h4>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Labour Charge:</span>
                    <span className="font-bold text-slate-900">{formatINR(jobCard.labour_charge || 0)}</span>
                  </div>
                  {jobCard.labour_description && (
                    <p className="text-slate-600 text-[11px] bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                      {jobCard.labour_description}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Workshop Support & Assistance Card */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                {WORKSHOP_CONFIG.phone ? <PhoneCall className="w-5 h-5" /> : <Mail className="w-5 h-5" />}
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">{WORKSHOP_CONFIG.name} Helpdesk</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Operating Hours: {WORKSHOP_CONFIG.operatingHours} • {WORKSHOP_CONFIG.bayAddress}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {WORKSHOP_CONFIG.phone ? (
                <a
                  href={`tel:${WORKSHOP_CONFIG.phone.replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>{WORKSHOP_CONFIG.phone}</span>
                </a>
              ) : (
                <a
                  href={`mailto:${WORKSHOP_CONFIG.supportEmail}`}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
                >
                  <Mail className="w-3.5 h-3.5 text-blue-600" />
                  <span>{WORKSHOP_CONFIG.supportEmail}</span>
                </a>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
