import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { sendSubmissionRejectionEmail } from '@/lib/utils/email'

/**
 * POST /api/admin/submissions/[id]/reject
 * Reject a submission with optional reason
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const data = await request.json().catch(() => ({}))

    // Fetch submission
    const submission = await prisma.eventSubmission.findUnique({
      where: { id },
    })

    if (!submission) {
      return NextResponse.json(
        { error: 'Submission not found' },
        { status: 404 }
      )
    }

    if (submission.status !== 'PENDING') {
      return NextResponse.json(
        { error: 'Submission has already been reviewed' },
        { status: 400 }
      )
    }

    // Conditional update so a concurrent approve/reject can't both win (and
    // the submitter can't get both an approval and a rejection email).
    const claim = await prisma.eventSubmission.updateMany({
      where: { id, status: 'PENDING' },
      data: {
        status: 'REJECTED',
        reviewedAt: new Date(),
        rejectionReason: typeof data.reason === 'string' && data.reason.trim() ? data.reason : null,
      },
    })
    if (claim.count === 0) {
      return NextResponse.json(
        { error: 'Submission has already been reviewed' },
        { status: 409 }
      )
    }
    const updated = await prisma.eventSubmission.findUniqueOrThrow({ where: { id } })

    // Send rejection email to submitter (graceful degradation)
    try {
      await sendSubmissionRejectionEmail(updated)
    } catch (emailError) {
      console.error('Failed to send rejection email:', emailError)
    }

    return NextResponse.json({ submission: updated })
  } catch (error) {
    console.error('Reject submission error:', error)
    return NextResponse.json(
      { error: 'Failed to reject submission' },
      { status: 500 }
    )
  }
}
