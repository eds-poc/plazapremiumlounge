# Worked examples

Made with the scripts on 2026-12-11 (stage services; live pages via Bright Data). These pages got a Robots `noindex, follow` row on the listing and city pages; since 2026-12-12 the scripts write no Robots row (the Hong Kong pages keep theirs).

## Hong Kong International Airport (HKG)

Built, uploaded to Document Authoring and previewed (the first 5 lounges, the city and airport pages). Rebuilt by the scripts identically. Then, at the user's request ("all lounges coming in the Hong Kong page"), every other lounge: `--include-unlisted --live …/advance-booking-departures-near-gate-one --live …/plaza-premium-lounge-rhythms-landside-terminal-2` (workspace only).

- City: `/en-uk/finds/china-regions/hong-kong/hong-kong` (city code `HKHKG`, from `/en-uk/find/china-regions/hong-kong/hong-kong`)
- Listing: `/en-uk/finds/china-regions/hong-kong/hong-kong/hong-kong-international-airport`, iata-code `HKG` (the live airport page's cards; getGeoLocation nameEn = the slug; the city lounges' locationName = the slug)
- Listing metadata: Title "Hong Kong International Airport (HKG)"

| Lounge page | Code | Title | How |
| --- | --- | --- | --- |
| `departures-near-gate-one` | PRPRTY816 | Plaza Premium Lounge (Near Gate 1, Departures) | live title |
| `departures-near-gate-sixty` | PRPRTY814 | Plaza Premium Lounge (Near Gate 60, Departures) | live title |
| `departures-near-gate-thirty-five` | PRPRTY813 | Plaza Premium Lounge (Near Gate 35, Departures) | live title |
| `plaza-premium-first` | PRPRTY815 | Plaza Premium First (Near Gate 1, East Hall) | live title |
| `plaza-premium-first-near-gate-35-departures` | PRPRTY817 | Plaza Premium First (Near Gate 35, West Hall) | live title |
| `plaza-premium-lounge-pass` | - |  | skipped: no pass pages (the user's choice) |
| `advance-booking-departures-near-gate-one` | PRPRTY1330 | Advance Booking - Plaza Premium Lounge (Near Gate 1, Departures) | live title |
| `plaza-premium-lounge-rhythms-landside-terminal-2` | PRPRTY1400 | Plaza Premium Lounge (Rhythms Landside, Terminal 2) | live title |
| `wheel-chair-hong-kong-london` | PRPRTY1293 | wheel chair hong kong (London) | built from the service |
| `plaza-premium-lounge-arrivals-terminal-2` | PRPRTY1318 | Plaza Premium Lounge (Arrivals, Terminal 2) | built from the service |
| `plaza-premium-lounge-terminal-1-test-hong-kong-airport` | PRPRTY1325 | Plaza Premium Lounge terminal 1 test (Hong Kong Airport) | built from the service |
| `plaza-premium-lounge-test-terminal-3` | PRPRTY1397 | Plaza Premium Lounge test terminal 3 (Terminal 3 test) | built from the service |
| `plaza-premium-first-infinity-room-near-gate-1-east-hall` | PRPRTY1415 | Plaza Premium First - Infinity Room (Near Gate 1, East Hall) | built from the service |

Stage lounges still without a page: none.

## High Speed Rail Hong Kong West Kowloon Station (WEK)

The West Kowloon station (a listing page with `iata-code HKKW`) and its lounge (workspace only).

- City: `/en-uk/finds/china-regions/hong-kong/hong-kong` (city code `HKHKG`, from `/en-uk/find/china-regions/hong-kong/hong-kong`)
- Listing: `/en-uk/finds/china-regions/hong-kong/hong-kong/high-speed-rail-hong-kong-west-kowloon-station`, iata-code `HKKW` (the live airport page's cards)
- Listing metadata: Title "High Speed Rail Hong Kong West Kowloon Station (WEK)"

| Lounge page | Code | Title | How |
| --- | --- | --- | --- |
| `plaza-premium-lounge-west-kowloon-station` | PRPRTY1340 | Plaza Premium Lounge (West Kowloon Station) | live title |

Stage lounges still without a page: none.

## London Heathrow Airport (LHR)

Dry run (built into a scratch folder only). The Terminal 5 live page failed to fetch once (a question), and the re-run fetched it.

- City: `/en-uk/finds/europe/united-kingdom/london` (city code `GBLHR`, from `/en-uk/find/europe/united-kingdom/london`)
- Listing: `/en-uk/finds/europe/united-kingdom/london/london-heathrow-airport`, iata-code `LHR` (the live airport page's cards; getGeoLocation nameEn = the slug; the city lounges' locationName = the slug)
- Listing metadata: Title "London Heathrow Airport (LHR)"

| Lounge page | Code | Title | How |
| --- | --- | --- | --- |
| `blush-departures-terminal-four` | PRPRTY947 | Blush Lounge by Plaza Premium Group (Departures, Terminal 4) | live title |
| `international-arrivals-terminal-three` | PRPRTY948 | Plaza Premium Lounge (Arrivals, Terminal 3) | live title |
| `international-departures-terminal-five` | PRPRTY949 | Plaza Premium Lounge (Departures, Terminal 5) | live title |
| `international-departures-terminal-four` | PRPRTY946 | Plaza Premium Lounge (Departures, Terminal 4) | live title |
| `international-departures-terminal-two` | PRPRTY943 | Plaza Premium Lounge (Departures, Terminal 2) | live title |
| `plaza-premium-lounge-pass` | - |  | skipped: a pass page (no pass pages, as agreed) |

Stage lounges still without a page: PRPRTY1285  (); PRPRTY1286  (); PRPRTY1287  (); PRPRTY1291  (LONDON); PRPRTY1292 pplnew test (london); PRPRTY736  (); PRPRTY737  (); PRPRTY738  (); PRPRTY739 Property Plaza  Lounge (Property Plaza  Lounge,Terminal 5); PRPRTY740  ().

## Ministro Pistarini International Airport (EZE), straight in `find`

Built in the workspace on 2026-12-12 (`--folder find`; the user's choice for these pages). The city page was on the preview only (not in Document Authoring), so it was built too. No Robots rows.

- City: `/en-uk/find/americas/argentina/buenos-aires` (city code `ARBUE`, from the preview's city page), Title "Buenos Aires (EZE)"
- Listing: `…/buenos-aires/ministro-pistarini-international-airport`, iata-code `EZE` (the live airport page's cards; getGeoLocation nameEn = the slug; the city lounges' locationName = the slug)

| Lounge page | Code | Title | How |
| --- | --- | --- | --- |
| `star-alliance-lounge-buenos-aires` | PRPRTY1050 | Star Alliance Lounge Buenos Aires | live title |

## L.F. Wade International Airport (BDA), straight in `find`

Built in the workspace on 2026-12-12, like Buenos Aires. The preview's city page had city code `BMSGE`, which the service doesn't know; it has the city's lounges under `BMBDA` (asked, then `--city-code BMBDA`).

- City: `/en-uk/find/americas/bermuda/hamilton-bda` (city code `BMBDA`), Title "Hamilton (BDA)"
- Listing: `…/hamilton-bda/l-f-wade-international-airport-bda`, iata-code `BDA` (the live airport page's cards; the code at the end of the slug)

| Lounge page | Code | Title | How |
| --- | --- | --- | --- |
| `primeclass-lou-int-dep` | PRPRTY1244 | Primeclass Lounge (International Departure) | live title |
| `primeclass-lou-us-dep-dom-t` | PRPRTY1245 | Primeclass Lounge (US Departure, Domestic Teminal) | live title (live's spelling) |

Stage lounges still without a page: none (both airports).
