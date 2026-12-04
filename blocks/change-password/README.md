# Change Password: authoring guide

The Update Password page's **Change Password** button, beside the account pages' Side Nav, as on
the source's `/en-uk/membership/update-password`.

A click shows the **Update Password Request** pop-up: "Email sent. Please check your mailbox."
Its title and message are the site's, in the page's language: nothing to author.

**The change password API isn't called yet**: it's still being built. Once it's ready, the click
will ask it to email the member a link to change their password before showing the pop-up.

## Table: one cell, the button's label

| Change Password |
| --- |
| Change Password |

- The cell is the button's text. It shows in capitals, whatever its case.
- Leave it empty for "Change Password".

## Where it goes

In the same section as the Side Nav, after it: the section's two columns put the nav on the left
and the button on the right, as on the Update Profile page.

| Side Nav |
| --- |
| [Update Profile](/en-uk/membership/update-profile) |
| [Update Password](/en-uk/membership/update-password) |
| [My Booking](/en-uk/membership/my-booking) |

| Change Password |
| --- |
| Change Password |

## Look

The site's standard filled maroon button (14px), in capitals, as on the source. From 768px it
starts at the middle of the column beside the Side Nav, a little below the Side Nav's top; on
phones it's centred under the Side Nav's tabs. Nothing else about it is authorable.
