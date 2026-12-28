const endpoints = [
  ['GET', '/api/v1/services', 'Public service catalogue. Use the exact provider-prefixed serviceID returned here; IDs can change when supplier catalogues change.'],
  ['GET', '/api/v1/balance', 'Returns the API key owner’s Medersub wallet balance in NGN.'],
  ['POST', '/api/v1/airtime', 'Buy airtime: serviceID from airtimeServices, amount, mobileNumber, request-id.'],
  ['POST', '/api/v1/data', 'Buy data: serviceID from dataPlans, mobileNumber, request-id.'],
  ['POST', '/api/v1/validatecable', 'Validate a cable decoder: serviceID, iucNum.'],
  ['POST', '/api/v1/subcable', 'Buy cable subscription: serviceID, iucNum, request-id.'],
  ['POST', '/api/v1/validatemeter', 'Validate an electricity meter: serviceID, meterNum, meterType.'],
  ['POST', '/api/v1/payelectric', 'Pay electricity: serviceID, meterNum, meterType, amount, request-id.'],
  ['POST', '/api/v1/education', 'Buy education pins: serviceID, quantity, request-id.'],
  ['POST', '/api/v1/rechargepin', 'Buy Billam recharge PINs: serviceID from rechargePinPlans, network, quantity, optional businessName, request-id.'],
  ['POST', '/api/v1/transaction', 'Look up one of this API account’s own purchases by Medersub reference, supplier reference, or request-id.'],
] as const;

const examples: Record<string, string> = {
  airtime: `{
  "serviceID": "I_1",
  "amount": 200,
  "mobileNumber": "09038372610",
  "request-id": "MY-APP-ORDER-123"
}`,
  data: `{
  "serviceID": "MTN-S-1",
  "mobileNumber": "09038372610",
  "request-id": "MY-APP-ORDER-124"
}`,
  validatecable: `{
  "serviceID": "I_101",
  "iucNum": "7027914329"
}`,
  subcable: `{
  "serviceID": "I_101",
  "iucNum": "7027914329",
  "request-id": "MY-APP-ORDER-125"
}`,
  validatemeter: `{
  "serviceID": "I_1",
  "meterNum": "07364853244533",
  "meterType": 1
}`,
  payelectric: `{
  "serviceID": "I_1",
  "meterNum": "07364853244533",
  "meterType": 1,
  "amount": 1000,
  "request-id": "MY-APP-ORDER-126"
}`,
  education: `{
  "serviceID": "I_1",
  "quantity": 3,
  "request-id": "MY-APP-ORDER-127"
}`,
  rechargepin: `{
  "serviceID": "MTN-B-100",
  "network": "MTN",
  "quantity": 2,
  "request-id": "MY-APP-ORDER-128"
}`,
  transaction: `{
  "reference": "API-YOUR-TRANSACTION-REFERENCE"
}`,
};

export default function ApiDocumentationPage() {
  return <main className="mx-auto max-w-5xl px-6 py-14 text-slate-900">
    <h1 className="text-4xl font-bold">Medersub API v1</h1>
    <p className="mt-4 text-lg text-slate-600">A VTU API for Medersub services. Use your Medersub API key—upstream supplier keys are never exposed.</p>

    <section className="mt-10 rounded-xl border bg-slate-50 p-6">
      <h2 className="text-2xl font-semibold">Getting started</h2>
      <p className="mt-3">Base URL: <code className="rounded bg-white px-2 py-1">https://medersub.vercel.app</code></p>
      <p className="mt-3">The <code>/api/v1/services</code> endpoint is public and does not require an API key. Authenticate every other endpoint with <code className="rounded bg-white px-2 py-1">Authorization: Token YOUR_MEDERSUB_API_KEY</code>. Bearer and <code>x-api-key</code> headers are also accepted.</p>
      <p className="mt-3">Create or rotate your key in Account Settings, or while signed in call <code>POST /api/account/api-key</code>. Save the returned <code>ms_live_…</code> key securely; it is shown only once.</p>
      <p className="mt-3">Always fetch <code>GET /api/v1/services</code> before building your service selector. Use <code>airtimeServices[].serviceID</code> for airtime and <code>dataPlans[].serviceID</code> for data. For cable, electricity, education and Recharge PIN, use the corresponding array’s <code>serviceID</code>. Recharge PIN plans appear only when Billam is enabled and its live plans are available. Do not construct IDs yourself or use the raw numeric IDs in <code>airtime[]</code>.</p>
      <p className="mt-3">Catalogue IDs are supplier-prefixed. Data IDs also include the network, for example <code>MTN-S-1</code>. The examples below use IDs observed in the current catalogue; always use the latest value returned by the live endpoint.</p>
      <p className="mt-3">For every purchase, send a unique <code>request-id</code> and reuse that same value if you retry. Medersub prevents the same API account from charging twice for the same request-id. If omitted, Medersub generates one for that request, but you cannot safely retry after a lost response.</p>
    </section>

    <section className="mt-10">
      <h2 className="text-2xl font-semibold">Endpoints</h2>
      <div className="mt-4 space-y-3">{endpoints.map(([method, path, description]) => <article key={path} className="rounded-xl border p-5">
        <h3 className="font-mono font-semibold"><span className={method === 'GET' ? 'text-emerald-700' : 'text-blue-700'}>{method}</span> {path}</h3>
        <p className="mt-2 text-slate-600">{description}</p>
        {examples[path.split('/').pop() || ''] && <><p className="mt-4 text-sm font-medium">Request body</p><pre className="mt-2 overflow-x-auto rounded-lg bg-slate-950 p-4 text-sm text-slate-100">{examples[path.split('/').pop() || '']}</pre></>}
        <p className="mt-4 text-sm text-slate-600">Responses include a <code>status</code> and <code>message</code>; successful or pending responses may also include <code>data</code>, <code>reference</code>, <code>requestId</code> and <code>walletBalance</code>.</p>
      </article>)}</div>
    </section>

    <section className="mt-10 rounded-xl border border-amber-200 bg-amber-50 p-6">
      <h2 className="text-xl font-semibold">Wallet, pricing and transaction safety</h2>
      <p className="mt-2">Purchases are charged from the API key owner’s Medersub wallet, not reward balance. Confirmed supplier failures are refunded automatically. If a supplier response is uncertain, the purchase remains pending and its funds stay reserved while the result is checked. Do not submit a new request-id for the same order while it is pending.</p>
      <p className="mt-2">A purchase can return HTTP 202 with <code>status: "pending"</code>. Save the Medersub <code>reference</code> and query <code>POST /api/v1/transaction</code> to check its status. Supplier status refresh is supported when Inlomax or Billam returns a supplier reference. SMEAPI's published API documentation does not currently provide a reference-based status lookup, so an SMEAPI pending purchase may remain pending until its outcome is confirmed through the supplier. Never retry a pending purchase with a new request-id. HTTP 402 means insufficient wallet balance; HTTP 401 means the API key is missing or invalid.</p>
      <p className="mt-2">The public API has independent data and education plan profits, plus API-only airtime markup and network discounts, cable markup, electricity markup and discount settings, and Recharge PIN extra profit per PIN. Supplier-specific profit settings still apply; Billam airtime uses its live customer discount rate. Changing API-only settings does not change dashboard prices. The API catalogue is read-only; supplier routing remains controlled by the main Medersub platform.</p>
    </section>
  </main>;
}
