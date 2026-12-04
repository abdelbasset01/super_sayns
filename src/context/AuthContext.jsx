import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import {
  getCurrentSessionProfile,
  getProfileById,
  getUnreadNotificationsCount,
  markAllNotificationsRead,
  markNotificationRead,
  signInWithCredentials,
  signOutSession,
  supabase,
} from '../lib/api'

const SESSION_KEY = 'ubma_r13_profile_id'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [initializing, setInitializing] = useState(true)
  const [unreadCount, setUnreadCount] = useState(0)

  const refreshUnread = useCallback(async (role) => {
    if (!role) {
      setUnreadCount(0)
      return
    }
    const count = await getUnreadNotificationsCount(role)
    setUnreadCount(count)
  }, [])

  useEffect(() => {
    let active = true
    async function restoreSession() {
      if (supabase) {
        const profile = await getCurrentSessionProfile()
        if (active && profile) {
          setUser(profile)
          await refreshUnread(profile.role)
        }
      } else {
        const savedId = sessionStorage.getItem(SESSION_KEY)
        if (savedId) {
          const profile = await getProfileById(savedId)
          if (active && profile) {
            setUser(profile)
            await refreshUnread(profile.role)
          }
        }
      }
      if (active) setInitializing(false)
    }
    restoreSession()

    let subscription = null
    if (supabase) {
      const { data } = supabase.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT' && active) {
          setUser(null)
          setUnreadCount(0)
        }
      })
      subscription = data?.subscription || null
    }

    return () => {
      active = false
      subscription?.unsubscribe()
    }
  }, [refreshUnread])

  const signIn = async (credentials) => {
    const profile = await signInWithCredentials(credentials)
    if (!supabase) {
      sessionStorage.setItem(SESSION_KEY, profile.id)
    }
    setUser(profile)
    await refreshUnread(profile.role)
    return profile
  }

  const signOut = async () => {
    sessionStorage.removeItem(SESSION_KEY)
    await signOutSession()
    setUser(null)
    setUnreadCount(0)
  }

  const markAsRead = async (id) => {
    await markNotificationRead(id)
    if (user) await refreshUnread(user.role)
  }

  const markAllAsRead = async () => {
    if (!user) return
    await markAllNotificationsRead(user.role)
    await refreshUnread(user.role)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        initializing,
        unreadCount,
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
