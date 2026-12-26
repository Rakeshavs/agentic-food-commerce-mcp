import { useState } from 'react';
import {
  Check,
  LogOut,
  MapPin,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  Trash2,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import type { AddressRecord, OrderRecord, UserInfo, UserProfile } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  user: UserInfo | null;
  profile: UserProfile;
  addresses: AddressRecord[];
  orders: OrderRecord[];
  ttsEnabled: boolean;
  onToggleTts: () => void;
  onTopupWallet: (amount: number) => Promise<void>;
  onEditPreferences: () => void;
  onOpenLocationPicker: () => void;
  onSelectAddress: (addressId: string) => Promise<void>;
  onDeleteAddress: (addressId: string) => Promise<void>;
  onReorder: (order: OrderRecord) => Promise<void>;
  onLogout: () => void;
}

export function AccountSettingsDrawer({
  open,
  onClose,
  user,
  profile,
  addresses,
  orders,
  ttsEnabled,
  onToggleTts,
  onTopupWallet,
  onEditPreferences,
  onOpenLocationPicker,
  onSelectAddress,
  onDeleteAddress,
  onReorder,
  onLogout,
}: Props) {
  const [section, setSection] = useState<'account' | 'addresses' | 'orders'>('account');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-sm">
      <div className="w-full max-w-md h-full bg-[#F8F9FB] shadow-2xl flex flex-col overflow-hidden">
        {/* Header matching Swiggy My Account screenshot */}
        <div className="bg-gradient-to-br from-orange-50 via-rose-50 to-white px-5 pt-5 pb-4 border-b border-slate-100">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">{user?.name || 'My Account'}</h2>
              <p className="text-xs text-slate-500 mt-0.5">{user?.email}</p>
            </div>
            <button
              onClick={onClose}
              className="h-9 w-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 flex gap-1.5 bg-white/80 p-1 rounded-xl border border-slate-200/70 text-xs font-bold">
            {(
              [
                { id: 'account', label: 'Settings' },
                { id: 'addresses', label: `Addresses (${addresses.length})` },
                { id: 'orders', label: `Past Orders (${orders.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setSection(t.id)}
                className={`flex-1 py-1.5 rounded-lg transition ${
                  section === t.id ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {section === 'account' && (
            <>
              {/* Twiggy Wallet Card */}
              <div className="rounded-2xl bg-gradient-to-br from-[#0F2A2E] to-[#1A4348] p-4 text-white shadow-md space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Wallet className="h-5 w-5 text-[#BCE5D8]" />
                    <span className="text-sm font-bold">Twiggy Wallet</span>
                  </div>
                  <span className="text-2xl font-extrabold tracking-tight">
                    ₹{profile.walletBalance ?? 0}
                  </span>
                </div>
                <p className="text-[11px] text-white/75">
                  Add balance for instant 1-tap checkout inside Genie AI chat &amp; live voice.
                </p>
                <div className="flex gap-2">
                  {[200, 500, 1000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => void onTopupWallet(amt)}
                      className="flex-1 rounded-xl bg-white/15 hover:bg-[#BCE5D8] hover:text-[#0F2A2E] py-1.5 text-xs font-bold transition"
                    >
                      +₹{amt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Saved Safety & Food Preferences Card */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    Safety &amp; Taste Profile
                  </div>
                  <button
                    onClick={() => {
                      onClose();
                      onEditPreferences();
                    }}
                    className="text-xs font-bold text-[#E23744] hover:underline"
                  >
                    Edit Profile
                  </button>
                </div>

                <div className="text-xs space-y-1.5 text-slate-600">
                  <div className="flex justify-between">
                    <span>Diet</span>
                    <span className="font-bold text-slate-900 uppercase">{profile.diet}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Allergens</span>
                    <span className="font-bold text-rose-600">
                      {profile.allergens.length ? profile.allergens.join(', ') : 'None'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Preferred Cuisines</span>
                    <span className="font-semibold text-slate-800 text-right max-w-[180px] truncate">
                      {profile.preferredCuisines?.length
                        ? profile.preferredCuisines.join(', ')
                        : 'Not set'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Spice Level</span>
                    <span className="font-semibold text-slate-800 capitalize">
                      {profile.spicePreference?.replace('_', ' ') || 'medium'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Default Budget</span>
                    <span className="font-bold text-slate-900">₹{profile.defaultBudget}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Language</span>
                    <span className="font-semibold text-slate-800 capitalize">
                      {profile.preferredLanguage || 'english'}
                    </span>
                  </div>
                  {profile.healthNotes?.trim() && (
                    <div className="pt-1.5 border-t border-slate-100">
                      <div className="text-[11px] font-bold text-rose-600 mb-0.5">
                        Critical to Avoid / Health Notes
                      </div>
                      <div className="text-xs text-slate-700 bg-rose-50 border border-rose-100 rounded-lg px-2.5 py-1.5">
                        {profile.healthNotes}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Voice & App Settings */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm divide-y divide-slate-100">
                <button
                  onClick={onToggleTts}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-sm hover:bg-slate-50 transition"
                >
                  <span className="flex items-center gap-2.5 font-semibold text-slate-800">
                    {ttsEnabled ? (
                      <Volume2 className="h-4 w-4 text-violet-600" />
                    ) : (
                      <VolumeX className="h-4 w-4 text-slate-400" />
                    )}
                    Spoken AI Replies (Voice TTS)
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      ttsEnabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {ttsEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  onClick={() => {
                    onClose();
                    onOpenLocationPicker();
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-sm hover:bg-slate-50 transition"
                >
                  <span className="flex items-center gap-2.5 font-semibold text-slate-800">
                    <MapPin className="h-4 w-4 text-orange-500" />
                    Change Delivery Location (Map)
                  </span>
                  <span className="text-xs text-slate-400">{profile.city}</span>
                </button>

                <button
                  onClick={() => {
                    onClose();
                    onEditPreferences();
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-sm hover:bg-slate-50 transition"
                >
                  <span className="flex items-center gap-2.5 font-semibold text-slate-800">
                    <Settings className="h-4 w-4 text-slate-600" />
                    Edit Allergies, Diet &amp; Cravings
                  </span>
                </button>
              </div>
            </>
          )}

          {section === 'addresses' && (
            <div className="space-y-3">
              <button
                onClick={() => {
                  onClose();
                  onOpenLocationPicker();
                }}
                className="w-full rounded-2xl border-2 border-dashed border-orange-300 bg-orange-50/50 hover:bg-orange-50 py-3 text-xs font-extrabold text-orange-600 flex items-center justify-center gap-1.5 transition"
              >
                <Plus className="h-4 w-4" /> Add New Location via GPS / Map
              </button>

              {addresses.map((addr) => (
                <div
                  key={addr.id}
                  className={`bg-white rounded-2xl border p-3.5 flex items-start gap-3 transition ${
                    addr.isDefault ? 'border-emerald-400 shadow-sm' : 'border-slate-100'
                  }`}
                >
                  <MapPin
                    className={`h-5 w-5 shrink-0 mt-0.5 ${
                      addr.isDefault ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-slate-900">{addr.label}</span>
                      {addr.isDefault && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-full">
                          <Check className="h-2.5 w-2.5" /> Active
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">{addr.line1}</p>
                    <p className="text-[11px] text-slate-400">{addr.city}</p>
                    <div className="flex items-center gap-3 mt-2">
                      {!addr.isDefault && (
                        <button
                          onClick={() => onSelectAddress(addr.id)}
                          className="text-xs font-bold text-[#E23744] hover:underline"
                        >
                          Deliver Here
                        </button>
                      )}
                      {addresses.length > 1 && (
                        <button
                          onClick={() => onDeleteAddress(addr.id)}
                          className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3 w-3" /> Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {section === 'orders' && (
            <div className="space-y-3">
              {orders.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  No past orders yet.
                </div>
              ) : (
                orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-bold text-sm text-slate-900">{ord.restaurantName}</div>
                        <div className="text-[11px] text-slate-500">
                          {ord.items.map((i) => `${i.quantity}× ${i.dishName}`).join(', ')}
                        </div>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {ord.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className="text-xs font-extrabold text-slate-900">
                        Bill Total: ₹{ord.totalAmount}
                      </span>
                      <button
                        onClick={() => onReorder(ord)}
                        className="inline-flex items-center gap-1 rounded-xl bg-orange-50 border border-orange-200 text-orange-600 hover:bg-orange-500 hover:text-white px-3 py-1.5 text-xs font-bold transition"
                      >
                        <RotateCcw className="h-3 w-3" /> REORDER
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div className="p-4 bg-white border-t border-slate-100">
          <button
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="w-full rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-600 py-3 text-sm font-bold text-slate-700 flex items-center justify-center gap-2 transition"
          >
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </div>
      </div>
    </div>
  );
}
