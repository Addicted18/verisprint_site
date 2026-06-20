# Instalacja sekcji Veris Print w motywie Shopify

Pliki w tym katalogu są starterem pod edytowalny motyw Shopify, np. Dawn lub motyw oparty o Online Store 2.0.

## Pliki do wgrania

W panelu Shopify przejdź do `Online Store > Themes > ... > Edit code`.

Dodaj pliki:

- `assets/veris-theme.css`
- `sections/veris-hero-carousel.liquid`
- `sections/veris-collection-tiles.liquid`
- `sections/veris-info-grid.liquid`
- `snippets/veris-product-custom-fields.liquid`
- `snippets/veris-color-links.liquid`

Po zapisaniu sekcje powinny być widoczne w edytorze motywu jako:

- `Veris hero carousel`
- `Veris kafle kolekcji`
- `Veris blok informacyjny`

## Strona główna

W edytorze motywu dodaj sekcje w tej kolejności:

1. `Veris hero carousel`
2. `Veris kafle kolekcji`
3. `Featured collection` lub kolekcja sklepu z produktami
4. `Veris blok informacyjny`

Sugerowane slajdy hero:

- Koszulki z nadrukiem DTF
- Odzież firmowa i B2B
- Darmowa dostawa od 1000 zł

## Strona produktu

W pliku odpowiedzialnym za formularz produktu, zwykle:

- `sections/main-product.liquid`
- albo snippet formularza produktu w używanym motywie

odszukaj miejsce wewnątrz formularza:

```liquid
{% form 'product', product %}
```

Wewnątrz formularza, przed przyciskiem dodania do koszyka, dodaj:

```liquid
{% render 'veris-color-links', product: product %}
{% render 'veris-product-custom-fields', product: product %}
```

Snippet `veris-product-custom-fields` dodaje:

- miejsce nadruku,
- upload pliku graficznego,
- uwagi do nadruku,
- termin lub dodatkowe wymagania,
- informację o trybie zamówienia.

Ważne: po dodaniu uploadu formularz musi mieć `enctype="multipart/form-data"`. Snippet ustawia to automatycznie przez mały skrypt, ale warto sprawdzić koszyk testowym zamówieniem.

## Produkty jako osobne kolory

Model danych:

- każdy kolor produktu jest osobnym produktem Shopify,
- rozmiar jest wariantem,
- inne kolory tego samego modelu są linkowane przez metafields.

Utwórz metafields produktu:

- namespace/key: `veris.color_label`, typ: tekst jednowierszowy,
- namespace/key: `veris.color_hex`, typ: kolor,
- namespace/key: `veris.color_siblings`, typ: lista referencji produktów.

Przykład:

- `Koszulka Malfini Basic 129 - Czarny`
- `veris.color_label`: `Czarny`
- `veris.color_hex`: `#182533`
- `veris.color_siblings`: produkty `Biały`, `Czerwony`, `Granatowy`, `Oliwkowy`.

## Kolekcje

Utwórz kolekcje automatyczne po typie produktu lub tagu:

- Koszulki
- Koszulki damskie
- Polary
- Bluzy z kapturem
- Bluzy bez kaptura
- Czapki
- Fartuchy kuchenne

Opcjonalne:

- Koszulki dziecięce
- Polo
- Torby

## Test przed publikacją

Sprawdź:

- hero rotuje i każdy slajd jest klikalny,
- koszyk jest widoczny w nagłówku motywu,
- sticky header działa na desktopie i mobile,
- produkt zapisuje w koszyku właściwości pozycji: miejsce nadruku, plik, uwagi,
- produkt bez pobrania przechodzi do checkoutu,
- dostawy mają: Paczkomat InPost, kurier InPost, DHL, DPD,
- darmowa dostawa od 1000 zł działa,
- płatności nie pokazują pobrania,
- mobile 375 px nie ma poziomego scrolla.
