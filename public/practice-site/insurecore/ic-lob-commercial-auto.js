// InsureCore PolicyHub: Commercial Auto (CA) line of business: business vehicles and their drivers, rated by vehicle class and radius.
// Plugs into the line of business engine (contract in the header comment of ic-core.js). Every number below is documented in
// requirements.html, section 18 (CA-VAL, CA-RAT, CA-UWR, CA-CLM).
;(function () {
  var BASE = 1200 // base premium per vehicle for 12 months
  var CLASS = { 'Light truck': 1.00, Van: 1.10, 'Medium truck': 1.35, 'Heavy truck': 1.80 }
  var RADIUS = { Local: 1.00, Intermediate: 1.20, 'Long haul': 1.50 }
  var LIAB = { '300000': 1.00, '500000': 1.15, '1000000': 1.30 }
  var COLL = { '500': 1.00, '1000': 0.85, '2500': 0.70 }
  var COMP = { '250': 1.00, '500': 0.85, '1000': 0.70 }
  var SPLIT = { liab: 0.60, coll: 0.25, comp: 0.15 }
  var NEXT_YEAR = new Date().getFullYear() + 1
  var COUNTS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']

  function whole(v, lo, hi) { return /^\d{1,9}$/.test(v) && +v >= lo && +v <= hi }
  function num(v) { return Number(v) || 0 }
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function costF(c) { return num(c) <= 30000 ? 1.00 : num(c) <= 60000 ? 1.25 : 1.50 }
  function effDate(data) { return IC.parseDate(data.info.eff) || IC.today() }
  function ageOf(dr, data) { var dob = IC.parseDate(dr.dob); return dob ? IC.ageOn(dob, effDate(data)) : null }
  function driverFactor(dr, data) {
    var a = ageOf(dr, data)
    return 1 + 0.15 * num(dr.accidents) + (a !== null && a < 25 ? 0.20 : 0) + (dr.years !== '' && num(dr.years) < 3 ? 0.10 : 0)
  }
  function f2(n) { return (Math.round(n * 100) / 100).toFixed(2) }

  IC.registerLob({
    name: 'Commercial Auto',
    code: 'CA',
    blurb: 'Business vehicles and drivers: light, medium and heavy trucks and vans (up to 10 vehicles and 10 drivers)',

    qual: [
      { key: 'hazmat', label: 'Will any vehicle haul hazardous materials?', block: 'Block Quote', when: 'Yes', msg: 'Hauling hazardous materials is not eligible for Commercial Auto.' },
      { key: 'dui', label: 'Does any driver have a DUI conviction in the last 5 years?', block: 'Block Bind', when: 'Yes', msg: 'A driver has a DUI conviction in the last 5 years. Underwriter approval is required.' },
    ],

    stepNames: ['Business', 'Vehicles and Drivers', 'Coverages'],

    sections: [
      { key: 'business', title: 'Business', step: 3, fields: [
        { path: 'name', label: 'Business Name', type: 'text', req: true },
        { path: 'radius', label: 'Radius of Operation', type: 'select', req: true, options: ['Local', 'Intermediate', 'Long haul'] },
        { path: 'garaging', label: 'Garaging State', type: 'select', req: true, options: Object.keys(IC.STATES) },
      ] },
      { key: 'vehicles', title: 'Vehicles', item: 'Vehicle', step: 4, repeating: { min: 1, max: 10 }, columns: ['year', 'make', 'model', 'vclass'], fields: [
        { path: 'vin', label: 'VIN', type: 'text', req: true, max: 17, ph: '17 characters', validate: function (v) { return /^[A-HJ-NPR-Za-hj-npr-z0-9]{17}$/.test(v) ? '' : 'VIN must be 17 letters and digits (no I, O or Q).' } },
        { path: 'year', label: 'Year', type: 'text', req: true, ph: 'YYYY', validate: function (v) { return /^\d{4}$/.test(v) && +v >= 1981 && +v <= NEXT_YEAR ? '' : 'Year must be between 1981 and ' + NEXT_YEAR + '.' } },
        { path: 'make', label: 'Make', type: 'text', req: true },
        { path: 'model', label: 'Model', type: 'text', req: true },
        { path: 'vclass', label: 'Vehicle Class', type: 'select', req: true, options: ['Light truck', 'Medium truck', 'Heavy truck', 'Van'] },
        { path: 'cost', label: 'Cost New ($)', type: 'text', req: true, validate: function (v) { return whole(v, 1, 1000000) ? '' : 'Cost New must be a whole dollar amount from 1 to 1,000,000.' } },
        { path: 'gvw', label: 'Gross Vehicle Weight (lbs)', type: 'text', req: true, validate: function (v) { return whole(v, 1000, 80000) ? '' : 'Gross Vehicle Weight must be a whole number of pounds from 1,000 to 80,000.' } },
      ] },
      { key: 'drivers', title: 'Drivers', item: 'Driver', step: 4, repeating: { min: 1, max: 10 }, columns: ['name', 'dob', 'license', 'accidents'], fields: [
        { path: 'name', label: 'Driver Name', type: 'text', req: true },
        { path: 'dob', label: 'Date of Birth', type: 'text', req: true, ph: 'MM/DD/YYYY',
          validate: function (v, data) {
            var d = IC.parseDate(v)
            if (!d) return 'Date of Birth must be in the format MM/DD/YYYY.'
            return IC.ageOn(d, effDate(data)) < 16 ? 'The driver must be at least 16 years old.' : ''
          } },
        { path: 'license', label: 'License Number', type: 'text', req: true, ph: 'A1234567', validate: function (v) { return /^[A-Za-z0-9]{5,15}$/.test(v) ? '' : 'License Number must be 5 to 15 letters and digits.' } },
        { path: 'years', label: 'Years Licensed', type: 'text', req: true, validate: function (v) { return whole(v, 0, 70) ? '' : 'Years Licensed must be a whole number from 0 to 70.' } },
        { path: 'accidents', label: 'At-fault Accidents (3 yrs)', type: 'text', req: true, def: '0', validate: function (v) { return whole(v, 0, 9) ? '' : 'At-fault Accidents must be a whole number from 0 to 9.' } },
      ] },
    ],

    coverages: [
      { key: 'liab', label: 'Liability (combined single limit)', type: 'select', money: true, group: 'Liability', options: ['300000', '500000', '1000000'], def: '500000' },
      { key: 'coll', label: 'Collision Deductible', type: 'select', group: 'Physical Damage', options: ['None', '500', '1000', '2500'], def: '1000' },
      { key: 'comp', label: 'Comprehensive Deductible', type: 'select', group: 'Physical Damage', options: ['None', '250', '500', '1000'], def: '500' },
    ],

    blank: function (acct) {
      return { risk: { business: { name: acct ? IC.acctName(acct) : '', garaging: acct && IC.STATES[acct.state] ? acct.state : '' } } }
    },

    validate: function (sub, step) {
      var e = []
      if (step === 4) {
        var vins = {}
        sub.data.risk.vehicles.forEach(function (v, i) {
          var k = String(v.vin || '').toUpperCase()
          if (k && vins[k] !== undefined) e.push({ path: 'risk.vehicles.' + i + '.vin', msg: 'Vehicle ' + (i + 1) + ': VIN is the same as Vehicle ' + (vins[k] + 1) + '.' })
          else if (k) vins[k] = i
        })
      }
      return e
    },

    rate: function (sub) {
      var d = sub.data, cov = d.cov, info = d.info, termF = info.term === '6 Months' ? 0.5 : 1
      var rF = RADIUS[d.risk.business.radius] || 1, worst = 1, who = 'No drivers'
      d.risk.drivers.forEach(function (dr) { var f = driverFactor(dr, d); if (f >= worst) { worst = f; who = dr.name } })
      var lines = []
      d.risk.vehicles.forEach(function (v, i) {
        var vb = BASE * (CLASS[v.vclass] || 1) * rF * worst * termF, cf = costF(v.cost)
        var parts = [['Liability $' + commas(cov.liab) + ' (' + SPLIT.liab * 100 + '%)', vb * SPLIT.liab * (LIAB[cov.liab] || 1)]]
        if (cov.coll !== 'None') parts.push(['Collision (ded. $' + cov.coll + ')', vb * SPLIT.coll * (COLL[cov.coll] || 1) * cf])
        if (cov.comp !== 'None') parts.push(['Comprehensive (ded. $' + cov.comp + ')', vb * SPLIT.comp * (COMP[cov.comp] || 1) * cf])
        lines.push({ vehicle: 'Vehicle ' + (i + 1) + ' - ' + v.year + ' ' + v.make + ' ' + v.model + ' (' + v.vclass + ')', parts: parts })
      })
      var n = d.risk.vehicles.length, discPct = n >= 6 ? 0.10 : n >= 3 ? 0.05 : 0
      var basis = [['Base premium per vehicle', IC.money(BASE)], ['Radius of operation (' + d.risk.business.radius + ')', rF.toFixed(2)], ['Rated driver', who + ' (factor ' + f2(worst) + ')'], ['Liability limit factor ($' + commas(cov.liab) + ')', (LIAB[cov.liab] || 1).toFixed(2)],
        ['Vehicles in fleet', String(n)], ['Fleet discount', (discPct * 100) + '%'], ['Term factor', termF.toFixed(2)]]
      return IC.lobQuote(sub, lines, { basis: basis, discPct: discPct, discLabel: 'Fleet discount' })
    },

    uw: function (sub) {
      var d = sub.data, out = [], heavy = false
      d.risk.drivers.forEach(function (dr, i) {
        var a = ageOf(dr, d), nm = dr.name || 'Driver ' + (i + 1)
        if (a !== null && a < 21) out.push({ key: 'U-CA1-d' + i, sev: 'Block Bind', msg: nm + ' is under 21. Underwriter approval is required.' })
        if (num(dr.accidents) >= 3) out.push({ key: 'U-CA2-d' + i, sev: 'Block Quote', msg: nm + ' has 3 or more at-fault accidents in the last 3 years. The risk is not eligible.' })
      })
      d.risk.vehicles.forEach(function (v) { if (v.vclass === 'Heavy truck') heavy = true })
      if (heavy && d.risk.business.radius === 'Long haul') out.push({ key: 'U-CA3', sev: 'Block Bind', msg: 'A Heavy truck with Long haul radius of operation. Underwriter approval is required.' })
      return out
    },

    summary: function (data) {
      var b = data.risk.business, v = data.risk.vehicles, dr = data.risk.drivers
      return [['Business', b.name + ', ' + b.garaging], ['Radius of operation', b.radius], ['Fleet', v.length + ' vehicle' + (v.length === 1 ? '' : 's') + ', ' + dr.length + ' driver' + (dr.length === 1 ? '' : 's')],
        ['Liability (CSL)', IC.money(data.cov.liab)], ['Collision / Comprehensive deductible', (data.cov.coll === 'None' ? 'None' : IC.money(data.cov.coll)) + ' / ' + (data.cov.comp === 'None' ? 'None' : IC.money(data.cov.comp))]]
    },

    cancelReasons: ['Insured request', 'Sold vehicles', 'Non-payment', 'Underwriting reason', 'Fraud'],

    claim: {
      lossTypes: ['Collision', 'Comprehensive', 'Liability'],
      fields: [
        { path: 'vehicleNo', label: 'Vehicle (number)', type: 'select', options: COUNTS, req: true, api: 'vehicleNumber' },
        { path: 'driverNo', label: 'Driver (number)', type: 'select', options: COUNTS, req: true, api: 'driverNumber' },
        { path: 'atFault', label: 'At fault', type: 'radio', options: ['Yes', 'No'], req: true, when: function (f) { return f.lossType === 'Collision' || f.lossType === 'Liability' } },
        { path: 'injuries', label: 'Injuries', type: 'radio', options: ['Yes', 'No'], req: true, when: function (f) { return f.lossType === 'Liability' } },
        { path: 'thirdParty', label: 'Third Party Name', type: 'text', req: true, api: 'thirdPartyName', when: function (f) { return f.lossType === 'Liability' } },
      ],
      location: function (data) { return data.risk.business.garaging ? data.risk.business.name + ', ' + data.risk.business.garaging : data.risk.business.name },
      coverageFor: function (data, type) {
        var c = data.cov
        if (type === 'Collision') return c.coll !== 'None' ? { ok: true, cov: 'Collision', ded: num(c.coll) } : { ok: false, msg: 'The policy has no Collision coverage.' }
        if (type === 'Comprehensive') return c.comp !== 'None' ? { ok: true, cov: 'Comprehensive', ded: num(c.comp) } : { ok: false, msg: 'The policy has no Comprehensive coverage.' }
        if (type === 'Liability') return { ok: true, cov: 'Liability', ded: 0 }
        return { ok: false, msg: 'The policy has no coverage for the loss type ' + type + '.' }
      },
      exposures: function (f, data, ctx) {
        if (f.lossType === 'Liability') return [{ type: f.injuries === 'Yes' ? 'Third-Party Bodily Injury' : 'Third-Party Property Damage', claimant: (f.thirdParty || '').trim(), cov: 'Liability', ded: 0 }]
        return [{ type: 'Vehicle Damage', claimant: ctx.insured, cov: ctx.cov.cov, ded: ctx.cov.ded }]
      },
      summary: function (f) {
        var s = [['Vehicle', f.vehicleNo || ''], ['Driver', f.driverNo || '']]
        if (f.atFault) s.push(['At fault', f.atFault])
        if (f.lossType === 'Liability') { s.push(['Injuries', f.injuries || 'No']); s.push(['Third party', (f.thirdParty || '').trim()]) }
        return s
      },
      escalate: function (f) { return f.lossType === 'Liability' && f.injuries === 'Yes' },
      validate: function (f, pol) {
        var e = [], nv = pol.data.risk.vehicles.length, nd = pol.data.risk.drivers.length
        if (f.vehicleNo && +f.vehicleNo > nv) e.push({ path: 'vehicleNo', msg: 'Vehicle must be between 1 and ' + nv + ' (the policy has ' + nv + ' vehicle' + (nv === 1 ? '' : 's') + ').' })
        if (f.driverNo && +f.driverNo > nd) e.push({ path: 'driverNo', msg: 'Driver must be between 1 and ' + nd + ' (the policy has ' + nd + ' driver' + (nd === 1 ? '' : 's') + ').' })
        return e
      },
      reserveLimit: function (e, data) { return e.cov === 'Liability' ? num(data.cov.liab) : null },
    },
  })
})()
