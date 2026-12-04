// InsureCore PolicyHub: Personal Umbrella (UMB) line of business: extra liability above the underlying auto, homeowners and watercraft policies.
// Plugs into the line of business engine (contract in the header comment of ic-core.js). Every number below is documented in
// requirements.html, section 20 (UMB-VAL, UMB-RAT, UMB-UWR, UMB-CLM).
//
// CLAIM MODEL (simple, on purpose): the umbrella pays only ABOVE the liability limit of the underlying policy that responds. The claim
// form asks which underlying policy type is involved (Auto, Homeowners or Watercraft). The exposure gets a "deductible" equal to
// the highest underlying liability limit of that type, so the underlying limit is the part of the loss that the underlying policy pays
// and that is taken off the first payment(s) exactly like a deductible. Example: underlying auto liability 250,000, a gross payment
// of 400,000 is paid 150,000 net by the umbrella (the first 250,000 is the underlying part). Nothing is paid by the umbrella
// for a loss that stays at or under the underlying limit.
;(function () {
  var FIRST_MILLION = 180, EXTRA_MILLION = 120 // base premium per million of limit for 12 months
  var MIN_AUTO = 250000, MIN_HO = 300000
  var TYPES = ['Auto', 'Homeowners', 'Watercraft']

  function whole(v, lo, hi) { return /^\d{1,12}$/.test(v) && +v >= lo && +v <= hi }
  function num(v) { return Number(v) || 0 }
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function f2(n) { return (Math.round(n * 100) / 100).toFixed(2) }
  function exposureFactor(x) { return 1 + 0.05 * num(x.drivers) + 0.10 * num(x.homes) + 0.04 * num(x.vehicles) + 0.08 * num(x.watercraft) + 0.25 * num(x.youthful) }
  function retention(data, type) {
    return data.risk.underlying.reduce(function (m, u) { return u.policyType === type ? Math.max(m, num(u.liabilityLimit)) : m }, 0)
  }
  function countField(path, label, lo, hi) {
    return { path: path, label: label, type: 'text', req: true, def: '0', validate: function (v) { return whole(v, lo, hi) ? '' : label + ' must be a whole number from ' + lo + ' to ' + hi + '.' } }
  }

  IC.registerLob({
    name: 'Personal Umbrella',
    code: 'UMB',
    blurb: 'Extra personal liability of 1, 2 or 5 million above the underlying auto, homeowners and watercraft policies (1 to 5 underlying policies)',

    qual: [
      { key: 'cancelled', label: 'Has any underlying or umbrella policy been cancelled or non-renewed in the last 3 years?', block: 'Block Bind', when: 'Yes', msg: 'A policy was cancelled or non-renewed in the last 3 years. Underwriter approval is required.' },
      { key: 'business', label: 'Is any vehicle or property used for business purposes?', block: 'Block Quote', when: 'Yes', msg: 'Business use is not eligible for a Personal Umbrella.' },
    ],

    stepNames: ['Underlying Policies', 'Exposure', 'Coverages'],

    sections: [
      { key: 'underlying', title: 'Underlying Policies', item: 'Underlying Policy', step: 3, repeating: { min: 1, max: 5 }, columns: ['policyType', 'carrier', 'policyNumber', 'liabilityLimit'], fields: [
        { path: 'policyType', label: 'Policy Type', type: 'select', req: true, options: TYPES },
        { path: 'carrier', label: 'Carrier', type: 'text', req: true },
        { path: 'policyNumber', label: 'Policy Number', type: 'text', req: true, validate: function (v) { return /^[A-Za-z0-9-]{4,20}$/.test(v) ? '' : 'Policy Number must be 4 to 20 letters, digits or dashes.' } },
        { path: 'liabilityLimit', label: 'Liability Limit ($)', type: 'text', req: true, validate: function (v) { return whole(v, 1, 100000000) ? '' : 'Liability Limit must be a whole dollar amount greater than 0.' } },
      ] },
      { key: 'exposure', title: 'Exposure', step: 4, fields: [
        { path: 'drivers', label: 'Number of Drivers', type: 'text', req: true, def: '1', validate: function (v) { return whole(v, 1, 20) ? '' : 'Number of Drivers must be a whole number from 1 to 20.' } },
        countField('homes', 'Number of Homes', 0, 10),
        countField('vehicles', 'Number of Vehicles', 0, 20),
        countField('watercraft', 'Number of Watercraft', 0, 10),
        { path: 'youthful', label: 'Youthful Drivers (under 25)', type: 'text', req: true, def: '0',
          validate: function (v, data, it) {
            if (!whole(v, 0, 20)) return 'Youthful Drivers must be a whole number from 0 to 20.'
            return +v > num(it.drivers) ? 'Youthful Drivers cannot be more than the Number of Drivers.' : ''
          } },
      ] },
    ],

    coverages: [
      { key: 'limit', label: 'Umbrella Liability Limit', type: 'select', money: true, group: 'Limit', options: ['1000000', '2000000', '5000000'], def: '1000000' },
    ],

    blank: function () { return {} },

    rate: function (sub) {
      var d = sub.data, x = d.risk.exposure, cov = d.cov, termF = d.info.term === '6 Months' ? 0.5 : 1
      var millions = num(cov.limit) / 1000000, base = FIRST_MILLION + EXTRA_MILLION * (millions - 1), ef = exposureFactor(x)
      var prem = base * ef * termF
      var lines = [{ vehicle: 'Umbrella liability $' + commas(num(cov.limit)), parts: [['Umbrella liability (' + millions + ' million, base ' + IC.money(base) + ' x exposure factor ' + f2(ef) + ')', prem]] }]
      var basis = [['Base premium (first million ' + IC.money(FIRST_MILLION) + ', each extra million ' + IC.money(EXTRA_MILLION) + ')', IC.money(base)], ['Drivers', x.drivers], ['Homes', x.homes], ['Vehicles', x.vehicles], ['Watercraft', x.watercraft], ['Youthful drivers', x.youthful],
        ['Exposure factor', f2(ef)], ['Term factor', termF.toFixed(2)]]
      return IC.lobQuote(sub, lines, { basis: basis })
    },

    uw: function (sub) {
      var d = sub.data, out = []
      d.risk.underlying.forEach(function (u, i) {
        var n = 'Underlying Policy ' + (i + 1) + ' (' + u.policyType + ')'
        if (u.policyType === 'Auto' && u.liabilityLimit !== '' && num(u.liabilityLimit) < MIN_AUTO) out.push({ key: 'U-UMB1-u' + i, sev: 'Block Quote', msg: n + ': underlying auto liability of ' + IC.money(num(u.liabilityLimit)) + ' is below the required minimum of $250,000.00.' })
        if (u.policyType === 'Homeowners' && u.liabilityLimit !== '' && num(u.liabilityLimit) < MIN_HO) out.push({ key: 'U-UMB2-u' + i, sev: 'Block Quote', msg: n + ': underlying homeowners liability of ' + IC.money(num(u.liabilityLimit)) + ' is below the required minimum of $300,000.00.' })
      })
      if (num(d.risk.exposure.youthful) > 2) out.push({ key: 'U-UMB3', sev: 'Block Bind', msg: 'More than 2 youthful drivers (' + d.risk.exposure.youthful + '). Underwriter approval is required.' })
      return out
    },

    summary: function (data) {
      var u = data.risk.underlying, x = data.risk.exposure
      return [['Umbrella limit', IC.money(data.cov.limit)], ['Underlying policies', u.map(function (p) { return p.policyType + ' ' + IC.money(p.liabilityLimit) }).join(', ')],
        ['Exposure', x.drivers + ' drivers (' + x.youthful + ' youthful), ' + x.homes + ' homes, ' + x.vehicles + ' vehicles, ' + x.watercraft + ' watercraft']]
    },

    cancelReasons: ['Insured request', 'Underlying policy lapsed', 'Non-payment', 'Underwriting reason', 'Fraud'],

    claim: {
      lossTypes: ['Liability'],
      fields: [
        { path: 'underlyingType', label: 'Underlying Policy Involved', type: 'select', options: TYPES, req: true, api: 'underlyingPolicyType' },
        { path: 'injuries', label: 'Injuries', type: 'radio', options: ['Yes', 'No'], req: true },
        { path: 'thirdParty', label: 'Third Party Name', type: 'text', req: true, api: 'thirdPartyName' },
      ],
      location: function () { return '' },
      coverageFor: function (data, type) {
        return type === 'Liability' ? { ok: true, cov: 'Umbrella Liability', ded: 0 } : { ok: false, msg: 'The policy has no coverage for the loss type ' + type + '.' }
      },
      // one exposure; its deductible is the liability limit of the underlying policy (the umbrella pays above it)
      exposures: function (f, data) {
        return [{ type: f.injuries === 'Yes' ? 'Third-Party Bodily Injury' : 'Third-Party Property Damage', claimant: (f.thirdParty || '').trim(), cov: 'Umbrella Liability', ded: retention(data, f.underlyingType) }]
      },
      summary: function (f) { return [['Underlying policy involved', f.underlyingType || ''], ['Injuries', f.injuries || 'No'], ['Third party', (f.thirdParty || '').trim()]] },
      escalate: function () { return true },
      validate: function (f, pol) {
        var e = []
        if (f.underlyingType && retention(pol.data, f.underlyingType) === 0) e.push({ path: 'underlyingType', msg: 'The policy has no underlying ' + f.underlyingType + ' policy.' })
        return e
      },
      reserveLimit: function (e, data) { return num(data.cov.limit) },
    },
  })
})()
