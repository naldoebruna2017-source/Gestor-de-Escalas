/**
 * Notificações push no navegador (Web Push + service worker em /sw.js).
 *
 * O aparelho só é inscrito por ação explícita do usuário (botão no sino): o
 * navegador pede a permissão e a inscrição é gravada no banco pela RPC
 * register_push_subscription. A chave privada VAPID nunca chega ao navegador.
 */
import { envResult } from '@/lib/env'
import { AppError } from '@/lib/errors'

export type PushSupport =
  | 'supported'
  /** Sem chave VAPID configurada: recurso desativado. */
  | 'disabled'
  /** iPhone/iPad fora do app instalado: precisa "Adicionar à Tela de Início". */
  | 'ios-needs-install'
  | 'unsupported'

export function vapidPublicKey(): string | undefined {
  return envResult.ok ? envResult.env.vapidPublicKey : undefined
}

export function isIos(userAgent = navigator.userAgent): boolean {
  return (
    /iPad|iPhone|iPod/.test(userAgent) ||
    // iPadOS se apresenta como Mac com tela sensível ao toque.
    (/Macintosh/.test(userAgent) &&
      typeof navigator !== 'undefined' &&
      navigator.maxTouchPoints > 1)
  )
}

export function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function getPushSupport(): PushSupport {
  if (!vapidPublicKey()) return 'disabled'
  const hasApis =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  if (isIos() && !isStandalone()) return 'ios-needs-install'
  return hasApis ? 'supported' : 'unsupported'
}

/** Converte a chave pública VAPID (base64url) para o formato do PushManager. */
export function urlBase64ToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (value.length % 4)) % 4)
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const output = new Uint8Array(new ArrayBuffer(raw.length))
  for (let index = 0; index < raw.length; index += 1) output[index] = raw.charCodeAt(index)
  return output
}

/** Registra o service worker (somente em produção e com push configurado). */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !vapidPublicKey() || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Sem service worker o app funciona normalmente; só não recebe push.
    })
  })
}

async function readyRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/')
  if (!existing) await navigator.serviceWorker.register('/sw.js', { scope: '/' })
  return navigator.serviceWorker.ready
}

/** Inscrição atual deste aparelho (null se não inscrito ou sem suporte). */
export async function getCurrentSubscription(): Promise<PushSubscription | null> {
  if (getPushSupport() !== 'supported') return null
  const registration = await navigator.serviceWorker.getRegistration('/')
  return (await registration?.pushManager.getSubscription()) ?? null
}

export type SubscriptionKeys = { endpoint: string; p256dh: string; auth: string }

export function subscriptionKeys(subscription: PushSubscription): SubscriptionKeys {
  const json = subscription.toJSON()
  return {
    endpoint: subscription.endpoint,
    p256dh: json.keys?.p256dh ?? '',
    auth: json.keys?.auth ?? '',
  }
}

/**
 * Pede a permissão e inscreve o aparelho no serviço de push do navegador.
 * Lança erro com mensagem para o usuário se a permissão for negada.
 */
export async function subscribeThisDevice(): Promise<SubscriptionKeys> {
  const key = vapidPublicKey()
  if (!key || getPushSupport() !== 'supported') {
    throw new AppError('Este navegador não aceita notificações.')
  }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new AppError(
      'A permissão de notificações foi negada. Libere nas configurações do navegador e tente de novo.',
    )
  }
  const registration = await readyRegistration()
  const current = await registration.pushManager.getSubscription()
  const subscription =
    current ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key),
    }))
  return subscriptionKeys(subscription)
}

/** Cancela a inscrição local do aparelho; devolve o endpoint cancelado. */
export async function unsubscribeThisDevice(): Promise<string | null> {
  const subscription = await getCurrentSubscription()
  if (!subscription) return null
  const endpoint = subscription.endpoint
  await subscription.unsubscribe().catch(() => false)
  return endpoint
}
