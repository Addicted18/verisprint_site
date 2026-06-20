# Veris Print - konfiguracja Shopify

Ten folder jest pakietem wdrożeniowym pod istniejący sklep Shopify. Lokalny projekt pozostaje demo/MVP, a Shopify będzie warstwą produkcyjną dla sprzedaży.

## 1. Domena

Na podstawie oficjalnej dokumentacji Shopify dla domen zewnętrznych:

- `A` dla domeny głównej: `23.227.38.65`
- `AAAA` dla domeny głównej: `2620:0127:f00f:5::`
- `CNAME` dla `www`: `shops.myshopify.com.`
- usuń nadmiarowe rekordy `A` i `AAAA`, jeśli kierują domenę gdzie indziej,
- zostaw domyślny TTL u operatora domeny,
- po zmianie DNS w Shopify przejdź do `Settings > Domains > Connect existing domain`,
- po poprawnej weryfikacji ustaw domenę jako primary domain,
- propagacja DNS i SSL może potrwać do 48 godzin.

Źródła Shopify:
- https://help.shopify.com/en/manual/domains/add-a-domain/connecting-domains/connect-domain-manual
- https://help.shopify.com/en/manual/domains/troubleshoot-issues-with-domains

## 2. Produkty

Plik importu: `shopify/products-import.csv`.

Założenie importu:
- każdy kolor produktu jest osobnym produktem Shopify,
- rozmiar jest wariantem w ramach danego koloru,
- lokalne demo pokazuje ten sam kierunek w katalogu: każdy kolor renderuje się jako osobna karta prowadząca do konfiguratora z prewybranym kolorem,
- produkty mają tag `wymaga-konfiguratora`, bo upload pliku i miejsce nadruku wymagają konfiguratora lub pól line-item,
- ceny w CSV są cenami startowymi z pierwszego progu lokalnego katalogu,
- pola zdjęć w CSV są puste, bo Shopify wymaga publicznych URL-i obrazów albo uploadu zdjęć w panelu.

Po imporcie:
- dodaj zdjęcia produktowe lub mockupy do każdego produktu,
- dodaj kolekcje automatyczne po typie produktu: Koszulki, Koszulki damskie, Polary, Bluzy z kapturem, Bluzy bez kaptura, Czapki, Fartuchy kuchenne,
- dodaj opcjonalne kolekcje: Polo, Torby, Koszulki dziecięce,
- w opisach zachowaj sekcje: gramatura, skład, pielęgnacja, miejsca nadruku, wymagania pliku.

## 3. Płatności

Docelowe metody:
- BLIK,
- karta płatnicza,
- szybkie przelewy,
- Apple Pay,
- Google Pay,
- proforma / przelew ręczny dla zamówień B2B po wycenie.

Nie uruchamiać płatności za pobraniem.

Przed publikacją wybierz i skonfiguruj operatora płatności w `Settings > Payments`. Operator musi realnie obsługiwać metody wymagane dla Polski i być dostępny w aktualnym panelu Shopify. Do czasu wyboru operatora sklep powinien obsługiwać zamówienia B2B jako wycenę/proformę.

## 4. Dostawa

Docelowe metody:
- Paczkomaty InPost,
- kurier InPost,
- DHL,
- DPD.

Reguła promocyjna:
- darmowa dostawa od `1000 zł`.

Konfiguracja:
- `Settings > Shipping and delivery`,
- dodaj stawki dla Polski,
- dodaj stawkę `0 zł` dla koszyka od `1000 zł`,
- jeśli ma być wybór Paczkomatu na mapie, potrzebna będzie integracja aplikacji przewoźnika lub checkout app zgodna z Shopify.

## 5. Menu i strony

Menu główne:
- Sklep,
- Koszulki,
- Koszulki damskie,
- Polary,
- Bluzy z kapturem,
- Bluzy bez kaptura,
- Czapki,
- Fartuchy kuchenne,
- DTF,
- Dla firm,
- Kontakt.

Stopka:
- Kontakt,
- O nas,
- Dla firm,
- Polityka prywatności / RODO,
- Zwroty i reklamacje,
- Regulamin sklepu,
- linki do social media po założeniu profili.

Treści do przeniesienia są w:
- `informacje.html`,
- `dtf.html`,
- `shopify/pages/pages-content.md`.

## 6. Szablon Shopify

Wymagania UX:
- sticky header na desktopie i mobile,
- widoczny koszyk lub drawer cart,
- rotujący, klikalny banner na stronie głównej,
- hover/focus na kartach produktów,
- filtrowanie po kolorze,
- kafelki kolorów na stronie produktu,
- rozmiary XS-XXL jako warianty,
- pole uploadu pliku i pole uwag do nadruku jako właściwości pozycji zamówienia,
- komunikat, że zamówienia z plikiem, uwagami lub większym nakładem wymagają wyceny.

Szczegółowy brief szablonu: `shopify/theme-requirements.md`.

Gotowe startery do motywu:
- `shopify/theme/assets/veris-theme.css`,
- `shopify/theme/sections/veris-hero-carousel.liquid`,
- `shopify/theme/sections/veris-collection-tiles.liquid`,
- `shopify/theme/sections/veris-info-grid.liquid`,
- `shopify/theme/snippets/veris-product-custom-fields.liquid`,
- `shopify/theme/snippets/veris-color-links.liquid`,
- instrukcja instalacji: `shopify/theme/INSTALL.md`.

## 7. Przed startem

- uzupełnij dane firmy w regulaminie i polityce prywatności,
- ustaw realne ceny oraz progi B2B,
- podmień mockupy na zdjęcia lub finalne rendery produktowe,
- przetestuj mobile: 375 px, 768 px, 1440 px,
- sprawdź koszyk, checkout, dostawy, płatności testowe i mailowe powiadomienia Shopify,
- wykonaj próbne zamówienie bez płatności za pobraniem,
- sprawdź SEO: tytuły, opisy, Open Graph, kolekcje i adresy URL.
