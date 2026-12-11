import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

// Everything about the Guidewire-style insurance lab lives here and under /insurance (the practice problems).
const PAGES = [
  ['insurecore/index.html', 'InsureCore PolicyHub', 'The application under test: policy, claims and billing. Log in as any role, or start a lab ticket from the guide on the right of the app.'],
  ['insurecore/guides.html', 'Guides: policy, claims, billing', 'Start here. Explains the three parts of an enterprise insurance suite and where each one is in the application.'],
  ['insurecore/guide-policycenter.html', 'Policy guide (PolicyCenter side)', 'Accounts, submissions, rating, underwriting, change, renewal, cancellation: ideas, rules and test ideas.'],
  ['insurecore/guide-claimcenter.html', 'Claims guide (ClaimCenter side)', 'First notice of loss, exposures, reserves, payments, authority, closing: ideas, rules and test ideas.'],
  ['insurecore/guide-billingcenter.html', 'Billing guide (BillingCenter side)', 'Payment plans, invoices, payments, delinquency, reinstatement: ideas, rules and test ideas.'],
  ['insurecore/lines-of-business.html', 'Lines of business', 'Auto, home, commercial property, liability, workers compensation and more: what differs and what to test.'],
  ['insurecore/requirements.html', 'Business requirements', 'Roles, rating, underwriting, claims, billing, delinquency, change, renewal and API rules, with requirement IDs.'],
  ['insurecore/walkthrough.html', 'Manual walkthrough', 'A step-by-step manual test script with expected results, from login to time travel.'],
]

export default function GuidewirePage() {
  return <GuidewireLab />
}

function GuidewireLab() {
  const [page, setPage] = useState('insurecore/index.html')
  // cloud sync brought newer lab data from the account: load the lab again so it shows it
  const [loads, setLoads] = useState(0)
  useEffect(() => {
    const reload = () => setLoads((n) => n + 1)
    window.addEventListener('qa:external-reload', reload)
    return () => window.removeEventListener('qa:external-reload', reload)
  }, [])
  const base = `${location.origin}${location.pathname.replace(/[^/]*$/, '')}practice-site/`
  return (
    <div className="category-page">
      <section className="category-head">
        <div>
          <p className="eyebrow">// guidewire lab · policy, claims, billing</p>
          <h1>Guidewire Lab</h1>
          <p className="muted">
            A practice insurance system in the style of an enterprise policy administration suite. Test it by hand and automate it.
            Start a lab ticket from the guide on the right of the application: its steps tick by themselves as you work, with no timer.
            Then solve the <Link to="/insurance">practice problems</Link>, and use the <Link to="/cheatsheets">cheat sheets</Link> and <Link to="/interview">interview questions</Link>.
          </p>
        </div>
      </section>

      <div className="site-layout">
        <div className="site-list">
          {PAGES.map(([file, name, what]) => (
            <button key={file} className={`site-item${page === file ? ' active' : ''}`} onClick={() => setPage(file)}>
              <strong>{name}</strong>
              <span className="muted small">{what}</span>
            </button>
          ))}
          <div className="site-note small">
            <strong style={{ display: "block" }}>Labs and test users</strong>
            <span className="muted">
              200 lab tickets in the order of the policy life cycle: 1. policy, 2. billing, 3. claims, each grouped by line of business (PA, HO, CA, CP, GL, WC, umbrellas ...) from quote and issue to underwriting, change, renewal, non-renewal, cancellation, rescission and rewrite; 4. automation with a real Selenium + Java + Cucumber framework (folder <code>automation/insurecore-selenium-cucumber</code>); 5. API. Open a group in the guide and start a ticket. Users agent1, uw1, adj1, sup1, bill1, admin1 (password Test@123).
              When a step changes role, use Quick log in on the login page, Switch User at the top right, or the switch button in the step. The purple Test Lab button resets the
              data, moves the billing date and switches seeded defects on.
            </span>
          </div>
          <div className="site-note small">
            <strong style={{ display: "block" }}>InsureCore REST API</strong>
            <span className="muted">
              Same business rules as the web application. In the project folder run <code>npm run api:insurecore</code>, then use base URI:
            </span>
            <pre className="code-block">{`RestAssured.baseURI = "http://localhost:5182/api/v1";`}</pre>
            <span className="muted">
              The API keeps its own data in memory; <code>POST /reset</code> restores the seed. Endpoint list: top of{' '}
              <code>scripts/insurecore-api.mjs</code>.
            </span>
          </div>
        </div>
        <div className="site-preview">
          <div className="site-bar">
            <span className="mono small muted">{base + page}</span>
            <a className="btn btn-sm" href={`practice-site/${page}`} target="_blank" rel="noreferrer">
              Open in new tab ↗
            </a>
          </div>
          <iframe key={`${page}#${loads}`} title="Guidewire Lab" src={`practice-site/${page}`} />
        </div>
      </div>
    </div>
  )
}
