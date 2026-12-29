import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { sendWelcomeEmail } from '@/lib/utils/email'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_EMAIL_LENGTH = 254

export async function POST(request: NextRequest) {
  let body: { email?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''

  if (!email || email.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(email)) {
    return NextResponse.json({ error: 'A valid email address is required' }, { status: 400 })
  }

  const existing = await prisma.subscriber.findUnique({ where: { email } })

  // Already subscribed: say so without sending another email. Otherwise anyone
  // could make us mail an arbitrary address repeatedly by re-posting it.
  if (existing?.isActive) {
    return NextResponse.json({ message: 'Subscribed successfully' })
  }

  const subscriber = await prisma.subscriber.upsert({
    where: { email },
    update: { isActive: true },
    create: { email },
  })

  await sendWelcomeEmail(subscriber.email, subscriber.unsubscribeToken)

  return NextResponse.json({ message: 'Subscribed successfully' })
}
