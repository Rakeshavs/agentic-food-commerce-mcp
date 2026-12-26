import { Bike, Home, Store } from 'lucide-react';
import type { OrderRecord } from '../types';

interface Props {
  order: OrderRecord;
}

const PROGRESS_BY_STATUS: Record<OrderRecord['status'], number> = {
  PLACED: 12,
  ACCEPTED: 28,
  PREPARING: 50,
  OUT_FOR_DELIVERY: 78,
  DELIVERED: 100,
  CANCELLED: 0,
};

const HEADLINE_BY_STATUS: Record<OrderRecord['status'], string> = {
  PLACED: 'Order confirmed!',
  ACCEPTED: 'Restaurant accepted your order',
  PREPARING: 'Preparing your delicious food',
  OUT_FOR_DELIVERY: 'Order is on the way 🛵',
  DELIVERED: 'Order delivered! Enjoy your meal',
  CANCELLED: 'Order cancelled',
};

/**
 * Zomato/Swiggy inspired live delivery tracking map panel.
 * Displays Restaurant pin -> Live Rider marker -> Home pin with animated route line.
 */
export function LiveTrackingMap({ order }: Props) {
  const pct = PROGRESS_BY_STATUS[order.status] ?? 0;
  const remainingMins =
    order.status === 'DELIVERED'
      ? 0
      : Math.max(2, Math.round(order.etaMinutes * (1 - pct / 110)));

  return (
    <div className="rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm">
      {/* Green status header matching screenshot */}
      <div
        className={`px-4 py-2.5 text-white ${
          order.status === 'CANCELLED' ? 'bg-rose-600' : 'bg-emerald-600'
        }`}
      >
        <div className="text-xs font-extrabold">{HEADLINE_BY_STATUS[order.status]}</div>
        {order.status !== 'CANCELLED' && (
          <div className="text-[11px] text-white/90">
            {order.status === 'DELIVERED'
              ? `Delivered to ${order.deliveryAddress}`
              : `Arriving in ~${remainingMins} minutes • ${order.restaurantName}`}
          </div>
        )}
      </div>

      {/* Stylized Live Route Map Canvas */}
      <div className="relative h-32 bg-[#EEF2F6] overflow-hidden">
        {/* Subtle street grid */}
        <svg className="absolute inset-0 w-full h-full opacity-60" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#CBD5E1" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)" />
          {/* Curved route line */}
          <path
            d="M 42 78 Q 140 20, 220 72 T 360 54"
            fill="none"
            stroke="#94A3B8"
            strokeWidth="4"
            strokeDasharray="6 6"
          />
          <path
            d="M 42 78 Q 140 20, 220 72 T 360 54"
            fill="none"
            stroke="#2563EB"
            strokeWidth="4"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={`${pct} 100`}
          />
        </svg>

        {/* Restaurant pin */}
        <div className="absolute left-6 top-[56px] flex flex-col items-center">
          <div className="h-8 w-8 rounded-full bg-white border-2 border-[#E23744] shadow-md flex items-center justify-center text-[#E23744]">
            <Store className="h-4 w-4" />
          </div>
          <span className="text-[9px] font-bold bg-white/90 px-1.5 rounded mt-0.5 text-slate-700 max-w-[70px] truncate">
            {order.restaurantName}
          </span>
        </div>

        {/* Moving rider marker */}
        {order.status !== 'CANCELLED' && (
          <div
            className="absolute top-[38px] -translate-x-1/2 transition-all duration-1000 ease-out flex flex-col items-center"
            style={{ left: `${Math.min(86, Math.max(16, 12 + pct * 0.72))}%` }}
          >
            <div className="h-8 w-8 rounded-full bg-blue-600 text-white shadow-lg ring-4 ring-blue-500/25 flex items-center justify-center">
              <Bike className="h-4 w-4" />
            </div>
            <span className="text-[9px] font-bold bg-slate-900 text-white px-1.5 py-0.5 rounded mt-0.5 shadow">
              {remainingMins > 0 ? `${remainingMins} min` : 'Here!'}
            </span>
          </div>
        )}

        {/* Home pin */}
        <div className="absolute right-6 top-[32px] flex flex-col items-center">
          <div className="h-8 w-8 rounded-full bg-white border-2 border-emerald-600 shadow-md flex items-center justify-center text-emerald-700">
            <Home className="h-4 w-4" />
          </div>
          <span className="text-[9px] font-bold bg-white/90 px-1.5 rounded mt-0.5 text-slate-700">
            Home
          </span>
        </div>
      </div>
    </div>
  );
}
