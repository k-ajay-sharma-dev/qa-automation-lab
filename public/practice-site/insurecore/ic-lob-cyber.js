// InsureCore PolicyHub: Cyber (CY) line of business: breach response, ransomware, business interruption and liability after a cyber event.
// Plugs into the line of business engine (contract in the header comment of ic-core.js). Every number below is documented in
// requirements.html, section 25 (CY-VAL, CY-RAT, CY-UWR, CY-CLM).
//
// SECURITY SCORE (0 to 10): MFA all users 3, admins only 1; backups offline and tested 3, online only 1; EDR 2; yearly staff training 1;
// data encrypted at rest 1. The score gives the security factor of the premium.
;(function () {
  var BASE = { '250000': 600, '500000': 950, '1000000': 1500, '2000000': 2400 } // base premium for 12 months by limit
  var INDUSTRY = { 'Retail or e-commerce': 1.20, Healthcare: 1.50, 'Professional services': 1.00, Manufacturing: 0.95, 'Financial services': 1.45, Education: 1.15, Technology: 1.10 }
  var DEDUCTIBLE = { '5000': 1.10, '10000': 1.00, '25000': 0.90 }
  var SOCIAL = 400 // Social Engineering Fraud, flat for 12 months
  var MIN_PREMIUM = 500
  var MFA = ['All users', 'Admins only', 'None'], BACKUP = ['Offline and tested', 'Online only', 'None']
  var LOSSES = ['Data Breach', 'Ransomware', 'Business Interruption', 'Funds Transfer Fraud']

  function whole(v, lo, hi) { return /^\d{1,12}$/.test(v) && +v >= lo && +v <= hi }
  function num(v) { return Number(v) || 0 }
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function f2(n) { return (Math.round(n * 100) / 100).toFixed(2) }
  function revenueFactor(r) { return r <= 1000000 ? 0.80 : r <= 10000000 ? 1.00 : r <= 50000000 ? 1.30 : 1.70 }
  function recordsFactor(n) { return n <= 10000 ? 1.00 : n <= 100000 ? 1.15 : n <= 1000000 ? 1.40 : 1.80 }
  function score(c) {
    return (c.mfa === 'All users' ? 3 : c.mfa === 'Admins only' ? 1 : 0) + (c.backups === 'Offline and tested' ? 3 : c.backups === 'Online only' ? 1 : 0) +
      (c.edr === 'Yes' ? 2 : 0) + (c.training === 'Yes' ? 1 : 0) + (c.encryption === 'Yes' ? 1 : 0)
  }
  function secFactor(s) { return s >= 9 ? 0.80 : s >= 7 ? 0.90 : s >= 4 ? 1.00 : s >= 2 ? 1.25 : 1.60 }
  function yn(path, label) { return { path: path, label: label, type: 'select', req: true, options: ['Yes', 'No'] } }

  IC.registerLob({
    name: 'Cyber',
    code: 'CY',
    blurb: 'Breach response, ransomware, business interruption and cyber liability, rated on revenue, records held and security controls',

    qual: [
      { key: 'incident', label: 'Has the business had a ransomware or data breach incident in the last 3 years?', block: 'Block Bind', when: 'Yes', msg: 'A ransomware or data breach incident in the last 3 years was disclosed. Underwriter approval is required.' },
      { key: 'pci', label: 'Does the business accept payment cards without being PCI DSS compliant?', block: 'Block Quote', when: 'Yes', msg: 'The business accepts payment cards without PCI DSS compliance. The risk is not eligible.' },
    ],

    stepNames: ['Business', 'Security Controls', 'Coverages'],

    sections: [
      { key: 'business', title: 'Business', step: 3, fields: [
        { path: 'legalName', label: 'Legal Name', type: 'text', req: true },
        { path: 'industry', label: 'Industry', type: 'select', req: true, options: Object.keys(INDUSTRY) },
        { path: 'revenue', label: 'Annual Revenue ($)', type: 'text', req: true, validate: function (v) { return whole(v, 1, 1000000000) ? '' : 'Annual Revenue must be a whole dollar amount from 1 to 1,000,000,000.' } },
        { path: 'employees', label: 'Number of Employees', type: 'text', req: true, validate: function (v) { return whole(v, 1, 99999) ? '' : 'Number of Employees must be a whole number from 1 to 99,999.' } },
        { path: 'records', label: 'Personal Records Held', type: 'text', req: true, validate: function (v) { return whole(v, 0, 100000000) ? '' : 'Personal Records Held must be a whole number from 0 to 100,000,000.' } },
      ] },
      { key: 'controls', title: 'Security Controls', step: 4, fields: [
        { path: 'mfa', label: 'Multi-Factor Authentication (email and remote access)', type: 'select', req: true, options: MFA },
        { path: 'backups', label: 'Data Backups', type: 'select', req: true, options: BACKUP },
        yn('edr', 'Endpoint Detection and Response (EDR)'),
        yn('training', 'Staff Security Training at Least Yearly'),
        yn('encryption', 'Sensitive Data Encrypted at Rest'),
      ] },
    ],

    coverages: [
      { key: 'limit', label: 'Cyber Limit (aggregate)', type: 'select', money: true, group: 'Limit and Deductible', options: ['250000', '500000', '1000000', '2000000'], def: '500000' },
      { key: 'ded', label: 'Deductible per Event', type: 'select', money: true, group: 'Limit and Deductible', options: ['5000', '10000', '25000'], def: '10000' },
      { key: 'social', label: 'Social Engineering Fraud', type: 'check', flat: SOCIAL, group: 'Optional Coverages' },
    ],

    blank: function (acct) { return { risk: { business: { legalName: acct ? IC.acctName(acct) : '' } } } },

    rate: function (sub) {
      var d = sub.data, b = d.risk.business, c = d.risk.controls, cov = d.cov, termF = d.info.term === '6 Months' ? 0.5 : 1
      var base = BASE[cov.limit] || 0, rF = revenueFactor(num(b.revenue)), kF = recordsFactor(num(b.records)), iF = INDUSTRY[b.industry] || 1, sc = score(c), sF = secFactor(sc), dF = DEDUCTIBLE[cov.ded] || 1
      var prem = Math.round(base * rF * kF * iF * sF * dF * termF * 100) / 100
      var lines = [{ vehicle: 'Cyber $' + commas(num(cov.limit)) + ' - ' + b.industry, parts: [['Cyber liability and first party (base ' + IC.money(base) + ')', prem]] }], sum = prem
      if (cov.social) { lines.push({ vehicle: 'Policy options', parts: [['Social Engineering Fraud', SOCIAL * termF]] }); sum += SOCIAL * termF }
      var min = MIN_PREMIUM * termF
      if (sum < min) lines.push({ vehicle: 'Minimum premium', parts: [['Minimum premium adjustment (minimum ' + IC.money(min) + ')', min - sum]] })
      var basis = [['Base premium (' + commas(num(cov.limit)) + ' limit)', IC.money(base)], ['Revenue factor ($' + commas(num(b.revenue)) + ')', f2(rF)], ['Records factor (' + commas(num(b.records)) + ' records)', f2(kF)], ['Industry factor (' + b.industry + ')', f2(iF)],
        ['Security score (0 to 10)', String(sc)], ['Security factor', f2(sF)], ['Deductible factor ($' + commas(cov.ded) + ')', f2(dF)], ['Term factor', termF.toFixed(2)], ['Minimum premium', IC.money(min)]]
      return IC.lobQuote(sub, lines, { basis: basis })
    },

    uw: function (sub) {
      var d = sub.data, b = d.risk.business, c = d.risk.controls, out = []
      if (c.mfa === 'None' && c.backups === 'None') out.push({ key: 'U-CY1', sev: 'Block Quote', msg: 'The business has no multi-factor authentication and no backups. The minimum security controls are not met.' })
      if (num(b.records) > 1000000) out.push({ key: 'U-CY2', sev: 'Block Bind', msg: 'The business holds ' + commas(num(b.records)) + ' personal records (more than 1,000,000). Underwriter approval is required.' })
      if (num(b.revenue) > 50000000) out.push({ key: 'U-CY3', sev: 'Block Bind', msg: 'Annual revenue of ' + IC.money(num(b.revenue)) + ' is above $50,000,000.00. Underwriter approval is required.' })
      if ((b.industry === 'Healthcare' || b.industry === 'Financial services') && c.edr === 'No') out.push({ key: 'U-CY4', sev: 'Block Bind', msg: 'A ' + b.industry + ' business without endpoint detection and response (EDR). Underwriter approval is required.' })
      return out
    },

    summary: function (data) {
      var b = data.risk.business, c = data.risk.controls, k = data.cov
      return [['Insured business', b.legalName + ' (' + b.industry + ')'], ['Revenue and records', IC.money(b.revenue) + ', ' + commas(num(b.records)) + ' records'],
        ['Security score', score(c) + ' of 10 (MFA ' + c.mfa + ', backups ' + c.backups + ', EDR ' + c.edr + ')'], ['Cyber limit', IC.money(k.limit)], ['Deductible per event', IC.money(k.ded)]]
    },

    cancelReasons: ['Insured request', 'Business closed', 'Non-payment', 'Underwriting reason', 'Fraud'],

    claim: {
      lossTypes: LOSSES,
      fields: [
        { path: 'recordsAffected', label: 'Records Affected', type: 'text', req: true, api: 'recordsAffected', when: function (f) { return f.lossType === 'Data Breach' } },
        { path: 'incLiab', label: 'Third-party liability claim also made', type: 'check', api: 'includeThirdPartyLiability', when: function (f) { return f.lossType === 'Data Breach' } },
        { path: 'incBi', label: 'Business income also lost', type: 'check', api: 'includeBusinessIncome', when: function (f) { return f.lossType === 'Ransomware' } },
        { path: 'days', label: 'Days of Downtime', type: 'text', req: true, api: 'daysDown', when: function (f) { return f.lossType === 'Business Interruption' } },
      ],
      location: function (data) { return data.risk.business.legalName },
      coverageFor: function (data, type) {
        var ded = num(data.cov.ded)
        if (type === 'Data Breach') return { ok: true, cov: 'Breach Response', ded: ded }
        if (type === 'Ransomware') return { ok: true, cov: 'Cyber Extortion', ded: ded }
        if (type === 'Business Interruption') return { ok: true, cov: 'Business Income', ded: ded }
        if (type === 'Funds Transfer Fraud') return data.cov.social ? { ok: true, cov: 'Social Engineering Fraud', ded: ded } : { ok: false, msg: 'The policy has no Social Engineering Fraud coverage.' }
        return { ok: false, msg: 'The policy has no coverage for the loss type ' + type + '.' }
      },
      // The deductible per event is taken once, on the first exposure. Extra exposures of the same event have none.
      exposures: function (f, data, ctx) {
        var ded = num(data.cov.ded), out = []
        if (f.lossType === 'Data Breach') {
          out.push({ type: 'Breach Response Costs', claimant: ctx.insured, cov: 'Breach Response', ded: ded })
          if (f.incLiab) out.push({ type: 'Third-Party Liability', claimant: ctx.insured, cov: 'Cyber Liability', ded: 0 })
        } else if (f.lossType === 'Ransomware') {
          out.push({ type: 'Cyber Extortion', claimant: ctx.insured, cov: 'Cyber Extortion', ded: ded })
          if (f.incBi) out.push({ type: 'Business Income Loss', claimant: ctx.insured, cov: 'Business Income', ded: 0 })
        } else if (f.lossType === 'Business Interruption') {
          out.push({ type: 'Business Income Loss', claimant: ctx.insured, cov: 'Business Income', ded: ded })
        } else if (f.lossType === 'Funds Transfer Fraud') {
          out.push({ type: 'Funds Transfer Loss', claimant: ctx.insured, cov: 'Social Engineering Fraud', ded: ded })
        }
        return out
      },
      summary: function (f) {
        if (f.lossType === 'Data Breach') return [['Records affected', f.recordsAffected || ''], ['Third-party liability claimed', f.incLiab ? 'Yes' : 'No']]
        if (f.lossType === 'Ransomware') return [['Business income claimed', f.incBi ? 'Yes' : 'No']]
        if (f.lossType === 'Business Interruption') return [['Days of downtime', f.days || '']]
        return [['Event', f.lossType || '']]
      },
      escalate: function (f) { return f.lossType === 'Ransomware' || (f.lossType === 'Data Breach' && num(f.recordsAffected) > 10000) },
      validate: function (f) {
        var e = []
        if (f.lossType === 'Data Breach' && f.recordsAffected && !whole(f.recordsAffected, 1, 100000000)) e.push({ path: 'recordsAffected', msg: 'Records Affected must be a whole number from 1 to 100,000,000.' })
        if (f.lossType === 'Business Interruption' && f.days && !whole(f.days, 1, 365)) e.push({ path: 'days', msg: 'Days of Downtime must be a whole number from 1 to 365.' })
        return e
      },
      // every first and third party coverage shares the aggregate limit: a reserve cannot exceed it
      reserveLimit: function (e, data) { return num(data.cov.limit) },
    },
  })
})()
