VERIS PRINT - SKLEP MVP

Pliki frontu:
- index.html - strona główna, katalog z API, FAQ i formularz kontaktowy,
- produkt.html - konfigurator produktu z kolorem, rozmiarem, miejscem nadruku, uploadem i tabelami,
- checkout.html - zapis zamówienia do backendu,
- status.html - publiczny podgląd statusu zamówienia,
- admin.html - panel obsługi zamówień i produktów,
- informacje.html - kontakt, O nas, Dla firm, reklamacje, regulamin i RODO,
- dtf.html - opis technologii DTF, przykłady i przygotowanie plików,
- navigation.js - wspólna nawigacja, mobile drawer, aktywne linki i filtrowanie kategorii,
- app.js, admin.js, status.js - logika frontu,
- styles.css - responsywny interfejs i mikrointerakcje.

Aktualny katalog:
- 10 baz produktowych,
- 36 pozycji kolorystycznych widocznych w katalogu jako osobne karty,
- strona produktu nadal pozwala przełączać kolor kafelkami i przyjmuje parametr URL `color`.

Backend:
- server.js - Express API, SQLite przez node:sqlite, upload plików przez Multer, sesja admina HTTP-only cookie,
- data/products.json - źródłowy katalog produktów synchronizowany do bazy przy starcie,
- data/verisprint.sqlite - baza tworzona automatycznie po starcie,
- uploads/ - pliki produkcyjne przesyłane przez konfigurator.

Shopify:
- shopify/SHOPIFY_SETUP.md - checklist konfiguracji domeny, płatności, dostaw, menu i publikacji,
- shopify/products-import.csv - import produktów do Shopify, każdy kolor jako osobny produkt,
- shopify/theme-requirements.md - brief wymagań dla szablonu Shopify,
- shopify/pages/pages-content.md - treści stron do panelu Shopify,
- shopify/theme/ - starter sekcji i snippetów Liquid do motywu Shopify.

Uruchomienie pełnego MVP:
1. Zainstaluj zależności:
   npm install
2. Uruchom backend i front statyczny:
   npm start
3. Otwórz:
   http://localhost:3000

Panel admina:
- adres: http://localhost:3000/admin.html
- hasło lokalne: verisprint-admin
- produkcyjnie ustaw własne hasło przez zmienną środowiskową ADMIN_PASSWORD.

API:
- GET /api/products
- GET /api/products/:id
- POST /api/uploads
- POST /api/orders
- GET /api/orders/:orderNumber
- POST /api/contact
- POST /admin/login
- GET /admin/orders
- PATCH /admin/orders/:id
- GET /admin/products
- POST /admin/product-images
- POST /admin/products
- PATCH /admin/products/:id

Statusy zamówień:
draft, awaiting_review, priced, awaiting_payment, paid, in_production, shipped, cancelled.

Ograniczenia:
- płatności online nie są jeszcze zintegrowane,
- panel admina jest prosty i lokalny,
- node:sqlite jest w Node 24 oznaczony jako eksperymentalny,
- brak kont klientów i automatycznych maili,
- pliki AI/EPS są zapisywane jako załączniki, ale nie są analizowane automatycznie.
