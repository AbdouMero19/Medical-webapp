import type { AppointmentStatus } from '../../../../shared/types'
import { statusLabels } from '../../lib/format'

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  return (
    <span className={`status status--${status}`}>
      <span className="status__dot" />
      {statusLabels[status]}
    </span>
  )
}
