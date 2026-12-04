import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { lessonsInCategory } from '../data/lessons.js'
import { problems } from '../data/problems.js'
import { statusOf, useProgress } from '../store/progress.js'
import { useLessonsRead } from '../store/lessons.js'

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
  const { tab } = useParams()
  return tab === 'lessons' ? <GuidewireLessons /> : <GuidewireLab />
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
            Then solve the <Link to="/insurance">practice problems</Link> and read the <Link to="/guidewire/lessons">lessons</Link>.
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
              Over 60 lab tickets in groups: policy, claims, billing, life cycle, validation, edge cases, real work days, production support, defect hunts, REST API, test thinking and automation tasks. Open a group in the guide and start a ticket. Users agent1, uw1, adj1, sup1, bill1, admin1 (password Test@123). The purple Test Lab button resets the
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

function GuidewireLessons() {
  const read = useLessonsRead()
  const progress = useProgress()
  const list = lessonsInCategory('insurance')
  const mine = problems.filter((p) => p.category === 'insurance')
  const solved = mine.filter((p) => statusOf(progress[p.id]) === 'solved').length
  return (
    <div className="category-page">
      <section className="category-head">
        <div>
          <p className="eyebrow">// guidewire lab · learn first</p>
          <h1>Guidewire Lab lessons</h1>
          <p className="muted">
            The insurance domain for testers, testing enterprise screens, BDD for business rules, API testing and time-dependent tests.
          </p>
          <div className="hero-actions">
            <Link className="btn btn-primary" to="/insurance">
              Practice problems {solved}/{mine.length} →
            </Link>
            <Link className="btn" to="/guidewire">
              Open the lab
            </Link>
          </div>
        </div>
      </section>
      <div className="problem-table">
        {list.map((l, i) => (
          <Link key={l.slug} to={`/lessons/${l.slug}`} className="problem-row lesson-row">
            <span className="row-num">{String(i + 1).padStart(2, '0')}</span>
            <span className="row-title">
              <span className="title">{l.title}</span>
              <span className="row-meta muted small">{l.summary}</span>
            </span>
            <span className="mono muted small">{l.minutes} min</span>
            <span className={`status ${read[l.slug] ? 'status-solved' : ''}`}>{read[l.slug] ? '● Read' : '○ Not read'}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
