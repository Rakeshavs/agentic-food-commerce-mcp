import { useEffect, useState } from 'react';
import { Clock, Flame, Loader2, Plus, ShieldAlert, Star, X } from 'lucide-react';
import { api } from '../api';
import { getFoodImage, handleFoodImgError } from '../utils/foodImages';
import type { MenuDish, RestaurantSummary } from '../types';

interface Props {
  token: string;
  restaurantId: string | null;
  onClose: () => void;
  onAddDish: (dishId: string) => Promise<void>;
}

export function MenuDrawer({ token, restaurantId, onClose, onAddDish }: Props) {
  const [restaurant, setRestaurant] = useState<RestaurantSummary | null>(null);
  const [dishes, setDishes] = useState<MenuDish[]>([]);
  const [loading, setLoading] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);

  useEffect(() => {
    if (!restaurantId) return;
    setLoading(true);
    api
      .getMenu(token, restaurantId, true)
      .then((res) => {
        setRestaurant(res.restaurant);
        setDishes(res.dishes);
      })
      .finally(() => setLoading(false));
  }, [token, restaurantId]);

  if (!restaurantId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-sm sm:p-4">
      <div className="w-full max-w-2xl max-h-[90vh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        {loading || !restaurant ? (
          <div className="p-16 flex items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-[#E23744]" />
          </div>
        ) : (
          <>
            <div className="relative h-44 bg-slate-900 shrink-0">
              <img
                src={getFoodImage(restaurant.name, restaurant.cuisine)}
                onError={handleFoodImgError}
                alt={restaurant.name}
                className="w-full h-full object-cover opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
              <button
                onClick={onClose}
                className="absolute top-4 right-4 h-9 w-9 rounded-full bg-white/95 text-slate-800 flex items-center justify-center shadow"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="absolute bottom-4 left-5 right-5 text-white">
                <div className="flex items-center gap-2">
                  <h2 className="text-2xl font-extrabold">{restaurant.name}</h2>
                  <span className="inline-flex items-center gap-0.5 rounded-lg bg-emerald-600 px-2 py-0.5 text-xs font-bold">
                    <Star className="h-3 w-3 fill-white" />
                    {restaurant.rating.toFixed(1)}
                  </span>
                </div>
                <div className="text-xs text-white/85 flex items-center gap-3 mt-1">
                  <span>{restaurant.cuisine}</span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {restaurant.openHours}
                  </span>
                  {restaurant.injectionDetected && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/90 px-2 py-0.5 text-[10px] font-bold">
                      <ShieldAlert className="h-3 w-3" />
                      Prompt injection neutralized
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1 divide-y divide-slate-100">
              {dishes.map((dish) => (
                <div key={dish.id} className="py-3.5 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-3 w-3 rounded-sm border flex items-center justify-center shrink-0 ${
                          dish.vegType === 'veg'
                            ? 'border-emerald-600'
                            : dish.vegType === 'egg'
                            ? 'border-amber-600'
                            : 'border-rose-600'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            dish.vegType === 'veg'
                              ? 'bg-emerald-600'
                              : dish.vegType === 'egg'
                              ? 'bg-amber-600'
                              : 'bg-rose-600'
                          }`}
                        />
                      </span>
                      <span className="font-bold text-sm text-slate-900">{dish.name}</span>
                      {dish.jainFriendly && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                          JAIN
                        </span>
                      )}
                      {dish.spiceLevel >= 3 && (
                        <span className="inline-flex items-center text-[10px] text-orange-600 font-semibold">
                          <Flame className="h-3 w-3" />
                          {dish.spiceLevel}/5
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-slate-800 mt-0.5">₹{dish.price}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      ETA ~{dish.etaMinutes} min • ⭐ {dish.rating.toFixed(1)}
                      {dish.allergens.length > 0 && ` • Contains: ${dish.allergens.join(', ')}`}
                    </div>
                    {!dish.safeForProfile && dish.blockedReason && (
                      <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-2 py-0.5">
                        <ShieldAlert className="h-3 w-3" />
                        Blocked: {dish.blockedReason}
                      </div>
                    )}
                  </div>

                  <div className="relative shrink-0">
                    <img
                      src={getFoodImage(dish.name, restaurant.cuisine)}
                      onError={handleFoodImgError}
                      alt={dish.name}
                      className={`h-20 w-24 rounded-2xl object-cover bg-slate-100 ${
                        !dish.safeForProfile ? 'grayscale opacity-50' : ''
                      }`}
                    />
                    {dish.safeForProfile && (
                      <button
                        disabled={addingId === dish.id}
                        onClick={async () => {
                          setAddingId(dish.id);
                          try {
                            await onAddDish(dish.id);
                          } finally {
                            setAddingId(null);
                          }
                        }}
                        className="absolute -bottom-2 left-1/2 -translate-x-1/2 bg-white border border-emerald-500 text-emerald-700 hover:bg-emerald-600 hover:text-white rounded-xl px-3.5 py-1 text-xs font-extrabold shadow-md flex items-center gap-0.5 transition"
                      >
                        {addingId === dish.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <>
                            ADD <Plus className="h-3 w-3" />
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
