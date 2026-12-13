import { Toaster as Sonner } from 'sonner'

function Toaster({ theme = 'light' }) {
  return (
    <Sonner
      theme={theme}
      richColors
      closeButton
      position="top-right"
      toastOptions={{
        classNames: {
          toast: 'font-sans',
        },
      }}
    />
  )
}

export { Toaster }
