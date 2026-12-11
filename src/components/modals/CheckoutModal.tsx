import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import {
  X,
  ShieldCheck,
  Clock,
  Calendar,
  Video,
  PhoneCall,
  CheckCircle2,
  Lock,
  CreditCard,
  Smartphone,
  Building2,
  QrCode,
  Loader2,
  Sparkles
} from 'lucide-react';
import { Booking } from '../../types';
import { bookingApi } from '../../services/api';

export const CheckoutModal: React.FC = () => {
  const { checkoutFlow, closeCheckout, createBooking, startCall } = useApp();

  const [selectedMethod, setSelectedMethod] = useState<'upi' | 'card' | 'netbanking'>('upi');
  const [upiId, setUpiId] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [selectedBank, setSelectedBank] = useState('HDFC Bank');

  const [isProcessing, setIsProcessing] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);
  const [serverPricing, setServerPricing] = useState<{ baseRate: number; gstAmount: number; totalAmount: number } | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    if (!checkoutFlow) return;
    let locked = false;
    setCheckoutError(null);

    bookingApi.calculatePrice(
      checkoutFlow.influencer.id,
      checkoutFlow.callType.toUpperCase(),
      checkoutFlow.duration
    ).then((res: any) => {
      if (res && typeof res.totalAmount === 'number') {
        setServerPricing({ baseRate: res.baseRate, gstAmount: res.gstAmount, totalAmount: res.totalAmount });
      }
    }).catch(() => { });

    bookingApi.lockSlot({
      creatorId: checkoutFlow.influencer.id,
      scheduledDate: checkoutFlow.scheduledDate,
      scheduledTime: checkoutFlow.scheduledTime,
    }).then(() => {
      locked = true;
    }).catch((err: any) => {
      if (err?.message) setCheckoutError(err.message);
    });

    return () => {
      if (locked && !confirmedBooking) {
        bookingApi.releaseSlot({
          creatorId: checkoutFlow.influencer.id,
          scheduledDate: checkoutFlow.scheduledDate,
          scheduledTime: checkoutFlow.scheduledTime,
        }).catch(() => { });
      }
    };
  }, [checkoutFlow?.influencer.id, checkoutFlow?.scheduledDate, checkoutFlow?.scheduledTime]);

  useEffect(() => {
    if (checkoutFlow) {
      const originalBodyOverflow = document.body.style.overflow;
      const originalHtmlOverflow = document.documentElement.style.overflow;
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && !isProcessing) {
          closeCheckout();
        }
      };
      window.addEventListener('keydown', handleKeyDown);

      return () => {
        document.body.style.overflow = originalBodyOverflow;
        document.documentElement.style.overflow = originalHtmlOverflow;
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [checkoutFlow, isProcessing, closeCheckout]);

  if (!checkoutFlow) return null;

  const { influencer, callType, duration, scheduledDate, scheduledTime, price } = checkoutFlow;

  const basePrice = serverPricing?.baseRate ?? price;
  const platformFee = serverPricing ? 0 : Math.round(basePrice * 0.05);
  const gstAmount = serverPricing?.gstAmount ?? Math.round((basePrice + platformFee) * 0.18);
  const totalPrice = serverPricing?.totalAmount ?? (basePrice + platformFee + gstAmount);

  const handlePayNow = async () => {
    setIsProcessing(true);
    setCheckoutError(null);
    try {
      const newBooking = await createBooking({
        influencerId: influencer.id,
        callType,
        durationMinutes: duration,
        scheduledDate,
        scheduledTime,
        amount: totalPrice,
        paymentMethod: selectedMethod
      });

      setConfirmedBooking(newBooking);
    } catch (err: any) {
      setCheckoutError(err?.message || 'Payment verification failed.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-transparent animate-fadeIn">
      {/* Click outside to close (transparent backdrop - no dark overlay) */}
      <div
        className="fixed inset-0 bg-transparent cursor-pointer"
        onClick={() => !isProcessing && closeCheckout()}
      />

      {/* Main Modal Card */}
      <div className="relative z-10 w-full max-w-xl rounded-3xl bg-white border border-[#E7E6F5] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">

        {/* Top Header */}
        <div className="relative px-6 py-5 border-b border-[#E7E6F5] bg-gradient-to-r from-white via-[#FAF9FF] to-white flex items-center justify-between overflow-hidden">
          {/* Subtle Ambient Background Gradients */}
          <div className="absolute -top-12 -right-12 w-36 h-36 bg-[#6D3DF5]/5 rounded-full blur-2xl pointer-events-none" />
          <div className="absolute -bottom-8 -left-8 w-28 h-28 bg-[#FF8A35]/5 rounded-full blur-xl pointer-events-none" />

          <div className="relative z-10 flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-br from-[#6D3DF5] to-[#8C62FF] text-white flex items-center justify-center shadow-md shadow-[#6D3DF5]/20 shrink-0">
              <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-lg font-black text-[#15192B] tracking-tight truncate">
                {confirmedBooking ? 'Booking Confirmed!' : 'Secure 1-on-1 Call Checkout'}
              </h3>
              <p className="text-[11px] sm:text-xs text-[#69738C] font-medium flex items-center gap-1.5">
                <Lock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#6D3DF5] shrink-0" />
                <span className="truncate">Your payment is 100% secure and encrypted</span>
              </p>
            </div>
          </div>

          <button
            onClick={closeCheckout}
            className="relative z-10 w-8 h-8 rounded-xl bg-[#F7F8FC] hover:bg-[#E7E6F5] text-[#69738C] hover:text-[#15192B] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Close Checkout"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5 text-[#15192B] bg-white">

          {confirmedBooking ? (
            /* Success State */
            <div className="text-center py-4 space-y-5 animate-fadeIn">
              <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-white flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/25 animate-bounce">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Payment Successful • Ref: {confirmedBooking.bookingRef}</span>
                </span>
                <h2 className="mt-3 text-2xl font-black text-[#15192B]">
                  You're Booked with {influencer.name}!
                </h2>
                <p className="text-xs text-[#69738C] max-w-md mx-auto mt-1 leading-relaxed">
                  Your 1-on-1 {confirmedBooking.callType} call session has been verified and confirmed on the server.
                </p>
              </div>

              {/* Booking Summary Box */}
              <div className="p-4 rounded-2xl bg-[#F7F8FC] border border-[#E7E6F5] text-left space-y-3">
                <div className="flex items-center justify-between pb-3 border-b border-[#E7E6F5]">
                  <div className="flex items-center gap-3">
                    <img
                      src={influencer.avatar}
                      alt={influencer.name}
                      className="w-12 h-12 rounded-2xl object-cover ring-2 ring-[#6D3DF5]/20"
                    />
                    <div>
                      <h4 className="text-sm font-extrabold text-[#15192B]">{influencer.name}</h4>
                      <p className="text-xs font-semibold text-[#6D3DF5]">{influencer.category} · Verified Creator</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-black text-emerald-600">₹{confirmedBooking.amount} Paid</div>
                    <div className="text-[10px] text-[#69738C] uppercase font-bold">{confirmedBooking.paymentMethod}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="flex items-center gap-2 text-[#69738C] font-medium">
                    <Calendar className="w-4 h-4 text-[#6D3DF5]" />
                    <span className="text-[#15192B] font-semibold">{confirmedBooking.scheduledDate}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[#69738C] font-medium">
                    <Clock className="w-4 h-4 text-[#FF8A35]" />
                    <span className="text-[#15192B] font-semibold">{confirmedBooking.scheduledTime} ({confirmedBooking.durationMinutes} min)</span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                <button
                  onClick={() => {
                    closeCheckout();
                    startCall(confirmedBooking, false);
                  }}
                  className="w-full flex-1 flex items-center justify-center gap-2 py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#6D3DF5] to-[#8257FF] hover:from-[#5B2BE6] hover:to-[#7143F5] text-white font-extrabold text-sm shadow-lg shadow-[#6D3DF5]/25 transition-all transform hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
                >
                  <Video className="w-4 h-4" />
                  <span>Launch Call Room Preview</span>
                </button>
                <button
                  onClick={closeCheckout}
                  className="w-full sm:w-auto py-3.5 px-6 rounded-2xl bg-[#F7F8FC] hover:bg-[#E7E6F5] text-[#15192B] font-bold text-xs transition-colors cursor-pointer border border-[#E7E6F5]"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            /* Checkout Order Flow */
            <>
              {/* 1. Slot Reservation Banner */}
              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#FFF2E8] border border-[#FFE2CC] text-xs">
                <Clock className="w-5 h-5 text-[#FF8A35] shrink-0" />
                <div className="leading-snug">
                  <span className="font-extrabold text-[#D96509]">Time Slot Reserved: </span>
                  <span className="text-[#843800] font-medium">This slot is locked for 10 minutes to prevent double-booking.</span>
                </div>
              </div>

              {/* 2. Creator Booking Summary Card */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-[#F7F8FC] border border-[#E7E6F5] space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <img
                      src={influencer.avatar}
                      alt={influencer.name}
                      className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover ring-2 ring-[#6D3DF5]/20 shadow-xs shrink-0 aspect-square"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-sm font-extrabold text-[#15192B] truncate">{influencer.name}</h4>
                        <CheckCircle2 className="w-4 h-4 text-[#6D3DF5] fill-[#6D3DF5]/15 shrink-0" />
                      </div>
                      <p className="text-xs text-[#69738C] font-medium mt-0.5 truncate">
                        {influencer.category} · <span className="text-[#6D3DF5] font-semibold">Verified Creator</span>
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-base font-black text-[#15192B]">₹{basePrice}</div>
                    <div className="text-[10px] font-semibold text-[#69738C] whitespace-nowrap">Creator Base Fee</div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#E7E6F5] text-[11px] text-[#69738C]">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F5F1FF] text-[#6D3DF5] font-bold whitespace-nowrap">
                    {callType === 'video' ? <Video className="w-3.5 h-3.5" /> : <PhoneCall className="w-3.5 h-3.5" />}
                    {duration} mins {callType === 'video' ? 'Video Call' : 'Voice Call'}
                  </span>
                  <span className="font-semibold text-[#15192B] flex items-center gap-1.5 whitespace-nowrap">
                    <Calendar className="w-3.5 h-3.5 text-[#69738C]" />
                    {scheduledDate} at {scheduledTime}
                  </span>
                </div>
              </div>

              {/* 3. Payment Methods Tabs */}
              <div className="space-y-2.5">
                <label className="block text-xs font-extrabold text-[#15192B]">
                  Select Payment Method (INR ₹)
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedMethod('upi')}
                    className={`flex flex-col items-center justify-center p-3 rounded-2xl border text-xs font-bold transition-all cursor-pointer ${selectedMethod === 'upi'
                      ? 'bg-[#F5F1FF] border-[#6D3DF5] text-[#6D3DF5] ring-2 ring-[#6D3DF5]/20 shadow-sm'
                      : 'bg-white border-[#E7E6F5] text-[#69738C] hover:border-[#6D3DF5]/40 hover:text-[#15192B]'
                      }`}
                  >
                    <Smartphone className="w-5 h-5 mb-1 text-[#6D3DF5]" />
                    <span>UPI / QR</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedMethod('card')}
                    className={`flex flex-col items-center justify-center p-2 sm:p-3 rounded-2xl border text-[11px] sm:text-xs font-bold transition-all cursor-pointer ${
                      selectedMethod === 'card'
                        ? 'bg-[#F5F1FF] border-[#6D3DF5] text-[#6D3DF5] ring-2 ring-[#6D3DF5]/20 shadow-sm'
                        : 'bg-white border-[#E7E6F5] text-[#69738C] hover:border-[#6D3DF5]/40 hover:text-[#15192B]'
                    }`}
                  >
                    <CreditCard className="w-5 h-5 mb-1 text-[#6D3DF5]" />
                    <span>Card <span className="hidden sm:inline">(Debit/Credit)</span></span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedMethod('netbanking')}
                    className={`flex flex-col items-center justify-center p-2 sm:p-3 rounded-2xl border text-[11px] sm:text-xs font-bold transition-all cursor-pointer ${
                      selectedMethod === 'netbanking'
                        ? 'bg-[#F5F1FF] border-[#6D3DF5] text-[#6D3DF5] ring-2 ring-[#6D3DF5]/20 shadow-sm'
                        : 'bg-white border-[#E7E6F5] text-[#69738C] hover:border-[#6D3DF5]/40 hover:text-[#15192B]'
                    }`}
                  >
                    <Building2 className="w-5 h-5 mb-1 text-[#6D3DF5]" />
                    <span>Net Banking</span>
                  </button>
                </div>

                {/* Method Details Box */}
                <div className="p-3.5 sm:p-4 rounded-2xl bg-[#F7F8FC] border border-[#E7E6F5]">
                  {selectedMethod === 'upi' && (
                    <div className="space-y-3.5">
                      <div className="flex items-center gap-3 sm:gap-3.5">
                        <div className="w-16 h-16 sm:w-20 sm:h-20 bg-white rounded-2xl p-1.5 flex items-center justify-center shadow-sm border border-[#E7E6F5] shrink-0">
                          <QrCode className="w-full h-full text-[#15192B]" />
                        </div>
                        <div className="flex-1 min-w-0 text-xs">
                          <div className="font-extrabold text-[#15192B]">Scan QR Code with any UPI App</div>
                          <div className="text-[11px] text-[#69738C] mt-0.5 font-medium">
                            Google Pay, PhonePe, Paytm, CRED, BHIM
                          </div>
                          <div className="mt-2 text-[10px] text-[#6D3DF5] font-mono font-bold bg-[#F5F1FF] px-2.5 py-1 rounded-lg inline-block border border-[#6D3DF5]/20 break-all">
                            VPA: bookmystar.pay@icici
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-[#E7E6F5]">
                        <label className="text-[11px] font-bold text-[#69738C] block mb-1">
                          Or enter your UPI ID
                        </label>
                        <input
                          type="text"
                          value={upiId}
                          onChange={e => setUpiId(e.target.value)}
                          placeholder="yourname@okaxis / yourname@upi"
                          className="w-full px-3.5 py-2 text-xs rounded-xl bg-white border border-[#E7E6F5] text-[#15192B] placeholder-[#69738C]/50 focus:outline-none focus:border-[#6D3DF5] focus:ring-2 focus:ring-[#6D3DF5]/10 font-medium"
                        />
                      </div>
                    </div>
                  )}

                  {selectedMethod === 'card' && (
                    <div className="space-y-3 text-xs">
                      <div>
                        <label className="text-[11px] font-bold text-[#69738C] block mb-1">Card Number</label>
                        <input
                          type="text"
                          value={cardNumber}
                          onChange={e => setCardNumber(e.target.value)}
                          className="w-full px-3.5 py-2 text-xs rounded-xl bg-white border border-[#E7E6F5] text-[#15192B] font-mono focus:outline-none focus:border-[#6D3DF5] focus:ring-2 focus:ring-[#6D3DF5]/10 font-medium"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-bold text-[#69738C] block mb-1">Expiry (MM/YY)</label>
                          <input
                            type="text"
                            value={cardExpiry}
                            onChange={e => setCardExpiry(e.target.value)}
                            className="w-full px-3.5 py-2 text-xs rounded-xl bg-white border border-[#E7E6F5] text-[#15192B] font-mono focus:outline-none focus:border-[#6D3DF5] focus:ring-2 focus:ring-[#6D3DF5]/10 font-medium"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-[#69738C] block mb-1">CVV</label>
                          <input
                            type="password"
                            value={cardCvv}
                            onChange={e => setCardCvv(e.target.value)}
                            maxLength={4}
                            className="w-full px-3.5 py-2 text-xs rounded-xl bg-white border border-[#E7E6F5] text-[#15192B] font-mono focus:outline-none focus:border-[#6D3DF5] focus:ring-2 focus:ring-[#6D3DF5]/10 font-medium"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {selectedMethod === 'netbanking' && (
                    <div className="space-y-2 text-xs">
                      <label className="text-[11px] font-bold text-[#69738C] block">Select Your Bank</label>
                      <select
                        value={selectedBank}
                        onChange={e => setSelectedBank(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#E7E6F5] text-[#15192B] font-semibold focus:outline-none focus:border-[#6D3DF5] focus:ring-2 focus:ring-[#6D3DF5]/10"
                      >
                        <option>HDFC Bank</option>
                        <option>ICICI Bank</option>
                        <option>State Bank of India (SBI)</option>
                        <option>Axis Bank</option>
                        <option>Kotak Mahindra Bank</option>
                        <option>Punjab National Bank</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* 4. Price Breakdown Calculation */}
              <div className="p-4 rounded-2xl bg-[#F7F8FC] border border-[#E7E6F5] space-y-2 text-xs">
                <div className="flex justify-between text-[#69738C] font-medium">
                  <span>Call Booking Base Price</span>
                  <span className="text-[#15192B] font-bold">₹{basePrice}</span>
                </div>
                <div className="flex justify-between text-[#69738C] font-medium">
                  <span>Platform Convenience Fee (5%)</span>
                  <span className="text-[#15192B] font-bold">₹{platformFee}</span>
                </div>
                <div className="flex justify-between text-[#69738C] font-medium">
                  <span>Goods & Services Tax (18% GST)</span>
                  <span className="text-[#15192B] font-bold">₹{gstAmount}</span>
                </div>
                <div className="pt-2.5 border-t border-[#E7E6F5] flex justify-between items-center text-sm">
                  <span className="font-extrabold text-[#15192B]">Total Amount Payable</span>
                  <span className="text-[#6D3DF5] font-black text-lg">₹{totalPrice}</span>
                </div>
              </div>

              {/* 5. 100% Protection Policy Note */}
              <div className="text-[11px] text-[#69738C] flex items-start gap-2 leading-relaxed bg-[#FAF9FF] p-3 rounded-xl border border-[#E7E6F5]">
                <ShieldCheck className="w-4 h-4 text-[#6D3DF5] shrink-0 mt-0.5" />
                <span>
                  <strong className="font-bold text-[#15192B]">100% Protection Policy:</strong> Free cancellation up to 4 hours before the session. If the creator fails to attend or technical issues interrupt the call, a full refund is immediately credited.
                </span>
              </div>

              {checkoutError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {checkoutError}
                </div>
              )}

              {/* 6. Submit Payment CTA */}
              <button
                type="button"
                onClick={handlePayNow}
                disabled={isProcessing}
                className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-[#6D3DF5] to-[#8257FF] hover:from-[#5B2BE6] hover:to-[#7143F5] text-white font-black text-sm shadow-lg shadow-[#6D3DF5]/25 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 active:scale-[0.99]"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying with Payment Gateway...</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Pay ₹{totalPrice} Securely</span>
                  </>
                )}
              </button>
            </>
          )}

        </div>

      </div>
    </div>
  );
};

