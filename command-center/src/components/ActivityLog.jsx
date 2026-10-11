
function ActivityLog({ activities, limit }) {
  const visibleActivities = activities.slice(
    0,
    limit ?? activities.length
  )

  if (visibleActivities.length === 0) {
    return (
      <p className="empty-state">
        No activity yet. Try an action to see it recorded here.
      </p>
    )
  }

  return (
    <div className="activity-list">
      {visibleActivities.map((activity) => (
        <article className="activity-item" key={activity.id}>
          <span
            className={`activity-dot ${activity.type}`}
          />

          <div className="activity-details">
            <p>{activity.message}</p>
            <span>{activity.time}</span>
          </div>
        </article>
      ))}
    </div>
  )
}

export default ActivityLog