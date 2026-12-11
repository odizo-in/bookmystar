import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { isBookingForInfluencer } from '../../utils/bookingUtils';
import { callSignal } from '../../services/callSignal';
import {
  Sparkles,
  LayoutDashboard,
  Image,
  Clock,
  Calendar,
  Wallet,
  LogOut,
  Bell,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  Star,
  User,
  FileText,
  Radio,
  PhoneCall,
  PhoneOff
} from 'lucide-react';

// Child views
import { InfluencerDashboard } from '../influencer/InfluencerDashboard';
import { InfluencerContentProfile } from '../influencer/InfluencerContentProfile';
import { InfluencerPricingSchedule } from '../influencer/InfluencerPricingSchedule';
import { InfluencerBookings } from '../influencer/InfluencerBookings';
import { InfluencerEarningsPayouts } from '../influencer/InfluencerEarningsPayouts';
import { InfluencerReviewsGrievances } from '../influencer/InfluencerReviewsGrievances';
import { InfluencerTermsConditions } from '../influencer/InfluencerTermsConditions';

export const InfluencerDashboardLayout: React.FC = () => {
  const {
    currentInfluencer,
    currentPath,
    navigate,
    activeView,
    setActiveView,
    logout,
    notifications,
    showToast,
    incomingCall,
    acceptIncomingCall,
    declineIncomingCall
  } = useApp();

  const hasMatchingIncomingCall = Boolean(
    incomingCall && currentInfluencer && isBookingForInfluencer(incomingCall.booking, currentInfluencer)
  );

  // Play/stop ringtone globally across all Influencer Studio routes
  useEffect(() => {
    if (hasMatchingIncomingCall) {
      callSignal.playRingtone();
    } else {
      callSignal.stopRingtone();
    }
    return () => {
      callSignal.stopRingtone();
    };
  }, [hasMatchingIncomingCall, incomingCall?.booking.bookingRef]);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);

  // Close notification bar when clicking anywhere on the screen
  useEffect(() => {
    if (!showNotifDropdown) return;
    const handleScreenClick = () => {
      setShowNotifDropdown(false);
    };
    const timer = setTimeout(() => {
      window.addEventListener('click', handleScreenClick);
    }, 0);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('click', handleScreenClick);
    };
  }, [showNotifDropdown]);

  const unreadNotifs = notifications.filter(n =>
    !n.read && (n.targetAudience === 'all' || n.targetAudience === 'influencers' || n.recipientId === currentInfluencer?.id)
  );

  const navItems = [
    { path: '/influencer/dashboard', id: 'dashboard', label: 'Studio Overview', icon: LayoutDashboard },
    { path: '/influencer/profile', id: 'profile-content', label: 'Edit Creator Profile', icon: User },
    { path: '/influencer/availability', id: 'availability', label: 'Availability & Slots', icon: Clock },
    { path: '/influencer/bookings', id: 'bookings', label: 'Fan Bookings', icon: Calendar },
    { path: '/influencer/earnings', id: 'payouts', label: 'Earnings & Payouts', icon: Wallet },
    { path: '/influencer/reviews', id: 'reviews', label: 'Reviews & Grievances', icon: Star },
    { path: '/influencer/terms-conditions', id: 'terms-conditions', label: 'Terms & Conditions', icon: FileText },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col lg:flex-row font-sans selection:bg-brand-500 selection:text-white">

      {/* 1. Left Sidebar for Influencer Portal (Pure White Sidebar) */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-[85vw] max-w-72 md:w-72 bg-white text-slate-900 border-r border-slate-200/90 flex flex-col justify-between overflow-y-auto transform transition-transform duration-200 ease-in-out lg:translate-x-0 ${mobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}>

        {/* Top: Logo & Creator Identity */}
        <div>
          {/* Logo Bar */}
          <div className="h-18 p-5 border-b border-slate-100 flex items-center justify-between">
            <div
              className="flex items-center gap-3 cursor-pointer"
              onClick={() => {
                setActiveView('dashboard');
                navigate('/influencer/dashboard');
              }}
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-brand-500 via-brand-600 to-amber-500 flex items-center justify-center text-white shadow-md shadow-brand-500/25">
                <Sparkles className="w-5 h-5 fill-white" />
              </div>
              <div>
                <span className="font-extrabold text-lg text-slate-900">
                  BookMy<span className="text-brand-600">Star</span>
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider block text-brand-600">
                  Creator Studio
                </span>
              </div>
            </div>

            <button
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Creator Profile Mini Badge */}
          <div className="p-4 mx-4 my-4 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div className="flex items-center gap-3">
              <img
                src={currentInfluencer?.avatar || 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=300&auto=format&fit=crop&q=80'}
                alt={currentInfluencer?.name || 'Creator'}
                className="w-11 h-11 rounded-xl object-cover ring-2 ring-brand-500"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h4 className="text-sm font-bold text-slate-900 truncate">{currentInfluencer?.name}</h4>
                  {currentInfluencer?.isVerified && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-brand-600 font-medium truncate">{currentInfluencer?.handle}</p>
              </div>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="px-3 space-y-1">
            <span className="px-3.5 pt-2 pb-1.5 text-[11px] uppercase font-bold text-slate-500 tracking-wider block">
              Creator Navigation
            </span>
            {navItems.map(item => {
              const Icon = item.icon;
              const isActive = currentPath === item.path;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    navigate(item.path);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full group flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-semibold transition-all ${isActive
                    ? 'bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-md shadow-brand-500/25 font-bold'
                    : 'text-slate-800 hover:text-slate-950 hover:bg-slate-100/80'
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 transition-colors ${isActive ? 'text-white' : 'text-slate-600 group-hover:text-slate-900'}`} />
                    <span>{item.label}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {item.id === 'bookings' && hasMatchingIncomingCall && (
                      <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black animate-pulse shadow-sm shadow-emerald-500/30">
                        <Radio className="w-2.5 h-2.5 animate-spin" />
                        Calling
                      </span>
                    )}
                    {isActive && <ChevronRight className="w-3.5 h-3.5 text-white" />}
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom: Logout */}
        <div className="p-4 border-t border-slate-100">
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out of Studio</span>
          </button>
        </div>

      </aside>

      {/* Backdrop for mobile */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-950/40 z-30 lg:hidden"
        />
      )}

      {/* 2. Main Workspace Layout */}
      <div className="flex-1 lg:pl-72 flex flex-col min-h-screen min-w-0 bg-[#F8FAFC]">

        {/* Top Header */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-8 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-700 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Creator Studio
              </h2>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-3">

            {/* Verification Status Pill */}
            {currentInfluencer?.isVerified ? (
              <span className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Verified Creator</span>
              </span>
            ) : (
              <span className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-xs font-bold">
                <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                <span>KYC Pending Review</span>
              </span>
            )}

            {/* Notifications Dropdown */}
            <div className="relative">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowNotifDropdown(!showNotifDropdown);
                }}
                className="relative p-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifs.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-brand-500 text-white text-[9px] font-bold flex items-center justify-center">
                    {unreadNotifs.length}
                  </span>
                )}
              </button>

              {showNotifDropdown && (
                <>
                  {/* Backdrop overlay closing on click anywhere */}
                  <div
                    className="fixed inset-0 z-40 cursor-default"
                    onClick={() => setShowNotifDropdown(false)}
                  />
                  <div className="fixed left-4 right-4 top-[4.5rem] sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 rounded-2xl bg-white border border-slate-200 shadow-xl p-4 z-50 animate-fadeIn">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <span className="text-xs font-bold text-slate-900">Studio Alerts</span>
                      <span className="text-[10px] text-brand-600 font-semibold">{unreadNotifs.length} new</span>
                    </div>
                    <div className="mt-2 space-y-2 max-h-64 overflow-y-auto">
                      {(() => {
                        const visibleNotifs = notifications
                          .filter(n => n.targetAudience === 'all' || n.targetAudience === 'influencers' || n.recipientId === currentInfluencer?.id)
                          .slice(0, 6);
                        if (visibleNotifs.length === 0) {
                          return (
                            <p className="py-6 text-center text-[11px] text-slate-400">No studio alerts yet.</p>
                          );
                        }
                        return visibleNotifs.map(n => (
                          <div key={n.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                            <div className="font-semibold text-slate-900">{n.title}</div>
                            <p className="text-[11px] text-slate-600 mt-0.5 break-words">{n.message}</p>
                          </div>
                        ));
                      })()}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Global Floating Incoming Call Bar for Influencer Portal */}
        {hasMatchingIncomingCall && incomingCall && currentPath !== '/influencer/bookings' && (
          <div className="mx-4 sm:mx-8 mt-4 p-4 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-slate-900 text-white shadow-xl shadow-emerald-500/20 border-2 border-emerald-400 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-slideDown">
            <div className="flex items-center gap-3.5">
              <div className="relative">
                <span className="absolute -inset-1 rounded-xl bg-emerald-400 animate-ping opacity-75" />
                <img
                  src={incomingCall.booking.userAvatar}
                  alt={incomingCall.booking.userName}
                  className="relative w-12 h-12 rounded-xl object-cover ring-2 ring-white"
                />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-white/20 text-emerald-200">
                    Incoming {incomingCall.booking.callType} Call
                  </span>
                  <span className="text-xs font-mono text-emerald-300">Ref: {incomingCall.booking.bookingRef}</span>
                </div>
                <h4 className="text-sm font-black text-white mt-0.5">
                  {incomingCall.booking.userName} is calling on Fan Bookings!
                </h4>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 sm:gap-2.5 w-full sm:w-auto sm:self-center flex-wrap">
              <button
                onClick={() => navigate('/influencer/bookings')}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/20 transition-all cursor-pointer"
              >
                Go to Fan Bookings
              </button>
              <button
                onClick={() => declineIncomingCall(incomingCall.booking, 'Creator declined call.')}
                className="px-4 py-2 rounded-xl bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-bold border border-rose-400/50 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>Decline</span>
              </button>
              <button
                onClick={() => acceptIncomingCall(incomingCall.booking)}
                className="px-5 py-2 rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 text-xs font-black shadow-lg transition-all transform hover:scale-105 cursor-pointer flex items-center gap-1.5"
              >
                <PhoneCall className="w-3.5 h-3.5 text-emerald-600" />
                <span>Accept Call</span>
              </button>
            </div>
          </div>
        )}

        {/* Dynamic Views */}
        <main className="flex-1 p-3.5 sm:p-5 md:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto min-w-0 overflow-x-hidden">
          {currentPath === '/influencer/profile' && <InfluencerContentProfile />}
          {currentPath === '/influencer/availability' && <InfluencerPricingSchedule />}
          {currentPath === '/influencer/bookings' && <InfluencerBookings />}
          {currentPath === '/influencer/earnings' && <InfluencerEarningsPayouts />}
          {currentPath === '/influencer/reviews' && <InfluencerReviewsGrievances />}
          {currentPath === '/influencer/terms-conditions' && <InfluencerTermsConditions />}
          {(currentPath === '/influencer/dashboard' || (
            currentPath !== '/influencer/profile' &&
            currentPath !== '/influencer/availability' &&
            currentPath !== '/influencer/bookings' &&
            currentPath !== '/influencer/earnings' &&
            currentPath !== '/influencer/reviews' &&
            currentPath !== '/influencer/terms-conditions'
          )) && (
              <InfluencerDashboard />
            )}
        </main>

      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Creator mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_20px_-4px_rgba(15,23,42,0.08)] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 px-1">
          {[
            { path: '/influencer/dashboard', id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
            { path: '/influencer/profile', id: 'profile-content', label: 'Profile', icon: User },
            { path: '/influencer/availability', id: 'availability', label: 'Slots', icon: Clock },
            { path: '/influencer/bookings', id: 'bookings', label: 'Bookings', icon: Calendar },
            { path: '/influencer/earnings', id: 'payouts', label: 'Earnings', icon: Wallet },
          ].map(item => {
            const Icon = item.icon;
            const isActive = currentPath === item.path;
            return (
              <button
                key={item.id}
                onClick={() => {
                  navigate(item.path);
                  setMobileMenuOpen(false);
                }}
                className={`relative flex flex-col items-center justify-center gap-1 rounded-xl transition-colors ${isActive ? 'text-brand-600' : 'text-slate-500 hover:text-slate-900'}`}
              >
                <div className={`relative px-2.5 py-1 rounded-full transition-colors ${isActive ? 'bg-brand-50' : ''}`}>
                  <Icon className="w-4 h-4" />
                  {item.id === 'bookings' && hasMatchingIncomingCall && (
                    <span className="absolute top-0.5 right-1 w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  )}
                </div>
                <span className={`text-[10px] leading-none ${isActive ? 'font-extrabold' : 'font-semibold'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

    </div>
  );
};
