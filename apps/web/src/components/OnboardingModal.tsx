import { useState } from 'react';
import { Check, MapPin, ShieldCheck, Sparkles } from 'lucide-react';
import type { DietType, UserProfile } from '../types';

interface Props {
  initial: UserProfile;
  userName?: string;
  onSave: (patch: Partial<UserProfile>, favoriteCravings: string[]) => Promise<void>;
  onSkip?: () => void;
}

const DIETS: Array<{ id: DietType; label: string; emoji: string; desc: string }> = [
  { id: 'veg', label: 'Pure Veg', emoji: '🥦', desc: 'Only vegetarian dishes' },
  { id: 'jain', label: 'Jain', emoji: '🌿', desc: 'Strict Jain-friendly only' },
  { id: 'eggetarian', label: 'Eggetarian', emoji: '🥚', desc: 'Veg + egg, no meat' },
  { id: 'nonveg', label: 'Non-Veg', emoji: '🍗', desc: 'Everything allowed' },
];

const ALLERGENS = [
  { id: 'peanut', label: 'Peanuts' },
  { id: 'tree_nut', label: 'Tree Nuts' },
  { id: 'dairy', label: 'Dairy' },
  { id: 'gluten', label: 'Gluten' },
  { id: 'soy', label: 'Soy' },
  { id: 'egg', label: 'Eggs' },
  { id: 'shellfish', label: 'Shellfish / Prawns' },
];

const CRAVINGS = [
  'Paneer',
  'Biryani',
  'Masala Dosa',
  'Spicy',
  'Chinese',
  'Pav Bhaji',
  'Healthy Bowls',
  'Desserts',
];

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'];
const BUDGETS = [250, 350, 500, 1000];

export function OnboardingModal({ initial, userName, onSave, onSkip }: Props) {
  const [diet, setDiet] = useState<DietType>(initial.diet);
  const [allergens, setAllergens] = useState<string[]>(initial.allergens);
  const [city, setCity] = useState(initial.city);
  const [budget, setBudget] = useState(initial.defaultBudget);
  const [cravings, setCravings] = useState<string[]>(
    initial.preferredDishes?.length ? initial.preferredDishes : ['Paneer', 'Biryani']
  );
  const [spicePreference, setSpicePreference] = useState<UserProfile['spicePreference']>(
    initial.spicePreference || 'medium'
  );
  const [preferredLanguage, setPreferredLanguage] = useState<UserProfile['preferredLanguage']>(
    initial.preferredLanguage || 'english'
  );
  const [healthNotes, setHealthNotes] = useState(initial.healthNotes || '');
  const [saving, setSaving] = useState(false);

  const toggle = (list: string[], value: string, setter: (v: string[]) => void) =>
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);

  const submit = async () => {
    setSaving(true);
    try {
      await onSave(
        {
          diet,
          allergens,
          city,
          defaultBudget: budget,
          preferredDishes: cravings,
          preferredCuisines: cravings,
          spicePreference,
          preferredLanguage,
          healthNotes: healthNotes.trim(),
          onboardingCompleted: true,
        },
        cravings
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="bg-gradient-to-r from-[#E23744] via-rose-500 to-violet-600 p-6 text-white">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/20 rounded-full px-2.5 py-1 mb-2">
            <Sparkles className="h-3.5 w-3.5" />
            Personalize Twiggy Genie
          </div>
          <h2 className="text-xl font-extrabold">
            Hi {userName?.split(' ')[0] || 'Foodie'}! What do you love &amp; avoid?
          </h2>
          <p className="text-xs text-white/85 mt-1">
            We enforce your diet &amp; allergens in backend code on every single order.
          </p>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Diet */}
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
              1. Your Diet
            </label>
            <div className="grid grid-cols-2 gap-2.5 mt-2">
              {DIETS.map((d) => {
                const active = diet === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDiet(d.id)}
                    className={`rounded-2xl border-2 p-3 text-left transition ${
                      active
                        ? 'border-[#E23744] bg-rose-50/70'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-lg">{d.emoji}</span>
                      {active && (
                        <span className="h-5 w-5 rounded-full bg-[#E23744] text-white flex items-center justify-center">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-sm text-slate-900 mt-1">{d.label}</div>
                    <div className="text-[11px] text-slate-500">{d.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Allergens */}
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              2. Allergens to Block (optional)
            </label>
            <div className="flex flex-wrap gap-2 mt-2">
              {ALLERGENS.map((a) => {
                const active = allergens.includes(a.id);
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => toggle(allergens, a.id, setAllergens)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                      active
                        ? 'bg-rose-600 border-rose-600 text-white shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {active ? '✕ ' : '+ '}
                    {a.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Favorite Cravings (Paneer, Biryani, etc.) */}
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
              3. What are you usually craving?
            </label>
            <div className="flex flex-wrap gap-2 mt-2">
              {CRAVINGS.map((c) => {
                const active = cravings.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggle(cravings, c, setCravings)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                      active
                        ? 'bg-violet-600 border-violet-600 text-white shadow-sm'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-violet-300'
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Spice & Language */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Spice Preference
              </label>
              <select
                value={spicePreference}
                onChange={(e) => setSpicePreference(e.target.value as UserProfile['spicePreference'])}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900"
              >
                <option value="mild">Mild</option>
                <option value="medium">Medium</option>
                <option value="spicy">Spicy</option>
                <option value="extra_spicy">Extra Spicy</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Preferred Language
              </label>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as UserProfile['preferredLanguage'])}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900"
              >
                <option value="english">English</option>
                <option value="hinglish">Hinglish</option>
                <option value="hindi">Hindi</option>
              </select>
            </div>
          </div>

          {/* City & Budget */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-[#E23744]" />
                City
              </label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Typical Budget (₹)
              </label>
              <div className="flex gap-1.5 mt-2">
                {BUDGETS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBudget(b)}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold border transition ${
                      budget === b
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    ₹{b}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Critical Health Conditions / Free-text NLP Avoid Notes */}
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-rose-600 flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" />
              Critical to Avoid / Health Notes (optional)
            </label>
            <textarea
              rows={2}
              value={healthNotes}
              onChange={(e) => setHealthNotes(e.target.value)}
              placeholder='e.g. "Diabetic — avoid sugar & desserts; low oil; no mushrooms; avoid deep-fried"'
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-rose-400 focus:bg-white focus:outline-none resize-none"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Saved permanently in your profile — Genie AI reads this before every recommendation &amp; chat.
            </p>
          </div>
        </div>

        <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center gap-3">
          {onSkip && (
            <button
              type="button"
              onClick={onSkip}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Skip
            </button>
          )}
          <button
            disabled={saving}
            onClick={submit}
            className="flex-1 rounded-xl bg-[#E23744] hover:bg-[#cb2d3a] py-3 text-sm font-bold text-white shadow-lg shadow-[#E23744]/25 transition"
          >
            {saving ? 'Saving...' : 'Start Exploring Food'}
          </button>
        </div>
      </div>
    </div>
  );
}
