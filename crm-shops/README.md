# Manashops Customers tab (free CRM, phase 1)
Not live until Dinesh says yes. Order: 1) apply `20261207_shop_customers.sql` to Supabase "shops-platform"; 2) merge this PR into `manashops-site` and deploy.
Each shop owner sees only their own shop's customers (all functions check the owner session token via `_shop_id`).
Undo: revert, then `20261207_shop_customers_down.sql` (removes notes and follow-ups only).
