'use client'

import { useState } from 'react'
import { signIn, signUp } from '@/app/auth/actions'
import { ActionForm, Submit } from '@/components/action-form'
import { Input, Label, cx } from '@/components/ui'

export function AuthForms() {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  return (
    <div>
      <div className="mb-5 grid grid-cols-2 border-b border-border text-sm">
        {(['in', 'up'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={cx('-mb-px cursor-pointer border-b-2 pb-2', mode === m ? 'border-primary font-medium' : 'border-transparent text-muted-foreground')}
          >
            {m === 'in' ? 'Sign in' : 'Create account'}
          </button>
        ))}
      </div>
      <ActionForm key={mode} action={mode === 'in' ? signIn : signUp} className="space-y-3">
        {mode === 'up' && (
          <label className="block">
            <Label>Name</Label>
            <Input name="name" autoComplete="name" />
          </label>
        )}
        <label className="block">
          <Label>E-mail</Label>
          <Input name="email" type="email" required autoComplete="email" />
        </label>
        <label className="block">
          <Label>Password</Label>
          <Input name="password" type="password" required minLength={8} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
        </label>
        <Submit variant="primary" size="md" className="w-full">
          {mode === 'in' ? 'Sign in' : 'Create account'}
        </Submit>
      </ActionForm>
    </div>
  )
}
