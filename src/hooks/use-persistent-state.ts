import { useEffect, useState } from 'react'

/**
 * Estado persistido no localStorage — apenas para preferências de interface
 * (nunca dados de negócio). Falhas de acesso ao storage são ignoradas.
 */
export function usePersistentState<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = window.localStorage.getItem(key)
      return stored !== null ? (JSON.parse(stored) as T) : initialValue
    } catch {
      return initialValue
    }
  })

  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // Storage indisponível (modo privado, cota): mantém apenas em memória.
    }
  }, [key, value])

  return [value, setValue] as const
}
