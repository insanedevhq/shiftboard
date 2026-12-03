import type { Metadata } from 'next'
import { Inter, JetBrains_Mono } from 'next/font/google'
import './globals.css'

const inter = Inter({ variable: '--font-inter', subsets: ['latin', 'cyrillic'] })
const mono = JetBrains_Mono({ variable: '--font-jetbrains', subsets: ['latin', 'cyrillic'] })

export const metadata: Metadata = {
  title: { default: 'Shiftboard', template: '%s · Shiftboard' },
  description: 'Crew scheduling with roles enforced by Postgres Row Level Security. Next.js + Supabase demo.',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans text-[15px]">{children}</body>
    </html>
  )
}
