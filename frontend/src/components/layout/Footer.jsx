import React from 'react';
import { Link } from 'react-router-dom';
import { Wrench, Phone, Mail, MapPin, Clock, ShieldCheck, Award, CheckCircle2 } from 'lucide-react';
import { WORKSHOP_CONFIG } from '../../config/workshop';

export default function Footer() {
  return (
    <footer className="bg-slate-900 text-slate-400 text-xs border-t border-slate-800 mt-auto">
      {/* Top Trust Banner */}
      <div className="border-b border-slate-800 bg-slate-950/60 py-6 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-white font-bold text-xs">Genuine OEM Parts</h4>
              <p className="text-[11px] text-slate-400 mt-0.5">100% manufacturer verified parts with warranty</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-white font-bold text-xs">Certified Technicians</h4>
              <p className="text-[11px] text-slate-400 mt-0.5">Master mechanics with factory certification</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-white font-bold text-xs">Live Status Tracking</h4>
              <p className="text-[11px] text-slate-400 mt-0.5">Digital job cards updated from workshop floor</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-white font-bold text-xs">Transparent Pricing</h4>
              <p className="text-[11px] text-slate-400 mt-0.5">Fixed price snapshots locked at booking</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Links */}
      <div className="max-w-7xl mx-auto py-12 px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand Info */}
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold">
                <Wrench className="w-4 h-4" />
              </div>
              <span className="text-base font-extrabold text-white tracking-tight">
                GearShift Auto Care
              </span>
            </div>
            <p className="text-slate-400 text-xs leading-relaxed">
              Full-service digital automotive maintenance platform. Online service booking, slot capacity management, and transparent workshop repair execution.
            </p>
            <div className="text-[11px] text-slate-500">
              Licensed Automotive Workshop &bull; Reg: AW-2026-904
            </div>
          </div>

          {/* Quick Links */}
          <div className="space-y-3">
            <h5 className="text-white font-bold text-xs uppercase tracking-wider">
              Customer Services
            </h5>
            <ul className="space-y-2">
              <li>
                <Link to="/book" className="hover:text-white transition">Book a Service Appointment</Link>
              </li>
              <li>
                <Link to="/bookings" className="hover:text-white transition">My Appointments & History</Link>
              </li>
              <li>
                <Link to="/vehicles" className="hover:text-white transition">Vehicle Registry & Garage</Link>
              </li>
              <li>
                <Link to="/invoices" className="hover:text-white transition">Service Invoices & Billing</Link>
              </li>
            </ul>
          </div>

          {/* Workshop Floor Portal */}
          <div className="space-y-3">
            <h5 className="text-white font-bold text-xs uppercase tracking-wider">
              Workshop Operations
            </h5>
            <ul className="space-y-2">
              <li>
                <Link to="/staff/dashboard" className="hover:text-white transition">Staff Operations Dashboard</Link>
              </li>
              <li>
                <Link to="/queue" className="hover:text-white transition">Intake & Bookings Queue</Link>
              </li>
              <li>
                <Link to="/job-cards" className="hover:text-white transition">Active Floor Job Cards</Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-white transition">Staff & Technician Login</Link>
              </li>
            </ul>
          </div>

          {/* Working Hours & Workshop Location */}
          <div className="space-y-3">
            <h5 className="text-white font-bold text-xs uppercase tracking-wider">
              Workshop Location & Hours
            </h5>
            <div className="space-y-2.5 text-slate-300">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <span>{WORKSHOP_CONFIG.bayAddress}</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-400 shrink-0" />
                <span>{WORKSHOP_CONFIG.operatingHours}</span>
              </div>
              {WORKSHOP_CONFIG.phone && (
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>{WORKSHOP_CONFIG.phone}</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-blue-400 shrink-0" />
                <span>{WORKSHOP_CONFIG.supportEmail}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-12 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-slate-500 text-[11px]">
          <div>
            &copy; {new Date().getFullYear()} GearShift Auto Care Inc. All rights reserved.
          </div>
          <div className="flex items-center gap-4">
            <span className="hover:text-slate-400 cursor-pointer">Privacy Policy</span>
            <span>&bull;</span>
            <span className="hover:text-slate-400 cursor-pointer">Terms of Service</span>
            <span>&bull;</span>
            <span className="hover:text-slate-400 cursor-pointer">Warranty Details</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
