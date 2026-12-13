import { Link } from 'react-router-dom'
import { Droplet } from 'lucide-react'
import { Disclaimer } from '@/components/common/Disclaimer'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/context/ThemeContext'
import { Moon, Sun } from 'lucide-react'

export function AuthLayout({ title, subtitle, children }) {
  const { theme, toggleTheme } = useTheme()
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <section className="flex flex-col justify-between bg-primary px-6 py-8 text-primary-foreground lg:px-12 lg:py-12">
        <Link to="/" className="inline-flex items-center gap-2 font-semibold">
          <span className="flex h-10 w-10 items-center justify-center rounded-md bg-white/15">
            <Droplet className="h-5 w-5" aria-hidden="true" />
          </span>
          BloodLink
        </Link>
        <div className="my-10 max-w-md">
          <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">Coordinate urgent blood requests without guessing who is nearby.</h1>
          <p className="mt-4 text-sm leading-6 text-primary-foreground/85 lg:text-base">
            Hospitals publish requests. Donors respond. Matches are leads for the blood bank, not a clinical decision.
          </p>
        </div>
        <p className="text-xs text-primary-foreground/80">Karachi demonstration data. No real donor or patient records.</p>
      </section>
      <section className="relative flex items-center justify-center bg-background px-4 py-10">
        <Button
          variant="outline"
          size="icon"
          className="absolute right-4 top-4"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <Sun /> : <Moon />}
        </Button>
        <div className="w-full max-w-md">
          <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
          <div className="mt-6">{children}</div>
          <div className="mt-6">
            <Disclaimer compact />
          </div>
        </div>
      </section>
    </div>
  )
}
