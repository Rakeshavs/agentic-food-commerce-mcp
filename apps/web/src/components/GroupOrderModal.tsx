import { useEffect, useState } from 'react';
import { CloudSun, Link2, Lock, MessageCircle, Users, X } from 'lucide-react';
import { API_BASE, api } from '../api';
import { getFoodImage, handleFoodImgError } from '../utils/foodImages';
import type { GroupView } from '../types';

interface Props {
  token: string;
  userId: string;
  initialInvite?: string | null;
  onClose: () => void;
  onOrderPlaced: () => void;
}

export function GroupOrderModal({ token, userId, initialInvite, onClose, onOrderPlaced }: Props) {
  const [group, setGroup] = useState<GroupView | null>(null);
  const [title, setTitle] = useState('Team Lunch');
  const [budget, setBudget] = useState(2000);
  const [inviteInput, setInviteInput] = useState(initialInvite ?? '');
  const [contextInfo, setContextInfo] = useState<{
    slot: string;
    season: string;
    dateLabel: string;
    weatherLabel: string;
    suggestedCuisines: string[];
  } | null>(null);
  const [dishes, setDishes] = useState<
    Array<{ id: string; name: string; price: number; restaurant: string; cuisine: string }>
  >([]);
  const [confirmationId, setConfirmationId] = useState<string | null>(null);
  const [requiresHighValue, setRequiresHighValue] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Auto-join if opened from a shared WhatsApp / web link (?group=<token>)
  useEffect(() => {
    if (!initialInvite || group) return;
    api
      .joinGroup(token, initialInvite.trim())
      .then((joined) => setGroup(joined))
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not auto-join group'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialInvite, token]);

  // Load season/date/time/weather-aware dish suggestions (instead of random desserts!)
  useEffect(() => {
    api
      .getSuggestions(token)
      .then(async (sugRes) => {
        const s = sugRes.suggestion;
        setContextInfo({
          slot: s.slot,
          season: s.season,
          dateLabel: s.dateLabel,
          weatherLabel: s.weatherLabel,
          suggestedCuisines: s.suggestedCuisines,
        });
        const primaryCuisine = s.suggestedCuisines?.[0];
        const res = await api.searchRestaurants(token, {
          cuisine: primaryCuisine,
          limit: 6,
        });
        const list = res.restaurants.flatMap((r) =>
          r.sampleDishes.slice(0, 2).map((d) => ({
            id: d.id,
            name: d.name,
            price: d.price,
            restaurant: r.name,
            cuisine: r.cuisine,
          }))
        );
        // Filter out desserts automatically when it's not a dessert slot
        const nonDessert = list.filter((d) => d.cuisine.toLowerCase() !== 'desserts');
        setDishes((nonDessert.length >= 4 ? nonDessert : list).slice(0, 8));
      })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    if (!group) return;
    const url = `${API_BASE}/api/groups/${group.group.id}/stream`;
    const controller = new AbortController();
    fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.body) return;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const parts = buf.split('\n\n');
          buf = parts.pop() ?? '';
          for (const p of parts) {
            const m = p.match(/^data:\s*(.+)$/m);
            if (m) setGroup(JSON.parse(m[1]));
          }
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [group?.group.id, token]);

  const handleCreate = async () => {
    setError(null);
    try {
      setGroup(await api.createGroup(token, title, budget));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create group');
    }
  };

  const handleJoin = async () => {
    setError(null);
    const cleaned = inviteInput.includes('group=')
      ? new URL(inviteInput.trim()).searchParams.get('group') ?? inviteInput.trim()
      : inviteInput.trim();
    try {
      setGroup(await api.joinGroup(token, cleaned));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to join group');
    }
  };

  const handleAdd = async (dishId: string) => {
    if (!group) return;
    setError(null);
    try {
      setGroup(await api.addGroupItem(token, group.group.id, dishId, 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Blocked by safety rules');
    }
  };

  const handleRemove = async (itemId: string) => {
    if (!group) return;
    try {
      setGroup(await api.removeGroupItem(token, group.group.id, itemId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove item');
    }
  };

  const handlePreview = async () => {
    if (!group) return;
    setError(null);
    try {
      const p = await api.previewGroup(token, group.group.id);
      setConfirmationId(p.confirmation_id);
      setRequiresHighValue(p.requires_high_value_confirmation);
      setGroup(p.group);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed');
    }
  };

  const handleCheckout = async () => {
    if (!group || !confirmationId) return;
    setError(null);
    try {
      await api.checkoutGroup(token, group.group.id, confirmationId, requiresHighValue);
      onOrderPlaced();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed');
    }
  };

  const shareUrl = group
    ? `${window.location.origin}/?group=${encodeURIComponent(group.group.inviteToken)}`
    : '';

  const copyInviteLink = () => {
    if (!shareUrl) return;
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const shareWhatsApp = () => {
    if (!group || !shareUrl) return;
    const msg = `Join my Twiggy Genie group order "${group.group.title}"! Add your own dishes safely (your diet & allergies stay private):\n${shareUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-xl bg-rose-50 text-[#E23744] flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900">Group Ordering</h2>
              <p className="text-[11px] text-slate-500">Per-member diet &amp; allergen safety enforced privately</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        {!group ? (
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900">Create a Group</h3>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Group title"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
              />
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                placeholder="Group budget (₹)"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
              />
              <button
                onClick={handleCreate}
                className="w-full rounded-xl bg-[#E23744] hover:bg-[#cb2d3a] py-2.5 text-xs font-bold text-white"
              >
                Create &amp; Get Shareable Link
              </button>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900">Join via Link or Code</h3>
              <input
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="Paste invite link or token"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
              />
              <button
                onClick={handleJoin}
                className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 py-2.5 text-xs font-bold text-white"
              >
                Join Group Order
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Shareable Link Box (WhatsApp + Copy URL) */}
            <div className="rounded-2xl bg-gradient-to-r from-violet-50 to-rose-50 border border-violet-200/70 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-slate-900">{group.group.title}</div>
                  <div className="text-slate-500">
                    {group.group.status} • Budget ₹{group.group.groupBudget}
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-violet-700 border border-violet-200">
                  Live Sync
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1 truncate rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-[11px] font-mono text-slate-600">
                  {shareUrl}
                </div>
                <button
                  onClick={copyInviteLink}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-bold text-white shrink-0"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  {copied ? 'Copied!' : 'Copy Link'}
                </button>
                <button
                  onClick={shareWhatsApp}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white shrink-0"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {group.members.map((m) => (
                <div key={m.id} className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5 text-xs">
                  <span className="font-bold text-slate-900">{m.displayName}</span>
                  <span className="ml-1 text-slate-400">({m.role})</span>
                  <span className="ml-1.5 text-emerald-700 font-semibold">₹{m.subtotal}</span>
                </div>
              ))}
            </div>

            {contextInfo && group.group.status === 'OPEN' && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 flex items-center gap-2">
                <CloudSun className="h-4 w-4 text-amber-600 shrink-0" />
                <span>
                  <strong>
                    {contextInfo.season} {contextInfo.slot} ({contextInfo.dateLabel})
                  </strong>{' '}
                  • {contextInfo.weatherLabel} — Smart picks prioritized for your group.
                </span>
              </div>
            )}

            {group.group.status === 'OPEN' && (
              <div className="grid sm:grid-cols-2 gap-2">
                {dishes.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => handleAdd(d.id)}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white hover:border-[#E23744] p-2 text-left text-xs transition"
                  >
                    <img
                      src={getFoodImage(d.name, d.cuisine)}
                      onError={handleFoodImgError}
                      alt={d.name}
                      className="h-11 w-11 rounded-lg object-cover shrink-0 bg-slate-100"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-slate-900 truncate">{d.name}</div>
                      <div className="text-[10px] text-slate-500 truncate">{d.restaurant}</div>
                    </div>
                    <span className="text-[#E23744] font-bold shrink-0">+ ₹{d.price}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
              <div className="text-xs font-bold text-slate-900">Shared Cart (₹{group.totalAmount})</div>
              {group.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between text-xs">
                  <span className="text-slate-700">
                    {item.dishName} ×{item.quantity}{' '}
                    <span className="text-slate-400">({item.memberName})</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">₹{item.lineTotal}</span>
                    {(item.memberUserId === userId || group.group.creatorId === userId) &&
                      group.group.status === 'OPEN' && (
                        <button
                          onClick={() => handleRemove(item.id)}
                          className="text-rose-600 font-semibold"
                        >
                          Remove
                        </button>
                      )}
                  </div>
                </div>
              ))}
              {group.group.creatorId === userId && group.items.length > 0 && (
                <div className="pt-2">
                  {!confirmationId ? (
                    <button
                      onClick={handlePreview}
                      className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-[#E23744] hover:bg-[#cb2d3a] py-2.5 text-xs font-bold text-white"
                    >
                      <Lock className="h-3.5 w-3.5" /> Lock &amp; Preview Combined Order
                    </button>
                  ) : (
                    <button
                      onClick={handleCheckout}
                      className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 py-2.5 text-xs font-bold text-white"
                    >
                      Confirm &amp; Place Group Order (₹{group.totalAmount})
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
