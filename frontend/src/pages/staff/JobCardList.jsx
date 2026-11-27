import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { workshopService } from '../../services/workshopService';
import { useToast } from '../../context/ToastContext';
import StatusBadge from '../../components/common/StatusBadge';
import { 
  Sliders, 
  Search, 
  Car, 
  User, 
  Wrench, 
  Calendar, 
  Clock, 
  PlusCircle, 
  ArrowRight,
  Filter
} from 'lucide-react';

export default function JobCardList() {
  const { addToast } = useToast();
  const [jobCards, setJobCards] = useState([]);
  const [mechanics, setMechanics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [stageFilter, setStageFilter] = useState('all');
  const [mechanicFilter, setMechanicFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchJobCards = async () => {
    setLoading(true);
    try {
      const [jcRes, mechRes] = await Promise.all([
        workshopService.getJobCards(),
        workshopService.getMechanics()
      ]);
      setJobCards(jcRes.data || []);
      setMechanics(mechRes.data || []);
    } catch (err) {
      addToast(err.message || 'Failed to fetch job cards.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobCards();
  }, []);

  const filteredJobCards = jobCards.filter((jc) => {
    const matchesStage = stageFilter === 'all' || jc.status === stageFilter;
    const matchesMechanic = !mechanicFilter || jc.mechanic_id === parseInt(mechanicFilter);
    const q = searchQuery.toLowerCase();
    const matchesSearch = !q ||
      jc.job_card_number.toLowerCase().includes(q) ||
      (jc.vehicle_plate && jc.vehicle_plate.toLowerCase().includes(q)) ||
      (jc.booking_number && jc.booking_number.toLowerCase().includes(q));
    return matchesStage && matchesMechanic && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-2">
            <Wrench className="w-3.5 h-3.5" />
            <span>Workshop Floor Operations</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Technician Job Cards
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Active repair workbenches, component replacement tracking, and stage transitions.
          </p>
        </div>

        <Link
          to="/queue"
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition active:scale-[0.98] self-start sm:self-auto"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Intake New Vehicle</span>
        </Link>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-xl bg-white border border-slate-200/80 shadow-sm flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto flex-1">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
            <input
              type="text"
              placeholder="Search JC #, vehicle plate..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
            />
          </div>

          <select
            value={mechanicFilter}
            onChange={(e) => setMechanicFilter(e.target.value)}
            className="w-full sm:w-56 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Mechanics</option>
            {mechanics.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name}
              </option>
            ))}
          </select>
        </div>

        {/* Stage Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          {['all', 'inspection', 'parts_pending', 'in_progress', 'quality_check', 'completed'].map((st) => (
            <button
              key={st}
              onClick={() => setStageFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition shrink-0 capitalize ${
                stageFilter === st
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'all' ? 'All' : st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Job Card Grid / Table */}
      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 text-center text-sm text-slate-400">Loading active job cards...</div>
        ) : filteredJobCards.length === 0 ? (
          <div className="py-16 text-center border-2 border-dashed border-slate-200 m-6 rounded-xl p-8">
            <Wrench className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <h3 className="text-sm font-bold text-slate-900">No job cards found</h3>
            <p className="text-xs text-slate-500 mt-1">
              {searchQuery || stageFilter !== 'all' || mechanicFilter
                ? 'No cards match the active search and filters.'
                : 'Intake vehicles from the booking queue to create job cards.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Job Card #</th>
                  <th className="py-3 px-4">Booking Ref</th>
                  <th className="py-3 px-4">Vehicle Plate</th>
                  <th className="py-3 px-4">Assigned Mechanic</th>
                  <th className="py-3 px-4">Repair Stage</th>
                  <th className="py-3 px-4">Parts Installed</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredJobCards.map((jc) => (
                  <tr key={jc.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                      {jc.job_card_number}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-500">
                      {jc.booking_number}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        {jc.vehicle_plate}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 font-medium">
                      {jc.mechanic_name || <span className="text-amber-600 font-bold">Unassigned</span>}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={jc.status} />
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {jc.parts_count || (jc.parts ? jc.parts.length : 0)} components
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <Link
                        to={`/job-cards/${jc.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold transition"
                      >
                        <span>Open Workbench</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
