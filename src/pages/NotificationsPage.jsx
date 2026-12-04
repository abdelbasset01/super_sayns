import { useCallback, useEffect, useState } from 'react'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import PageHeader from '../components/ui/PageHeader'
import StatusBadge from '../components/ui/StatusBadge'
import { useAuth } from '../context/AuthContext'
import { getNotificationsForRole } from '../lib/api'

export default function NotificationsPage() {
  const { user, unreadCount, markAsRead, markAllAsRead } = useAuth()
  const [items, setItems] = useState([])

  const loadNotifications = useCallback(async () => {
    if (!user?.role) return
    const rows = await getNotificationsForRole(user.role)
    setItems(rows)
  }, [user?.role])

  useEffect(() => {
    let active = true
    if (user?.role) {
      getNotificationsForRole(user.role).then((rows) => {
        if (active) setItems(rows)
      })
    }
    return () => {
      active = false
    }
  }, [user?.role])

  const handleMarkRead = async (id) => {
    await markAsRead(id)
    await loadNotifications()
  }

  const handleMarkAll = async () => {
    await markAllAsRead()
    await loadNotifications()
  }

  const columns = [
    {
      key: 'status',
      label: 'État',
      render: (item) => (
        <StatusBadge
          label={item.read ? 'Lue' : 'Non lue'}
          tone={item.read ? 'neutral' : 'warning'}
        />
      ),
    },
    {
      key: 'title',
      label: 'Message',
      render: (item) => (
        <div>
          <p className="font-medium text-[var(--color-text-primary)]">
            {item.title}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {item.message}
          </p>
        </div>
      ),
    },
    {
      key: 'created_at',
      label: 'Date',
      render: (item) => (
        <span className="whitespace-nowrap text-[var(--color-text-secondary)]">
          {item.created_at}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Action',
      align: 'right',
      render: (item) =>
        item.read ? (
          <span className="text-[11px] text-[var(--color-text-muted)]">
            Consultée
          </span>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleMarkRead(item.id)}
          >
            Marquer comme lue
          </Button>
        ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Notifications"
        subtitle={`${unreadCount} notification${unreadCount > 1 ? 's' : ''} non lue${unreadCount > 1 ? 's' : ''}.`}
        actions={
          <Button
            variant="secondary"
            size="sm"
            disabled={unreadCount === 0}
            onClick={handleMarkAll}
          >
            Tout marquer comme lu
          </Button>
        }
      />

      <DataTable
        columns={columns}
        rows={items}
        minWidthClass="min-w-[600px]"
        emptyTitle="Aucune notification"
        emptyDescription="Vous n’avez aucune notification enregistrée."
      />
    </div>
  )
}
