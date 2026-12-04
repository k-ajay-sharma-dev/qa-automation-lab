// InsureCore PolicyHub: Commercial Property (CP) line of business: the buildings and contents of a business, with business income.
// Plugs into the line of business engine (contract in the header comment of ic-core.js). Every number below is documented in
// requirements.html, section 15 (CP-VAL, CP-RAT, CP-UWR, CP-CLM).
;(function () {
  var OCC_RATE = { Office: 0.12, Retail: 0.15, Restaurant: 0.30, Warehouse: 0.18, Manufacturing: 0.25 } // rate per $100 of limit for 12 months
  var CONSTRUCTION = { Frame: 1.30, Masonry: 1.00, 'Fire Resistive': 0.80 }
  var SPRINKLER = 0.85
  var DEDUCTIBLE = { '1000': 1.10, '2500': 1.00, '5000': 0.92 }
  var EQUIPMENT = 150
  var PROPERTY = ['Fire', 'Water', 'Wind/Hail']
  var NEXT_YEAR = new Date().getFullYear() + 1

  function classFactor(pc) { return pc <= 3 ? 0.90 : pc <= 6 ? 1.00 : pc <= 9 ? 1.15 : 1.30 }
  function whole(v, lo, hi) { return /^\d{1,9}$/.test(v) && +v >= lo && +v <= hi }
  function num(v) { return Number(v) || 0 }
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function sum(data, k) { return (data.risk.buildings || []).reduce(function (t, b) { return t + num(b[k]) }, 0) }
  function tiv(data) { return sum(data, 'buildingLimit') + sum(data, 'bppLimit') + sum(data, 'biLimit') }
  function limitField(path, label, lo) {
    return { path: path, label: label, type: 'text', req: true, validate: function (v) { return whole(v, lo, 10000000) ? '' : label + ' must be a whole dollar amount from ' + commas(lo) + ' to 10,000,000.' } }
  }

  IC.registerLob({
    name: 'Commercial Property',
    code: 'CP',
    blurb: 'Buildings, business personal property and business income of a business location (1 to 5 buildings)',

    qual: [
      { key: 'loss3', label: 'Has the business had a property loss of more than $25,000 in the last 3 years?', block: 'Block Bind', when: 'Yes', msg: 'A property loss of more than $25,000 in the last 3 years was disclosed. Underwriter approval is required.' },
      { key: 'owner', label: 'Does the applicant own or lease the building(s)?', block: null, when: 'Yes' },
    ],

    stepNames: ['Location', 'Buildings', 'Coverages'],

    sections: [
      { key: 'location', title: 'Location', step: 3, fields: [
        { path: 'address', label: 'Street Address', type: 'text', req: true },
        { path: 'city', label: 'City', type: 'text', req: true },
        { path: 'zip', label: 'ZIP Code', type: 'text', req: true, max: 5, validate: function (v) { return /^\d{5}$/.test(v) ? '' : 'ZIP Code must be 5 digits.' } },
        { path: 'occupancy', label: 'Occupancy', type: 'select', req: true, options: ['Office', 'Retail', 'Restaurant', 'Warehouse', 'Manufacturing'] },
        { path: 'hood', label: 'Cooking Hood System (Restaurant)', type: 'select', req: true, options: ['Yes', 'No', 'Not applicable'], def: 'Not applicable',
          validate: function (v, data, it) { return it.occupancy === 'Restaurant' && v === 'Not applicable' ? 'Cooking Hood System must be answered Yes or No for a Restaurant.' : '' } },
        { path: 'yearBuilt', label: 'Year Built', type: 'text', req: true, ph: 'YYYY', validate: function (v) { return /^\d{4}$/.test(v) && +v >= 1850 && +v <= NEXT_YEAR ? '' : 'Year Built must be between 1850 and ' + NEXT_YEAR + '.' } },
        { path: 'construction', label: 'Construction', type: 'select', req: true, options: ['Frame', 'Masonry', 'Fire Resistive'] },
        { path: 'stories', label: 'Stories', type: 'text', req: true, validate: function (v) { return whole(v, 1, 50) ? '' : 'Stories must be a whole number from 1 to 50.' } },
        { path: 'sprinklered', label: 'Sprinklered', type: 'select', req: true, options: ['Yes', 'No'] },
        { path: 'protectionClass', label: 'Fire Protection Class (1 best, 10 worst)', type: 'select', req: true, options: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] },
        { path: 'vacancy', label: 'Vacancy (% of floor area)', type: 'text', req: true, def: '0', validate: function (v) { return whole(v, 0, 100) ? '' : 'Vacancy must be a whole number from 0 to 100.' } },
      ] },
      { key: 'buildings', title: 'Buildings', item: 'Building', step: 4, repeating: { min: 1, max: 5 }, columns: ['description', 'buildingLimit', 'bppLimit', 'biLimit'], fields: [
        { path: 'description', label: 'Description', type: 'text', req: true },
        limitField('buildingLimit', 'Building Limit ($)', 10000),
        limitField('bppLimit', 'Business Personal Property Limit ($)', 0),
        limitField('biLimit', 'Business Income Limit ($)', 0),
      ] },
    ],

    coverages: [
      { key: 'ded', label: 'All-Peril Deductible', type: 'select', money: true, group: 'Deductible', options: ['1000', '2500', '5000'], def: '2500' },
      { key: 'equipment', label: 'Equipment Breakdown', type: 'check', flat: EQUIPMENT, group: 'Optional Coverages' },
    ],

    blank: function (acct) {
      return { risk: { location: { address: acct ? acct.addr : '', city: acct ? acct.city : '', zip: acct ? acct.zip : '' } } }
    },

    rate: function (sub) {
      var d = sub.data, loc = d.risk.location, cov = d.cov, info = d.info
      var termF = info.term === '6 Months' ? 0.5 : 1
      var oR = OCC_RATE[loc.occupancy] || 0.15, cF = CONSTRUCTION[loc.construction] || 1, pF = classFactor(num(loc.protectionClass))
      var sF = loc.sprinklered === 'Yes' ? SPRINKLER : 1, dF = DEDUCTIBLE[cov.ded] || 1
      var f = oR * cF * pF * sF * dF * termF // multiplied by (limit / 100)
      var lines = []
      d.risk.buildings.forEach(function (b, i) {
        var parts = [['Building (limit $' + commas(num(b.buildingLimit)) + ')', num(b.buildingLimit) / 100 * f]]
        if (num(b.bppLimit) > 0) parts.push(['Business personal property (limit $' + commas(num(b.bppLimit)) + ')', num(b.bppLimit) / 100 * f])
        if (num(b.biLimit) > 0) parts.push(['Business income (limit $' + commas(num(b.biLimit)) + ')', num(b.biLimit) / 100 * f])
        lines.push({ vehicle: 'Building ' + (i + 1) + ' - ' + b.description, parts: parts })
      })
      if (cov.equipment) lines.push({ vehicle: 'Policy options', parts: [['Equipment Breakdown', EQUIPMENT * termF]] })
      var basis = [['Occupancy', loc.occupancy], ['Rate per $100 (' + loc.occupancy + ')', oR.toFixed(2)], ['Construction factor (' + loc.construction + ')', cF.toFixed(2)], ['Protection class factor (class ' + loc.protectionClass + ')', pF.toFixed(2)],
        ['Sprinkler credit', sF.toFixed(2)], ['Deductible factor ($' + cov.ded + ')', dF.toFixed(2)], ['Term factor', termF.toFixed(2)], ['Total insured value', IC.money(tiv(d))]]
      return IC.lobQuote(sub, lines, { basis: basis })
    },

    uw: function (sub) {
      var d = sub.data, loc = d.risk.location, out = [], t = tiv(d)
      if (num(loc.vacancy) > 40) out.push({ key: 'U-CP1', sev: 'Block Quote', msg: 'Vacancy of ' + loc.vacancy + '% is above 40%. The risk is not eligible.' })
      if (loc.protectionClass === '10') out.push({ key: 'U-CP2', sev: 'Block Quote', msg: 'Fire protection class 10 is not eligible for Commercial Property.' })
      if (loc.occupancy === 'Restaurant' && loc.hood === 'No') out.push({ key: 'U-CP3', sev: 'Block Quote', msg: 'A Restaurant without a cooking hood system is not eligible.' })
      if (t > 5000000) out.push({ key: 'U-CP4', sev: 'Block Bind', msg: 'Total insured value of ' + IC.money(t) + ' is above $5,000,000.00. Underwriter approval is required.' })
      return out
    },

    summary: function (data) {
      var l = data.risk.location, b = data.risk.buildings
      return [['Location', l.address + ', ' + l.city + ', ' + data.info.state + ' ' + l.zip], ['Occupancy', l.occupancy + ', ' + l.construction + ', built ' + l.yearBuilt + ', protection class ' + l.protectionClass],
        ['Buildings', b.length + ' building' + (b.length === 1 ? '' : 's') + ', total insured value ' + IC.money(tiv(data))], ['All-peril deductible', IC.money(data.cov.ded)]]
    },

    cancelReasons: ['Insured request', 'Sold or closed the business', 'Non-payment', 'Underwriting reason', 'Fraud'],

    claim: {
      lossTypes: ['Fire', 'Water', 'Theft', 'Wind/Hail', 'Business Interruption'],
      fields: [
        { path: 'buildingNo', label: 'Building Affected (number)', type: 'select', options: ['1', '2', '3', '4', '5'], req: true, api: 'buildingNumber' },
        { path: 'incBpp', label: 'Business personal property also damaged', type: 'check', api: 'includeBusinessPersonalProperty', when: function (f) { return PROPERTY.indexOf(f.lossType) !== -1 } },
        { path: 'incBi', label: 'Business income also lost', type: 'check', api: 'includeBusinessIncome', when: function (f) { return PROPERTY.indexOf(f.lossType) !== -1 || f.lossType === 'Theft' } },
        { path: 'days', label: 'Days the Business Is Suspended', type: 'text', req: true, api: 'daysSuspended', when: function (f) { return f.lossType === 'Business Interruption' } },
      ],
      location: function (data) { var l = data.risk.location; return l.address + ', ' + l.city + ' ' + data.info.state },
      coverageFor: function (data, type) {
        var ded = num(data.cov.ded)
        if (PROPERTY.indexOf(type) !== -1) return { ok: true, cov: 'Building Coverage', ded: ded }
        if (type === 'Theft') return { ok: true, cov: 'Business Personal Property', ded: ded }
        if (type === 'Business Interruption') return { ok: true, cov: 'Business Income', ded: ded }
        return { ok: false, msg: 'The policy has no coverage for the loss type ' + type + '.' }
      },
      // The deductible applies once per loss, on the first exposure. Business Income and extra exposures have no deductible.
      exposures: function (f, data, ctx) {
        var ded = num(data.cov.ded), out = []
        if (PROPERTY.indexOf(f.lossType) !== -1) {
          out.push({ type: 'Building Damage', claimant: ctx.insured, cov: 'Building Coverage', ded: ded })
          if (f.incBpp) out.push({ type: 'Business Personal Property Damage', claimant: ctx.insured, cov: 'Business Personal Property', ded: 0 })
          if (f.incBi) out.push({ type: 'Business Income Loss', claimant: ctx.insured, cov: 'Business Income', ded: 0 })
        } else if (f.lossType === 'Theft') {
          out.push({ type: 'Business Personal Property Damage', claimant: ctx.insured, cov: 'Business Personal Property', ded: ded })
          if (f.incBi) out.push({ type: 'Business Income Loss', claimant: ctx.insured, cov: 'Business Income', ded: 0 })
        } else if (f.lossType === 'Business Interruption') {
          out.push({ type: 'Business Income Loss', claimant: ctx.insured, cov: 'Business Income', ded: ded })
        }
        return out
      },
      summary: function (f) {
        var s = [['Building affected', f.buildingNo || '']]
        if (f.lossType === 'Business Interruption') s.push(['Days suspended', f.days || ''])
        else { s.push(['Business personal property claimed', f.incBpp ? 'Yes' : 'No']); s.push(['Business income claimed', f.incBi ? 'Yes' : 'No']) }
        return s
      },
      escalate: function (f) { return f.lossType === 'Fire' && !!f.incBi },
      validate: function (f, pol) {
        var e = [], n = pol.data.risk.buildings.length
        if (f.buildingNo && +f.buildingNo > n) e.push({ path: 'buildingNo', msg: 'Building Affected must be between 1 and ' + n + ' (the policy has ' + n + ' building' + (n === 1 ? '' : 's') + ').' })
        if (f.lossType === 'Business Interruption' && f.days && !whole(f.days, 1, 365)) e.push({ path: 'days', msg: 'Days the Business Is Suspended must be a whole number from 1 to 365.' })
        return e
      },
      // a reserve cannot exceed the sum of the limits of the coverage of the exposure
      reserveLimit: function (e, data) {
        var k = e.cov === 'Building Coverage' ? 'buildingLimit' : e.cov === 'Business Personal Property' ? 'bppLimit' : e.cov === 'Business Income' ? 'biLimit' : null
        return k ? sum(data, k) : null
      },
    },
  })
})()
