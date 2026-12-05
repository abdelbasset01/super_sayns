import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import {
  fetchUserProfile,
  getUnreadNotificationsCount,
  markAllNotificationsRead,
  markNotificationRead,
  setSessionExpiredHandler,
  signInWithCredentials,
  signOutSession,
  supabase,
} from '../lib/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [initializing, setInitializing] = useState(true)
  const [unreadCount, setUnreadCount] = useState(0)
  const [authNotice, setAuthNotice] = useState('')

  const manualSignOutRef = useRef(false)
  // Tracks whether a profile was actually loaded in this tab. Supabase also
  // emits SIGNED_OUT while discarding a stale token on startup; that must not
  // be reported as an expired session on the login page.
  const authenticatedRef = useRef(false)

  const refreshUnread = useCallback(async (role) => {
    if (!role) {
      setUnreadCount(0)
      return
    }
    const count = await getUnreadNotificationsCount()
    setUnreadCount(count)
  }, [])

  useEffect(() => {
    setSessionExpiredHandler((message) => {
      authenticatedRef.current = false
      setUser(null)
      setUnreadCount(0)
      setAuthNotice(message || 'Session expirée, veuillez vous reconnecter')
    })
    return () => setSessionExpiredHandler(null)
  }, [])

  useEffect(() => {
    let active = true

    async function restoreSession() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession()

        if (active && session?.user) {
          try {
            const profile = await fetchUserProfile(session.user)
            if (active && profile) {
              authenticatedRef.current = true
              setUser(profile)
              await refreshUnread(profile.role)
            }
          } catch (err) {
            if (active) {
              authenticatedRef.current = false
              setUser(null)
              setAuthNotice(err.message)
            }
          }
        }
      } finally {
        if (active) setInitializing(false)
      }
    }

    restoreSession()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!active) return

      if (event === 'SIGNED_OUT' || !session?.user) {
        const wasAuthenticated = authenticatedRef.current
        authenticatedRef.current = false
        setUser(null)
        setUnreadCount(0)
        // Only warn about an expired session if the user was signed in here.
        // A stale token dropped during startup should not show this message.
        if (!manualSignOutRef.current && event === 'SIGNED_OUT' && wasAuthenticated) {
          setAuthNotice('Session expirée, veuillez vous reconnecter')
        }
        manualSignOutRef.current = false
        return
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        try {
          const profile = await fetchUserProfile(session.user)
          if (active && profile) {
            authenticatedRef.current = true
            setUser(profile)
            await refreshUnread(profile.role)
          }
        } catch (err) {
          if (active) {
            authenticatedRef.current = false
            setUser(null)
            setAuthNotice(err.message)
          }
        }
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [refreshUnread])

  const signIn = async (credentials) => {
    setAuthNotice('')
    const profile = await signInWithCredentials(credentials)
    authenticatedRef.current = true
    setUser(profile)
    await refreshUnread(profile.role)
    return profile
  }

  const signOut = async () => {
    manualSignOutRef.current = true
    authenticatedRef.current = false
    setAuthNotice('')
    await signOutSession()
    setUser(null)
    setUnreadCount(0)
  }

  const clearAuthNotice = () => setAuthNotice('')

  const markAsRead = async (id) => {
    await markNotificationRead(id)
    if (user) await refreshUnread(user.role)
  }

  const markAllAsRead = async () => {
    if (!user) return
    await markAllNotificationsRead()
    await refreshUnread(user.role)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        initializing,
        unreadCount,
        authNotice,
        clearAuthNotice,
        signIn,
        signOut,
        refreshUnread,
        markAsRead,
        markAllAsRead,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth doit être utilisé dans AuthProvider.')
  }
  return ctx
}
