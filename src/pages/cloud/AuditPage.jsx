import React, { useState } from 'react'
import { Box, Tab, Tabs } from '@mui/material'
import PageScaffold from '../../components/shared/PageScaffold'
import { useAuth } from '../../auth/useAuth'
import { cloudCapabilities } from '../../auth/rolePermissions'
import ActivityTab from './audit/ActivityTab'
import PrivacyTab from './audit/PrivacyTab'
import RetentionTab from './audit/RetentionTab'
import SupportAccessTab from './audit/SupportAccessTab'
import FeaturesTab from './audit/FeaturesTab'

const TABS = [
  { id: 'activity', label: 'Activity', view: () => <ActivityTab /> },
  { id: 'support', label: 'Support access', view: () => <SupportAccessTab /> },
  { id: 'retention', label: 'Retention', view: (caps) => <RetentionTab canEdit={caps.cloudAdmin} /> },
  { id: 'privacy', label: 'Privacy requests', cloudAdmin: true, view: () => <PrivacyTab /> },
  { id: 'features', label: 'Features', cloudAdmin: true, view: () => <FeaturesTab /> },
]

/** FR-SW-SVC-015: the audit log and the privacy work around it. */
export default function AuditPage() {
  const { user } = useAuth()
  const caps = cloudCapabilities(user)
  const tabs = TABS.filter((tab) => !tab.cloudAdmin || caps.cloudAdmin)
  const [open, setOpen] = useState('activity')
  const current = tabs.find((tab) => tab.id === open) || tabs[0]
  return (
    <PageScaffold title="Audit & Privacy" category="Administration" description="Who did what, who could read your records, and how long records are kept.">
      <Tabs
        value={current.id} onChange={(_event, next) => setOpen(next)} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile
        aria-label="Audit sections" sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
      >
        {tabs.map((tab) => (
          <Tab
            key={tab.id} value={tab.id} label={tab.label} id={`audit-tab-${tab.id}`} aria-controls="audit-panel"
            data-testid={`audit-tab-${tab.id}`} sx={{ textTransform: 'none', minHeight: 48 }}
          />
        ))}
      </Tabs>
      <Box role="tabpanel" id="audit-panel" aria-labelledby={`audit-tab-${current.id}`} data-testid="audit-page">
        {current.view(caps)}
      </Box>
    </PageScaffold>
  )
}
