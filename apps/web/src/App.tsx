import { useCallback, useEffect, useState } from 'react';
import {
  ChevronRight,
  Clock,
  Flame,
  Home,
  Loader2,
  MapPin,
  Menu,
  Mic,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Square,
  Star,
  Tag,
  Users,
  Zap,
} from 'lucide-react';
import { API_BASE, api, streamChat } from './api';
import { useVoice } from './hooks/useVoice';
import { useGeminiLive } from './hooks/useGeminiLive';
import { AuthModal } from './components/AuthModal';
import { OnboardingModal } from './components/OnboardingModal';
import { LocationPickerModal } from './components/LocationPickerModal';
import { AccountSettingsDrawer } from './components/AccountSettingsDrawer';
import { GenieBotSheet } from './components/GenieBotSheet';
import { CartCheckoutSheet } from './components/CartCheckoutSheet';
import { MenuDrawer } from './components/MenuDrawer';
import { GroupOrderModal } from './components/GroupOrderModal';
import {
  FOOD_CATEGORIES,
  HERO_FOOD_IMAGE,
  getFoodImage,
  handleFoodImgError,
} from './utils/foodImages';
import type {
  AddressRecord,
  CartView,
  ChatMessage,
  OrderRecord,
  PreviewOrderResponse,
  RecommendedDishCard,
  RestaurantSummary,
  ToolTraceEntry,
  UserInfo,
  UserProfile,
} from './types';

function extractDishesFromTool(entry: ToolTraceEntry): RecommendedDishCard[] {
  if (entry.isError || !entry.result || typeof entry.result !== 'object') return [];
  const cards: RecommendedDishCard[] = [];
  const seen = new Set<string>();

  if (entry.tool === 'search_restaurants') {
    const payload = entry.result as {
      restaurants?: Array<{
        id: string;
        name: string;
        cuisine: string;
        estimatedEtaMinutes?: number;
        sampleDishes?: Array<{
          id: string;
          name: string;
          price: number;
          vegType: string;
          jainFriendly?: boolean;
          spiceLevel?: number;
          rating?: number;
          etaMinutes?: number;
        }>;
      }>;
    };
    for (const r of payload.restaurants ?? []) {
      for (const d of r.sampleDishes ?? []) {
        if (seen.has(d.id)) continue;
        seen.add(d.id);
        cards.push({
          id: d.id,
          name: d.name,
          restaurantId: r.id,
          restaurantName: r.name,
          cuisine: r.cuisine,
          price: d.price,
          vegType: d.vegType,
          jainFriendly: Boolean(d.jainFriendly),
          spiceLevel: d.spiceLevel ?? 2,
          rating: d.rating ?? 4.2,
          etaMinutes: d.etaMinutes ?? r.estimatedEtaMinutes ?? 25,
        });
        if (cards.length >= 6) return cards;
      }
    }
  } else if (entry.tool === 'get_menu') {
    const payload = entry.result as {
      restaurant?: { id: string; name: string; cuisine: string };
      dishes?: Array<{
        id: string;
        name: string;
        price: number;
        vegType: string;
        jainFriendly?: boolean;
        spiceLevel?: number;
        rating?: number;
        etaMinutes?: number;
        safeForProfile?: boolean;
      }>;
    };
    const rest = payload.restaurant;
    if (rest) {
      for (const d of payload.dishes ?? []) {
        if (d.safeForProfile === false || seen.has(d.id)) continue;
        seen.add(d.id);
        cards.push({
          id: d.id,
          name: d.name,
          restaurantId: rest.id,
          restaurantName: rest.name,
          cuisine: rest.cuisine,
          price: d.price,
          vegType: d.vegType,
          jainFriendly: Boolean(d.jainFriendly),
          spiceLevel: d.spiceLevel ?? 2,
          rating: d.rating ?? 4.2,
          etaMinutes: d.etaMinutes ?? 25,
        });
        if (cards.length >= 6) return cards;
      }
    }
  }
  return cards;
}

export function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('twiggy_token'));
  const [user, setUser] = useState<UserInfo | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [addresses, setAddresses] = useState<AddressRecord[]>([]);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [needsLocationAfterOnboarding, setNeedsLocationAfterOnboarding] = useState(false);

  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [vegToggle, setVegToggle] = useState(false);
  const [filterFast, setFilterFast] = useState(false);
  const [filterJain, setFilterJain] = useState(false);
  const [filterSpicy, setFilterSpicy] = useState(false);
  const [filterRating, setFilterRating] = useState(false);
  const [maxPrice, setMaxPrice] = useState<number | undefined>(undefined);

  // Cart, orders, suggestions
  const [cart, setCart] = useState<CartView | null>(null);
  const [preview, setPreview] = useState<PreviewOrderResponse | null>(null);
  const [pendingConfirmId, setPendingConfirmId] = useState<string | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [suggestion, setSuggestion] = useState<{
    slot: string;
    headline: string;
    prompt: string;
  } | null>(null);
  const [usualPrompt, setUsualPrompt] = useState<string | null>(null);

  // Sheets & modals
  const [botOpen, setBotOpen] = useState(false);
  const [cartSheetOpen, setCartSheetOpen] = useState(false);
  const [cartTab, setCartTab] = useState<'cart' | 'orders'>('cart');
  const [menuRestaurantId, setMenuRestaurantId] = useState<string | null>(null);
  const [showGroup, setShowGroup] = useState(false);
  const [initialInvite, setInitialInvite] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [liveTools, setLiveTools] = useState<ToolTraceEntry[]>([]);
  const [busy, setBusy] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  const refreshCore = useCallback(async (tok: string) => {
    const [profRes, cartRes, ordersRes, sugRes] = await Promise.all([
      api.getProfile(tok),
      api.getCart(tok),
      api.listOrders(tok),
      api.getSuggestions(tok),
    ]);
    setUser(profRes.user);
    setProfile(profRes.profile);
    setAddresses(profRes.addresses ?? []);
    setVegToggle(profRes.profile.diet === 'veg' || profRes.profile.diet === 'jain');
    setCart(cartRes);
    setOrders(ordersRes.orders);
    setSuggestion(sugRes.suggestion);
    setUsualPrompt(sugRes.preferences.usualPrompt);
  }, []);

  const fetchFeed = useCallback(
    async (tok: string, cityOverride?: string) => {
      setLoadingFeed(true);
      try {
        const res = await api.searchRestaurants(tok, {
          city: cityOverride,
          cuisine: selectedCategory || undefined,
          query: searchQuery.trim() || undefined,
          vegOnly: vegToggle,
          jainOnly: filterJain,
          minSpiceLevel: filterSpicy ? 3 : undefined,
          minRating: filterRating ? 4.0 : undefined,
          maxEtaMinutes: filterFast ? 28 : undefined,
          maxPrice,
          limit: 24,
        });
        setRestaurants(res.restaurants);
      } catch {
        setRestaurants([]);
      } finally {
        setLoadingFeed(false);
      }
    },
    [selectedCategory, searchQuery, vegToggle, filterJain, filterSpicy, filterRating, filterFast, maxPrice]
  );

  useEffect(() => {
    const inv = new URLSearchParams(window.location.search).get('group');
    if (inv) {
      sessionStorage.setItem('twiggy_pending_group', inv);
      setInitialInvite(inv);
    } else {
      const saved = sessionStorage.getItem('twiggy_pending_group');
      if (saved) setInitialInvite(saved);
    }
  }, []);

  // Auto-open Group Order modal when a logged-in user arrived via a shared ?group= link
  useEffect(() => {
    if (token && profile && initialInvite && !showOnboarding && !showLocationPicker) {
      setShowGroup(true);
      sessionStorage.removeItem('twiggy_pending_group');
    }
  }, [token, profile, initialInvite, showOnboarding, showLocationPicker]);

  useEffect(() => {
    if (!token) return;
    refreshCore(token).catch(() => {
      localStorage.removeItem('twiggy_token');
      setToken(null);
    });
  }, [token, refreshCore]);

  useEffect(() => {
    if (!token || !profile) return;
    const t = setTimeout(() => {
      void fetchFeed(token, profile.city);
    }, 150);
    return () => clearTimeout(t);
  }, [token, profile?.city, fetchFeed]);

  // G3: Live SSE order lifecycle updates
  const activeOrderId = orders.find(
    (o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED'
  )?.id;

  useEffect(() => {
    if (!token || !activeOrderId) return;
    const controller = new AbortController();
    fetch(`${API_BASE}/api/orders/${activeOrderId}/stream`, {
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
            if (!m) continue;
            const updated: OrderRecord = JSON.parse(m[1]);
            setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
          }
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [token, activeOrderId]);

  const sendMessage = useCallback(
    async (rawText: string, fromVoice = false) => {
      const text = rawText.trim();
      if (!text || !token || streaming) return;
      setBotOpen(true);
      setChatInput('');

      const userMsg: ChatMessage = { id: `u_${Date.now()}`, role: 'user', content: text };
      const assistantId = `a_${Date.now()}`;
      const historyPayload = [...messages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: assistantId,
          role: 'assistant',
          content: '',
          toolTrace: [],
          recommendedDishes: [],
          safetyAlerts: [],
        },
      ]);
      setLiveTools([]);
      setStreaming(true);

      await streamChat(
        token,
        { messages: historyPayload, pendingConfirmationId: pendingConfirmId },
        {
          onTool: (entry) => setLiveTools((prev) => [...prev, entry]),
          onToken: (chunk) =>
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + chunk } : m))
            ),
          onDone: (done) => {
            setCart(done.cart);
            setPendingConfirmId(done.pendingConfirmationId);
            if (done.pendingConfirmationId === null) setPreview(null);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content: done.reply,
                      toolTrace: done.toolTrace,
                      recommendedDishes: done.recommendedDishes ?? [],
                      safetyAlerts: done.safetyAlerts,
                      provider: done.provider,
                      latencyMs: done.latencyMs,
                    }
                  : m
              )
            );
            setLiveTools([]);
            setStreaming(false);
            api.listOrders(token).then((r) => setOrders(r.orders)).catch(() => {});
          },
          onError: (msg) => {
            showToast(msg);
            setStreaming(false);
          },
        }
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [token, streaming, messages, pendingConfirmId, showToast]
  );

  const voice = useVoice((transcript, fromVoice) => {
    setChatInput(transcript);
    void sendMessage(transcript, fromVoice);
  });

  // Bidirectional Gemini Live API (Aoede voice + instant RMS barge-in + real /mcp tools)
  const geminiLive = useGeminiLive({
    onUserTranscript: (text) => {
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last?.id.startsWith('live_u_')) {
          return prev.map((m, i) =>
            i === prev.length - 1 ? { ...m, content: `${m.content}${text}` } : m
          );
        }
        return [...prev, { id: `live_u_${Date.now()}`, role: 'user', content: text }];
      });
    },
    onAiTranscript: (text) => {
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last?.id.startsWith('live_a_')) {
          return prev.map((m, i) =>
            i === prev.length - 1 ? { ...m, content: `${m.content}${text}` } : m
          );
        }
        return [
          ...prev,
          { id: `live_a_${Date.now()}`, role: 'assistant', content: text, toolTrace: [] },
        ];
      });
    },
    onTool: (entry) => {
      const dishes = extractDishesFromTool(entry);
      const fallbackText =
        dishes.length > 0
          ? `Here are ${Math.min(4, dishes.length)} matching options for you:`
          : entry.isError
          ? `Sorry, blocked for safety.`
          : '';
      setMessages((prev) => {
        const idx = prev.length - 1;
        if (idx >= 0 && prev[idx].role === 'assistant') {
          return prev.map((m, i) =>
            i === idx
              ? {
                  ...m,
                  content: m.content || fallbackText,
                  toolTrace: [...(m.toolTrace ?? []), entry],
                  recommendedDishes:
                    dishes.length > 0 ? dishes : m.recommendedDishes ?? [],
                }
              : m
          );
        }
        return [
          ...prev,
          {
            id: `live_a_${Date.now()}`,
            role: 'assistant',
            content: fallbackText,
            toolTrace: [entry],
            recommendedDishes: dishes,
          },
        ];
      });
    },
    onCart: (nextCart) => setCart(nextCart),
    onConfirmation: (cid) => setPendingConfirmId(cid),
    onOrderPlaced: (order) => {
      setOrders((prev) => [order, ...prev.filter((o) => o.id !== order.id)]);
      setPendingConfirmId(null);
      setPreview(null);
      setCartTab('orders');
      setBotOpen(false);
      setCartSheetOpen(true);
      showToast(`Order placed! Tracking ${order.restaurantName} live.`);
    },
    onTurnComplete: () => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id.startsWith('live_u_') || m.id.startsWith('live_a_')
            ? { ...m, id: `done_${m.id}` }
            : m
        )
      );
    },
    onError: (msg) => showToast(msg),
  });

  const handleAddDish = async (dishId: string, label?: string) => {
    if (!token) return;
    setBusy(true);
    try {
      const updated = await api.addCartItem(token, dishId, 1, 'add');
      setCart(updated);
      setPreview(null);
      setPendingConfirmId(null);
      showToast(`Added ${label ?? 'item'} to cart!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Blocked by safety rules');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateQty = async (dishId: string, qty: number) => {
    if (!token) return;
    setBusy(true);
    try {
      setCart(await api.addCartItem(token, dishId, qty, 'set'));
      setPreview(null);
      setPendingConfirmId(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update quantity');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveItem = async (itemId: string) => {
    if (!token) return;
    setBusy(true);
    try {
      setCart(await api.removeCartItem(token, itemId));
      setPreview(null);
      setPendingConfirmId(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove item');
    } finally {
      setBusy(false);
    }
  };

  const handlePreview = async () => {
    if (!token) return;
    setBusy(true);
    try {
      const p = await api.previewOrder(token);
      setPreview(p);
      setPendingConfirmId(p.confirmation_id);
      setCart(p.cart);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPlace = async (
    confirmationId: string,
    highValueConfirmed: boolean,
    paymentMethod?: 'wallet' | 'upi' | 'card' | 'cod'
  ) => {
    if (!token) return;
    setBusy(true);
    try {
      const res = await api.placeOrder(token, confirmationId, highValueConfirmed, paymentMethod);
      setPreview(null);
      setPendingConfirmId(null);
      setOrders((prev) => [res.order, ...prev]);
      if (res.profile) setProfile(res.profile);
      setCart(await api.getCart(token));
      setCartTab('orders');
      showToast(
        res.paidWith === 'wallet'
          ? `Paid ₹${res.order.totalAmount} from Twiggy Wallet! Tracking live.`
          : 'Order placed! Tracking live updates.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Order failed');
    } finally {
      setBusy(false);
    }
  };

  const handleTopupWallet = async (amount: number) => {
    if (!token) return;
    try {
      const res = await api.topupWallet(token, amount);
      setProfile(res.profile);
      showToast(`Added ₹${amount} to Twiggy Wallet! Balance: ₹${res.walletBalance}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Wallet top-up failed');
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!token) return;
    try {
      const res = await api.cancelOrder(token, orderId);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      showToast('Order cancelled.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cannot cancel order');
    }
  };

  const handleAuth = (tok: string, u: UserInfo, p: UserProfile, isNewUser: boolean) => {
    localStorage.setItem('twiggy_token', tok);
    setToken(tok);
    setUser(u);
    setProfile(p);
    if (isNewUser || !p.onboardingCompleted) {
      setShowOnboarding(true);
      setNeedsLocationAfterOnboarding(true);
    } else {
      showToast(`Welcome back, ${u.name}! Your saved preferences & addresses are loaded.`);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('twiggy_token');
    setToken(null);
    setUser(null);
    setProfile(null);
    setAddresses([]);
    setCart(null);
    setPreview(null);
    setPendingConfirmId(null);
    setOrders([]);
    setMessages([]);
    setShowSettingsDrawer(false);
    setBotOpen(false);
  };

  const handleSaveOnboarding = async (patch: Partial<UserProfile>, cravings: string[]) => {
    if (!token) return;
    const res = await api.updateProfile(token, patch);
    setProfile(res.profile);
    setAddresses(res.addresses ?? []);
    setCart(res.cart);
    setVegToggle(res.profile.diet === 'veg' || res.profile.diet === 'jain');
    setPreview(null);
    setPendingConfirmId(null);
    setShowOnboarding(false);
    if (res.removedCartItems?.length > 0) {
      showToast(
        `Safety update: removed ${res.removedCartItems.length} incompatible item(s) from cart.`
      );
    } else if (cravings.length > 0) {
      showToast(`Saved! Prioritizing ${cravings.slice(0, 2).join(' & ')} for you.`);
    }
    if (needsLocationAfterOnboarding) {
      setNeedsLocationAfterOnboarding(false);
      setShowLocationPicker(true);
    }
  };

  const handleConfirmLocation = async (addr: {
    label: string;
    line1: string;
    city: string;
    lat: number;
    lng: number;
  }) => {
    if (!token) return;
    const res = await api.saveAddress(token, addr);
    setAddresses(res.addresses);
    setProfile((prev) => (prev ? { ...prev, city: addr.city } : prev));
    setPreview(null);
    setPendingConfirmId(null);
    setShowLocationPicker(false);
    showToast(`Delivery location set to ${addr.line1}, ${addr.city}`);
  };

  const handleSelectAddress = async (addressId: string) => {
    if (!token) return;
    const res = await api.setDefaultAddress(token, addressId);
    setAddresses(res.addresses);
    setProfile((prev) => (prev ? { ...prev, city: res.address.city } : prev));
    setPreview(null);
    setPendingConfirmId(null);
    showToast(`Switched delivery address to ${res.address.label}`);
  };

  const handleDeleteAddress = async (addressId: string) => {
    if (!token) return;
    const res = await api.deleteAddress(token, addressId);
    setAddresses(res.addresses);
    showToast('Address removed.');
  };

  const handleReorder = async (order: OrderRecord) => {
    if (!token) return;
    setShowSettingsDrawer(false);
    const first = order.items[0];
    if (!first) return;
    await sendMessage(`Reorder ${first.dishName} from ${order.restaurantName}`);
  };

  const activeAddress = addresses.find((a) => a.isDefault) ?? addresses[0];

  if (!token || !profile) {
    return <AuthModal onAuth={handleAuth} />;
  }

  return (
    <div className="min-h-screen bg-[#F8F9FB] pb-32">
      {/* Sticky Swiggy/Zomato Style Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-100 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            {/* Location & Brand */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="text-xl font-extrabold text-[#E23744] tracking-tight shrink-0">
                twiggy
              </div>
              <button
                onClick={() => setShowLocationPicker(true)}
                className="flex items-center gap-1.5 min-w-0 border-l border-slate-200 pl-3 text-left hover:opacity-80 transition"
              >
                <MapPin className="h-4 w-4 text-[#E23744] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 leading-tight truncate">
                    {activeAddress?.label ?? 'Select'} • {profile.city}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate max-w-[160px] sm:max-w-[260px]">
                    {activeAddress?.line1 ?? `${profile.city} City Center`}
                  </div>
                </div>
              </button>
            </div>

            {/* Top-Right Actions + Glowing AI Bot + Hamburger Menu (≡) */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  setBotOpen(true);
                  if (!geminiLive.connected && !geminiLive.connecting && token) {
                    voice.stopLiveMode();
                    void geminiLive.connect(token);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-[#E23744] text-white px-3.5 py-2 text-xs font-bold shadow-md hover:shadow-lg transition"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Ask Genie AI</span>
                <span className="sm:hidden">AI</span>
              </button>
              <button
                onClick={() => setShowSettingsDrawer(true)}
                title="My Account, Addresses & Settings"
                className="h-9 w-9 rounded-full bg-slate-900 text-white hover:bg-slate-800 flex items-center justify-center shadow-sm transition"
              >
                <Menu className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Search Bar + Voice Mic + VEG Mode Toggle */}
          <div className="flex items-center gap-2.5">
            <div className="flex-1 flex items-center gap-2 rounded-2xl bg-slate-100/90 border border-slate-200/80 px-3.5 py-2 focus-within:bg-white focus-within:border-[#E23744]/50 focus-within:shadow-sm transition">
              <Search className="h-4 w-4 text-[#E23744] shrink-0" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim().length > 15) {
                    void sendMessage(searchQuery);
                  }
                }}
                placeholder='Search "paneer biryani", "dosa", or speak to order…'
                className="flex-1 bg-transparent text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setBotOpen(true);
                  if (geminiLive.connected || geminiLive.connecting) {
                    geminiLive.disconnect();
                  } else if (token) {
                    voice.stopLiveMode();
                    void geminiLive.connect(token);
                  }
                }}
                title="Launch real-time Gemini Live Voice Agent (Aoede + barge-in)"
                className={`h-8 w-8 rounded-full flex items-center justify-center transition ${
                  geminiLive.connected || geminiLive.connecting
                    ? 'bg-emerald-600 text-white animate-pulse'
                    : 'bg-white text-[#E23744] shadow-sm hover:bg-rose-50'
                }`}
              >
                {geminiLive.connected || geminiLive.connecting ? (
                  <Square className="h-3.5 w-3.5 fill-white" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>
            </div>

            {/* VEG Mode Switch (Zomato signature!) */}
            <button
              type="button"
              onClick={() => setVegToggle((v) => !v)}
              className="flex flex-col items-center justify-center shrink-0 px-2"
            >
              <span className="text-[10px] font-extrabold tracking-wide text-slate-700">
                VEG
              </span>
              <span
                className={`mt-0.5 w-9 h-5 rounded-full p-0.5 transition ${
                  vegToggle ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                    vegToggle ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 pt-5 space-y-6">
        {/* Hero Promo / Time-of-day AI Banner */}
        <section className="relative rounded-3xl overflow-hidden bg-slate-900 shadow-lg min-h-[168px] flex items-center">
          <img
            src={HERO_FOOD_IMAGE}
            alt="Featured dishes"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-transparent" />
          <div className="relative z-10 p-6 sm:p-8 max-w-xl text-white space-y-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur px-3 py-1 text-[11px] font-semibold">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              {suggestion?.slot ?? 'Smart Picks'} • AI-Personalized for {profile.city}
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight">
              {suggestion?.headline ?? 'Craving something spicy & safe under ₹300?'}
            </h2>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                onClick={() =>
                  void sendMessage(
                    suggestion?.prompt ??
                      'Find something spicy under ₹300 that arrives in 30 minutes'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-[#E23744] hover:bg-[#cb2d3a] px-4 py-2 text-xs font-bold shadow-md transition"
              >
                Ask Genie Now <ChevronRight className="h-3.5 w-3.5" />
              </button>
              {usualPrompt && (
                <button
                  onClick={() => void sendMessage(usualPrompt)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur px-4 py-2 text-xs font-semibold transition"
                >
                  Order My Usual
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Circular Food Categories Strip (exact Swiggy/Zomato vibe) */}
        <section className="space-y-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            What&apos;s on your mind?
          </h3>
          <div className="flex gap-4 overflow-x-auto no-scrollbar pb-1">
            {FOOD_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.cuisine;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(active ? '' : cat.cuisine)}
                  className="flex flex-col items-center gap-1.5 shrink-0 group"
                >
                  <div
                    className={`h-[72px] w-[72px] rounded-full overflow-hidden border-[3px] shadow-sm transition ${
                      active
                        ? 'border-[#E23744] scale-105 shadow-md'
                        : 'border-white group-hover:scale-105'
                    }`}
                  >
                    <img
                      src={cat.image}
                      onError={handleFoodImgError}
                      alt={cat.label}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      active ? 'text-[#E23744]' : 'text-slate-700'
                    }`}
                  >
                    {cat.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Filter Chips */}
        <section className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {[
            {
              label: 'Near & Fast',
              icon: <Zap className="h-3.5 w-3.5 text-emerald-600" />,
              active: filterFast,
              onClick: () => setFilterFast((v) => !v),
            },
            {
              label: 'Jain Friendly',
              active: filterJain,
              onClick: () => setFilterJain((v) => !v),
            },
            {
              label: 'Spicy',
              icon: <Flame className="h-3.5 w-3.5 text-orange-500" />,
              active: filterSpicy,
              onClick: () => setFilterSpicy((v) => !v),
            },
            {
              label: 'Rating 4.0+',
              icon: <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />,
              active: filterRating,
              onClick: () => setFilterRating((v) => !v),
            },
            {
              label: 'Under ₹250',
              icon: <Tag className="h-3.5 w-3.5 text-blue-600" />,
              active: maxPrice === 250,
              onClick: () => setMaxPrice((p) => (p === 250 ? undefined : 250)),
            },
            {
              label: 'Under ₹300',
              active: maxPrice === 300,
              onClick: () => setMaxPrice((p) => (p === 300 ? undefined : 300)),
            },
          ].map((chip) => (
            <button
              key={chip.label}
              onClick={chip.onClick}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold border whitespace-nowrap transition ${
                chip.active
                  ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              {chip.icon}
              {chip.label}
            </button>
          ))}
        </section>

        {/* Restaurant & Dish Photo Cards */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">
              {loadingFeed
                ? 'Finding safe restaurants…'
                : `${restaurants.length} restaurants around ${profile.city}`}
            </h3>
            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
              Filtered for {profile.diet}
              {profile.allergens.length > 0 && ` • no ${profile.allergens.join(', ')}`}
            </span>
          </div>

          {loadingFeed ? (
            <div className="py-16 flex items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#E23744]" />
            </div>
          ) : restaurants.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-100 p-10 text-center space-y-2">
              <p className="font-bold text-slate-800">No matching dishes right now</p>
              <p className="text-xs text-slate-500">
                Try clearing a filter chip or asking Genie AI for safe alternatives.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {restaurants.map((rest) => {
                const topDish = rest.sampleDishes[0];
                return (
                  <div
                    key={rest.id}
                    className="bg-white rounded-3xl overflow-hidden border border-slate-100 shadow-sm hover:shadow-xl transition-all duration-200 flex flex-col group"
                  >
                    <div
                      onClick={() => setMenuRestaurantId(rest.id)}
                      className="relative h-48 bg-slate-100 cursor-pointer overflow-hidden"
                    >
                      <img
                        src={getFoodImage(topDish?.name ?? rest.name, rest.cuisine)}
                        onError={handleFoodImgError}
                        alt={rest.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />

                      <div className="absolute top-3 left-3 flex gap-1.5">
                        <span className="rounded-lg bg-white/95 backdrop-blur px-2 py-1 text-[10px] font-extrabold text-slate-900 shadow-sm">
                          {rest.cuisine}
                        </span>
                        {topDish?.jainFriendly && (
                          <span className="rounded-lg bg-emerald-600 text-white px-2 py-1 text-[10px] font-bold">
                            JAIN
                          </span>
                        )}
                      </div>

                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-white">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-black/60 backdrop-blur px-2 py-1 text-[11px] font-semibold">
                          <Clock className="h-3 w-3" />
                          {rest.estimatedEtaMinutes} mins • {rest.distanceKm} km
                        </span>
                        <span className="inline-flex items-center gap-0.5 rounded-lg bg-emerald-600 px-2 py-1 text-xs font-extrabold shadow">
                          {rest.rating.toFixed(1)}
                          <Star className="h-3 w-3 fill-white" />
                        </span>
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div onClick={() => setMenuRestaurantId(rest.id)} className="cursor-pointer">
                        <div className="font-extrabold text-base text-slate-900 truncate">
                          {rest.name}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {rest.matchingDishCount} safe dish
                          {rest.matchingDishCount === 1 ? '' : 'es'} • {rest.openHours}
                        </div>
                      </div>

                      {topDish && (
                        <div className="flex items-center justify-between rounded-2xl bg-slate-50 border border-slate-100 p-2.5">
                          <div className="min-w-0 pr-2">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`h-2.5 w-2.5 rounded-sm border flex items-center justify-center shrink-0 ${
                                  topDish.vegType === 'veg'
                                    ? 'border-emerald-600'
                                    : topDish.vegType === 'egg'
                                    ? 'border-amber-600'
                                    : 'border-rose-600'
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    topDish.vegType === 'veg'
                                      ? 'bg-emerald-600'
                                      : topDish.vegType === 'egg'
                                      ? 'bg-amber-600'
                                      : 'bg-rose-600'
                                  }`}
                                />
                              </span>
                              <span className="text-xs font-bold text-slate-800 truncate">
                                {topDish.name}
                              </span>
                            </div>
                            <div className="text-xs font-extrabold text-slate-900 mt-0.5">
                              ₹{topDish.price}
                              {topDish.spiceLevel >= 3 && (
                                <Flame className="inline h-3 w-3 text-orange-500 ml-1" />
                              )}
                            </div>
                          </div>
                          <button
                            disabled={busy}
                            onClick={() => handleAddDish(topDish.id, topDish.name)}
                            className="inline-flex items-center gap-0.5 rounded-xl bg-white border border-[#E23744] text-[#E23744] hover:bg-[#E23744] hover:text-white px-3 py-1.5 text-xs font-extrabold shadow-sm transition shrink-0"
                          >
                            ADD <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Floating View Cart Pill (like Zomato/Swiggy) */}
      {cart && cart.itemCount > 0 && !cartSheetOpen && !botOpen && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-md">
          <button
            onClick={() => {
              setCartTab('cart');
              setCartSheetOpen(true);
            }}
            className="w-full rounded-2xl bg-[#E23744] hover:bg-[#cb2d3a] text-white px-4 py-3 shadow-xl shadow-[#E23744]/30 flex items-center justify-between transition"
          >
            <div className="text-left">
              <div className="text-xs font-extrabold">
                {cart.itemCount} item{cart.itemCount === 1 ? '' : 's'} • ₹{cart.totalAmount}
              </div>
              <div className="text-[11px] text-white/85">
                {cart.estimatedEtaMinutes ? `~${cart.estimatedEtaMinutes} mins delivery` : 'Ready to preview'}
              </div>
            </div>
            <div className="inline-flex items-center gap-1 text-sm font-extrabold">
              View Cart <ChevronRight className="h-4 w-4" />
            </div>
          </button>
        </div>
      )}

      {/* Floating Bottom Navigation Pill with Glowing AI Sparkle Center Button */}
      <nav className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 bg-white/95 backdrop-blur-xl border border-slate-200/80 shadow-2xl rounded-full px-3 py-1.5 flex items-center gap-1 sm:gap-2">
        <button
          onClick={() => {
            setMaxPrice(undefined);
            setSelectedCategory('');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex flex-col items-center justify-center px-3 py-1 text-[#E23744]"
        >
          <Home className="h-5 w-5" />
          <span className="text-[10px] font-bold">Home</span>
        </button>

        <button
          onClick={() => setMaxPrice((p) => (p === 250 ? undefined : 250))}
          className={`flex flex-col items-center justify-center px-3 py-1 ${
            maxPrice === 250 ? 'text-[#E23744]' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Tag className="h-5 w-5" />
          <span className="text-[10px] font-semibold">Under ₹250</span>
        </button>

        {/* Center Glowing AI Bot Button -> opens Genie AND auto-starts Gemini Live voice! */}
        <button
          onClick={() => {
            setBotOpen(true);
            if (!geminiLive.connected && !geminiLive.connecting && token) {
              voice.stopLiveMode();
              void geminiLive.connect(token);
            }
          }}
          title="Open Genie AI & start live voice"
          className="mx-1 h-12 w-12 rounded-full bg-gradient-to-br from-violet-600 via-fuchsia-500 to-[#E23744] text-white flex items-center justify-center ai-fab-glow hover:scale-105 transition"
        >
          <Sparkles className="h-6 w-6" />
        </button>

        <button
          onClick={() => setShowGroup(true)}
          className="flex flex-col items-center justify-center px-3 py-1 text-slate-500 hover:text-slate-900"
        >
          <Users className="h-5 w-5" />
          <span className="text-[10px] font-semibold">Group</span>
        </button>

        <button
          onClick={() => {
            setCartTab('orders');
            setCartSheetOpen(true);
          }}
          className="flex flex-col items-center justify-center px-3 py-1 text-slate-500 hover:text-slate-900 relative"
        >
          <ShoppingBag className="h-5 w-5" />
          <span className="text-[10px] font-semibold">Orders</span>
          {activeOrderId && (
            <span className="absolute top-1 right-2 h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          )}
        </button>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[60] rounded-full bg-slate-900 text-white px-4 py-2 text-xs font-semibold shadow-xl">
          {toast}
        </div>
      )}

      {/* Drawers & Modals */}
      <GenieBotSheet
        open={botOpen}
        onClose={() => setBotOpen(false)}
        user={user}
        profile={profile}
        cart={cart}
        pendingConfirmationId={pendingConfirmId}
        messages={messages}
        input={chatInput}
        setInput={setChatInput}
        streaming={streaming}
        liveTools={liveTools}
        onSend={sendMessage}
        onQuickAdd={(dish: RecommendedDishCard) => handleAddDish(dish.id, dish.name)}
        onUpdateCartQty={(dishId, qty) => {
          if (qty <= 0) {
            const target = cart?.items.find((i) => i.dishId === dishId);
            if (target) void handleRemoveItem(target.id);
          } else {
            void handleUpdateQty(dishId, qty);
          }
        }}
        onPreviewOrder={handlePreview}
        onAuthorizePlaceOrder={async (cid, hv, pm) => {
          await handleConfirmPlace(cid, hv, pm);
          setBotOpen(false);
          setCartSheetOpen(true);
        }}
        geminiLive={{
          connected: geminiLive.connected,
          connecting: geminiLive.connecting,
          speaking: geminiLive.speaking,
          voiceName: geminiLive.voiceName,
          bargeInCount: geminiLive.bargeInCount,
          error: geminiLive.error,
          toggle: () => {
            if (geminiLive.connected || geminiLive.connecting) {
              geminiLive.disconnect();
            } else if (token) {
              voice.stopLiveMode();
              void geminiLive.connect(token);
            }
          },
          disconnect: geminiLive.disconnect,
        }}
        usualPrompt={usualPrompt}
      />

      <CartCheckoutSheet
        open={cartSheetOpen}
        tab={cartTab}
        onTabChange={setCartTab}
        onClose={() => setCartSheetOpen(false)}
        cart={cart}
        preview={preview}
        orders={orders}
        busy={busy}
        onUpdateQty={handleUpdateQty}
        onRemove={handleRemoveItem}
        onPreview={handlePreview}
        onConfirmPlace={handleConfirmPlace}
        onCancelOrder={handleCancelOrder}
      />

      <MenuDrawer
        token={token}
        restaurantId={menuRestaurantId}
        onClose={() => setMenuRestaurantId(null)}
        onAddDish={(dishId) => handleAddDish(dishId)}
      />

      {showOnboarding && (
        <OnboardingModal
          initial={profile}
          userName={user?.name}
          onSave={handleSaveOnboarding}
          onSkip={() => {
            setShowOnboarding(false);
            if (needsLocationAfterOnboarding) {
              setNeedsLocationAfterOnboarding(false);
              setShowLocationPicker(true);
            }
          }}
        />
      )}

      <LocationPickerModal
        open={showLocationPicker}
        defaultCity={profile.city}
        onClose={() => setShowLocationPicker(false)}
        onConfirm={handleConfirmLocation}
      />

      <AccountSettingsDrawer
        open={showSettingsDrawer}
        onClose={() => setShowSettingsDrawer(false)}
        user={user}
        profile={profile}
        addresses={addresses}
        orders={orders}
        ttsEnabled={voice.ttsEnabled}
        onToggleTts={() => voice.setTtsEnabled(!voice.ttsEnabled)}
        onTopupWallet={handleTopupWallet}
        onEditPreferences={() => setShowOnboarding(true)}
        onOpenLocationPicker={() => setShowLocationPicker(true)}
        onSelectAddress={handleSelectAddress}
        onDeleteAddress={handleDeleteAddress}
        onReorder={handleReorder}
        onLogout={handleLogout}
      />

      {showGroup && user && (
        <GroupOrderModal
          token={token}
          userId={user.id}
          initialInvite={initialInvite}
          onClose={() => setShowGroup(false)}
          onOrderPlaced={() => {
            api.listOrders(token).then((r) => setOrders(r.orders)).catch(() => {});
            setCartTab('orders');
            setCartSheetOpen(true);
          }}
        />
      )}
    </div>
  );
}
export default App;
