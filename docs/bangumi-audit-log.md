# Admin audit history

## Dashboard

`/admin` opens **管理概览**. Its **最近操作日志** panel shows the ten newest
operations across all administrators, including operations unrelated to a
bangumi. Refresh fetches the latest ten summaries; **查看详情** uses the same
read-only dialog as the bangumi history.

The dashboard loads three panels independently through the same-origin proxy:

- `GET /api/v2/admin/audit?offset=0&limit=10&sort=desc&includeDetails=false`
- `GET /api/v2/admin/dashboard/on-air?type=anime` (or `real`) compares the
  provider's airing titles with the local library. Each row shows the cover,
  original and Chinese titles, and start date from the provider's `publicTime`
  when available. Rows are newest first by `publicTime`, with undated titles
  last. Filter by **已添加** or **未添加**; added titles link to the local editor.
- `GET /api/v2/admin/dashboard/overdue` lists titles with missing downloads
  past a resource group's threshold across the non-deleted library.
  **有维护者** groups titles by maintainer, showing the stored ID when a name
  is unavailable. **无维护者** shows only unassigned (**System**) titles.
  Each tab counts titles, not resource groups.

For a missing title, **预览** opens the same detail view used by the add dialog,
including the synopsis. Closing it does not add anything. **添加番组** submits
`POST /api/v2/admin/bangumi?itemId=...` with the provider ID and opens the
editor using the returned local ID. On failure the preview stays open and
shows the error.

The two dashboard endpoints require the matching `mira-streaming-platform`
deployment. **新番管理** remains at `/admin/bangumi`.

## Bangumi history

The administration bangumi-detail page has an **操作日志** tab. Opening a
bangumi initially shows its existing overview; no audit request is made until
the audit tab is active. Leaving the tab cancels pending requests.

The table shows timestamp, current actor name (or stored account ID), action,
and summary. Pages contain 20 records in newest-first order. Refresh reloads the
current page. API failures display an error and a retry button, separately from
the empty-history message.

**查看详情** opens a read-only dialog and loads that log's detail endpoint on
demand. The dialog includes primary resource identity, associated bangumi IDs,
and the available change fields, counts, status, or partial-deletion steps.
Missing or privacy-omitted details are explained; expired logs can no longer be
retrieved. Close with the button or Escape.

API calls use the existing same-origin streaming-platform proxy:

- `GET /api/v2/admin/audit?bangumiId=...&offset=...&limit=20&sort=desc&includeDetails=false`
- `GET /api/v2/admin/audit/:id`

History covers the retained year and includes related episode/resource-group/
video-file operations. Actor information is current, not a historical account
snapshot. The server intentionally does not retain every changed value, and the
UI does not attempt to reconstruct missing before/after values.
