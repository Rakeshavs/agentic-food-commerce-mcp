import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  MapPin,
  Mic,
  Minus,
  PhoneOff,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Star,
  Store,
  Wrench,
  X,
} from 'lucide-react';
import { getFoodImage, handleFoodImgError } from '../utils/foodImages';
import type {
  CartView,
  ChatMessage,
  RecommendedDishCard,
  ToolTraceEntry,
  UserInfo,
  UserProfile,
} from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  user: UserInfo | null;
  profile: UserProfile;
  cart: CartView | null;
  pendingConfirmationId: string | null;
  messages: ChatMessage[];
  input: string;
  setInput: (val: string) => void;
  streaming: boolean;
  liveTools: ToolTraceEntry[];
  onSend: (text: string) => void;
  onQuickAdd: (dish: RecommendedDishCard) => void;
  onUpdateCartQty: (dishId: string, qty: number) => void;
  onPreviewOrder: () => void;
  onAuthorizePlaceOrder: (
    confirmationId: string,
    highValueConfirmed: boolean,
    paymentMethod: 'wallet' | 'upi' | 'card' | 'cod'
  ) => void;
  geminiLive: {
    connected: boolean;
    connecting: boolean;
    speaking: boolean;
    voiceName: string;
    bargeInCount: number;
    error: string | null;
    toggle: () => void;
    disconnect: () => void;
  };
  usualPrompt?: string | null;
}

/**
 * Matches the uploaded reference design exactly:
 * - Clean white sheet with deep forest-teal (#0F2A2E) bottom input dock
 * - Soft mint (#D5ECE6 / #BCE5D8) user bubbles, "+ Add" pills, and qty steppers
 * - Single voice engine: Gemini Live API (Aoede) WebSocket with instant RMS barge-in
 *   (zero collision with legacy push-to-talk/browser TTS!)
 */
export function GenieBotSheet({
  open,
  onClose,
  user,
  profile,
  cart,
  pendingConfirmationId,
  messages,
  input,
  setInput,
  streaming,
  liveTools,
  onSend,
  onQuickAdd,
  onUpdateCartQty,
  onPreviewOrder,
  onAuthorizePlaceOrder,
  geminiLive,
  usualPrompt,
}: Props) {
  const endRef = useRef<HTMLDivElement>(null);
  const [expandedTrace, setExpandedTrace] = useState<string | null>(null);
  const [expandedDishes, setExpandedDishes] = useState<Record<string, boolean>>({});
  const [showPaymentPicker, setShowPaymentPicker] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'qr' | 'card' | 'cod'>('wallet');
  const walletBalance = profile.walletBalance ?? 0;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, liveTools, streaming, open, cart?.itemCount]);

  if (!open) return null;

  const firstName = user?.name?.split(' ')[0] || 'there';
  const quickPrompts = [
    'Give me the 2 best-rated veg foods around me',
    'Spicy paneer under ₹300 in 30 mins',
    'Where is my order?',
    ...(usualPrompt ? [usualPrompt] : []),
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-end bg-black/35 backdrop-blur-sm sm:p-4">
      <div className="w-full sm:w-[430px] h-[93vh] sm:h-[calc(100vh-32px)] rounded-t-[28px] sm:rounded-[28px] bg-[#F8FAF9] shadow-2xl border border-slate-200/80 flex flex-col overflow-hidden">
        {/* Clean Minimal Sheet Top Header */}
        <div className="px-5 pt-4 pb-3 bg-white border-b border-slate-100 flex items-center justify-between">
          <div>
            <div className="text-[13px] text-slate-600">
              Hello <span className="font-semibold text-slate-900">{firstName}</span>. I&apos;m{' '}
              <span className="font-extrabold text-[#0F2A2E]">Genie AI</span> from Twiggy
            </div>
            <div className="text-[11px] text-slate-400">
              {profile.city} • {profile.diet.toUpperCase()}
              {profile.allergens.length > 0 ? ` • No ${profile.allergens.join(', ')}` : ''}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              geminiLive.disconnect();
              onClose();
            }}
            className="h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live Gemini Audio Banner (ONLY shown when real-time Aoede WS is active) */}
        {(geminiLive.connected || geminiLive.connecting) && (
          <div className="px-4 py-2.5 bg-[#0F2A2E] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative h-7 w-7 flex items-center justify-center shrink-0">
                <span
                  className={`absolute inset-0 rounded-full blur-sm ${
                    geminiLive.speaking
                      ? 'bg-[#6EE7B7]/80 animate-ping'
                      : 'bg-[#BCE5D8]/50 animate-pulse'
                  }`}
                />
                <span className="relative h-5 w-5 rounded-full bg-[#BCE5D8] flex items-center justify-center">
                  <Sparkles className="h-3 w-3 text-[#0F2A2E]" />
                </span>
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">
                  {geminiLive.connecting
                    ? 'Connecting to Gemini Live...'
                    : geminiLive.speaking
                    ? `${geminiLive.voiceName} speaking — talk to interrupt`
                    : `Listening live · ${geminiLive.voiceName}`}
                </div>
                <div className="text-[10px] text-[#BCE5D8]/80">
                  Two-way voice • 8 MCP tools • RMS barge-in
                  {geminiLive.bargeInCount > 0 ? ` • ${geminiLive.bargeInCount} cut-in` : ''}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={geminiLive.disconnect}
              className="inline-flex items-center gap-1 rounded-full bg-rose-500/90 hover:bg-rose-500 px-2.5 py-1 text-[10px] font-bold text-white shrink-0"
            >
              <PhoneOff className="h-3 w-3" />
              End
            </button>
          </div>
        )}

        {/* Main Scrollable Chat Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {messages.length === 0 && (
            <div className="space-y-3 pt-1">
              <p className="text-sm text-slate-600">What can I do for you?</p>
              <div className="flex flex-wrap gap-2">
                {quickPrompts.map((p) => (
                  <button
                    key={p}
                    onClick={() => onSend(p)}
                    className="rounded-xl bg-[#D5ECE6] hover:bg-[#BCE5D8] text-[#0F2A2E] px-3 py-2 text-xs font-medium text-left transition"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col gap-2 ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              {msg.role === 'user' ? (
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#D5ECE6] text-[#0F2A2E] px-3.5 py-2 text-[13px] font-medium leading-relaxed">
                  {msg.content}
                </div>
              ) : (
                <div className="max-w-[96%] text-[13px] text-slate-800 leading-relaxed whitespace-pre-wrap">
                  {msg.content ||
                    (streaming ? (
                      <span className="inline-flex items-center gap-2 text-slate-500">
                        Ok! please wait.. <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      </span>
                    ) : null)}
                </div>
              )}

              {/* Stacked Dish Recommendation Cards (Exact Screenshot Layout!) */}
              {msg.recommendedDishes && msg.recommendedDishes.length > 0 && (() => {
                const isExpanded = Boolean(expandedDishes[msg.id]);
                const visibleDishes = isExpanded
                  ? msg.recommendedDishes
                  : msg.recommendedDishes.slice(0, 8);
                const hiddenCount = msg.recommendedDishes.length - visibleDishes.length;
                return (
                <div className="w-full space-y-2.5 pt-0.5">
                  {visibleDishes.map((dish) => (
                    <div
                      key={dish.id}
                      className="rounded-2xl bg-white border border-slate-100 shadow-sm p-3 flex flex-col gap-2"
                    >
                      <div className="flex items-start gap-3">
                        <img
                          src={getFoodImage(dish.name, dish.cuisine)}
                          onError={handleFoodImgError}
                          alt={dish.name}
                          className="h-14 w-14 rounded-xl object-cover shrink-0 bg-slate-100"
                          loading="lazy"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="text-[13px] font-bold text-slate-900 leading-snug truncate">
                              {dish.name}
                            </div>
                            <div className="text-[13px] font-extrabold text-slate-900 shrink-0">
                              ₹{dish.price}
                            </div>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <div className="text-[11px] text-slate-500">
                              {dish.vegType.toUpperCase()} • Spice {dish.spiceLevel}/5
                            </div>
                            <button
                              type="button"
                              onClick={() => onQuickAdd(dish)}
                              className="rounded-full bg-[#BCE5D8] hover:bg-[#9FD9C7] text-[#0F2A2E] px-3 py-1 text-[11px] font-bold transition shrink-0"
                            >
                              + add item
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 text-[11px] text-slate-500 border-t border-slate-50 pt-1.5">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          {dish.rating.toFixed(1)}
                        </span>
                        <span className="inline-flex items-center gap-1 truncate">
                          <Store className="h-3 w-3 text-slate-400" />
                          {dish.restaurantName}
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0 ml-auto">
                          <MapPin className="h-3 w-3 text-slate-400" />
                          {dish.etaMinutes} min
                        </span>
                      </div>
                    </div>
                  ))}
                  {msg.recommendedDishes.length > 8 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedDishes((prev) => ({ ...prev, [msg.id]: !isExpanded }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white hover:bg-slate-50 py-2 text-xs font-bold text-[#0F2A2E] transition"
                    >
                      {isExpanded
                        ? 'Show fewer dishes'
                        : `Show ${hiddenCount} more dish${hiddenCount > 1 ? 'es' : ''}`}
                    </button>
                  )}
                </div>
                );
              })()}

              {/* Safety Guardrail Alerts */}
              {msg.safetyAlerts && msg.safetyAlerts.length > 0 && (
                <div className="w-full space-y-1">
                  {msg.safetyAlerts.map((alert, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-800"
                    >
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                      <span>{alert}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Collapsible MCP Tool Pill */}
              {msg.toolTrace && msg.toolTrace.length > 0 && (
                <div>
                  <button
                    type="button"
                    onClick={() => setExpandedTrace(expandedTrace === msg.id ? null : msg.id)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-[10px] font-semibold text-slate-500 hover:text-slate-800 transition"
                  >
                    <Wrench className="h-3 w-3 text-[#0F2A2E]" />
                    {msg.toolTrace.length} MCP tool{msg.toolTrace.length > 1 ? 's' : ''}
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                  </button>
                  {expandedTrace === msg.id && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {msg.toolTrace.map((t, idx) => (
                        <span
                          key={idx}
                          className={`rounded-md px-2 py-0.5 text-[10px] font-mono border ${
                            t.isError
                              ? 'bg-rose-50 border-rose-200 text-rose-700'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          }`}
                        >
                          {t.tool} ({t.durationMs}ms)
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {streaming && liveTools.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {liveTools.map((t, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 rounded-full bg-[#D5ECE6] px-2.5 py-1 text-[10px] font-mono text-[#0F2A2E]"
                >
                  <Loader2 className="h-2.5 w-2.5 animate-spin" />
                  {t.tool}
                </span>
              ))}
            </div>
          )}

          {/* In-Chat Order & Payment Card (Matches Right Phone in Screenshot!) */}
          {cart && cart.items.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-100 shadow-sm p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-500">Here is your order</div>

              <div className="space-y-3">
                {cart.items.map((item) => (
                  <div key={item.id} className="flex items-center gap-3">
                    <img
                      src={getFoodImage(item.dishName)}
                      onError={handleFoodImgError}
                      alt={item.dishName}
                      className="h-12 w-12 rounded-xl object-cover shrink-0 bg-slate-100"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] font-bold text-slate-900 truncate">
                        {item.dishName}
                      </div>
                      <div className="mt-1 inline-flex items-center gap-3 rounded-full bg-[#BCE5D8] px-2.5 py-0.5 text-xs font-bold text-[#0F2A2E]">
                        <button
                          type="button"
                          onClick={() => onUpdateCartQty(item.dishId, Math.max(0, item.quantity - 1))}
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span>{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => onUpdateCartQty(item.dishId, item.quantity + 1)}
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 shrink-0">
                      ₹{item.lineTotal}
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-100 pt-2.5 space-y-1.5 text-xs">
                <div className="font-bold text-slate-800">Summary</div>
                <div className="flex justify-between text-slate-500">
                  <span>Price</span>
                  <span>₹{cart.subtotal}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Delivery</span>
                  <span>₹{cart.deliveryFee}</span>
                </div>
                <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-1 border-t border-slate-100">
                  <span>Total</span>
                  <span>₹{cart.totalAmount}</span>
                </div>
              </div>

              {showPaymentPicker && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'wallet', label: 'Wallet' },
                        { id: 'qr', label: 'Pay QR' },
                        { id: 'card', label: 'Card' },
                        { id: 'cod', label: 'COD' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id)}
                        className={`py-1.5 rounded-xl text-[11px] font-bold border transition ${
                          paymentMethod === m.id
                            ? 'bg-[#0F2A2E] border-[#0F2A2E] text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {paymentMethod === 'wallet' && (
                    <div
                      className={`text-[11px] rounded-xl px-2.5 py-1.5 ${
                        walletBalance >= cart.totalAmount
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {walletBalance >= cart.totalAmount
                        ? `Wallet balance: ₹${walletBalance} (covers ₹${cart.totalAmount}!)`
                        : `Wallet balance is ₹${walletBalance} (short by ₹${cart.totalAmount - walletBalance}). Top up in ≡ Settings or choose Pay QR / Card / COD.`}
                    </div>
                  )}

                  {paymentMethod === 'qr' && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center gap-3">
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=110x110&data=${encodeURIComponent(
                          `upi://pay?pa=twiggy@upi&pn=Twiggy%20Genie&am=${cart.totalAmount}&cu=INR`
                        )}`}
                        alt="UPI Payment QR"
                        className="h-20 w-20 rounded-lg border border-white bg-white p-1 shrink-0 shadow-sm"
                      />
                      <div className="text-[11px] text-slate-600 space-y-0.5">
                        <div className="font-bold text-slate-900">Scan &amp; Pay via UPI QR</div>
                        <div>Amount: <strong className="text-slate-900">₹{cart.totalAmount}</strong></div>
                        <div className="text-[10px] text-slate-500">UPI ID: twiggy@upi (Demo)</div>
                        <div className="text-[10px] text-emerald-700 font-semibold">
                          Tap below after scanning to confirm &amp; track live!
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {!pendingConfirmationId ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!showPaymentPicker) {
                      setShowPaymentPicker(true);
                    } else {
                      onPreviewOrder();
                    }
                  }}
                  className="w-full rounded-2xl bg-[#0F2A2E] hover:bg-[#163B40] text-white py-3 px-4 text-xs font-bold flex items-center justify-between transition"
                >
                  <span>
                    {showPaymentPicker
                      ? `Preview & Continue (${paymentMethod === 'qr' ? 'UPI QR' : paymentMethod.toUpperCase()})`
                      : 'Choose payment method'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={paymentMethod === 'wallet' && walletBalance < cart.totalAmount}
                  onClick={() =>
                    onAuthorizePlaceOrder(
                      pendingConfirmationId,
                      cart.requiresHighValueConfirmation,
                      paymentMethod === 'qr' ? 'upi' : paymentMethod
                    )
                  }
                  className="w-full rounded-2xl bg-[#0F2A2E] hover:bg-[#163B40] disabled:opacity-45 text-white py-3 px-4 text-xs font-bold flex items-center justify-between transition"
                >
                  <span>
                    {cart.requiresHighValueConfirmation
                      ? `Confirm High-Value Order (₹${cart.totalAmount})`
                      : paymentMethod === 'qr'
                      ? `I've Paid via QR — Place Order (₹${cart.totalAmount})`
                      : `Pay ₹${cart.totalAmount} via ${paymentMethod.toUpperCase()}`}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          {geminiLive.error && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-800">
              {geminiLive.error}
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Bottom Deep Forest-Teal Input Dock (#0F2A2E) — Exact Screenshot Match */}
        <div className="bg-[#0F2A2E] px-3.5 py-3 flex items-center gap-2 shrink-0">
          <div className="flex-1 flex items-center gap-2 rounded-full bg-[#1C3B40] border border-white/10 px-3.5 py-2.5">
            <Sparkles className="h-4 w-4 text-[#BCE5D8] shrink-0" />
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  onSend(input);
                }
              }}
              placeholder="Ask AI to do something.."
              className="flex-1 bg-transparent text-xs text-white placeholder-white/55 focus:outline-none"
            />
          </div>

          {/* Single Mic Button -> EXCLUSIVELY Gemini Live (Aoede) WS */}
          <button
            type="button"
            onClick={geminiLive.toggle}
            title={
              geminiLive.connected
                ? `End Gemini Live (${geminiLive.voiceName})`
                : 'Start natural 2-way Gemini Live voice (Aoede)'
            }
            className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 transition shadow-sm ${
              geminiLive.connected
                ? 'bg-[#6EE7B7] text-[#0F2A2E] animate-pulse'
                : 'bg-white text-[#0F2A2E] hover:bg-[#BCE5D8]'
            }`}
          >
            {geminiLive.connecting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : geminiLive.connected ? (
              <PhoneOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>

          {/* White Send Button */}
          <button
            type="button"
            disabled={streaming || !input.trim()}
            onClick={() => onSend(input)}
            className="h-10 w-10 rounded-full bg-white hover:bg-[#BCE5D8] disabled:opacity-40 text-[#0F2A2E] flex items-center justify-center shrink-0 transition shadow-sm"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
