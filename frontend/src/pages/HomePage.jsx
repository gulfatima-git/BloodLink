import { Link } from 'react-router-dom'
import { ArrowDown, ArrowRight, CircleCheck, Droplet, MapPin, Moon, Shield, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/context/AuthContext'
import { homePathForRole } from '@/constants/roles'
import { useTheme } from '@/context/ThemeContext'
import './home.css'

const principles = [
  { icon: Shield, label: 'Privacy first' },
  { icon: MapPin, label: 'Nearby donors' },
  { icon: CircleCheck, label: 'Verified by hospital staff' },
]

function Brand() {
  return (
    <Link to="/" className="home-brand">
      <span><Droplet size={19} aria-hidden="true" /></span>
      BloodLink
    </Link>
  )
}

function SyringeScene() {
  function tilt(event) {
    if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const stage = event.currentTarget
    const bounds = stage.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width - 0.5
    const y = (event.clientY - bounds.top) / bounds.height - 0.5
    stage.style.setProperty('--tilt-x', `${-y * 24}deg`)
    stage.style.setProperty('--tilt-y', `${x * 32}deg`)
  }

  function resetTilt(event) {
    event.currentTarget.style.removeProperty('--tilt-x')
    event.currentTarget.style.removeProperty('--tilt-y')
  }

  return (
    <div className="syringe-scene" aria-hidden="true" onPointerMove={tilt} onPointerLeave={resetTilt}>
      <div className="syringe-reticle" />
      <span className="syringe-caption syringe-caption-top">Glass barrel</span>
      <span className="syringe-caption syringe-caption-bottom">A single drop</span>
      <div className="syringe-float">
        <div className="syringe-tilt">
          <div className="syringe">
            <span className="syringe-needle" />
            <span className="syringe-drop" />
            <span className="syringe-hub" />
            <span className="syringe-rod" />
            <span className="syringe-barrel">
              <span className="syringe-fluid" />
              <span className="syringe-seal" />
              <span className="syringe-marks">
                {[1, 2, 3, 4, 5, 6].map((mark) => <span key={mark}>{mark}</span>)}
              </span>
            </span>
            <span className="syringe-flange" />
            <span className="syringe-thumb" />
          </div>
        </div>
      </div>
    </div>
  )
}

export function HomePage() {
  const { user } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const accountPath = user ? homePathForRole(user.role) : '/login'
  const accountLabel = user ? 'Open dashboard' : 'Sign in'

  return (
    <div className="bloodlink-home">
      <a href="#home-content" className="home-skip">Skip to content</a>
      <header className="home-container home-header">
        <Brand />
        <div className="flex items-center gap-3">
          <Button className="home-outline" variant="outline" size="icon" onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
            {theme === 'dark' ? <Sun /> : <Moon />}
          </Button>
          <Button className="home-primary" asChild>
            <Link to={accountPath}>{accountLabel}<ArrowRight aria-hidden="true" /></Link>
          </Button>
        </div>
      </header>

      <main id="home-content">
        <section className="home-container home-hero" aria-labelledby="home-headline">
          <div className="home-intro">
            <p className="home-eyebrow"><Droplet size={15} aria-hidden="true" /> Donor and hospital coordination</p>
            <h1 id="home-headline">When every minute matters, <em>find willing donors nearby.</em></h1>
            <p className="home-description">BloodLink brings donor availability, hospital requests and responses into one place. Hospital and blood-bank staff verify potential matches.</p>
            {user ? (
              <Button className="home-primary" asChild><Link to={accountPath}>{accountLabel}<ArrowRight aria-hidden="true" /></Link></Button>
            ) : (
              <>
                <div className="home-actions">
                  <Button className="home-primary" asChild><Link to="/register/donor">Register as a donor<ArrowRight aria-hidden="true" /></Link></Button>
                  <Button className="home-outline" variant="outline" asChild><Link to="/register/hospital">Register a hospital</Link></Button>
                </div>
                <Link className="home-signin" to={accountPath}>{accountLabel}</Link>
              </>
            )}
          </div>
          <SyringeScene />
          <a className="home-explore" href="#our-mission"><span><ArrowDown size={16} aria-hidden="true" /></span>Explore our mission</a>
        </section>

        <section className="home-mission" id="our-mission" aria-label="Our vision and mission">
          <div className="home-container home-mission-inner">
            <div className="home-mission-grid">
              <div>
                <h2>Our vision</h2>
                <p>A city where every urgent blood request reaches willing donors in time.</p>
              </div>
              <div>
                <h2>Our mission</h2>
                <p>Help hospitals reach nearby, willing donors quickly, track requests from publication to outcome and protect donor privacy. Blood-bank staff handle medical verification.</p>
              </div>
            </div>
            <ul className="home-principles">
              {principles.map(({ icon: Icon, label }) => <li key={label}><Icon size={16} aria-hidden="true" />{label}</li>)}
            </ul>
          </div>
        </section>
      </main>

      <footer className="home-container home-footer">
        <div className="home-footer-links">
          <Brand />
          <nav aria-label="Footer">
            <Link to={accountPath}>{accountLabel}</Link>
            {!user && <>
              <Link to="/register/donor">Register as a donor</Link>
              <Link to="/register/hospital">Register a hospital</Link>
            </>}
          </nav>
        </div>
        <div className="home-footer-note">
          <p>BloodLink identifies potential matches. Hospital or blood-bank staff must verify donor eligibility and compatibility.</p>
          <strong>Demonstration data only.</strong>
        </div>
      </footer>
    </div>
  )
}
