import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/api'
import SplashScreen from './SplashScreen'

const SPLASH_KEY = 'qaa.splash.seen'
const MIN_SPLASH_MS = 600
const MAX_SPLASH_MS = 800

function hasSeenSplash() {
  try {
    return window.sessionStorage.getItem(SPLASH_KEY) === '1'
  } catch {
    return false
  }
}

function markSplashSeen() {
  try {
    window.sessionStorage.setItem(SPLASH_KEY, '1')
  } catch {
    // Storage can be unavailable (private mode); the splash still runs once
    // per mount, which is enough for the current navigation.
  }
}

function wait(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export default function SplashGate({ children }) {
  const navigate = useNavigate()
  const [showSplash, setShowSplash] = useState(() => !hasSeenSplash())

  useEffect(() => {
    if (!showSplash) return undefined

    markSplashSeen()
    let active = true

    // The Supabase session check runs in parallel with the minimum display
    // time. The 800 ms cap keeps the first screen within the 1.5 s budget.
    const sessionCheck = supabase.auth
      .getSession()
      .then(({ data }) => Boolean(data?.session))
      .catch(() => false)

    Promise.all([
      Promise.race([sessionCheck, wait(MAX_SPLASH_MS).then(() => false)]),
      wait(MIN_SPLASH_MS),
    ]).then(([hasSession]) => {
      if (!active) return
      setShowSplash(false)
      navigate(hasSession ? '/' : '/connexion', { replace: true })
    })

    return () => {
      active = false
    }
  }, [showSplash, navigate])

  if (showSplash) {
    return <SplashScreen />
  }

  return children
}
