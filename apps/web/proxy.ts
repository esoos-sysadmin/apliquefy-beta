import { clerkClient, clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { paywallDecision, SUBSCRIPTION_REQUIRED, userHasActivePlan } from './backend/modules/access/access';

const isPublicRoute = createRouteMatcher([
  '/login(.*)',
  '/cadastro(.*)',
  '/lp',
  '/planos(.*)',
  '/obrigado(.*)',
  // Páginas legais: o funil /lp linka no consentimento e Meta/Stripe exigem acesso sem login.
  '/politica-de-privacidade',
  '/termos-de-servico',
  '/api/webhooks(.*)',
  '/api/checkout/onboarding(.*)',
  '/api/desktop-auth(.*)',
  '/desktop-auth(.*)',
  // Túnel do Sentry (tunnelRoute no next.config.js). Sem isto o clerkMiddleware
  // exige sessão e o evento de erro de quem está deslogado nunca chega.
  '/monitoring(.*)',
  // Worker da nuvem: token próprio (x-worker-token), checado por workerRoute em cada rota.
  '/api/internal(.*)',
])

export default clerkMiddleware(async (auth, req) => {
  if (isPublicRoute(req)) return

  const { userId } = await auth.protect()

  // Paywall: sem assinatura ativa só passa o que paywallDecision libera. Também cria a linha em `users`
  // se o webhook do Clerk não chegou (senão currículo/campanha quebram na FK).
  const active = await userHasActivePlan(userId, async () => {
    const u = await (await clerkClient()).users.getUser(userId)
    return (u.primaryEmailAddress ?? u.emailAddresses[0])?.emailAddress
  })
  const decision = paywallDecision(req.nextUrl.pathname, active)
  if (decision === 'redirect') return NextResponse.redirect(new URL('/planos', req.url))
  if (decision === 'deny') return NextResponse.json(SUBSCRIPTION_REQUIRED, { status: 402 })
})

export const config = {

  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
};
