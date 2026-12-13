import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4">
      <p className="text-sm font-medium text-primary">404</p>
      <h1 className="mt-2 text-3xl font-semibold">That page is not in BloodLink</h1>
      <Button className="mt-6 w-fit" asChild>
        <Link to="/">Back to the start</Link>
      </Button>
    </main>
  )
}
