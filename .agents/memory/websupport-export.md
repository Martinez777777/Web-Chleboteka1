---
name: Websupport export architecture
description: Deployment target and preview-storage split for the Chlebotéka website.
---

**Rule:** Keep the production export self-hosted on Websupport with PHP/PDO and MySQL or MariaDB; use SQLite only for the local Replit preview.

**Why:** The user requested an uploadable ZIP for Websupport and said the hosting database is probably MySQL or MariaDB.

**How to apply:** Keep the production configuration and SQL schema aligned with MySQL/MariaDB. Never include database credentials or the local SQLite preview file in the export.
