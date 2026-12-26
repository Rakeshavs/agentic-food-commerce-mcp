import type {
  AddressRecord,
  CartView,
  DietType,
  GroupView,
  MenuDish,
  OrderRecord,
  PreviewOrderResponse,
  RecommendedDishCard,
  RestaurantSummary,
  ToolTraceEntry,
  UserInfo,
  UserProfile,
} from './types';

export const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '';

async function request<T>(path: string, token: string | null, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  signup: (payload: {
    email: string;
    password: string;
    name: string;
    diet: DietType;
    allergens: string[];
    city: string;
    defaultBudget: number;
  }) =>
    request<{ token: string; user: UserInfo; profile: UserProfile }>(
      '/api/auth/signup',
      null,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  login: (email: string, password: string) =>
    request<{ token: string; user: UserInfo; profile: UserProfile }>(
      '/api/auth/login',
      null,
      { method: 'POST', body: JSON.stringify({ email, password }) }
    ),

  sendOtp: (phone: string) =>
    request<{ sent: boolean; phone: string; demoOtp: string; message: string }>(
      '/api/auth/otp/send',
      null,
      { method: 'POST', body: JSON.stringify({ phone }) }
    ),

  verifyOtp: (phone: string, otp: string, name?: string) =>
    request<{ token: string; isNewUser: boolean; user: UserInfo; profile: UserProfile }>(
      '/api/auth/otp/verify',
      null,
      { method: 'POST', body: JSON.stringify({ phone, otp, name }) }
    ),

  googleLogin: (email: string, name: string) =>
    request<{ token: string; isNewUser: boolean; user: UserInfo; profile: UserProfile }>(
      '/api/auth/google',
      null,
      { method: 'POST', body: JSON.stringify({ email, name }) }
    ),

  transcribeAudio: (audioBase64: string, mimeType: string) =>
    request<{ transcript: string }>('/api/voice/transcribe', null, {
      method: 'POST',
      body: JSON.stringify({ audioBase64, mimeType }),
    }),

  synthesizeSpeech: (text: string, targetLanguageCode = 'en-IN', speaker = 'simran_en_customer') =>
    request<{ audioBase64: string; mimeType: string; model: string }>('/api/voice/tts', null, {
      method: 'POST',
      body: JSON.stringify({ text, targetLanguageCode, speaker }),
    }),

  firebaseExchangeToken: (idToken: string, name?: string) =>
    request<{
      token: string;
      isNewUser: boolean;
      firebaseUid: string;
      user: UserInfo;
      profile: UserProfile;
    }>('/api/auth/firebase', null, {
      method: 'POST',
      body: JSON.stringify({ idToken, name }),
    }),

  getProfile: (token: string) =>
    request<{
      user: UserInfo;
      profile: UserProfile;
      addresses: AddressRecord[];
      preferences: { totalOrders: number; usualPrompt: string | null };
    }>('/api/profile', token),

  updateProfile: (
    token: string,
    patch: Partial<UserProfile> & { addressLine?: string; lat?: number; lng?: number }
  ) =>
    request<{
      profile: UserProfile;
      addresses: AddressRecord[];
      removedCartItems: Array<{ dishId: string; dishName: string; reason: string }>;
      cart: CartView;
    }>('/api/profile', token, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  getAddresses: (token: string) => request<{ addresses: AddressRecord[] }>('/api/addresses', token),

  saveAddress: (
    token: string,
    payload: { label?: string; line1: string; city: string; lat?: number; lng?: number }
  ) =>
    request<{ address: AddressRecord; addresses: AddressRecord[] }>('/api/addresses', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  setDefaultAddress: (token: string, addressId: string) =>
    request<{ address: AddressRecord; addresses: AddressRecord[] }>(
      `/api/addresses/${addressId}/default`,
      token,
      { method: 'PUT' }
    ),

  deleteAddress: (token: string, addressId: string) =>
    request<{ addresses: AddressRecord[] }>(`/api/addresses/${addressId}`, token, {
      method: 'DELETE',
    }),

  getSuggestions: (token: string, city?: string) =>
    request<{
      suggestion: {
        slot: string;
        season: string;
        dateLabel: string;
        weatherLabel: string;
        headline: string;
        prompt: string;
        suggestedCuisines: string[];
      };
      preferences: { totalOrders: number; usualPrompt: string | null };
    }>(`/api/suggestions/time${city ? `?city=${encodeURIComponent(city)}` : ''}`, token),

  getCart: (token: string) => request<CartView>('/api/cart', token),

  addCartItem: (token: string, dishId: string, quantity: number, mode: 'add' | 'set' = 'set') =>
    request<CartView>('/api/cart/items', token, {
      method: 'POST',
      body: JSON.stringify({ dishId, quantity, mode }),
    }),

  removeCartItem: (token: string, itemId: string) =>
    request<CartView>(`/api/cart/items/${itemId}`, token, { method: 'DELETE' }),

  previewOrder: (token: string) =>
    request<PreviewOrderResponse>('/api/orders/preview', token, { method: 'POST' }),

  placeOrder: (
    token: string,
    confirmationId: string,
    highValueConfirmed = false,
    paymentMethod?: 'wallet' | 'upi' | 'card' | 'cod'
  ) =>
    request<{ order: OrderRecord; profile?: UserProfile; paidWith?: string }>('/api/orders', token, {
      method: 'POST',
      body: JSON.stringify({ confirmationId, highValueConfirmed, paymentMethod }),
    }),

  topupWallet: (token: string, amount: number) =>
    request<{ walletBalance: number; profile: UserProfile }>('/api/wallet/topup', token, {
      method: 'POST',
      body: JSON.stringify({ amount }),
    }),

  listOrders: (token: string) => request<{ orders: OrderRecord[] }>('/api/orders', token),

  cancelOrder: (token: string, orderId: string) =>
    request<{ order: OrderRecord }>(`/api/orders/${orderId}/cancel`, token, { method: 'POST' }),

  searchRestaurants: (
    token: string,
    params?: {
      city?: string;
      cuisine?: string;
      query?: string;
      vegOnly?: boolean;
      jainOnly?: boolean;
      maxPrice?: number;
      minRating?: number;
      minSpiceLevel?: number;
      maxEtaMinutes?: number;
      limit?: number;
    }
  ) => {
    const qs = new URLSearchParams();
    if (params?.city) qs.set('city', params.city);
    if (params?.cuisine) qs.set('cuisine', params.cuisine);
    if (params?.query) qs.set('query', params.query);
    if (params?.vegOnly) qs.set('veg_only', 'true');
    if (params?.jainOnly) qs.set('jain_only', 'true');
    if (params?.maxPrice) qs.set('max_price', String(params.maxPrice));
    if (params?.minRating) qs.set('min_rating', String(params.minRating));
    if (params?.minSpiceLevel) qs.set('min_spice_level', String(params.minSpiceLevel));
    if (params?.maxEtaMinutes) qs.set('max_eta_minutes', String(params.maxEtaMinutes));
    qs.set('limit', String(params?.limit ?? 24));
    return request<{ count: number; restaurants: RestaurantSummary[] }>(
      `/api/restaurants?${qs.toString()}`,
      token
    );
  },

  getMenu: (token: string, restaurantId: string, includeUnsafe = true) =>
    request<{
      restaurant: RestaurantSummary;
      dishes: MenuDish[];
    }>(`/api/restaurants/${restaurantId}/menu?include_unsafe=${includeUnsafe}`, token),

  // Group Ordering
  listGroups: (token: string) => request<{ groups: GroupView['group'][] }>('/api/groups', token),
  createGroup: (token: string, title: string, groupBudget: number) =>
    request<GroupView>('/api/groups', token, {
      method: 'POST',
      body: JSON.stringify({ title, groupBudget }),
    }),
  getGroup: (token: string, id: string) => request<GroupView>(`/api/groups/${id}`, token),
  joinGroup: (token: string, idOrInvite: string) =>
    request<GroupView>(`/api/groups/${idOrInvite}/join`, token, { method: 'POST', body: '{}' }),
  addGroupItem: (token: string, groupId: string, dishId: string, quantity = 1) =>
    request<GroupView>(`/api/groups/${groupId}/items`, token, {
      method: 'POST',
      body: JSON.stringify({ dishId, quantity }),
    }),
  removeGroupItem: (token: string, groupId: string, itemId: string) =>
    request<GroupView>(`/api/groups/${groupId}/items/${itemId}`, token, { method: 'DELETE' }),
  lockGroup: (token: string, groupId: string) =>
    request<GroupView>(`/api/groups/${groupId}/lock`, token, { method: 'POST' }),
  previewGroup: (token: string, groupId: string) =>
    request<{ confirmation_id: string; requires_high_value_confirmation: boolean; group: GroupView }>(
      `/api/groups/${groupId}/preview`,
      token,
      { method: 'POST' }
    ),
  checkoutGroup: (token: string, groupId: string, confirmationId: string, highValueConfirmed: boolean) =>
    request<{ order: OrderRecord; group: GroupView }>(`/api/groups/${groupId}/checkout`, token, {
      method: 'POST',
      body: JSON.stringify({ confirmationId, highValueConfirmed }),
    }),
};

/** Streams SSE events from /api/chat/stream with live tool calls, photo cards, and cart sync. */
export async function streamChat(
  token: string,
  payload: {
    messages: Array<{ role: 'user' | 'assistant'; content: string }>;
    pendingConfirmationId?: string | null;
  },
  handlers: {
    onTool: (entry: ToolTraceEntry) => void;
    onToken: (text: string) => void;
    onDone: (data: {
      reply: string;
      provider: string;
      model: string;
      toolTrace: ToolTraceEntry[];
      recommendedDishes?: RecommendedDishCard[];
      pendingConfirmationId: string | null;
      requiresHighValueConfirmation: boolean;
      safetyAlerts: string[];
      latencyMs: number;
      cart: CartView;
    }) => void;
    onError: (msg: string) => void;
  }
) {
  const res = await fetch(`${API_BASE}/api/chat/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok || !res.body) {
    handlers.onError(`Chat failed (${res.status})`);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      const eventMatch = block.match(/^event:\s*(.+)$/m);
      const dataMatch = block.match(/^data:\s*(.+)$/m);
      if (!eventMatch || !dataMatch) continue;
      const event = eventMatch[1].trim();
      const data = JSON.parse(dataMatch[1]);
      if (event === 'tool') handlers.onTool(data);
      else if (event === 'token') handlers.onToken(data.text);
      else if (event === 'done') handlers.onDone(data);
      else if (event === 'error') handlers.onError(data.message);
    }
  }
}
