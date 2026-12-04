// InsureCore PolicyHub: Businessowners (BOP) line of business: a small business package, property plus liability in one quote.
// Plugs into the line of business engine (contract in the header comment of ic-core.js). Every number below is documented in
// requirements.html, section 19 (BOP-VAL, BOP-RAT, BOP-UWR, BOP-CLM).
// The quote shows the property part (one line per building) and the liability part (its own line) separately, and the Rating Basis
// lists both subtotals so that a tester can check that they add up to the premium.
;(function () {
  var PROP_RATE = { Office: 0.10, Retail: 0.13, Restaurant: 0.26, Service: 0.12 } // property rate per $100 of limit for 12 months
  var LIAB_RATE = { Office: 0.35, Retail: 0.80, Restaurant: 1.40, Service: 0.65 } // liability rate per $1,000 of annual sales for 12 months
  var CONSTRUCTION = { Frame: 1.25, Masonry: 1.00, 'Fire Resistive': 0.85 }
  var SPRINKLER = 0.90
  var DEDUCTIBLE = { '500': 1.10, '1000': 1.00, '2500': 0.92 }
  var LIMIT = { '1000000': 1.00, '2000000': 1.30 }
  var PROPERTY = ['Fire', 'Water']
  var NEXT_YEAR = new Date().getFullYear() + 1

  function r2(n) { return Math.round(n * 100) / 100 }
  function classFactor(pc) { return pc <= 3 ? 0.90 : pc <= 6 ? 1.00 : 1.15 }
  function whole(v, lo, hi) { return /^\d{1,12}$/.test(v) && +v >= lo && +v <= hi }
  function num(v) { return Number(v) || 0 }
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function sum(data, k) { return (data.risk.buildings || []).reduce(function (t, b) { return t + num(b[k]) }, 0) }
  function limitField(path, label, lo) {
    return { path: path, label: label, type: 'text', req: true, validate: function (v) { return whole(v, lo, 10000000) ? '' : label + ' must be a whole dollar amount from ' + commas(lo) + ' to 10,000,000.' } }
  }

  IC.registerLob({
    name: 'Businessowners',
    code: 'BOP',
    blurb: 'Small business package: buildings and contents plus business liability in one quote (1 to 3 buildings)',

    qual: [
      { key: 'rented', label: 'Is any part of the premises rented to another business?', block: 'Block Bind', when: 'Yes', msg: 'Part of the premises is rented to another business. Underwriter approval is required.' },
      { key: 'alcohol', label: 'Does the business sell or serve alcohol?', block: 'Block Bind', when: 'Yes', msg: 'The business sells or serves alcohol. Underwriter approval is required.' },
    ],

    stepNames: ['Business and Location', 'Buildings', 'Coverages'],

    sections: [
      { key: 'business', title: 'Business', step: 3, fields: [
        { path: 'name', label: 'Business Name', type: 'text', req: true },
        { path: 'sales', label: 'Annual Sales ($)', type: 'text', req: true, validate: function (v) { return whole(v, 1, 1000000000) ? '' : 'Annual Sales must be a whole dollar amount greater than 0 (up to 1,000,000,000).' } },
        { path: 'years', label: 'Years in Business', type: 'text', req: true, validate: function (v) { return whole(v, 0, 200) ? '' : 'Years in Business must be a whole number from 0 to 200.' } },
      ] },
      { key: 'location', title: 'Location', step: 3, fields: [
        { path: 'address', label: 'Street Address', type: 'text', req: true },
        { path: 'city', label: 'City', type: 'text', req: true },
        { path: 'zip', label: 'ZIP Code', type: 'text', req: true, max: 5, validate: function (v) { return /^\d{5}$/.test(v) ? '' : 'ZIP Code must be 5 digits.' } },
        { path: 'occupancy', label: 'Occupancy', type: 'select', req: true, options: ['Office', 'Retail', 'Restaurant', 'Service'] },
        { path: 'cooking', label: 'Cooking on the Premises', type: 'select', req: true, options: ['Yes', 'No'], def: 'No' },
        { path: 'yearBuilt', label: 'Year Built', type: 'text', req: true, ph: 'YYYY', validate: function (v) { return /^\d{4}$/.test(v) && +v >= 1850 && +v <= NEXT_YEAR ? '' : 'Year Built must be between 1850 and ' + NEXT_YEAR + '.' } },
        { path: 'construction', label: 'Construction', type: 'select', req: true, options: ['Frame', 'Masonry', 'Fire Resistive'] },
        { path: 'sprinklered', label: 'Sprinklered', type: 'select', req: true, options: ['Yes', 'No'] },
        { path: 'protectionClass', label: 'Fire Protection Class (1 best, 10 worst)', type: 'select', req: true, options: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] },
      ] },
      { key: 'buildings', title: 'Buildings', item: 'Building', step: 4, repeating: { min: 1, max: 3 }, columns: ['description', 'buildingLimit', 'bppLimit'], fields: [
        { path: 'description', label: 'Description', type: 'text', req: true },
        limitField('buildingLimit', 'Building Limit ($)', 10000),
        limitField('bppLimit', 'Business Personal Property Limit ($)', 0),
      ] },
    ],

    coverages: [
      { key: 'liab', label: 'Business Liability Limit (each occurrence)', type: 'select', money: true, group: 'Liability', options: ['1000000', '2000000'], def: '1000000' },
      { key: 'ded', label: 'Property Deductible', type: 'select', money: true, group: 'Property', options: ['500', '1000', '2500'], def: '1000' },
    ],

    blank: function (acct) {
      return { risk: { business: { name: acct ? IC.acctName(acct) : '' }, location: { address: acct ? acct.addr : '', city: acct ? acct.city : '', zip: acct ? acct.zip : '' } } }
    },

    rate: function (sub) {
      var d = sub.data, loc = d.risk.location, biz = d.risk.business, cov = d.cov, info = d.info
      var termF = info.term === '6 Months' ? 0.5 : 1
      var pR = PROP_RATE[loc.occupancy] || 0.13, cF = CONSTRUCTION[loc.construction] || 1, pcF = classFactor(num(loc.protectionClass))
      var sF = loc.sprinklered === 'Yes' ? SPRINKLER : 1, dF = DEDUCTIBLE[cov.ded] || 1
      var f = pR * cF * pcF * sF * dF * termF
      var lR = LIAB_RATE[loc.occupancy] || 0.8, lF = LIMIT[cov.liab] || 1
      var lines = [], propTotal = 0
      d.risk.buildings.forEach(function (b, i) {
        var parts = [['Property: building (limit $' + commas(num(b.buildingLimit)) + ')', r2(num(b.buildingLimit) / 100 * f)]]
        if (num(b.bppLimit) > 0) parts.push(['Property: business personal property (limit $' + commas(num(b.bppLimit)) + ')', r2(num(b.bppLimit) / 100 * f)])
        parts.forEach(function (p) { propTotal += p[1] })
        lines.push({ vehicle: 'Property - Building ' + (i + 1) + ' - ' + b.description, parts: parts })
      })
      var liab = r2(num(biz.sales) / 1000 * lR * lF * termF)
      lines.push({ vehicle: 'Liability - ' + biz.name + ' (sales $' + commas(num(biz.sales)) + ')', parts: [['Liability $' + commas(cov.liab) + ' each occurrence (rate ' + lR.toFixed(2) + ' per $1,000 of sales)', liab]] })
      var basis = [['Occupancy', loc.occupancy], ['Property rate per $100 (' + loc.occupancy + ')', pR.toFixed(2)], ['Construction factor (' + loc.construction + ')', cF.toFixed(2)], ['Protection class factor (class ' + loc.protectionClass + ')', pcF.toFixed(2)],
        ['Sprinkler credit', sF.toFixed(2)], ['Property deductible factor ($' + cov.ded + ')', dF.toFixed(2)], ['Liability rate per $1,000 of sales (' + loc.occupancy + ')', lR.toFixed(2)], ['Liability limit factor ($' + commas(cov.liab) + ')', lF.toFixed(2)],
        ['Term factor', termF.toFixed(2)], ['Property part total', IC.money(r2(propTotal))], ['Liability part total', IC.money(liab)]]
      return IC.lobQuote(sub, lines, { basis: basis })
    },

    uw: function (sub) {
      var d = sub.data, loc = d.risk.location, biz = d.risk.business, out = [], ins = sum(d, 'buildingLimit') + sum(d, 'bppLimit')
      if (loc.occupancy === 'Restaurant' && loc.cooking === 'Yes') out.push({ key: 'U-BOP1', sev: 'Block Bind', msg: 'A Restaurant with cooking on the premises. Underwriter approval is required.' })
      if (num(biz.sales) > 3000000) out.push({ key: 'U-BOP2', sev: 'Block Bind', msg: 'Annual sales of ' + IC.money(num(biz.sales)) + ' are above $3,000,000.00. Underwriter approval is required.' })
      if (loc.protectionClass === '10') out.push({ key: 'U-BOP3', sev: 'Block Quote', msg: 'Fire protection class 10 is not eligible for Businessowners.' })
      if (ins > 2500000) out.push({ key: 'U-BOP4', sev: 'Block Quote', msg: 'Buildings and contents of ' + IC.money(ins) + ' are above $2,500,000.00. The risk is too large for Businessowners.' })
      if (biz.years !== '' && +biz.years < 1) out.push({ key: 'U-BOP5', sev: 'Block Bind', msg: 'The business has been operating for less than 1 year. Underwriter approval is required.' })
      return out
    },

    summary: function (data) {
      var l = data.risk.location, b = data.risk.business, bl = data.risk.buildings
      return [['Business', b.name + ', annual sales ' + IC.money(num(b.sales))], ['Location', l.address + ', ' + l.city + ', ' + data.info.state + ' ' + l.zip + ' (' + l.occupancy + ')'],
        ['Buildings', bl.length + ' building' + (bl.length === 1 ? '' : 's') + ', insured ' + IC.money(sum(data, 'buildingLimit') + sum(data, 'bppLimit'))], ['Liability limit', IC.money(data.cov.liab)], ['Property deductible', IC.money(data.cov.ded)]]
    },

    cancelReasons: ['Insured request', 'Sold or closed the business', 'Non-payment', 'Underwriting reason', 'Fraud'],

    claim: {
      lossTypes: ['Fire', 'Theft', 'Water', 'Liability'],
      fields: [
        { path: 'buildingNo', label: 'Building Affected (number)', type: 'select', options: ['1', '2', '3'], req: true, api: 'buildingNumber', when: function (f) { return f.lossType && f.lossType !== 'Liability' } },
        { path: 'incBpp', label: 'Business personal property also damaged', type: 'check', api: 'includeBusinessPersonalProperty', when: function (f) { return PROPERTY.indexOf(f.lossType) !== -1 } },
        { path: 'injuries', label: 'Injuries', type: 'radio', options: ['Yes', 'No'], req: true, when: function (f) { return f.lossType === 'Liability' } },
        { path: 'thirdParty', label: 'Third Party Name', type: 'text', req: true, api: 'thirdPartyName', when: function (f) { return f.lossType === 'Liability' } },
      ],
      location: function (data) { var l = data.risk.location; return l.address + ', ' + l.city + ' ' + data.info.state },
      coverageFor: function (data, type) {
        var ded = num(data.cov.ded)
        if (PROPERTY.indexOf(type) !== -1) return { ok: true, cov: 'Building', ded: ded }
        if (type === 'Theft') return { ok: true, cov: 'Business Personal Property', ded: ded }
        if (type === 'Liability') return { ok: true, cov: 'Business Liability', ded: 0 }
        return { ok: false, msg: 'The policy has no coverage for the loss type ' + type + '.' }
      },
      // the property deductible applies once per loss, on the first exposure; liability has no deductible
      exposures: function (f, data, ctx) {
        var ded = num(data.cov.ded), out = []
        if (PROPERTY.indexOf(f.lossType) !== -1) {
          out.push({ type: 'Building Damage', claimant: ctx.insured, cov: 'Building', ded: ded })
          if (f.incBpp) out.push({ type: 'Business Personal Property Damage', claimant: ctx.insured, cov: 'Business Personal Property', ded: 0 })
        } else if (f.lossType === 'Theft') {
          out.push({ type: 'Business Personal Property Damage', claimant: ctx.insured, cov: 'Business Personal Property', ded: ded })
        } else if (f.lossType === 'Liability') {
          out.push({ type: f.injuries === 'Yes' ? 'Third-Party Bodily Injury' : 'Third-Party Property Damage', claimant: (f.thirdParty || '').trim(), cov: 'Business Liability', ded: 0 })
        }
        return out
      },
      summary: function (f) {
        if (f.lossType === 'Liability') return [['Injuries', f.injuries || 'No'], ['Third party', (f.thirdParty || '').trim()]]
        var s = [['Building affected', f.buildingNo || '']]
        if (PROPERTY.indexOf(f.lossType) !== -1) s.push(['Business personal property claimed', f.incBpp ? 'Yes' : 'No'])
        return s
      },
      escalate: function (f) { return f.lossType === 'Liability' && f.injuries === 'Yes' },
      validate: function (f, pol) {
        var e = [], n = pol.data.risk.buildings.length
        if (f.lossType !== 'Liability' && f.buildingNo && +f.buildingNo > n) e.push({ path: 'buildingNo', msg: 'Building Affected must be between 1 and ' + n + ' (the policy has ' + n + ' building' + (n === 1 ? '' : 's') + ').' })
        return e
      },
      reserveLimit: function (e, data) {
        if (e.cov === 'Business Liability') return num(data.cov.liab)
        if (e.cov === 'Building') return sum(data, 'buildingLimit')
        if (e.cov === 'Business Personal Property') return sum(data, 'bppLimit')
        return null
      },
    },
  })
})()
