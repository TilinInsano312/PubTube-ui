export { default as TimelineView } from './ui/TimelineView.vue'
export { createMockActivitySource, MockActivitySource, MOCK_ACTIVITY_EVENTS, MOCK_FOLLOW_UP_EVENT } from './api/activity-source'
export type { ActivitySource } from './api/activity-source'
export {
  EDITORIAL_ACTIVITY_TYPES,
  filterActivityGroups,
  formatActivityDate,
  getActivityDetails,
  getActivityLabel,
  projectActivityEvents,
} from './model/activity'
export type {
  ActivityDetailField,
  ActivityEnvelope,
  ActivityFilters,
  ActivityGroup,
  EditorialActivityType,
  ProjectedActivity,
  TimelineProjection,
} from './model/activity'
