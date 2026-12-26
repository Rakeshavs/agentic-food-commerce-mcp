import { Minus, Plus, ShieldAlert, ShoppingBag, Trash2 } from 'lucide-react';
import type { CartView, PreviewOrderResponse } from '../types';

interface Props {
  cart: CartView | null;
  preview: PreviewOrderResponse | null;
  busy: boolean;
  onUpdateQty: (dishId: string, qty: number) => void;
  onRemove: (itemId: string) => void;
  onPreview: () => void;
  onConfirmPlace: (confirmationId: string, highValueConfirmed: boolean) => void;
}

export function CartPanel({
  cart,
  preview,
  busy,
  onUpdateQty,
  onRemove,
  onPreview,
  onConfirmPlace,
}: Props) {
  return (
    <div className="flex flex-col h-full rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 text-orange-400" />
          <h2 className="font-semibold text-sm text-white">Live Cart</h2>
        </div>
        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
          {cart?.itemCount ?? 0} item{(cart?.itemCount ?? 0) === 1 ? '' : 's'}
        </span>
      </div>

      {!cart || cart.items.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-500 text-xs py-10">
          <ShoppingBag className="h-8 w-8 mb-2 opacity-40" />
          <p>Your cart is empty.</p>
          <p className="mt-1">Ask Genie to find something tasty!</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {cart.items.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-white flex items-center gap-1.5">
                    <span
                      className={`inline-block h-2 w-2 rounded-full ${
                        item.vegType === 'veg'
                          ? 'bg-emerald-400'
                          : item.vegType === 'egg'
                          ? 'bg-amber-400'
                          : 'bg-rose-500'
                      }`}
                    />
                    {item.dishName}
                  </div>
                  <div className="text-[11px] text-slate-400">{item.restaurantName}</div>
                </div>
                <span className="text-xs font-semibold text-white">₹{item.lineTotal}</span>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <button
                    disabled={busy}
                    onClick={() =>
                      item.quantity > 1
                        ? onUpdateQty(item.dishId, item.quantity - 1)
                        : onRemove(item.id)
                    }
                    className="h-6 w-6 rounded-md bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-200"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="text-xs font-medium w-5 text-center">{item.quantity}</span>
                  <button
                    disabled={busy}
                    onClick={() => onUpdateQty(item.dishId, item.quantity + 1)}
                    className="h-6 w-6 rounded-md bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-200"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
                <button
                  disabled={busy}
                  onClick={() => onRemove(item.id)}
                  className="text-slate-500 hover:text-rose-400 transition"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {cart && cart.items.length > 0 && (
        <div className="mt-3 pt-3 border-t border-slate-800 space-y-2">
          <div className="text-xs space-y-1 text-slate-300">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>₹{cart.subtotal}</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Delivery Fee</span>
              <span>₹{cart.deliveryFee}</span>
            </div>
            <div className="flex justify-between font-semibold text-white text-sm pt-1">
              <span>Total</span>
              <span>₹{cart.totalAmount}</span>
            </div>
            {cart.estimatedEtaMinutes && (
              <div className="text-[11px] text-emerald-400">
                Estimated delivery: ~{cart.estimatedEtaMinutes} min
              </div>
            )}
          </div>

          {(cart.exceedsDefaultBudget || cart.requiresHighValueConfirmation) && (
            <div className="flex items-start gap-2 rounded-lg bg-amber-500/10 border border-amber-500/30 p-2 text-[11px] text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                {cart.requiresHighValueConfirmation
                  ? 'Order exceeds ₹2,000 — explicit high-value confirmation required.'
                  : `Exceeds your default budget (₹${cart.defaultBudget}).`}
              </span>
            </div>
          )}

          {!preview ? (
            <button
              disabled={busy}
              onClick={onPreview}
              className="w-full rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 py-2 text-xs font-semibold text-white transition"
            >
              Preview Order & Get Confirmation ID
            </button>
          ) : (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-2.5 space-y-2">
              <div className="text-[11px] text-emerald-200">
                <span className="font-semibold">Confirmation ID:</span>{' '}
                <code className="text-[10px] bg-slate-950 px-1.5 py-0.5 rounded">
                  {preview.confirmation_id}
                </code>
              </div>
              <button
                disabled={busy}
                onClick={() =>
                  onConfirmPlace(
                    preview.confirmation_id,
                    preview.requires_high_value_confirmation
                  )
                }
                className="w-full rounded-lg bg-emerald-500 hover:bg-emerald-600 py-2 text-xs font-semibold text-white transition"
              >
                {preview.requires_high_value_confirmation
                  ? `Confirm High-Value Order (₹${cart.totalAmount})`
                  : `Place Order (₹${cart.totalAmount})`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
