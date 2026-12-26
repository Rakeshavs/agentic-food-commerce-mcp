import { getStore } from '../store/index.js';

export interface PreferenceSummary {
  totalOrders: number;
  favoriteRestaurant: { id: string; name: string; count: number } | null;
  favoriteDishes: Array<{ dishId: string; dishName: string; restaurantName: string; count: number }>;
  usualPrompt: string | null;
}

/** G2: Builds preference memory from a user's past orders ("your usual from Meghana's?"). */
export async function getUserPreferences(userId: string): Promise<PreferenceSummary> {
  const orders = (await getStore().listOrdersByUser(userId)).filter(
    (o) => o.status !== 'CANCELLED'
  );
  if (orders.length === 0) {
    return {
      totalOrders: 0,
      favoriteRestaurant: null,
      favoriteDishes: [],
      usualPrompt: null,
    };
  }

  const restCounts = new Map<string, { id: string; name: string; count: number }>();
  const dishCounts = new Map<
    string,
    { dishId: string; dishName: string; restaurantName: string; count: number }
  >();

  for (const order of orders) {
    const r = restCounts.get(order.restaurantId) ?? {
      id: order.restaurantId,
      name: order.restaurantName,
      count: 0,
    };
    r.count += 1;
    restCounts.set(order.restaurantId, r);

    for (const item of order.items) {
      const d = dishCounts.get(item.dishId) ?? {
        dishId: item.dishId,
        dishName: item.dishName,
        restaurantName: order.restaurantName,
        count: 0,
      };
      d.count += item.quantity;
      dishCounts.set(item.dishId, d);
    }
  }

  const favoriteRestaurant =
    [...restCounts.values()].sort((a, b) => b.count - a.count)[0] ?? null;
  const favoriteDishes = [...dishCounts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
  const topDish = favoriteDishes[0];

  return {
    totalOrders: orders.length,
    favoriteRestaurant,
    favoriteDishes,
    usualPrompt: topDish
      ? `Order my usual ${topDish.dishName} from ${topDish.restaurantName}`
      : null,
  };
}
