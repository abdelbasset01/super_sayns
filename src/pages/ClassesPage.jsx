import { useMemo, useState } from 'react'
import { Eye } from 'lucide-react'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import Pagination from '../components/ui/Pagination'
import SearchFilterBar from '../components/ui/SearchFilterBar'
import StatusBadge from '../components/ui/StatusBadge'
import { DEPARTMENTS, STUDENT_CLASSES } from '../data/mockPeople'
import { TIMETABLE_SESSIONS, WEEK_DAYS } from '../data/mockSchedule'

const PAGE_SIZE = 7

export default function ClassesPage() {
  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedClass, setSelectedClass] = useState(null)

  const filteredClasses = useMemo(() => {
    const query = search.trim().toLowerCase()
    return STUDENT_CLASSES.filter((cls) => {
      const matchesSearch =
        !query ||
        cls.code.toLowerCase().includes(query) ||
        cls.name.toLowerCase().includes(query) ||
        cls.delegate.toLowerCase().includes(query)
      const matchesDept =
        departmentFilter === 'all' || cls.department === departmentFilter
      return matchesSearch && matchesDept
    })
  }, [search, departmentFilter])

  const totalPages = Math.max(1, Math.ceil(filteredClasses.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedClasses = filteredClasses.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  const hasActiveFilters =
    Boolean(search.trim()) || departmentFilter !== 'all'

  const handleReset = () => {
    setSearch('')
    setDepartmentFilter('all')
    setCurrentPage(1)
  }

  const classSessions = useMemo(() => {
    if (!selectedClass) return []
    return TIMETABLE_SESSIONS.filter(
      (ses) =>
        ses.classGroup.includes(selectedClass.code) ||
        (selectedClass.code.startsWith('L3-INFO') &&
          ses.classGroup.includes('L3-INFO-G1 & G2')),
    )
  }, [selectedClass])

  const columns = [
    {
      key: 'code',
      label: 'Code groupe',
      render: (cls) => (
        <span className="font-mono font-semibold text-[var(--color-navy)]">
          {cls.code}
        </span>
      ),
    },
    {
      key: 'name',
      label: 'Intitulé de la promotion',
      render: (cls) => (
        <div>
          <p className="font-medium text-[var(--color-text-primary)]">
            {cls.name}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            Délégué : {cls.delegate}
          </p>
        </div>
      ),
    },
    {
      key: 'level',
      label: 'Niveau',
      render: (cls) => <StatusBadge label={cls.level} tone="navy" />,
    },
    {
      key: 'department',
      label: 'Département',
      render: (cls) => (
        <span className="text-[var(--color-text-primary)]">
          {cls.department}
        </span>
      ),
    },
    {
      key: 'headcount',
      label: 'Effectif',
      render: (cls) => (
        <span className="font-semibold tabular-nums text-[var(--color-text-primary)]">
          {cls.headcount} étudiants
        </span>
      ),
    },
    {
      key: 'mainBuilding',
      label: 'Bâtiment principal',
      render: (cls) => (
        <span className="text-[var(--color-text-secondary)]">
          {cls.mainBuilding}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (cls) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={(e) => {
            e.stopPropagation()
            setSelectedClass(cls)
          }}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          Planning
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Classes et groupes étudiants"
        subtitle={`${filteredClasses.length} groupe${filteredClasses.length > 1 ? 's' : ''} suivi${filteredClasses.length > 1 ? 's' : ''} pour le contrôle d’adéquation capacité / salle.`}
      />

      <SearchFilterBar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val)
          setCurrentPage(1)
        }}
        searchPlaceholder="Rechercher par code, filière ou délégué..."
        hasActiveFilters={hasActiveFilters}
        onReset={handleReset}
        filters={[
          {
            id: 'department',
            label: 'Filtrer par département',
            value: departmentFilter,
            onChange: (val) => {
              setDepartmentFilter(val)
              setCurrentPage(1)
            },
            options: [
              { value: 'all', label: 'Tous les départements' },
              ...DEPARTMENTS.map((d) => ({ value: d, label: d })),
            ],
          },
        ]}
      />

      <div className="overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-bg-surface)]">
        <div className="[&>div]:rounded-none [&>div]:border-0">
          <DataTable
            columns={columns}
            rows={paginatedClasses}
            minWidthClass="min-w-[800px]"
            emptyTitle="Aucune classe trouvée"
            emptyDescription="Aucun groupe étudiant ne correspond aux critères saisis."
            onResetFilters={handleReset}
            onRowClick={(cls) => setSelectedClass(cls)}
          />
        </div>
        <Pagination
          currentPage={safePage}
          totalItems={filteredClasses.length}
          pageSize={PAGE_SIZE}
          onPageChange={setCurrentPage}
        />
      </div>

      <Modal
        isOpen={Boolean(selectedClass)}
        onClose={() => setSelectedClass(null)}
        title={
          selectedClass ? `${selectedClass.code} — ${selectedClass.name}` : ''
        }
        subtitle={
          selectedClass
            ? `Effectif : ${selectedClass.headcount} étudiants • Délégué : ${selectedClass.delegate}`
            : ''
        }
      >
        {selectedClass && (
          <div className="space-y-4 text-xs">
            <dl className="grid grid-cols-2 gap-3">
              <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3">
                <dt className="text-[var(--color-text-muted)]">Département</dt>
                <dd className="mt-0.5 font-semibold text-[var(--color-text-primary)]">
                  {selectedClass.department}
                </dd>
              </div>
              <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3">
                <dt className="text-[var(--color-text-muted)]">
                  Bâtiment principal
                </dt>
                <dd className="mt-0.5 font-semibold text-[var(--color-text-primary)]">
                  {selectedClass.mainBuilding}
                </dd>
              </div>
            </dl>

            <div>
              <h3 className="font-medium text-[var(--color-text-secondary)]">
                Séances hebdomadaires repérées ({classSessions.length})
              </h3>
              {classSessions.length === 0 ? (
                <p className="mt-2 rounded-md border border-dashed border-[var(--color-border)] p-3 text-[var(--color-text-secondary)]">
                  Aucune séance assignée dans l’extrait de planning courant.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-[var(--color-border)] rounded-md border border-[var(--color-border)]">
                  {classSessions.map((ses) => {
                    const dayLabel =
                      WEEK_DAYS.find((d) => d.id === ses.day)?.label || ses.day
                    return (
                      <li
                        key={ses.id}
                        className="flex items-center justify-between gap-2 px-3 py-2.5"
                      >
                        <div>
                          <p className="font-semibold text-[var(--color-text-primary)]">
                            {ses.subject}
                          </p>
                          <p className="text-[11px] text-[var(--color-text-secondary)]">
                            {dayLabel} • {ses.slot} • {ses.professor}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-semibold text-[var(--color-navy)]">
                          {ses.roomCode}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
