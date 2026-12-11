# Worked examples

Made with the scripts on 2026-12-11 (stage services; live pages via Bright Data).

## Hong Kong International Airport (HKG)

Built, uploaded to Document Authoring and previewed (not published). The scripts reproduce the hand-made pages and sheet rows exactly.

- City: `/en-uk/finds/china-regions/hong-kong/hong-kong` (city code `HKHKG`, from `/en-uk/find/china-regions/hong-kong/hong-kong`)
- Airport: `/en-uk/finds/china-regions/hong-kong/hong-kong/hong-kong-international-airport`, iata-code `HKG` (the live airport page's cards; getGeoLocation nameEn = the slug; the city lounges' locationName = the slug)
- Airport metadata: Title "Hong Kong International Airport (HKG)", Robots `noindex, follow`

| Lounge page | Code | Live title |
| --- | --- | --- |
| `departures-near-gate-one` | PRPRTY816 | Plaza Premium Lounge (Near Gate 1, Departures) |
| `departures-near-gate-sixty` | PRPRTY814 | Plaza Premium Lounge (Near Gate 60, Departures) |
| `departures-near-gate-thirty-five` | PRPRTY813 | Plaza Premium Lounge (Near Gate 35, Departures) |
| `plaza-premium-first` | PRPRTY815 | Plaza Premium First (Near Gate 1, East Hall) |
| `plaza-premium-first-near-gate-35-departures` | PRPRTY817 | Plaza Premium First (Near Gate 35, West Hall) |
| `plaza-premium-lounge-pass` | skipped: pass |  |

Stage lounges without a live page (their cards link to the template): PRPRTY1293 wheel chair hong kong (London); PRPRTY1318 Plaza Premium Lounge (Arrivals, Terminal 2); PRPRTY1325 Plaza Premium Lounge terminal 1 test (Hong Kong Airport); PRPRTY1330 Advance Booking - Plaza Premium Lounge (Near Gate 1, Departures); PRPRTY1397 Plaza Premium Lounge test terminal 3 (Terminal 3 test); PRPRTY1400 Plaza Premium Lounge (Rhythms Landside, Terminal 2); PRPRTY1415 Plaza Premium First - Infinity Room (Near Gate 1, East Hall).

## London Heathrow Airport (LHR)

Dry run (built into a scratch folder only). The Terminal 5 live page failed to fetch once (a question), and the re-run fetched it.

- City: `/en-uk/finds/europe/united-kingdom/london` (city code `GBLHR`, from `/en-uk/find/europe/united-kingdom/london`)
- Airport: `/en-uk/finds/europe/united-kingdom/london/london-heathrow-airport`, iata-code `LHR` (the live airport page's cards; getGeoLocation nameEn = the slug; the city lounges' locationName = the slug)
- Airport metadata: Title "London Heathrow Airport (LHR)", Robots `noindex, follow`

| Lounge page | Code | Live title |
| --- | --- | --- |
| `blush-departures-terminal-four` | PRPRTY947 | Blush Lounge by Plaza Premium Group (Departures, Terminal 4) |
| `international-arrivals-terminal-three` | PRPRTY948 | Plaza Premium Lounge (Arrivals, Terminal 3) |
| `international-departures-terminal-five` | PRPRTY949 | Plaza Premium Lounge (Departures, Terminal 5) |
| `international-departures-terminal-four` | PRPRTY946 | Plaza Premium Lounge (Departures, Terminal 4) |
| `international-departures-terminal-two` | PRPRTY943 | Plaza Premium Lounge (Departures, Terminal 2) |
| `plaza-premium-lounge-pass` | skipped: pass |  |

Stage lounges without a live page (their cards link to the template): PRPRTY1285  (); PRPRTY1286  (); PRPRTY1287  (); PRPRTY1291  (LONDON); PRPRTY1292 pplnew test (london); PRPRTY736  (); PRPRTY737  (); PRPRTY738  (); PRPRTY739 Property Plaza  Lounge (Property Plaza  Lounge,Terminal 5); PRPRTY740  ().
