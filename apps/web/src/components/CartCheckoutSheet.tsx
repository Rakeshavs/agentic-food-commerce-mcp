import { CheckCircle2, Clock, Minus, PackageX, ShieldAlert, ShoppingBag, Trash2, X } from 'lucide-react';
import { getFoodImage, handleFoodImgError } from '../utils/foodImages';
import { LiveTrackingMap } from './LiveTrackingMap';
import type { CartView, OrderRecord, PreviewOrderResponse } from '../types';

const STEPS = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const;

interface Props {
  open: boolean;
  tab: 'cart' | 'orders';
  onTabChange: (t: 'cart' | 'orders') => void;
  onClose: () => void;
  cart: CartView | null;
  preview: PreviewOrderResponse | null;
  orders: OrderRecord[];
  busy: boolean;
  onUpdateQty: (dishId: string, qty: number) => void;
  onRemove: (itemId: string) => void;
  onPreview: () => void;
  onConfirmPlace: (confirmationId: string, highValueConfirmed: boolean) => void;
  onCancelOrder: (orderId: string) => void;
}

export function CartCheckoutSheet({
  open,
  tab,
  onTabChange,
  onClose,
  cart,
  preview,
  orders,
  busy,
  onUpdateQty,
  onRemove,
  onPreview,
  onConfirmPlace,
  onCancelOrder,
}: Props) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-end bg-slate-950/35 backdrop-blur-sm sm:p-4">
      <div className="w-full sm:w-[440px] max-h-[92vh] sm:h-[calc(100vh-32px)] bg-[#F8F9FB] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-white px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button
              onClick={() => onTabChange('cart')}
              className={`px-3.5 py-1.5 rounded-lg transition ${
                tab === 'cart' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Cart ({cart?.itemCount ?? 0})
            </button>
            <button
              onClick={() => onTabChange('orders')}
              className={`px-3.5 py-1.5 rounded-lg transition ${
                tab === 'orders' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Orders ({orders.length})
            </button>
          </div>
          <button
            onClick={onClose}
            className="h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {tab === 'cart' ? (
            !cart || cart.items.length === 0 ? (
              <div className="py-16 text-center space-y-2 text-slate-400">
                <ShoppingBag className="h-10 w-10 mx-auto opacity-40" />
                <p className="text-sm font-semibold text-slate-600">Your cart is empty</p>
                <p className="text-xs">Browse dishes or ask Genie AI for recommendations.</p>
              </div>
            ) : (
              <>
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-emerald-800 flex items-center justify-between">
                  <span>All items verified safe for your profile</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                </div>

                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm divide-y divide-slate-100">
                  {cart.items.map((item) => (
                    <div key={item.id} className="p-3.5 flex items-center gap-3">
                      <img
                        src={getFoodImage(item.dishName)}
                        onError={handleFoodImgError}
                        alt={item.dishName}
                        className="h-14 w-14 rounded-xl object-cover shrink-0 bg-slate-100"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-2.5 w-2.5 rounded-sm border flex items-center justify-center shrink-0 ${
                              item.vegType === 'veg'
                                ? 'border-emerald-600'
                                : item.vegType === 'egg'
                                ? 'border-amber-600'
                                : 'border-rose-600'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                item.vegType === 'veg'
                                  ? 'bg-emerald-600'
                                  : item.vegType === 'egg'
                                  ? 'bg-amber-600'
                                  : 'bg-rose-600'
                              }`}
                            />
                          </span>
                          <div className="text-sm font-bold text-slate-900 truncate">
                            {item.dishName}
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {item.restaurantName}
                        </div>
                        <div className="text-xs font-bold text-slate-900 mt-1">
                          ₹{item.lineTotal}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5">
                        <div className="flex items-center rounded-lg border border-rose-200 bg-rose-50/70">
                          <button
                            disabled={busy}
                            onClick={() =>
                              item.quantity > 1
                                ? onUpdateQty(item.dishId, item.quantity - 1)
                                : onRemove(item.id)
                            }
                            className="p-1.5 text-[#E23744] hover:bg-rose-100 rounded-l-lg"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="px-2 text-xs font-bold text-[#E23744]">
                            {item.quantity}
                          </span>
                          <button
                            disabled={busy}
                            onClick={() => onUpdateQty(item.dishId, item.quantity + 1)}
                            className="p-1.5 text-[#E23744] hover:bg-rose-100 rounded-r-lg text-xs font-bold leading-none"
                          >
                            +
                          </button>
                        </div>
                        <button
                          disabled={busy}
                          onClick={() => onRemove(item.id)}
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Bill Summary */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 space-y-2 text-xs">
                  <div className="font-bold text-sm text-slate-900 mb-1">Bill Summary</div>
                  <div className="flex justify-between text-slate-600">
                    <span>Item Total</span>
                    <span>₹{cart.subtotal}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Delivery Fee</span>
                    <span>₹{cart.deliveryFee}</span>
                  </div>
                  <div className="border-t border-dashed border-slate-200 pt-2 flex justify-between font-extrabold text-base text-slate-900">
                    <span>To Pay</span>
                    <span>₹{cart.totalAmount}</span>
                  </div>
                  {cart.estimatedEtaMinutes && (
                    <div className="flex items-center gap-1.5 text-emerald-700 font-semibold pt-1">
                      <Clock className="h-3.5 w-3.5" />
                      Delivery in {cart.estimatedEtaMinutes} mins
                    </div>
                  )}
                </div>

                {(cart.exceedsDefaultBudget || cart.requiresHighValueConfirmation) && (
                  <div className="flex items-start gap-2 rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      {cart.requiresHighValueConfirmation
                        ? 'High-value order (> ₹2,000): explicit confirmation required before placing.'
                        : `This order exceeds your default budget of ₹${cart.defaultBudget}.`}
                    </span>
                  </div>
                )}

                {preview && (
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 space-y-1 text-xs text-emerald-900">
                    <div className="font-bold">Ready to place order!</div>
                    <div className="text-[11px]">
                      Snapshot Confirmation ID:{' '}
                      <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-200 font-mono text-[10px]">
                        {preview.confirmation_id}
                      </code>
                    </div>
                  </div>
                )}
              </>
            )
          ) : orders.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-xs">
              <Clock className="h-10 w-10 mx-auto opacity-40 mb-2" />
              <p className="font-semibold text-sm text-slate-600">No orders yet</p>
              <p>Place your first order to watch live SSE tracking.</p>
            </div>
          ) : (
            orders.map((order) => {
              const idx = STEPS.indexOf(order.status as (typeof STEPS)[number]);
              const isCancelled = order.status === 'CANCELLED';
              const canCancel = order.status === 'PLACED' || order.status === 'ACCEPTED';
              return (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900">{order.restaurantName}</div>
                      <div className="text-[11px] text-slate-500">
                        {order.items.map((i) => `${i.quantity}× ${i.dishName}`).join(', ')}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        isCancelled
                          ? 'bg-rose-100 text-rose-700'
                          : order.status === 'DELIVERED'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {order.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  {isCancelled ? (
                    <div className="flex items-center gap-1.5 text-xs text-rose-600 font-medium">
                      <PackageX className="h-4 w-4" /> Order cancelled
                    </div>
                  ) : (
                    <>
                      <LiveTrackingMap order={order} />
                      <div className="flex gap-1 pt-1">
                        {STEPS.map((s, i) => (
                          <div key={s} className="flex-1 flex flex-col gap-1">
                            <div
                              className={`h-1.5 w-full rounded-full transition-all ${
                                i <= idx ? 'bg-emerald-500' : 'bg-slate-200'
                              }`}
                            />
                            <span
                              className={`text-[9px] font-bold text-center leading-tight ${
                                i <= idx ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {s === 'OUT_FOR_DELIVERY'
                                ? 'On Way'
                                : s.charAt(0) + s.slice(1).toLowerCase()}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="font-extrabold text-slate-900">₹{order.totalAmount}</span>
                    <span className="text-[11px] text-slate-500 truncate max-w-[190px]">
                      {order.statusHistory?.[order.statusHistory.length - 1]?.note}
                    </span>
                    {canCancel && (
                      <button
                        onClick={() => onCancelOrder(order.id)}
                        className="text-rose-600 hover:underline font-semibold text-xs"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Sticky Checkout Footer */}
        {tab === 'cart' && cart && cart.items.length > 0 && (
          <div className="bg-white border-t border-slate-100 p-4">
            {!preview ? (
              <button
                disabled={busy}
                onClick={onPreview}
                className="w-full rounded-2xl bg-[#E23744] hover:bg-[#cb2d3a] py-3.5 text-sm font-bold text-white shadow-lg shadow-[#E23744]/25 transition"
              >
                Preview Order &amp; Continue • ₹{cart.totalAmount}
              </button>
            ) : (
              <button
                disabled={busy}
                onClick={() =>
                  onConfirmPlace(preview.confirmation_id, preview.requires_high_value_confirmation)
                }
                className="w-full rounded-2xl bg-emerald-600 hover:bg-emerald-700 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition"
              >
                {preview.requires_high_value_confirmation
                  ? `Confirm High-Value Order • ₹${cart.totalAmount}`
                  : `Confirm & Place Order • ₹${cart.totalAmount}`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
