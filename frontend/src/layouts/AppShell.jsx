import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Droplet, LogOut, Menu, Moon, PanelLeft, Sun } from 'lucide-react'
import { toast } from 'sonner'
import { ApprovalBadge } from '@/components/common/StatusBadge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { useAuth } from '@/context/AuthContext'
import { NotificationProvider, useNotifications } from '@/context/NotificationContext'
import { useTheme } from '@/context/ThemeContext'
import { navigationForRole } from '@/constants/navigation'
import { roleLabel } from '@/constants/roles'
import { resetDemoData } from '@/services/authService'
import { isMockDataEnabled } from '@/utils/env'
import { cn } from '@/lib/utils'
import { Bell } from 'lucide-react'

function initials(name) {
  return String(name || 'U')
    .split(' ')
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

function NavItems({ items, collapsed, onNavigate }) {
  return (
    <nav className="flex flex-1 flex-col gap-1 px-2" aria-label="Primary">
      {items.map((item) => {
        const Icon = item.icon
        const link = (
          <NavLink
            key={item.to}
            to={item.to}
            end={Boolean(item.end) || item.to.endsWith('/dashboard') || item.to.endsWith('/new')}
            onClick={onNavigate}
            title={item.label}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium',
                isActive ? 'bg-primary text-primary-foreground' : 'text-sidebar-foreground hover:bg-accent',
                collapsed && 'justify-center px-2',
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {collapsed ? <span className="sr-only">{item.label}</span> : item.label}
          </NavLink>
        )
        if (!collapsed) return link
        return (
          <Tooltip key={item.to}>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right">{item.label}</TooltipContent>
          </Tooltip>
        )
      })}
    </nav>
  )
}

function NotificationMenu() {
  const { user } = useAuth()
  const { items, unreadCount, markRead } = useNotifications()
  const navigate = useNavigate()
  if (!user || user.role === 'admin' || user.accountStatus !== 'active') return null
  const inbox = user.role === 'donor' ? '/donor/notifications' : '/hospital/notifications'

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications, ${unreadCount} unread`}>
          <Bell />
          {unreadCount > 0 ? (
            <span className="absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] text-primary-foreground">
              {unreadCount}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel>Notifications</DropdownMenuLabel>
        {items.length === 0 ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">No notifications yet.</p>
        ) : (
          items.slice(0, 5).map((item) => (
            <DropdownMenuItem
              key={item.id}
              className="items-start"
              onClick={async () => {
                if (!item.isRead) await markRead(item.id)
                navigate(inbox)
              }}
            >
              <span className="block whitespace-normal">
                <span className={item.isRead ? 'text-muted-foreground' : 'font-medium'}>{item.message}</span>
              </span>
            </DropdownMenuItem>
          ))
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => navigate(inbox)}>Open notification inbox</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ShellFrame() {
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('bloodlink.sidebar') === 'collapsed')
  const [mobileOpen, setMobileOpen] = useState(false)
  const items = navigationForRole(user?.role).filter(
    (item) => user?.accountStatus === 'active' || !item.to.endsWith('/notifications'),
  )

  function toggleCollapsed() {
    setCollapsed((current) => {
      const next = !current
      localStorage.setItem('bloodlink.sidebar', next ? 'collapsed' : 'expanded')
      return next
    })
  }

  async function onLogout() {
    try {
      await logout()
      toast.success('Signed out')
      navigate('/login')
    } catch (error) {
      toast.error(error.message || 'Signed out on this device')
      navigate('/login')
    }
  }

  async function onReset() {
    await resetDemoData()
    toast.success('Synthetic demo data was reset')
    navigate('/login')
    window.location.reload()
  }

  const brand = (
    <div className={cn('flex items-center gap-2 px-3 py-4', collapsed && 'justify-center px-2')}>
      <span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <Droplet className="h-4 w-4" aria-hidden="true" />
      </span>
      {collapsed ? null : (
        <span>
          <span className="block text-sm font-semibold leading-none">BloodLink</span>
          <span className="mt-1 block text-xs text-muted-foreground">{roleLabel(user?.role)}</span>
        </span>
      )}
    </div>
  )

  const sidebarBody = (isCollapsed, onNavigate) => (
    <div className="flex h-full flex-col">
      {brand}
      <NavItems items={items} collapsed={isCollapsed} onNavigate={onNavigate} />
      <div className="space-y-3 p-3">
        {user?.hospital ? (
          <div className={cn('rounded-md border px-3 py-2', isCollapsed && 'px-1 text-center')}>
            {isCollapsed ? null : <p className="mb-1 truncate text-xs text-muted-foreground">{user.hospital.name}</p>}
            <ApprovalBadge status={user.hospital.approvalStatus} />
          </div>
        ) : null}
        {isMockDataEnabled() ? (
          <Button variant="outline" className="w-full" onClick={onReset}>
            {isCollapsed ? 'Reset' : 'Reset demo data'}
          </Button>
        ) : null}
        <p className={cn('text-xs text-muted-foreground', isCollapsed && 'sr-only')}>Synthetic data. Not for clinical use.</p>
      </div>
    </div>
  )

  return (
    <TooltipProvider>
      <div className="min-h-screen bg-background">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        <aside
          className={cn(
            'fixed inset-y-0 left-0 z-40 hidden border-r bg-sidebar md:flex md:flex-col',
            collapsed ? 'md:w-16' : 'md:w-64',
          )}
        >
          {sidebarBody(collapsed)}
        </aside>
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent aria-label="Navigation menu">{sidebarBody(false, () => setMobileOpen(false))}</SheetContent>
        </Sheet>
        <div className={cn('min-h-screen', collapsed ? 'md:pl-16' : 'md:pl-64')}>
          <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur sm:px-4">
            <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
              <Menu />
            </Button>
            <Button variant="ghost" size="icon" className="hidden md:inline-flex" onClick={toggleCollapsed} aria-label="Collapse sidebar">
              <PanelLeft />
            </Button>
            <p className="truncate text-sm text-muted-foreground">{user?.fullName}</p>
            <div className="ml-auto flex items-center gap-1">
              <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
                {theme === 'dark' ? <Sun /> : <Moon />}
              </Button>
              <div className="relative">
                <NotificationMenu />
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="px-2" aria-label="Account menu">
                    <Avatar>
                      <AvatarFallback>{initials(user?.fullName)}</AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>
                    <span className="block text-sm text-foreground">{user?.fullName}</span>
                    <span className="block font-normal text-muted-foreground">{user?.email}</span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={onLogout}>
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>
          <main id="main-content" className="mx-auto w-full max-w-6xl px-4 py-6">
            <Outlet />
          </main>
        </div>
      </div>
    </TooltipProvider>
  )
}

export function AppShell() {
  return (
    <NotificationProvider>
      <ShellFrame />
    </NotificationProvider>
  )
}
