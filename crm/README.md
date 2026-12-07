# Customers tab (free WhatsApp CRM, phase 1)

Nothing here is live until Dinesh says yes. Steps, in order:
1. Apply `20261207_customers.sql` in Supabase (adds 2 tables + owner functions; orders untouched).
2. Merge the PR (Orders app gets the Customers tab).

Undo: revert the merge, then `20261207_customers_down.sql` (removes saved notes and follow-ups only).
Profiles come from existing orders (by phone). WhatsApp buttons only open a chat with a typed message; nothing is sent automatically.
