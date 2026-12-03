import type { Metadata } from 'next'
import Link from 'next/link'
import { Logo } from '@/components/logo'
import { Card } from '@/components/ui'
import { AuthForms } from './auth-forms'

export const metadata: Metadata = { title: 'Sign in' }

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { error } = await searchParams
  return (
    <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-12">
      <div className="mb-8">
        <Logo />
      </div>
      {typeof error === 'string' && <p className="mb-4 text-sm text-danger">{error}</p>}
      <Card className="p-5">
        <AuthForms />
      </Card>
      <p className="mt-4 text-xs text-muted-foreground">
        Just looking? Use the one-click demo on the <Link className="text-primary" href="/">home page</Link>.
      </p>
    </div>
  )
}
