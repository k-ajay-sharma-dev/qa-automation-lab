// Data of the per-line lab sets (ic-labs-lobflow.js) for Commercial Auto, Commercial Property, General Liability, Workers' Compensation,
// Personal Umbrella and Commercial Umbrella: the worked example of each line (what to type in the screens and the same data for the API),
// its underwriting question, its claim, and the numbers the labs quote. The numbers follow the rules of the core and are computed from the
// premium of the worked example and the real length of a 12 month term that starts today (365 or 366 days), so they stay right every day.
// scripts/insurecore-lobflow-check.mjs runs every flow against the REST API and compares it with these numbers (npm run check:lobflow).
;(function (root) {
  function r2(n) { return Math.round(n * 100) / 100 }
  function termDays(from) { var a = new Date(from.getFullYear(), from.getMonth(), from.getDate()), b = new Date(from.getFullYear() + 1, from.getMonth(), from.getDate()); return Math.round((b - a) / 86400000) }
  function yearsAgoDob(y) { return '01/01/' + (new Date().getFullYear() - y) }

  // ---------- what to type (same text as the existing labs of each line) ----------
  var V1 = 'Vehicle 1: VIN <code>1FDXE4FS2KDC00001</code>, Year <code>2020</code>, Ford F-650, class <b>Medium truck</b>, Cost New <code>45000</code>, Gross Vehicle Weight <code>26000</code>. '
  var V2 = 'Vehicle 2: VIN <code>2FDXE4FS2KDC00002</code>, <code>2021</code>, Ford Transit, class <b>Van</b>, Cost New <code>35000</code>, weight <code>9500</code>. '
  var V3 = 'Vehicle 3: VIN <code>3FDXE4FS2KDC00003</code>, <code>2022</code>, Ford F-150, class <b>Light truck</b>, Cost New <code>30000</code>, weight <code>7000</code>. '
  var D1 = 'Driver 1: <code>Pat Driver</code>, date of birth <code>01/01/1980</code>, license <code>D1234567</code>, <code>20</code> years licensed, <code>1</code> at-fault accident. '

  var LINES = [
    {
      code: 'CA', product: 'Commercial Auto', acct: 1004, lab: 'INS-1507', who: 'Acme Logistics', what: 'the delivery fleet',
      qual: 'Qualification: hazardous materials <b>No</b>, DUI <b>No</b>. ', qualUw: 'Qualification: hazardous materials <b>No</b>, DUI <b>Yes</b>. ',
      uwKey: 'dui', uwText: 'A driver has a DUI conviction in the last 5 years', uwReq: 'Underwriter approval is required.',
      data: 'Business (name and garaging state are prefilled): Radius of Operation <b>Intermediate</b>. Vehicles and Drivers step: ' + V1 + V2 + V3 + D1 + 'Coverages: the defaults (liability 500,000, collision deductible 1,000, comprehensive deductible 500). ',
      total: 6090.93, premium: 5917.98,
      api: { qualification: { hazmat: 'No', dui: 'No' }, risk: { business: { radius: 'Intermediate', garaging: 'TX' },
        vehicles: [{ vin: '1FDXE4FS2KDC00001', year: '2020', make: 'Ford', model: 'F-650', vclass: 'Medium truck', cost: '45000', gvw: '26000' }, { vin: '2FDXE4FS2KDC00002', year: '2021', make: 'Ford', model: 'Transit', vclass: 'Van', cost: '35000', gvw: '9500' }, { vin: '3FDXE4FS2KDC00003', year: '2022', make: 'Ford', model: 'F-150', vclass: 'Light truck', cost: '30000', gvw: '7000' }],
        drivers: [{ name: 'Pat Driver', dob: yearsAgoDob(46), license: 'D1234567', years: '20', accidents: '1' }] } },
      claim: { ded: 1000, exposure: 'Vehicle Damage', lossType: 'Collision', payee: 'Miami Truck Body Shop',
        how: 'Loss type <b>Collision</b>, Vehicle (number) <b>1</b>, Driver (number) <b>1</b>, At fault <b>No</b>, the location is prefilled' },
      claimApi: { lossType: 'Collision', vehicleNumber: 1, driverNumber: 1, atFault: 'No' },
    },
    {
      code: 'CP', product: 'Commercial Property', acct: 1004, lab: 'INS-1501', who: 'Acme Logistics', what: 'the office building',
      qual: 'Qualification: loss <b>No</b>, owns the building <b>Yes</b>. ', qualUw: 'Qualification: loss over $25,000 in the last 3 years <b>Yes</b>, owns the building <b>Yes</b>. ',
      uwKey: 'loss3', uwText: 'A property loss of more than $25,000 in the last 3 years was disclosed', uwReq: 'Underwriter approval is required.',
      data: 'Location (address is prefilled): Occupancy <b>Office</b>, Cooking Hood <b>Not applicable</b>, Year Built <code>2005</code>, Construction <b>Masonry</b>, Stories <code>2</code>, Sprinklered <b>Yes</b>, Fire Protection Class <b>5</b>, Vacancy <code>0</code>. Buildings: one building, Description <code>Main office</code>, Building Limit <code>500000</code>, Business Personal Property <code>100000</code>, Business Income <code>50000</code>. Coverages: deductible <b>2500</b>, no Equipment Breakdown. ',
      total: 704.58, premium: 663,
      api: { qualification: { loss3: 'No', owner: 'Yes' }, risk: { location: { occupancy: 'Office', yearBuilt: '2005', construction: 'Masonry', stories: '2', sprinklered: 'Yes', protectionClass: '5', vacancy: '0' }, buildings: [{ description: 'Main office', buildingLimit: '500000', bppLimit: '100000', biLimit: '50000' }] }, coverages: { ded: '2500' } },
      claim: { ded: 2500, exposure: 'Building Damage', lossType: 'Fire', payee: 'Miami Fire Restoration',
        how: 'Loss type <b>Fire</b>, Building Affected <b>1</b>, leave both check boxes empty (only the building is damaged), the location is prefilled' },
      claimApi: { lossType: 'Fire', buildingNumber: 1 },
    },
    {
      code: 'GL', product: 'General Liability', acct: 1004, lab: 'INS-1503', who: 'Acme Logistics', what: 'the shop',
      qual: 'Qualification: both <b>No</b>. ', qualUw: 'Qualification: liability claim over $50,000 in the last 3 years <b>Yes</b>, subcontractors <b>No</b>. ',
      uwKey: 'claims3', uwText: 'A liability claim of more than $50,000 in the last 3 years was disclosed', uwReq: 'Underwriter approval is required.',
      data: 'Business (legal name is prefilled): Industry <code>Retail shop with an office</code>, Years in Business <code>5</code>. Class Codes: <b>10002 - Retail store</b>, Exposure Base Sales, Annual Amount <code>400000</code>; then add <b>10001 - Office, clerical</b>, Exposure Base <b>Payroll</b>, Annual Amount <code>100000</code>. Coverages: limit <b>1000000/2000000</b>, deductible per claim <b>1000</b>. ',
      total: 537.5, premium: 500,
      api: { qualification: { claims3: 'No', subs: 'No' }, risk: { business: { industry: 'Retail shop with an office', years: '5' }, classes: [{ classCode: '10002 - Retail store', base: 'Sales', amount: '400000' }, { classCode: '10001 - Office, clerical', base: 'Payroll', amount: '100000' }] }, coverages: { limit: '1000000/2000000', ded: '1000' } },
      claim: { ded: 1000, exposure: 'Third-Party Bodily Injury', lossType: 'Bodily Injury', payee: 'Tom Brown',
        how: 'Loss type <b>Bodily Injury</b>, Where It Happened <b>Customer site</b>, Third Party Name <code>Tom Brown</code>' },
      claimApi: { lossType: 'Bodily Injury', whereItHappened: 'Customer site', thirdPartyName: 'Tom Brown' },
      change: { what: 'raise the limit to 2,000,000 per occurrence / 4,000,000 aggregate', how: 'Coverages: limit <b>2000000/4000000</b>', desc: 'Higher liability limit', api: { coverages: { limit: '2000000/4000000' } }, field: function (p) { return p.data.cov.limit === '2000000/4000000' }, diff: 173.31 },
    },
    {
      code: 'WC', product: "Workers' Compensation", acct: 1004, lab: 'INS-1505', who: 'Acme Logistics', what: 'the plumbing crew and the office',
      qual: 'Qualification: both <b>No</b>. ', qualUw: 'Qualification: prior cancellation <b>No</b>, employees in other states <b>Yes</b>. ',
      uwKey: 'otherStates', uwText: 'The employer has employees in other states', uwReq: 'Underwriter approval is required.',
      data: "Employer (legal name is prefilled): FEIN <code>12-3456789</code>, Years in Business <code>8</code>, Experience Modifier <code>1.10</code>, Written Safety Program <b>Yes</b>. Class Codes: <b>5183 - Plumbing</b>, <code>10</code> employees, payroll <code>500000</code>; then add <b>8810 - Clerical office</b>, <code>3</code> employees, payroll <code>80000</code>. Coverages: leave the default employers' liability limit. ",
      total: 24092, premium: 23480,
      api: { qualification: { cancelled: 'No', otherStates: 'No' }, risk: { employer: { fein: '12-3456789', years: '8', mod: '1.10', safety: 'Yes' }, classes: [{ classCode: '5183 - Plumbing', employees: '10', payroll: '500000' }, { classCode: '8810 - Clerical office', employees: '3', payroll: '80000' }] } },
      claim: { ded: 0, exposure: 'Medical', lossType: 'Medical Only', payee: 'City Hospital',
        how: 'Loss type <b>Medical Only</b>, Injured Employee <code>Eva Worker</code>, Part of the Body <b>Hand or wrist</b>, the location is prefilled' },
      claimApi: { lossType: 'Medical Only', employeeName: 'Eva Worker', bodyPart: 'Hand or wrist' },
    },
    {
      code: 'PUP', product: 'Personal Umbrella', acct: 1002, lab: 'INS-1511', who: 'Maria Gonzalez', what: 'her umbrella', person: true, numberCode: 'UMB',
      qual: 'Qualification: both <b>No</b>. ', qualUw: 'Qualification: a policy cancelled or non-renewed in the last 3 years <b>Yes</b>, business use <b>No</b>. ',
      uwKey: 'cancelled', uwText: 'A policy was cancelled or non-renewed in the last 3 years', uwReq: 'Underwriter approval is required.',
      start: 'Account <b>1002</b> (Maria Gonzalez, California) &gt; <b>New Submission</b>. On <b>Offerings</b> choose <b>Personal Umbrella</b>. ', state: 'State CA. ',
      data: 'Underlying Policies: <b>Auto</b>, carrier <code>Acme Mutual</code>, policy number <code>AUTO-1001</code>, liability limit <code>250000</code>; add <b>Homeowners</b>, <code>Acme Mutual</code>, <code>HOME-2002</code>, <code>300000</code>. Exposure: drivers <code>2</code>, homes <code>1</code>, vehicles <code>2</code>, watercraft <code>0</code>, youthful drivers <code>0</code>. Coverages: umbrella limit <b>1,000,000</b>. ',
      total: 261.16, premium: 230.4,
      api: { qualification: { cancelled: 'No', business: 'No' }, risk: { underlying: [{ policyType: 'Auto', carrier: 'Acme Mutual', policyNumber: 'AUTO-1001', liabilityLimit: '250000' }, { policyType: 'Homeowners', carrier: 'Acme Mutual', policyNumber: 'HOME-2002', liabilityLimit: '300000' }], exposure: { drivers: '2', homes: '1', vehicles: '2', watercraft: '0', youthful: '0' } }, coverages: { limit: '1000000' } },
      claim: { ded: 250000, exposure: 'Third-Party Bodily Injury', lossType: 'Liability', payee: 'Smith Medical Group',
        how: 'Loss type <b>Liability</b>, Underlying Policy Involved <b>Auto</b>, Injuries <b>Yes</b>, Third Party Name <code>Sam Smith</code>, a Loss Location (it is not prefilled)' },
      claimApi: { lossType: 'Liability', underlyingPolicyType: 'Auto', injuries: 'Yes', thirdPartyName: 'Sam Smith', location: 'Highway 35 near Austin' },
      change: { what: 'add a third vehicle to the household', how: 'Exposure: vehicles <code>3</code>', desc: 'Third vehicle', api: { risk: { exposure: { vehicles: '3' } } }, field: function (p) { return p.data.risk.exposure.vehicles === '3' }, diff: 7.2 },
    },
    {
      code: 'CU', product: 'Commercial Umbrella', acct: 1004, lab: 'INS-1603', who: 'Acme Logistics', what: 'the commercial umbrella',
      qual: 'Qualification: both <b>No</b>. ', qualUw: 'Qualification: a policy cancelled or non-renewed <b>No</b>, liability claim over $100,000 in the last 3 years <b>Yes</b>. ',
      uwKey: 'claims3', uwText: 'A liability claim of more than $100,000 in the last 3 years was disclosed', uwReq: 'Underwriter approval is required.',
      data: 'Business (legal name is prefilled): Industry <b>Manufacturing</b>, Annual Revenue <code>12000000</code>, Employees <code>85</code>, Years in Business <code>12</code>. Underlying Policies: <b>General Liability</b>, carrier <code>Acme Mutual</code>, policy number <code>GL-1001</code>, limit <code>1000000</code>; add <b>Commercial Auto</b>, <code>Acme Mutual</code>, <code>CA-2002</code>, <code>1000000</code>. Coverages: umbrella limit <b>2,000,000</b>. ',
      total: 1747, premium: 1680,
      api: { qualification: { cancelled: 'No', claims3: 'No' }, risk: { business: { industry: 'Manufacturing', revenue: '12000000', employees: '85', years: '12' }, underlying: [{ policyType: 'General Liability', carrier: 'Acme Mutual', policyNumber: 'GL-1001', liabilityLimit: '1000000' }, { policyType: 'Commercial Auto', carrier: 'Acme Mutual', policyNumber: 'CA-2002', liabilityLimit: '1000000' }] }, coverages: { limit: '2000000' } },
      claim: { ded: 1000000, exposure: 'Third-Party Bodily Injury', lossType: 'Bodily Injury', payee: 'Sam Smith',
        how: 'Loss type <b>Bodily Injury</b>, Underlying Policy Involved <b>General Liability</b>, Third Party Name <code>Sam Smith</code>, the location is prefilled' },
      claimApi: { lossType: 'Bodily Injury', underlyingPolicyType: 'General Liability', thirdPartyName: 'Sam Smith' },
      change: { what: 'raise the umbrella limit to 5,000,000', how: 'Coverages: umbrella limit <b>5,000,000</b>', desc: 'Higher umbrella limit', api: { coverages: { limit: '5000000' } }, field: function (p) { return p.data.cov.limit === '5000000' }, diff: 2016 },
    },
  ]

  // ---------- the numbers (the formulas of the core) ----------
  // down payment BIL-3: 20% of the total; returned payment PMT-5: the invoice opens again plus a $25.00 fee;
  // cancellation CAN-3: premium before fees x unearned days / term days, 10% short-rate penalty only for an insured request;
  // non-payment DEL-2/DEL-4: canceled on day 24 (notice on day 14 + 10 days), no penalty, the account owes total - refund;
  // renewal REN-2: premium x 1.03, then fee 25.00 and surcharge 2.5%.
  function numbers(L, from) {
    var T = L.total, P = L.premium, days = termDays(from || new Date())
    var down = r2(T * 0.2), penalty = r2(P * 0.1), insured = r2(P - penalty), earned = r2(T - insured)
    var nonpayRefund = r2(P * (days - 24) / days), rp = r2(P * 1.03)
    return {
      total: T, premium: P, days: days, down: down, returnedDue: r2(down + 25),
      cancel: { penalty: penalty, insured: insured, carrier10: r2(P * (days - 10) / days), earned: earned, credit: down > earned ? r2(down - earned) : 0, owed: down > earned ? 0 : r2(earned - down) },
      nonpay: { refund: nonpayRefund, owed: r2(T - nonpayRefund) },
      renewal: { premium: rp, adjustment: r2(rp - P), surcharge: r2(rp * 0.025), total: r2(rp + 25 + r2(rp * 0.025)) },
      claim: { ded: L.claim.ded },
      // a change dated today (CHG-2): all days are left, so prorated = difference; surcharge 2.5%; no fee
      change: L.change && L.change.diff != null ? { diff: L.change.diff, total: r2(L.change.diff + r2(L.change.diff * 0.025)), newTotal: r2(T + L.change.diff + r2(L.change.diff * 0.025)) } : null,
    }
  }
  LINES.forEach(function (L) { L.numbers = numbers(L) })
  root.ICLobFlow = { lines: LINES, numbers: numbers, r2: r2 }
})(typeof window !== 'undefined' ? window : globalThis)
