import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import {
  sendEventSubmissionEmail,
  sendSubmissionConfirmationEmail,
} from '@/lib/utils/email'
import { parseSubmissionInput } from '@/lib/utils/submission-input'

/**
 * POST /api/submit-event
 * Public endpoint for users to submit events
 */
export async function POST(request: NextRequest) {
  try {
    const raw = await request.json().catch(() => null)
    const parsed = parseSubmissionInput(raw)
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const submission = await prisma.eventSubmission.create({
      data: { ...parsed.value, status: 'PENDING' },
    })

    // Send email notifications (graceful degradation - don't fail submission if email fails)
    try {
      await sendEventSubmissionEmail(submission) // Admin notification
      await sendSubmissionConfirmationEmail(submission) // Confirmation to submitter
    } catch (emailError) {
      console.error('Failed to send submission notification:', emailError)
    }

    return NextResponse.json({ submission }, { status: 201 })
  } catch (error) {
    console.error('Submit event error:', error)
    return NextResponse.json(
      { error: 'Failed to submit event' },
      { status: 500 }
    )
  }
}
