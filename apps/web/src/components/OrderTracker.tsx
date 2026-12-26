import { CheckCircle2, Clock, PackageX } from 'lucide-react';
import type { OrderRecord } from '../types';

const STEPS = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const;

interface Props {
  orders: OrderRecord[];
  onCancel: (orderId: string) => void;
}

export function OrderTracker({ orders, onCancel }: Props) {
  if (orders.length === 0) return null;

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Clock className="h-4 w-4 text-emerald-400" />
        <h3 className="font-semibold text-sm text-white">Live Order Tracking (SSE)</h3>
      </div>

      <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
        {orders.slice(0, 3).map((order) => {
          const idx = STEPS.indexOf(order.status as (typeof STEPS)[number]);
          const isCancelled = order.status === 'CANCELLED';
          const canCancel = order.status === 'PLACED' || order.status === 'ACCEPTED';

          return (
            <div
              key={order.id}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2"
            >
              <div className="flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-white">{order.restaurantName}</span>
                  <span className="ml-2 text-slate-400">₹{order.totalAmount}</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                    isCancelled
                      ? 'bg-rose-500/20 text-rose-300'
                      : order.status === 'DELIVERED'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-orange-500/20 text-orange-300'
                  }`}
                >
                  {order.status.replace(/_/g, ' ')}
                </span>
              </div>

              {isCancelled ? (
                <div className="flex items-center gap-1.5 text-[11px] text-rose-300">
                  <PackageX className="h-3.5 w-3.5" />
                  Order cancelled
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  {STEPS.map((step, i) => (
                    <div key={step} className="flex-1 flex flex-col items-center gap-1">
                      <div
                        className={`h-1.5 w-full rounded-full transition-all ${
                          i <= idx ? 'bg-emerald-400' : 'bg-slate-800'
                        }`}
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>
                  {order.statusHistory?.[order.statusHistory.length - 1]?.note ?? 'Processing...'}
                </span>
                {canCancel && (
                  <button
                    onClick={() => onCancel(order.id)}
                    className="text-rose-400 hover:text-rose-300 font-medium"
                  >
                    Cancel
                  </button>
                )}
                {order.status === 'DELIVERED' && (
                  <span className="flex items-center gap-1 text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" /> Done
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
