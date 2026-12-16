# Profile Form: authoring guide

The logged-in member's profile form (the live site's Update Profile): two boxes, Basic Information
and Optional Information, filled from the GetProfile API with the member's login token; the
newsletter checkbox and Save below. Authors write the texts; the block's code sets the fields, where
each value comes from, and the layout. **Save** sends the profile to the updateMemberProfile API (see
[Saving](#saving-updatememberprofile)).

The page needs a login: a guest on a members' page (`members-only` true in the metadata sheet, e.g.
a row `/**/membership/**`) is sent to the home page with the page in `?redirectUrl=`; the login
modal opens there, and after logging in the guest comes back here. An expired login, or GetProfile
refusing the token (401), logs out and goes home; any other failure shows "We couldn't load your
profile." with Try again.

## Table: 5 columns

| Profile Form |  |  |  |  |
| --- | --- | --- | --- | --- |
| ### Basic Information |  |  |  |  |
| title | Title | Select / Mr. / Mrs. / Ms. / Miss (one per line) | yes | Please select title |
| firstName | First Name |  |  |  |
| lastName | Last Name |  |  |  |
| email | Email Address |  |  |  |
| membershipNo | Smart Traveller Membership No. |  |  |  |
| points | Smart Traveller Points |  |  |  |
| ### Optional Information |  |  |  |  |
| phone | Contact Number |  |  |  |
| birthday | Birthday |  |  |  |
| ageRange | Age Range | Select / Below 18 / 18-24 / … / 65 or above (one per line) |  |  |
| countryOfResidence | Country of Residence | Select | yes | The Country of Residence field is required. |
| nationality | Nationality | Select | yes | The Nationality field is required. |
| isReceivePromotion | Send me the latest news and deals … [Privacy Policy](/privacy-policy) … |  |  |  |
| submit | Save |  |  |  |
| success | Your profile has been updated! |  |  |  |
| error | We couldn't update your profile. Please try again. |  |  |  |

- **One-cell rows**: the box titles; the second one (before `phone`) starts the second box.
- **success, error** (optional): the message in the "Thank you!" dialog after a save, and the one at the top of
  the form when the save fails (the API's own message comes first). Without them, the site's texts
  in the page's language.
- **Field | Label | Placeholder | Required | Error**, as in the other form blocks.
- **membershipNo, points**: shown as text (Field | Label only).

## Where the values come from (GetProfile)

| Field | GetProfile | Notes |
| --- | --- | --- |
| title | `salutation` | |
| firstName, lastName, email | `firstName`, `lastName`, `userName` | Read-only |
| membershipNo | `membershipID` | |
| points | `points`, `pointsExpiry` | "150 (valid until 12/31/2027 11:59:59 PM)", the date as given, no time zone change |
| phone | `phone`, `countryPhoneCode` | Empty number when `phone` is null; the code +1 (US) unless given. The number: numbers only (anything else typed or pasted is left out), at most 12 |
| birthday | `dob` | Disabled (shown, not editable or sent) |
| ageRange | `ageRange` | |
| countryOfResidence | `countryOfResidence`, else `residenceCountryCode`, else `countryName` | The country code (`"IN"` → India) in the countries service, else the name (matched loosely, e.g. "United States" → "United States of America") |
| nationality | `nationality`, else `nationalityName` | The country id (`1` → India) in the countries service, else the name |
| isReceivePromotion | `isReceivePromotion` | |

## Saving (updateMemberProfile)

Save posts the profile to `/api/v1/web/ppg-app/updateMemberProfile` (`updateProfile` in
`scripts/endpoints.js`) with the login token (`Authorization: Bearer <jwt>`):

```json
{
  "userName": "member@example.com",
  "salutation": "Mrs.",
  "isReceivePromotion": false,
  "isAgree": false,
  "isGDPR": false,
  "countryPhoneCode": 971,
  "phone": "454675786",
  "channel": "ppl",
  "countryOfResidence": 102,
  "ageRange": null,
  "nationality": null
}
```

- `countryPhoneCode`: the code's digits as a number (+971 is 971); `countryOfResidence` and
  `nationality`: the countries service's `countryId`, null without one; `ageRange`: null without one.
- First name, last name and birthday aren't sent (not editable).
- Saved: the form keeps its values and a dialog shows "Thank you!" over the `success` text (else
  "Your profile has been updated!"), centred, as the source's. Refused (an HTTP error, or
  `{ error: { code, message, details } }`): its message at the top of the form, and GA4's
  `all_error`. A refused token (401) logs out and goes home.
