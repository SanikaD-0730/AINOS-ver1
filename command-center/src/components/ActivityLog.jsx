
import { useState } from 'react'

const filters = [
  { label: 'All', value: 'all' },
  { label: 'Success', value: 'success' },
  { label: 'Warning', value: 'warning' },
  { label: 'Error', value: 'error' },
]

function ActivityLog({ activities = [], limit }) {
  const [activeFilter, setActiveFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')

  const filteredActivities = activities.filter((activity) => {
    const matchesType =
      activeFilter === 'all' || activity.type === activeFilter

    const matchesSearch = activity.message
      .toLowerCase()
      .includes(searchQuery.trim().toLowerCase())

    return matchesType && matchesSearch
  })

  const visibleActivities = filteredActivities.slice(
    0,
    limit ?? filteredActivities.length
  )

  const getCount = (filter) => {
    if (filter === 'all') {
      return activities.length
    }

    return activities.filter(
      (activity) => activity.type === filter
    ).length
  }

  return (
    <section className="activity-log" aria-label="Activity log">
      <label className="activity-search">
        <span aria-hidden="true">⌕</span>
        <input
          type="search"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Search activity messages..."
          aria-label="Search activity messages"
        />
        {searchQuery && (
          <button
            type="button"
            className="activity-search-clear"
            onClick={() => setSearchQuery('')}
            aria-label="Clear activity search"
          >
            ×
          </button>
        )}
      </label>

      <div
        className="activity-filters"
        role="group"
        aria-label="Filter activity by type"
      >
        {filters.map((filter) => (
          <button
            key={filter.value}
            type="button"
            className={`activity-filter ${
              activeFilter === filter.value ? 'active' : ''
            }`}
            onClick={() => setActiveFilter(filter.value)}
            aria-pressed={activeFilter === filter.value}
          >
            {filter.label}
            <span>{getCount(filter.value)}</span>
          </button>
        ))}
      </div>

      {visibleActivities.length === 0 ? (
        <p className="empty-state" role="status">
          {activities.length === 0
            ? 'No activity yet. Try an action to see it recorded here.'
            : 'No matching activity found. Try another search or filter.'}
        </p>
      ) : (
        <div className="activity-list" aria-live="polite">
          {visibleActivities.map((activity) => (
            <article className="activity-item" key={activity.id}>
              <span
                className={`activity-dot ${activity.type}`}
                aria-hidden="true"
              />

              <div className="activity-details">
                <p>{activity.message}</p>
                <span>{activity.time}</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

export default ActivityLog