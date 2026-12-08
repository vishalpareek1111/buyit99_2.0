# BUYIT99 — Working COD Store

A full-stack starter store with a responsive storefront, guest checkout, Cash on Delivery orders, SQLite persistence, and a separate admin panel.

## Run locally

1. Install Node.js 20 or newer.
2. In this folder run `npm install`.
3. Copy `.env.example` to `.env` and change `SESSION_SECRET`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD`.
4. Run `npm start`.
5. Open `http://localhost:3000` (store) and `http://localhost:3000/admin` (admin).

The database is created at `data/buyit99.sqlite` on first run. Starter products are sample catalogue entries; replace them with real product details, images, prices and stock before accepting customers.

## Before public launch

- Deploy on a Node.js host with persistent disk storage (SQLite file must persist), or migrate the database to managed PostgreSQL for multi-instance hosting.
- Set a long random `SESSION_SECRET`, strong admin password, and `NODE_ENV=production`; use HTTPS.
- Configure a real support email, shipping policy, return/refund policy, privacy policy, terms, and business contact details.
- Confirm COD serviceability, shipping charges, inventory, packaging, tax invoices and courier integration with your logistics provider.
- Add CSRF protection and a production-grade session store (the default in-memory session store is for local testing only).
- Order tracking, customer notifications (SMS/WhatsApp/email), courier integration and automated returns are not integrated yet.

## Included

- Product browsing, search, category filters, price-tier shortcuts, sorting and cart.
- Guest checkout; no customer account required.
- Server-side product price and stock validation; COD order creation and stock decrement.
- Admin authentication, order listing/status updates, product creation and product visibility controls.
- Basic request rate limits on checkout and admin login.
