const endpoints = [
  ['GET', '/api/v1/services', 'Returns the combined catalogue for providers selected in the main Medersub platform. Service IDs carry an API-only provider prefix.'],
  ['GET', '/api/v1/balance', 'Returns this API key owner’s Medersub wallet balance in NGN.'],
  ['POST', '/api/v1/airtime', 'Buy airtime: serviceID, amount, mobileNumber, request-id.'],
  ['POST', '/api/v1/data', 'Buy data: serviceID, mobileNumber, request-id.'],
  ['POST', '/api/v1/validatecable', 'Validate cable: serviceID, iucNum.'],
  ['POST', '/api/v1/subcable', 'Buy cable: serviceID, iucNum, request-id.'],
  ['POST', '/api/v1/validatemeter', 'Validate electricity meter: serviceID, meterNum, meterType.'],
  ['POST', '/api/v1/payelectric', 'Pay electricity: serviceID, meterNum, meterType, amount, network/disco, request-id.'],
  ['POST', '/api/v1/education', 'Buy education pins: serviceID, quantity, request-id.'],
  ['POST', '/api/v1/transaction', 'Look up one of this API account’s own purchases by Medersub reference, supplier reference, or request-id.'],
] as const;

const examples: Record<string, string> = {
  airtime: '{\n  "serviceID": "I_1",\n  "amount": 200,\n  "mobileNumber": "0903837261",\n  "request-id": "MY-APP-ORDER-123"\n}',
  data: '{\n  "serviceID": "S_123",\n  "network": "MTN",\n  "mobileNumber": "0903837261",\n  "request-id": "MY-APP-ORDER-123"\n}',
  validatecable: '{\n  "serviceID": "I_1",\n  "iucNum": "7027914329"\n}',
  subcable: '{\n  "serviceID": "B_1",\n  "network": "DSTV",\n  "iucNum": "7027914329",\n  "request-id": "MY-APP-ORDER-123"\n}',
  validatemeter: '{\n  "serviceID": "I_1",\n  "meterNum": "7027914329",\n  "meterType": 1\n}',
  payelectric: '{\n  "serviceID": "B_EKEDC",\n  "network": "EKEDC",\n  "meterNum": "07364853244533",\n  "meterType": 1,\n  "amount": 1000,\n  "request-id": "MY-APP-ORDER-123"\n}',
  education: '{\n  "serviceID": "I_1",\n  "quantity": 3,\n  "request-id": "MY-APP-ORDER-123"\n}',
  transaction: '{\n  "reference": "INL|NQJK56QVZVHHX34RJ5XTMDXLG"\n}',
};

export default function ApiDocumentationPage() {
  return <main className="mx-auto max-w-5xl px-6 py-14 text-slate-900">
    <h1 className="text-4xl font-bold">Medersub API v1</h1>
    <p className="mt-4 text-lg text-slate-600">A VTU API for MederSub services. Switch the base URL and use your MederSub key—upstream supplier keys are never exposed.</p>
    <section className="mt-10 rounded-xl border bg-slate-50 p-6">
      <h2 className="text-2xl font-semibold">Getting started</h2>
      <p className="mt-3">Base URL: <code className="rounded bg-white px-2 py-1">https://your-domain.com/api/v1</code></p>
      <p className="mt-3">The <code>/api/v1/services</code> endpoint is public. Authenticate every other request with <code className="rounded bg-white px-2 py-1">Authorization: Token YOUR_MEDERSUB_API_KEY</code>. Check or rotate your key in Account Settings, or while signed in call <code className="rounded bg-white px-2 py-1">POST /api/account/api-key</code>; save the returned <code>ms_live_…</code> key because it is shown only once.</p>
      <p className="mt-3">For every purchase, send a unique <code>request-id</code> and reuse that same value if you retry. Medersub prevents the same API account from charging twice for the same request-id. If omitted, Medersub generates one for that request, but you cannot safely retry after a lost response.</p>
    </section>
    <section className="mt-10">
      <h2 className="text-2xl font-semibold">Endpoints</h2>
      <div className="mt-4 space-y-3">{endpoints.map(([method, path, description]) => <article key={path} className="rounded-xl border p-5">
        <h3 className="font-mono font-semibold"><span className={method === 'GET' ? 'text-emerald-700' : 'text-blue-700'}>{method}</span> {path}</h3>
        <p className="mt-2 text-slate-600">{description}</p>
        {examples[path.split('/').pop() || ''] && <><p className="mt-4 text-sm font-medium">Request body</p><pre className="mt-2 overflow-x-auto rounded-lg bg-slate-950 p-4 text-sm text-slate-100">{examples[path.split('/').pop() || '']}</pre></>}
        <p className="mt-4 text-sm text-slate-600">All responses preserve the Inlomax <code>status</code>, <code>message</code>, and <code>data</code> structure. For example: <code>{'{ "status": "success", "message": "…", "data": {} }'}</code>.</p>
      </article>)}</div>
    </section>
    <section className="mt-10 rounded-xl border border-amber-200 bg-amber-50 p-6"><h2 className="text-xl font-semibold">Wallet and pricing</h2><p className="mt-2">Purchases are charged from the API key owner’s Medersub wallet. Confirmed supplier failures are refunded automatically. Uncertain supplier responses remain pending with the funds reserved; querying the transaction can refresh its status when the supplier provides a reference. Do not submit the same request again while it is pending. Data and education catalogue prices include configured public API profit; other service charges follow the applicable provider and service pricing rules. Recharge PIN is not exposed until it has a provider-selection route in the main platform.</p></section>
  </main>;
}
