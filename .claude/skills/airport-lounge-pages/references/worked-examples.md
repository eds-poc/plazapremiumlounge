# Worked examples

Made with the scripts (stage services, `--codes stage`; live pages via Bright Data). Every page is
under `/{lang}/find/`, with Title and Description only (no Robots row).

## Ministro Pistarini International Airport (EZE)

Built 2026-12-12, uploaded to Document Authoring and previewed. The city page was on the preview
only (not in Document Authoring), so it was built too.

- City: `/en-uk/find/americas/argentina/buenos-aires` (city code `ARBUE`, from the preview's city
  page), Title "Buenos Aires (EZE) | Plaza Premium Lounge"
- Listing: `/en-uk/find/americas/argentina/buenos-aires/ministro-pistarini-international-airport`,
  iata-code `EZE` (the live airport page's cards; getGeoLocation nameEn = the slug; the city
  lounges' locationName = the slug), Title "Ministro Pistarini International Airport (EZE) | Plaza Premium Lounge"

| Lounge page | Code (stage) | Code (live) | Title | How |
| --- | --- | --- | --- | --- |
| `star-alliance-lounge-buenos-aires` | PRPRTY1050 | PRPRTY1127 | Star Alliance Lounge Buenos Aires | live title |

Stage lounges still without a page: none.

## L.F. Wade International Airport (BDA)

Built 2026-12-12, uploaded to Document Authoring and previewed, like Buenos Aires. The preview's
city page had city code `BMSGE`, which the service doesn't know; it has the city's lounges under
`BMBDA` (asked, then `--city-code BMBDA`, which goes into both listing pages).

- City: `/en-uk/find/americas/bermuda/hamilton-bda` (city code `BMBDA`), Title "Hamilton (BDA) | Plaza Premium Lounge"
- Listing: `/en-uk/find/americas/bermuda/hamilton-bda/l-f-wade-international-airport-bda`,
  iata-code `BDA` (the live airport page's cards; the code at the end of the slug), Title
  "L.F. Wade International Airport (BDA)"

| Lounge page | Code (stage) | Code (live) | Title | How |
| --- | --- | --- | --- | --- |
| `primeclass-lou-int-dep` | PRPRTY1244 | PRPRTY1133 | Primeclass Lounge (International Departure) | live title |
| `primeclass-lou-us-dep-dom-t` | PRPRTY1245 | PRPRTY1132 | Primeclass Lounge (US Departure, Domestic Teminal) | live title (live's spelling) |

Stage lounges still without a page: none.

With `--codes live` the codes are the live column. In the site's services those are other
lounges (PRPRTY1127 is the No. 69 VIP Lounge at Shanghai Pudong), so `verify.mjs` skips the card
checks and reports the lounge each page shows.

## Hong Kong International Airport (HKG): matching only

How the codes of a large airport were matched (2026-12-11, a test build). Its pages under `/find/`
would be at `/en-uk/find/china-regions/hong-kong/hong-kong/hong-kong-international-airport/…`; the
city code `HKHKG` comes from the existing city page `/en-uk/find/china-regions/hong-kong/hong-kong`.

- iata-code `HKG` (the live airport page's cards; getGeoLocation nameEn = the slug; the city
  lounges' locationName = the slug)
- At the user's request ("all lounges coming in the Hong Kong page"), every other stage lounge
  too: `--include-unlisted --live …/advance-booking-departures-near-gate-one --live
  …/plaza-premium-lounge-rhythms-landside-terminal-2`.

| Lounge page | Code (stage) | Title | How |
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

A station works like an airport: High Speed Rail Hong Kong West Kowloon Station (WEK) is its own
listing page (`…/hong-kong/high-speed-rail-hong-kong-west-kowloon-station`, iata-code `HKKW`), with
`plaza-premium-lounge-west-kowloon-station` → PRPRTY1340 (live title).

## London Heathrow Airport (LHR): dry run

Built into a scratch folder only (2026-12-11). The Terminal 5 live page failed to fetch once (a
question), and the re-run fetched it.

- City: `/en-uk/find/europe/united-kingdom/london` (city code `GBLHR`, from the existing city page)
- Listing: `/en-uk/find/europe/united-kingdom/london/london-heathrow-airport`, iata-code `LHR` (the
  live airport page's cards; getGeoLocation nameEn = the slug; the city lounges' locationName = the
  slug), Title "London Heathrow Airport (LHR) | Plaza Premium Lounge"

| Lounge page | Code (stage) | Title | How |
| --- | --- | --- | --- |
| `blush-departures-terminal-four` | PRPRTY947 | Blush Lounge by Plaza Premium Group (Departures, Terminal 4) | live title |
| `international-arrivals-terminal-three` | PRPRTY948 | Plaza Premium Lounge (Arrivals, Terminal 3) | live title |
| `international-departures-terminal-five` | PRPRTY949 | Plaza Premium Lounge (Departures, Terminal 5) | live title |
| `international-departures-terminal-four` | PRPRTY946 | Plaza Premium Lounge (Departures, Terminal 4) | live title |
| `international-departures-terminal-two` | PRPRTY943 | Plaza Premium Lounge (Departures, Terminal 2) | live title |
| `plaza-premium-lounge-pass` | - |  | skipped: a pass page (no pass pages, as agreed) |

Stage lounges still without a page: PRPRTY1285  (); PRPRTY1286  (); PRPRTY1287  (); PRPRTY1291
(LONDON); PRPRTY1292 pplnew test (london); PRPRTY736  (); PRPRTY737  (); PRPRTY738  ();
PRPRTY739 Property Plaza  Lounge (Property Plaza  Lounge,Terminal 5); PRPRTY740  ().
