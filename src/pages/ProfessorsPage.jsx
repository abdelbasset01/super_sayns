import { useMemo, useState } from 'react'
import { BookOpen, Eye, Mail, MapPin } from 'lucide-react'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/DataTable'
import Modal from '../components/ui/Modal'
import PageHeader from '../components/ui/PageHeader'
import Pagination from '../components/ui/Pagination'
import SearchFilterBar from '../components/ui/SearchFilterBar'
import StatusBadge from '../components/ui/StatusBadge'
import { DEPARTMENTS, PROFESSORS } from '../data/mockPeople'

const PAGE_SIZE = 7

export default function ProfessorsPage() {
  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedProfessor, setSelectedProfessor] = useState(null)

  const filteredProfessors = useMemo(() => {
    const query = search.trim().toLowerCase()
    return PROFESSORS.filter((prof) => {
      const matchesSearch =
        !query ||
        prof.name.toLowerCase().includes(query) ||
        prof.grade.toLowerCase().includes(query) ||
        prof.subjects.some((sub) => sub.toLowerCase().includes(query))
      const matchesDept =
        departmentFilter === 'all' || prof.department === departmentFilter
      return matchesSearch && matchesDept
    })
  }, [search, departmentFilter])

  const totalPages = Math.max(
    1,
    Math.ceil(filteredProfessors.length / PAGE_SIZE),
  )
  const safePage = Math.min(currentPage, totalPages)
  const paginatedProfessors = filteredProfessors.slice(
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

  const columns = [
    {
      key: 'name',
      label: 'Enseignant',
      render: (prof) => (
        <div>
          <p className="font-semibold text-[var(--color-text-primary)]">
            {prof.name}
          </p>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {prof.grade}
          </p>
        </div>
      ),
    },
    {
      key: 'department',
      label: 'Département',
      render: (prof) => (
        <span className="text-[var(--color-text-primary)]">
          {prof.department}
        </span>
      ),
    },
    {
      key: 'subjects',
      label: 'Enseignements',
      render: (prof) => (
        <div className="flex flex-wrap gap-1">
          {prof.subjects.map((sub) => (
            <span
              key={sub}
              className="rounded border border-[var(--color-border)] bg-[var(--color-bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--color-text-primary)]"
            >
              {sub}
            </span>
          ))}
        </div>
      ),
    },
    {
      key: 'load',
      label: 'Charge hebdomadaire',
      render: (prof) => {
        const loadPct = Math.round((prof.weeklyHours / prof.maxHours) * 100)
        return (
          <div className="w-32 space-y-1">
            <div className="flex justify-between text-[11px] tabular-nums">
              <span className="font-medium text-[var(--color-text-primary)]">
                {prof.weeklyHours} h
              </span>
              <span className="text-[var(--color-text-muted)]">
                / {prof.maxHours} h
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-sm bg-[var(--color-neutral-bg)]">
              <div
                className="h-full bg-[var(--color-accent)]"
                style={{ width: `${loadPct}%` }}
              />
            </div>
          </div>
        )
      },
    },
    {
      key: 'status',
      label: 'Statut',
      render: (prof) => (
        <StatusBadge
          label={prof.status}
          tone={prof.status === 'Actif' ? 'success' : 'warning'}
          dot
        />
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (prof) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={(e) => {
            e.stopPropagation()
            setSelectedProfessor(prof)
          }}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          Fiche
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Annuaire du corps enseignant"
        subtitle={`${filteredProfessors.length} enseignant${filteredProfessors.length > 1 ? 's' : ''} recensé${filteredProfessors.length > 1 ? 's' : ''} et suivi des volumes horaires.`}
      />

      <SearchFilterBar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val)
          setCurrentPage(1)
        }}
        searchPlaceholder="Rechercher par nom, grade ou enseignement..."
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

      <div className="overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-surface)]">
        <div className="[&>div]:rounded-none [&>div]:border-0">
          <DataTable
            columns={columns}
            rows={paginatedProfessors}
            minWidthClass="min-w-[740px]"
            emptyTitle="Aucun enseignant trouvé"
            emptyDescription="Aucun profil ne correspond aux filtres sélectionnés."
            onResetFilters={handleReset}
            onRowClick={(prof) => setSelectedProfessor(prof)}
          />
        </div>
        <Pagination
          currentPage={safePage}
          totalItems={filteredProfessors.length}
          pageSize={PAGE_SIZE}
          onPageChange={setCurrentPage}
        />
      </div>

      <Modal
        isOpen={Boolean(selectedProfessor)}
        onClose={() => setSelectedProfessor(null)}
        title={selectedProfessor ? selectedProfessor.name : ''}
        subtitle={
          selectedProfessor
            ? `${selectedProfessor.grade} • Département ${selectedProfessor.department}`
            : ''
        }
      >
        {selectedProfessor && (
          <div className="space-y-4 text-xs">
            <dl className="space-y-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg-subtle)] p-3.5">
              <div className="flex items-center gap-2 text-[var(--color-text-primary)]">
                <Mail className="h-4 w-4 text-[var(--color-text-muted)]" aria-hidden="true" />
                <span>{selectedProfessor.email}</span>
              </div>
              <div className="flex items-center gap-2 text-[var(--color-text-primary)]">
                <MapPin className="h-4 w-4 text-[var(--color-text-muted)]" aria-hidden="true" />
                <span>
                  Bâtiment principal : {selectedProfessor.preferredBuilding}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[var(--color-text-primary)]">
                <BookOpen className="h-4 w-4 text-[var(--color-text-muted)]" aria-hidden="true" />
                <span>
                  Charge hebdomadaire :{' '}
                  <strong className="tabular-nums">
                    {selectedProfessor.weeklyHours} h /{' '}
                    {selectedProfessor.maxHours} h
                  </strong>
                </span>
              </div>
            </dl>

            <div>
              <h3 className="font-medium text-[var(--color-text-secondary)]">
                Unités d’enseignement assurées
              </h3>
              <ul className="mt-2 space-y-1.5">
                {selectedProfessor.subjects.map((sub) => (
                  <li
                    key={sub}
                    className="rounded-md border border-[var(--color-border)] px-3 py-2 font-medium text-[var(--color-text-primary)]"
                  >
                    {sub}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
