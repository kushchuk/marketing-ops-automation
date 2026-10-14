# 1. A knowledge base for a platform someone else built

## The situation

The company website and B2B webstore were built and are run by an external agency. Nobody in-house had the code, and much of the setup knowledge left with the previous owner. What was left was scattered:
- about 600 agency tickets over 10 years, in another language;
- email threads;
- people's memories.

Every support or Sales question became a new ticket, at the agency's hourly rate.

## The rules

1. **Record only what the vendor states, with its source.** Every fact cites a ticket number or an email date.
2. **Label everything else.** An inference, a test result or a hunch goes under **"Our observation"**, never mixed with vendor facts.
3. **Open questions are tracked until answered.** They live in one list, "Open questions to the vendor". When an answer arrives, the question is ticked and the answer moves into its topic section, with its source.
4. **Sources table, newest first.** One row per ticket or email used.
5. **Never delete what someone else wrote.** Add beside it, with a date.
6. **Audit against the originals.** Re-read a sample of claims in the original language and count the corrections.

## The structure

See [`templates/knowledge-base-template.md`](../templates/knowledge-base-template.md):

```
1. How to use this document (the rules above, in three lines)
2. Topic sections: hosting · email routing · forms → CRM · spam protection · payments ·
   price lists · search · banners and content · budget and ways of working · customer support
3. Open questions to the vendor
4. Audit: open risks and mismatches
5. Sources (newest first)
Tab 2: Ticket archive (one line per old ticket, translated, with its number)
```

## The audit

On the real knowledge base, **52 archive claims were re-read in the original language:**
- 46 matched;
- 3 had a date or wording fixed;
- 3 were wrong and were corrected.

The audit also produced a list of **23 open risks and mismatches**: things the documents contradict, or that nobody can confirm.

**Why audit at all:** a summary written by AI from 600 tickets reads confidently, whether or not every line is right. A counted sample tells you how much to trust it.

## Keeping it current

A weekly scheduled AI task reads the vendor's new ticket notifications and emails. It adds new facts to the right sections with sources, ticks answered questions, and lists any change that affects the customer-support guide. See [`prompts/weekly-kb-update.md`](../prompts/weekly-kb-update.md).

**Guardrails:**
- it edits only the knowledge base;
- it never replies, never comments on tickets, and never edits the support guide;
- it lists support-guide changes for a person to make.

## From repeated answers to a support guide

Sales brought the same webstore questions back again and again. In one region's mailbox over eight months:
- **about 17 support threads;**
- the same address problem diagnosed in **at least 4** of them;
- the same payment-setting answer given **at least 6 times** across 5 threads.

**One of those cases went to the developers as a billed ticket.** The cause turned out to be an account setting, which the guide now covers.

**The rule:** every answer given twice becomes a guide step. After the update, a sales colleague wrote that the instructions are clear and registration is straightforward to manage.
