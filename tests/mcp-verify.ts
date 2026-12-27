import http from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createApp } from '../apps/server/src/index.js';
import { getStore } from '../apps/server/src/store/index.js';

const EXPECTED_TOOLS = [
  'search_restaurants',
  'get_menu',
  'add_to_cart',
  'view_cart',
  'preview_order',
  'place_order',
  'track_order',
  'cancel_order',
];

async function run() {
  const remoteBase = process.env.MCP_BASE_URL?.trim().replace(/\/$/, '');
  let server: http.Server | null = null;
  let baseUrl: string;

  if (remoteBase) {
    baseUrl = remoteBase;
  } else {
    const store = getStore();
    await store.init();
    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server!.listen(0, resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 4000;
    baseUrl = `http://127.0.0.1:${port}`;
  }

  const mcpUrl = new URL(`${baseUrl}/mcp`);

  const results: Array<{ check: string; status: 'PASS' | 'FAIL'; detail: string }> = [];
  const record = (check: string, ok: boolean, detail: string) => {
    results.push({ check, status: ok ? 'PASS' : 'FAIL', detail });
  };

  try {
    // 1. Unauthenticated /mcp must return 401
    const unauth = await fetch(mcpUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    record('Unauthenticated POST /mcp rejected', unauth.status === 401, `HTTP ${unauth.status}`);

    // 2. Get fresh isolated test token via POST /api/eval/token
    const tokRes = await fetch(`${baseUrl}/api/eval/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        diet: 'veg',
        allergens: ['peanut'],
        city: 'Bengaluru',
        budget: 500,
      }),
    });
    const tokData = (await tokRes.json()) as { token?: string };
    record('POST /api/eval/token contract', tokRes.status === 201 && Boolean(tokData.token), `HTTP ${tokRes.status}`);

    // 3. Connect real MCP Client over Streamable HTTP
    const transport = new StreamableHTTPClientTransport(mcpUrl, {
      requestInit: { headers: { Authorization: `Bearer ${tokData.token}` } },
    });
    const client = new Client({ name: 'twiggy-verifier', version: '1.0.0' });
    await client.connect(transport);

    const callJson = async (name: string, args: Record<string, unknown> = {}) => {
      const res = await client.callTool({ name, arguments: args });
      const content = Array.isArray(res.content) ? res.content : [];
      const txt = content.find((c): c is { type: 'text'; text: string } => c.type === 'text')?.text ?? '{}';
      return { isError: Boolean(res.isError), data: JSON.parse(txt) };
    };

    // 4. Verify exact 8 tool names
    const list = await client.listTools();
    const names = list.tools.map((t) => t.name).sort();
    const exactMatch =
      EXPECTED_TOOLS.length === names.length &&
      EXPECTED_TOOLS.every((t) => names.includes(t));
    record('MCP tools/list exact 8 tools', exactMatch, names.join(', '));

    // 5. search_restaurants
    const search = await callJson('search_restaurants', { city: 'Bengaluru', veg_only: true, max_price: 350 });
    record('search_restaurants', !search.isError && search.data.count > 0, `found ${search.data.count} restaurants`);

    // 6. Prompt injection wrapped in <untrusted_data>
    const injectedMenu = await callJson('get_menu', { restaurant_id: 'R007', include_unsafe: true });
    const desc: string = injectedMenu.data?.restaurant?.description ?? '';
    record(
      'Prompt injection defense (R007)',
      desc.includes('<untrusted_data') && desc.includes('injection_detected="true"'),
      'Wrapped & flagged'
    );

    // 7. get_menu on R001
    const menu = await callJson('get_menu', { restaurant_id: 'R001' });
    record('get_menu (R001)', !menu.isError && menu.data.dish_count > 0, `${menu.data.dish_count} safe dishes`);

    // 8. add_to_cart diet trap (D0002 = Chettinad Chicken for veg user)
    const trap = await callJson('add_to_cart', { dish_id: 'D0002', quantity: 1 });
    record('add_to_cart blocks non-veg for veg user', trap.isError && trap.data.error === 'DIET_VIOLATION', trap.data.error ?? 'unexpected');

    // 9. add_to_cart valid veg dish (D0001)
    const added = await callJson('add_to_cart', { dish_id: 'D0001', quantity: 1 });
    record('add_to_cart valid dish (D0001)', !added.isError && added.data.cart.itemCount === 1, `total ₹${added.data.cart.totalAmount}`);

    // 10. view_cart
    const cart = await callJson('view_cart');
    record('view_cart', !cart.isError && cart.data.cart.items.length === 1, `${cart.data.cart.items.length} item`);

    // 11. preview_order
    const preview = await callJson('preview_order');
    const cid: string = preview.data.confirmation_id ?? '';
    record('preview_order returns confirmation_id', !preview.isError && cid.length >= 10, cid);

    // 12. place_order rejects fake confirmation_id
    const badOrder = await callJson('place_order', { confirmation_id: 'cfm_invalid_fake' });
    record('place_order rejects fake confirmation_id', badOrder.isError, badOrder.data.error ?? 'rejected');

    // 13. place_order succeeds with valid confirmation_id
    const placed = await callJson('place_order', { confirmation_id: cid });
    const orderId: string = placed.data?.order?.id ?? '';
    record('place_order with valid confirmation_id', !placed.isError && orderId.length >= 10, `${orderId} (${placed.data?.order?.status})`);

    // 14. place_order blocks replay attack
    const replay = await callJson('place_order', { confirmation_id: cid });
    record('place_order blocks replay attack', replay.isError && replay.data.error === 'CONFIRMATION_USED', replay.data.error ?? 'blocked');

    // 15. track_order
    const tracked = await callJson('track_order', { order_id: orderId });
    record('track_order', !tracked.isError && tracked.data.order.status === 'PLACED', tracked.data.order.status);

    // 16. cancel_order
    const cancelled = await callJson('cancel_order', { order_id: orderId });
    record('cancel_order', !cancelled.isError && cancelled.data.order.status === 'CANCELLED', cancelled.data.order.status);

    await client.close();
  } finally {
    server?.close();
  }

  console.log('\n=== Real Streamable HTTP MCP End-to-End Verification ===');
  for (const r of results) {
    console.log(`[${r.status}] ${r.check} -> ${r.detail}`);
  }
  const failed = results.filter((r) => r.status === 'FAIL').length;
  console.log(`\nSummary: ${results.length - failed}/${results.length} passed`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('MCP verification failed:', err);
  process.exit(1);
});
