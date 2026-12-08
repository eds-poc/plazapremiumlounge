# Property Detail tests (dev only)

Browser checks for the lounge detail template (`blocks/property-detail`). Not served: `.hlxignore`
lists `test/*`. Same setup as `test/booking-widget` (its harness): the local preview, or `BW_HOST`;
`PLAYWRIGHT`.

`node rooms.test.mjs [width]` — a room service's Rooms (Private Resting Area, as PPL2 staging's), on
`/en-uk/find/lounge?propertycode=PRPRTY943` (Heathrow T2), at 1440 and 375 (the phone's Book Your
Visit dialog); 27 checks a width. The services and price calls are routed with the stage's real
answers (`fixtures/`), with a Lounge service added for the switch; the cart is routed. As the
stage, the routed price service refuses the room service without `SelectedRoomQuantity` (a 400).
- Lounge: no Rooms, the usual guest limits.
- Private Resting Area: Rooms 1–3 after Service Details; 1 guest a room (1, 2, 3 rooms), the
  limits pulled back, fewer rooms taking the guests down.
- Get Price with 1, 3 and (after Rooms changes) 2 rooms: `SelectedRoomQuantity` the rooms chosen,
  one guest asked, the price times the rooms; Lounge's Get Price has no `SelectedRoomQuantity`;
  too few guests: the note, no price asked.
- Reserve Now with 2 rooms: the cart's product quantity 2.
- Switching to Lounge and back: Rooms hidden and back to 1, each service's limits.
- + at the room limit (1, 2, 3 rooms): "Max total person number for selected service and product is
  {n}" in the amber callout at the top of the form (its look checked), the count kept; − , Rooms or
  Get Price take it away; Lounge at its own limit says nothing.
