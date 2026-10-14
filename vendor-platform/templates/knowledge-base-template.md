# <Platform> knowledge base

*Owner: <role> · Started: <date> · Updated weekly by a scheduled task (adds only, with sources)*

**How to use this document**
- Facts here are what <Vendor> stated, each with a ticket number or email date.
- Anything else is marked **Our observation**.
- Answered questions move from "Open questions" into their section.

---

## Hosting and environments
- Production and staging are separate; staging data can differ from production. Source: <Vendor>, ticket #1234, 2026-03-02
- **Our observation:** staging was last refreshed in spring; product units may be out of date there. (2026-10-08)

## Email routing
*See the email-flow map: `templates/email-flow-map.csv`.*
- Order confirmations are sent from <sender>; Reply-To is <address>. Source: <Vendor>, email 2026-10-09

## Forms → CRM
- Every website form arrives in the CRM through one mailbox, which creates a lead. Source: <CRM partner>, email 2026-09-14

## Spam protection
- A proof-of-work check is built on staging. Source: <Vendor>, ticket #1288, 2026-10-07
- **Our observation:** spam fell sharply after a honeypot field went live (our own count, July). Measure for 2–3 weeks before deciding on more development.

## Payments
- A customer can only pay with the methods ticked on their account. If none is ticked, checkout stops. Source: <Vendor>, ticket #1203, 2026-08-14

## Price lists · Search · Banners and content · Budget and ways of working · Customer support
- …

---

## Open questions to <Vendor>
- [ ] Does the minimum order quantity check also run on the server, or only in the browser? (asked 2026-10-08, ticket #1290)
- [x] ~~Which address receives the newsletter sign-up notification?~~ → answered, see Email routing (2026-10-09)

## Audit: open risks and mismatches
| # | Item | Source | Status |
|---|---|---|---|
| 1 | Two documents give different recipients for the quote form | ticket #0987 vs email 2026-09-30 | open |

## Sources (newest first)
| Date | Source | Used in |
|---|---|---|
| 2026-10-09 | <Vendor> email: full email-flow map | Email routing |
| 2026-10-07 | Ticket #1288 | Spam protection |
