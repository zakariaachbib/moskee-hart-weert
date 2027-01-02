Non-superadmin education administrators see only Leerlingen & contacten and Leerling-aanmeldingen; keep navigation and route gating aligned so hidden pages cannot be opened via direct links.
Education directory and registration changes are captured by database triggers, not browser calls, so edits through every client path leave a trustworthy trail; only mosque superadmins may read the audit trail.
Sort education classes through the shared Arabic-label comparator so preparatory أ and ب precede grades 1–6 even when labels have different prefixes.
Convert-committee access is per tenant via convert_committee_members + is_convert_committee(); files live under <tenant_id>/ in the private convert-certificates bucket so storage RLS can scope by folder.
Expose the convert-committee workspace as its own superadmin route instead of nesting it inside the sermon uploader, so education access does not hide it.
Normalize sermon text with the shared sermonText helper at entry and rendering so pasted Markdown headings never leak into generated PDFs.
Store optional crowdfunding campaign content in the project record and edit it in project management; render through the shared campaign page while preserving the legacy layout and Mollie donation flow for existing projects.
Sort campaign cost overviews through sortedCampaignBudget without mutating stored content so project-management ordering stays independent of public presentation.
Resolve campaign photos through the shared campaignImages helper and render auto-rotation through CampaignSlideshow so campaign and listing imagery stay consistent while honoring newly edited galleries.
Settle crowdfunding payments atomically through a service-role-only function so repeated webhooks never count a donation twice; return pages must read stored payment status, not trust URL flags.
Give campaign and membership links their own social preview through the capped build-time campaignShareHtml plugin, which writes static HTML per selected route; crawlers don't run JavaScript and the app has no server rendering.

Serve the supplied standalone display HTML from public without the React layout; retain its noindex metadata and existing live data source so the display stays independent of site navigation.

Public form tables validate inserts in their row-level policies (required fields, length limits, staff-only fields left at defaults) and tables without a public form have no public insert policy, so direct API calls cannot bypass the forms; keep form limits within the policy limits.
Access is enforced server-side: role helpers answer only about the caller and ignore deactivated accounts, triggers set authorship/dates/approval/quiz scores, and paid or privileged edge functions use `_shared/authorize.ts`, because browser values can be forged.
