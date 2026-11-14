export type AccountByEmail = {
  id: string
  googleId: string | null
  emailVerifiedAt: Date | null
}

export type GoogleSignInPlan =
  | { kind: 'existing'; userId: string }
  | { kind: 'link'; userId: string }
  | { kind: 'reclaim'; userId: string }
  | { kind: 'conflict' }
  | { kind: 'create' }

export function planGoogleSignIn(
  googleId: string,
  byGoogleId: { id: string } | null,
  byEmail: AccountByEmail | null,
): GoogleSignInPlan {
  if (byGoogleId) return { kind: 'existing', userId: byGoogleId.id }
  if (!byEmail) return { kind: 'create' }
  if (byEmail.googleId && byEmail.googleId !== googleId) return { kind: 'conflict' }
  if (byEmail.emailVerifiedAt) return { kind: 'link', userId: byEmail.id }
  return { kind: 'reclaim', userId: byEmail.id }
}
